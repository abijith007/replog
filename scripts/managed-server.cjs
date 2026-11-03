const { readFileSync } = require("node:fs");
const { execFileSync } = require("node:child_process");
const { resolve } = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const root = resolve(__dirname, "..");
const service = process.argv[2];
function lanAddress() {
  for (const device of ["en0", "en1"]) {
    try {
      const address = execFileSync(
        "/usr/sbin/ipconfig",
        ["getifaddr", device],
        { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
      ).trim();
      if (
        /^(?:\d{1,3}\.){3}\d{1,3}$/.test(address) &&
        !address.startsWith("169.254.")
      )
        return address;
    } catch {}
  }
  return null;
}
async function main() {
  if (!["local", "lan", "tailscale"].includes(service))
    throw new Error("Unknown RepLog service");
  console.log(`Starting RepLog ${service}`);
  const config = JSON.parse(
    readFileSync(resolve(root, "data/server-config.json"), "utf8"),
  );
  let host = "127.0.0.1";
  if (service === "lan") {
    let address;
    while (!(address = lanAddress())) await delay(10000);
    host = address;
  }
  const port = service === "tailscale" ? 3006 : 3005;
  Object.assign(process.env, {
    APP_URL:
      service === "tailscale"
        ? config.tailscaleOrigin
        : `http://${host}:${port}`,
    PORT: String(port),
    HOSTNAME: host,
    DATABASE_PATH: config.databasePath,
    ALLOW_SIGNUP: "false",
    NEXT_DIST_DIR: config.dist,
    NODE_ENV: "production",
  });
  process.chdir(root);
  require(resolve(root, config.dist, "standalone/server.js"));
  console.log(`RepLog ${service} started on ${host}:${port}`);
  let failures = 0;
  setInterval(async () => {
    if (service === "lan") {
      const address = lanAddress();
      if (address && address !== host) {
        console.log("LAN address changed; restarting RepLog.");
        process.exit(1);
      }
    }
    try {
      const response = await fetch(`http://${host}:${port}/api/health`, {
        signal: AbortSignal.timeout(5000),
      });
      await response.arrayBuffer();
      if (!response.ok) throw new Error(`Health status ${response.status}`);
      failures = 0;
    } catch {
      if (++failures >= 3) {
        console.error("RepLog health checks failed; restarting.");
        process.exit(1);
      }
    }
  }, 30000).unref();
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
