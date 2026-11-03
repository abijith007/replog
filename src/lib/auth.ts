import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { cookies } from "next/headers";
import { db } from "./db";
export type User = {
  id: string;
  name: string;
  email: string;
  username?: string | null;
  avatarVersion?: string | null;
};
const SESSION_SECONDS = 30 * 24 * 60 * 60;
const RENEW_AFTER_MS = 24 * 60 * 60 * 1000;
async function writeSessionCookie(token: string) {
  const expires = new Date(Date.now() + SESSION_SECONDS * 1000);
  (await cookies()).set("forma_session", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.APP_URL?.startsWith("https://") ?? false,
    path: "/",
    maxAge: SESSION_SECONDS,
    expires,
  });
}
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export function passwordHash(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}
export function passwordMatches(password: string, stored: string) {
  try {
    const [salt, key] = stored.split(":");
    return timingSafeEqual(
      Buffer.from(key, "hex"),
      scryptSync(password, salt, 64),
    );
  } catch {
    return false;
  }
}
export async function currentUser(): Promise<User | null> {
  const raw = (await cookies()).get("forma_session")?.value;
  if (!raw) return null;
  return (
    (db()
      .prepare(
        "SELECT u.id,u.name,u.email,u.username,a.version AS avatarVersion FROM users u LEFT JOIN avatars a ON a.user_id=u.id JOIN sessions s ON s.user_id=u.id WHERE s.token_hash=? AND s.expires_at>?",
      )
      .get(hash(raw), Date.now()) as User) ?? null
  );
}
export async function setSession(userId: string) {
  db().prepare("DELETE FROM sessions WHERE expires_at<?").run(Date.now());
  const token = randomBytes(32).toString("hex");
  db()
    .prepare("INSERT INTO sessions VALUES (?,?,?)")
    .run(hash(token), userId, Date.now() + SESSION_SECONDS * 1000);
  await writeSessionCookie(token);
}
// Called only from a route handler so returning users can receive a refreshed cookie.
export async function refreshSession(): Promise<User | null> {
  const raw = (await cookies()).get("forma_session")?.value;
  if (!raw) return null;
  const now = Date.now();
  const tokenHash = hash(raw);
  const session = db()
    .prepare(
      "SELECT u.id,u.name,u.email,u.username,a.version AS avatarVersion,s.expires_at FROM users u LEFT JOIN avatars a ON a.user_id=u.id JOIN sessions s ON s.user_id=u.id WHERE s.token_hash=? AND s.expires_at>?",
    )
    .get(tokenHash, now) as (User & { expires_at: number }) | undefined;
  if (!session) return null;
  if (session.expires_at <= now + SESSION_SECONDS * 1000 - RENEW_AFTER_MS) {
    const refreshed = db()
      .prepare(
        "UPDATE sessions SET expires_at=? WHERE token_hash=? AND expires_at>?",
      )
      .run(now + SESSION_SECONDS * 1000, tokenHash, now);
    if (!refreshed.changes) return null;
    await writeSessionCookie(raw);
  }
  return {
    id: session.id,
    name: session.name,
    email: session.email,
    username: session.username,
    avatarVersion: session.avatarVersion,
  };
}
export async function endSession() {
  const jar = await cookies();
  const raw = jar.get("forma_session")?.value;
  if (raw)
    db().prepare("DELETE FROM sessions WHERE token_hash=?").run(hash(raw));
  jar.delete("forma_session");
}
export function checkOrigin(req: Request) {
  if (process.env.NODE_ENV === "production" && !process.env.APP_URL)
    throw new Error("Set APP_URL before running production.");
  const expected = process.env.APP_URL
    ? new URL(process.env.APP_URL)
    : new URL("http://" + req.headers.get("host"));
  if (
    !process.env.APP_URL &&
    !["localhost", "127.0.0.1", "[::1]"].includes(expected.hostname)
  )
    throw new Error("Set APP_URL for network access.");
  if (req.headers.get("origin") !== expected.origin)
    throw new Error("Request origin is not allowed.");
}
export function rateLimit(key: string) {
  const now = Date.now();
  db().prepare("DELETE FROM rate_limits WHERE reset_at<?").run(now);
  const result = db()
    .prepare(
      "INSERT INTO rate_limits VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=attempts+1 RETURNING attempts",
    )
    .get(hash(key), now + 15 * 60 * 1000) as { attempts: number };
  if (result.attempts > 15)
    throw new Error("Too many attempts. Try again in 15 minutes.");
}
export async function jsonBody(req: Request) {
  const reader = req.body?.getReader();
  if (!reader) throw new Error("Request body is missing.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 5 * 1024 * 1024) {
      await reader.cancel();
      throw new Error("Request is too large (5 MB maximum).");
    }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
