import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db, createUser } from "@/lib/db";
import { usernameSchema } from "@/lib/username";
import type { User } from "@/lib/auth";
import {
  currentUser,
  refreshSession,
  setSession,
  endSession,
  checkOrigin,
  passwordHash,
  passwordMatches,
  rateLimit,
  jsonBody,
} from "@/lib/auth";
export const runtime = "nodejs";
function ownerIdentity(userId: string) {
  const { AUTHENTIK_ISSUER, AUTHENTIK_SUBJECT } = process.env;
  if (!AUTHENTIK_ISSUER || !AUTHENTIK_SUBJECT) return;
  return db().prepare(
    "SELECT password_set FROM oidc_accounts WHERE user_id=? AND issuer=? AND subject=?",
  ).get(userId, AUTHENTIK_ISSUER, AUTHENTIK_SUBJECT) as { password_set: number } | undefined;
}

export async function GET() {
  const user = await refreshSession();
  const n = (
    db().prepare("SELECT COUNT(*) AS n FROM users").get() as { n: number }
  ).n;
  return Response.json(
    { user, needsPassword: user ? ownerIdentity(user.id)?.password_set === 0 : false,
      authentik: Boolean(process.env.AUTHENTIK_ISSUER), canRegister: !process.env.AUTHENTIK_ISSUER && (n === 0 || process.env.ALLOW_SIGNUP === "true") },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function POST(
  req: Request,
  { params }: { params: Promise<{ action: string }> },
) {
  try {
    checkOrigin(req);
    const { action } = await params;
    if (action === "logout") {
      await endSession();
      return Response.json({ ok: true });
    }
    if (process.env.AUTHENTIK_ISSUER && action === "signup")
      return Response.json({ error: "Registration is closed." }, { status: 403 });
    const body = await jsonBody(req);
    if (action === "profile") {
      const user = await currentUser();
      if (!user)
        return Response.json({ error: "Please sign in." }, { status: 401 });
      const b = z
        .object({
          ownerId: z.string(),
          name: z.string().trim().min(1, "Enter your name.").max(80),
          email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
          username: usernameSchema.nullable().optional(),
          current: z.string().max(256).optional(),
        })
        .parse(body);
      if (b.ownerId !== user.id)
        return Response.json(
          {
            error:
              "Your signed-in account changed. Reload before editing your profile.",
          },
          { status: 401 },
        );
      rateLimit(`profile:${user.id}`);
      const emailChanged = b.email !== user.email;
      const username =
        b.username === undefined ? (user.username ?? null) : b.username;
      const result = db()
        .transaction(() => {
          if (emailChanged) {
            const row = db()
              .prepare("SELECT password FROM users WHERE id=?")
              .get(user.id) as { password: string };
            if (!b.current || !passwordMatches(b.current, row.password))
              return "password";
          }
          const duplicate = db()
            .prepare("SELECT id FROM users WHERE lower(email)=? AND id<>?")
            .get(b.email, user.id);
          if (duplicate) return "duplicate";
          const duplicateUsername =
            username &&
            db()
              .prepare(
                "SELECT id FROM users WHERE username=? COLLATE NOCASE AND id<>?",
              )
              .get(username, user.id);
          if (duplicateUsername) return "username";
          db()
            .prepare("UPDATE users SET name=?,email=?,username=? WHERE id=?")
            .run(b.name, b.email, username, user.id);
          if (emailChanged)
            db().prepare("DELETE FROM sessions WHERE user_id=?").run(user.id);
          return "saved";
        })
        .immediate();
      if (result === "password")
        return Response.json(
          { error: "Current password is incorrect." },
          { status: 400 },
        );
      if (result === "duplicate")
        return Response.json(
          { error: "An account with that email already exists." },
          { status: 409 },
        );
      if (result === "username")
        return Response.json(
          { error: "That username is already taken." },
          { status: 409 },
        );
      if (emailChanged) await setSession(user.id);
      return Response.json(
        {
          user: {
            id: user.id,
            name: b.name,
            email: b.email,
            username,
            avatarVersion: user.avatarVersion ?? null,
          },
          emailChanged,
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    if (action === "password") {
      const user = await currentUser();
      if (!user)
        return Response.json({ error: "Please sign in." }, { status: 401 });
      rateLimit(`password:${user.id}`);
      const b = z
        .object({
          current: z.string().min(1).max(256).optional(),
          password: z.string().min(12).max(128),
        })
        .parse(body);
      const identity = ownerIdentity(user.id);
      if (process.env.AUTHENTIK_ISSUER && !identity)
        return Response.json({ error: "Account access denied." }, { status: 403 });
      const first = identity?.password_set === 0;
      const row = db()
        .prepare("SELECT password FROM users WHERE id=?")
        .get(user.id) as { password: string };
      if (!first && (!b.current || !passwordMatches(b.current, row.password)))
        throw new Error("Current password is incorrect.");
      const hash = passwordHash(b.password);
      db().transaction(() => {
        const changed = db()
          .prepare("UPDATE users SET password=? WHERE id=? AND password=?")
          .run(hash, user.id, row.password);
        if (!changed.changes) throw new Error("Your password changed. Sign in again.");
        if (first)
          db().prepare("UPDATE oidc_accounts SET password_set=1 WHERE user_id=?").run(user.id);
        db().prepare("DELETE FROM sessions WHERE user_id=?").run(user.id);
      }).immediate();
      await setSession(user.id);
      return Response.json({ ok: true });
    }
    if (!["login", "signup"].includes(action))
      return Response.json({ error: "Unknown action." }, { status: 404 });
    if (action === "signup") {
      const input = z
        .object({
          email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
          password: z.string().min(1).max(128),
          name: z.string().trim().min(1, "Enter your name.").max(80),
          username: z.preprocess(
            (value) => (value === "" ? undefined : value),
            usernameSchema.optional(),
          ),
        })
        .parse(body);
      rateLimit(`auth:${input.email}`);
      if (input.password.length < 12)
        throw new Error("Use at least 12 characters for your password.");
      if (!input.name) throw new Error("Enter your name.");
      const id = randomUUID();
      try {
        createUser(
          id,
          input.name,
          input.email,
          passwordHash(input.password),
          input.username ?? null,
        );
      } catch (e) {
        if (e instanceof Error && e.message.includes("UNIQUE"))
          throw new Error(
            e.message.includes("username")
              ? "That username is already taken."
              : "An account with that email already exists.",
          );
        throw e;
      }
      await setSession(id);
      return Response.json({
        user: {
          id,
          name: input.name,
          email: input.email,
          username: input.username ?? null,
          avatarVersion: null,
        },
      });
    }
    const input = z
      .object({
        identifier: z
          .string()
          .trim()
          .toLowerCase()
          .min(1, "Enter your email or username.")
          .max(254)
          .optional(),
        email: z
          .string()
          .trim()
          .toLowerCase()
          .min(1, "Enter your email or username.")
          .max(254)
          .optional(),
        password: z.string().min(1).max(128),
      })
      .parse(body);
    // The email field remains accepted for older clients and saved login forms.
    const identifier = input.identifier ?? input.email;
    if (!identifier) throw new Error("Enter your email or username.");
    const user = db()
      .prepare(
        identifier.includes("@")
          ? "SELECT users.*, (SELECT version FROM avatars WHERE user_id=users.id) AS avatarVersion FROM users WHERE lower(email)=?"
          : "SELECT users.*, (SELECT version FROM avatars WHERE user_id=users.id) AS avatarVersion FROM users WHERE username=? COLLATE NOCASE",
      )
      .get(identifier) as (User & { password: string }) | undefined;
    // Both identifiers share an account-level limit; switching between them cannot reset it.
    rateLimit(`auth:${user?.id ?? identifier}`);
    const valid = passwordMatches(
      input.password,
      user?.password ?? "00000000000000000000000000000000:" + "00".repeat(64),
    );
    if (!user || !valid || (process.env.AUTHENTIK_ISSUER && !ownerIdentity(user.id)?.password_set))
      return Response.json(
        { error: "Email, username, or password is incorrect." },
        { status: 401 },
      );
    await setSession(user.id);
    return Response.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        username: user.username,
        avatarVersion: user.avatarVersion ?? null,
      },
    });
  } catch (e) {
    return Response.json(
      {
        error:
          e instanceof z.ZodError
            ? e.issues[0].message
            : e instanceof Error
              ? e.message
              : "Unable to sign in.",
      },
      { status: 400 },
    );
  }
}
