import { afterAll, expect, it } from "vitest";
import Database from "better-sqlite3";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { usernameSchema } from "../src/lib/username";

const dir = mkdtempSync(join(tmpdir(), "replog-username-"));
process.env.DATABASE_PATH = join(dir, "legacy.db");
const legacy = new Database(process.env.DATABASE_PATH);
legacy.exec(`CREATE TABLE users (id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE,password TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE sessions (token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires_at INTEGER NOT NULL);
CREATE TABLE app_state (user_id TEXT PRIMARY KEY REFERENCES users(id),version INTEGER NOT NULL,data TEXT NOT NULL,updated_at TEXT NOT NULL);
INSERT INTO users VALUES ('owner','Owner','owner@example.test','existing-hash','2026-10-01');
INSERT INTO sessions VALUES ('existing-token','owner',9999999999999);
INSERT INTO app_state VALUES ('owner',7,'{"untouched":"training"}','2026-10-01');`);
legacy.close();
const { db, createUser } = await import("../src/lib/db");
afterAll(() => {
  db().close();
  rmSync(dir, { recursive: true, force: true });
});

it("adds unique case-insensitive usernames while preserving legacy accounts, sessions and training", () => {
  const store = db();
  expect(store.prepare("SELECT * FROM users").get()).toMatchObject({
    id: "owner",
    password: "existing-hash",
    username: null,
  });
  expect(store.prepare("SELECT * FROM sessions").get()).toMatchObject({
    token_hash: "existing-token",
    expires_at: 9999999999999,
  });
  expect(store.prepare("SELECT * FROM app_state").get()).toMatchObject({
    version: 7,
    data: '{"untouched":"training"}',
  });
  store.prepare("UPDATE users SET username='abijith' WHERE id='owner'").run();
  process.env.ALLOW_SIGNUP = "true";
  expect(() =>
    createUser("duplicate", "Other", "other@example.test", "unused", "ABIJITH"),
  ).toThrow(/UNIQUE/);
  expect(store.prepare("SELECT COUNT(*) AS n FROM users").get()).toEqual({
    n: 1,
  });
  createUser("new", "New", "new@example.test", "unused");
  expect(
    store.prepare("SELECT username FROM users WHERE id='new'").get(),
  ).toEqual({ username: null });
  expect(store.pragma("integrity_check", { simple: true })).toBe("ok");
});

it("normalizes usernames and prevents ambiguous email-like or invalid names", () => {
  expect(usernameSchema.parse(" Abijith_1 ")).toBe("abijith_1");
  for (const value of [
    "ab",
    "a".repeat(31),
    "a@b.test",
    "has space",
    "a.b",
    "💪💪💪",
  ])
    expect(usernameSchema.safeParse(value).success).toBe(false);
});
