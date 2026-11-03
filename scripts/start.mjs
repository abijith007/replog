import { cpSync, existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const dist = process.env.NEXT_DIST_DIR ?? ".next";
const root = resolve(dist, "standalone");
if (!existsSync(resolve(root, "server.js")))
  throw new Error("Production build is missing. Run pnpm build first.");
mkdirSync(resolve(root, "public"), { recursive: true });
mkdirSync(resolve(root, dist, "static"), { recursive: true });
cpSync("public", resolve(root, "public"), { recursive: true });
cpSync(resolve(dist, "static"), resolve(root, dist, "static"), {
  recursive: true,
});
if (!process.env.APP_URL)
  throw new Error(
    "Set APP_URL to the exact browser origin before starting production.",
  );
process.env.DATABASE_PATH = resolve(
  process.env.DATABASE_PATH ?? "data/forma.db",
);
process.env.PORT ??= "3005";
process.env.HOSTNAME = process.env.FORMA_HOST ?? "0.0.0.0";
await import(pathToFileURL(resolve(root, "server.js")).href);
