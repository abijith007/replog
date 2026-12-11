import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { initialState } from "./exercises";
import type { AppState } from "./model";
let singleton: Database.Database;
export function db() {
  if (singleton) return singleton;
  const path = resolve(process.env.DATABASE_PATH ?? "data/forma.db");
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  singleton = new Database(path);
  singleton.pragma("journal_mode = WAL");
  singleton.pragma("foreign_keys = ON");
  singleton.pragma("busy_timeout = 5000");
  singleton.exec(`CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE,password TEXT NOT NULL,created_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS oidc_accounts (issuer TEXT NOT NULL,subject TEXT NOT NULL,user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,PRIMARY KEY(issuer,subject));
 CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,expires_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS app_state (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,version INTEGER NOT NULL DEFAULT 0,data TEXT NOT NULL,updated_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS rate_limits (key TEXT PRIMARY KEY,attempts INTEGER NOT NULL,reset_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS avatars (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,image BLOB NOT NULL,version TEXT NOT NULL);
 `);
  singleton
    .transaction(() => {
      // Earlier OIDC accounts have a random, unusable password until the owner sets one.
      const identityColumns = singleton.pragma("table_info(oidc_accounts)") as { name: string }[];
      if (!identityColumns.some(column => column.name === "password_set")) {
        singleton.exec("ALTER TABLE oidc_accounts ADD COLUMN password_set INTEGER NOT NULL DEFAULT 0");
      }
      const columns = singleton.prepare("PRAGMA table_info(users)").all() as {
        name: string;
      }[];
      if (!columns.some((column) => column.name === "username"))
        singleton.exec(
          "ALTER TABLE users ADD COLUMN username TEXT COLLATE NOCASE",
        );
      singleton.exec(
        "CREATE UNIQUE INDEX IF NOT EXISTS users_username ON users(username COLLATE NOCASE) WHERE username IS NOT NULL; PRAGMA user_version = 2;",
      );
    })
    .immediate();
  return singleton;
}
export function loadState(userId: string): {
  state: AppState;
  version: number;
} {
  const row = db()
    .prepare("SELECT data, version FROM app_state WHERE user_id=?")
    .get(userId) as { data: string; version: number } | undefined;
  if (!row) throw new Error("Training profile is missing.");
  return { state: JSON.parse(row.data), version: row.version };
}
export function createUser(
  id: string,
  name: string,
  email: string,
  password: string,
  username: string | null = null,
) {
  db()
    .transaction(() => {
      if (
        process.env.ALLOW_SIGNUP !== "true" &&
        (db().prepare("SELECT COUNT(*) as n FROM users").get() as { n: number })
          .n > 0
      )
        throw new Error(
          "Registration is closed. Ask the server owner to enable ALLOW_SIGNUP.",
        );
      db()
        .prepare(
          "INSERT INTO users (id,name,email,password,created_at,username) VALUES (?,?,?,?,?,?)",
        )
        .run(id, name, email, password, new Date().toISOString(), username);
      db()
        .prepare("INSERT INTO app_state VALUES (?,0,?,?)")
        .run(id, JSON.stringify(initialState()), new Date().toISOString());
    })
    .immediate();
}
export function saveState(userId: string, state: AppState, version: number) {
  return (
    db()
      .prepare(
        "UPDATE app_state SET data=?,version=version+1,updated_at=? WHERE user_id=? AND version=?",
      )
      .run(JSON.stringify(state), new Date().toISOString(), userId, version)
      .changes > 0
  );
}
