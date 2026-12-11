import { randomUUID, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import * as oidc from "openid-client";
import { z } from "zod";
import { createUser, db } from "@/lib/db";
import { passwordHash, setSession } from "@/lib/auth";

const cookie = "__Host-replog-oidc";
const flow = z.object({ state: z.string(), verifier: z.string(), nonce: z.string() });
const profile = z.object({ email: z.email(), name: z.string().trim().min(1).max(80).optional() });

export async function GET(request: Request, context: { params: Promise<{ step: string }> }) {
  const { step } = await context.params;
  const { AUTHENTIK_ISSUER: issuer, AUTHENTIK_CLIENT_ID: id, AUTHENTIK_CLIENT_SECRET: secret,
    AUTHENTIK_SUBJECT: allowedSubject, APP_URL: origin } = process.env;
  if (!issuer || !["start", "callback"].includes(step)) return new Response(null, { status: 404 });
  if (!id || !secret || !allowedSubject || !origin)
    return new Response("Incomplete Authentik configuration.", { status: 503 });
  const jar = await cookies();
  try {
    const callback = new URL("/api/auth/oidc/callback", origin);
    if (callback.protocol !== "https:" || new URL(issuer).protocol !== "https:") throw new Error();
    const config = await oidc.discovery(new URL(issuer), id, secret);
    oidc.enableNonRepudiationChecks(config);
    if (step === "start") {
      const state = oidc.randomState(), nonce = oidc.randomNonce(), verifier = oidc.randomPKCECodeVerifier();
      const url = oidc.buildAuthorizationUrl(config, {
        redirect_uri: callback.href, scope: "openid profile email", state, nonce,
        code_challenge: await oidc.calculatePKCECodeChallenge(verifier), code_challenge_method: "S256",
      });
      jar.set(cookie, JSON.stringify({ state, nonce, verifier }), {
        httpOnly: true, secure: true, sameSite: "lax", maxAge: 300, path: "/",
      });
      return Response.redirect(url);
    }
    const pending = jar.get(cookie)?.value;
    jar.delete(cookie);
    if (!pending) throw new Error();
    const { state, nonce, verifier } = flow.parse(JSON.parse(pending));
    callback.search = new URL(request.url).search;
    const token = await oidc.authorizationCodeGrant(config, callback, {
      expectedState: state, expectedNonce: nonce, pkceCodeVerifier: verifier, idTokenExpected: true,
    });
    const claims = token.claims();
    if (!claims || claims.sub !== allowedSubject) throw new Error();
    const info = profile.parse(await oidc.fetchUserInfo(config, token.access_token, claims.sub));
    const localId = db().transaction(() => {
      const existing = db().prepare("SELECT user_id FROM oidc_accounts WHERE issuer=? AND subject=?")
        .get(issuer, claims.sub) as { user_id: string } | undefined;
      if (existing) return existing.user_id;
      const userId = randomUUID();
      createUser(userId, info.name || info.email, info.email.toLowerCase(), passwordHash(randomBytes(32).toString("hex")));
      db().prepare("INSERT INTO oidc_accounts (issuer,subject,user_id) VALUES (?,?,?)").run(issuer, claims.sub, userId);
      return userId;
    }).immediate();
    await setSession(localId);
    return Response.redirect(new URL("/", origin));
  } catch {
    return new Response("Authentik sign-in failed. Return to RepLog to try again.", {
      status: 403, headers: { "Cache-Control": "no-store" },
    });
  }
}
