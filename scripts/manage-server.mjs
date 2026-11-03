import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
  unlinkSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const services = ["local", "lan", "tailscale"];
const configPath = resolve(root, "data/server-config.json");
const stagePath = resolve(root, "artifacts/server-agents");
const agentsPath = resolve(homedir(), "Library/LaunchAgents");
const logsPath = resolve(root, "data/server-logs");
const domain = `gui/${process.getuid()}`;
const nodeExecutable = existsSync("/opt/homebrew/bin/node")
  ? "/opt/homebrew/bin/node"
  : process.execPath;
const label = (service) => `com.replog.${service}`;
const xml = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const command = process.argv[2] ?? "status";
function prepare(dist, tailscaleOrigin) {
  if (!dist || !/^\.next[-a-zA-Z0-9]*$/.test(dist))
    throw new Error("Supply a local .next build directory");
  const standalone = resolve(root, dist, "standalone");
  for (const path of [
    resolve(standalone, "server.js"),
    resolve(root, dist, "BUILD_ID"),
  ])
    if (!existsSync(path)) throw new Error(`Missing production build: ${path}`);
  const prior = existsSync(configPath)
    ? JSON.parse(readFileSync(configPath, "utf8"))
    : null;
  const origin = tailscaleOrigin ?? prior?.tailscaleOrigin;
  const parsed = new URL(origin);
  if (
    parsed.protocol !== "https:" ||
    !parsed.hostname.endsWith(".ts.net") ||
    parsed.port !== "8443" ||
    parsed.origin !== origin
  )
    throw new Error("Supply the existing Tailscale HTTPS origin on port 8443");
  mkdirSync(resolve(standalone, "public"), { recursive: true });
  mkdirSync(resolve(standalone, dist, "static"), { recursive: true });
  cpSync(resolve(root, "public"), resolve(standalone, "public"), {
    recursive: true,
  });
  cpSync(resolve(root, dist, "static"), resolve(standalone, dist, "static"), {
    recursive: true,
  });
  mkdirSync(dirname(configPath), { recursive: true });
  writeFileSync(
    configPath + ".tmp",
    JSON.stringify(
      {
        dist,
        databasePath: resolve(root, "data/forma.db"),
        tailscaleOrigin: origin,
      },
      null,
      2,
    ) + "\n",
    { mode: 0o600 },
  );
  renameSync(configPath + ".tmp", configPath);
  console.log(`Prepared ${dist}; existing workout database retained.`);
}
function stage() {
  if (!existsSync(configPath))
    throw new Error("Prepare a production release first");
  mkdirSync(stagePath, { recursive: true });
  mkdirSync(logsPath, { recursive: true });
  for (const service of services) {
    const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>${label(service)}</string>
<key>ProgramArguments</key><array><string>${xml(nodeExecutable)}</string><string>${xml(resolve(root, "scripts/managed-server.cjs"))}</string><string>${service}</string></array>
<key>WorkingDirectory</key><string>${xml(root)}</string>
<key>KeepAlive</key><true/>
<key>ThrottleInterval</key><integer>10</integer>
<key>EnvironmentVariables</key><dict><key>PATH</key><string>/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin</string></dict>
<key>StandardOutPath</key><string>${xml(resolve(logsPath, service + ".log"))}</string>
<key>StandardErrorPath</key><string>${xml(resolve(logsPath, service + ".error.log"))}</string>
</dict></plist>\n`;
    writeFileSync(resolve(stagePath, label(service) + ".plist"), plist);
  }
  console.log(`Reviewable launch agents: ${stagePath}`);
}
function loaded(service) {
  try {
    return execFileSync(
      "/bin/launchctl",
      ["print", `${domain}/${label(service)}`],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );
  } catch {
    return null;
  }
}
function unload(service) {
  if (loaded(service))
    execFileSync("/bin/launchctl", ["bootout", `${domain}/${label(service)}`], {
      stdio: "inherit",
    });
}
async function install() {
  stage();
  mkdirSync(agentsPath, { recursive: true });
  for (const service of services) {
    unload(service);
    // launchd may return from bootout before the old registration is released.
    await delay(500);
    const file = resolve(agentsPath, label(service) + ".plist");
    cpSync(resolve(stagePath, label(service) + ".plist"), file);
    let error;
    for (let attempt = 0; attempt < 12; attempt++) {
      try {
        execFileSync("/bin/launchctl", ["bootstrap", domain, file], {
          stdio: ["ignore", "pipe", "pipe"],
        });
        error = undefined;
        break;
      } catch (failure) {
        error = failure;
        await delay(500);
      }
    }
    if (error) throw error;
    console.log(`Installed ${label(service)}`);
  }
}
if (process.platform !== "darwin")
  throw new Error("This server manager is for macOS user launch agents");
if (command === "prepare" || command === "activate")
  prepare(process.argv[3], process.argv[4]);
if (command === "stage") stage();
if (command === "install" || command === "activate") await install();
if (command === "status")
  for (const service of services) {
    const status = loaded(service);
    console.log(
      `${label(service)}: ${status ? [status.match(/\n\s*state = (.*)/)?.[1], status.match(/\n\s*pid = (\d+)/)?.[1]].filter(Boolean).join(" · PID ") : "not loaded"}`,
    );
  }
if (command === "uninstall")
  for (const service of services) {
    unload(service);
    const file = resolve(agentsPath, label(service) + ".plist");
    if (existsSync(file)) unlinkSync(file);
  }
if (
  !["prepare", "stage", "install", "activate", "status", "uninstall"].includes(
    command,
  )
)
  throw new Error("Use prepare, stage, install, activate, status or uninstall");
