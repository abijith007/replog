import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
const testHost = process.env.E2E_HOST ?? "127.0.0.1";
const baseURL = `http://${testHost}:3109`;
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  expect: { timeout: 10000 },
  reporter: "list",
  use: {
    baseURL,
    viewport: { width: 390, height: 844 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "node scripts/e2e-server.mjs",
    url: baseURL + "/api/health",
    reuseExistingServer: false,
    timeout: 120000,
    env: {
      NEXT_DIST_DIR: ".next-e2e-prod",
      PORT: "3109",
      FORMA_HOST: testHost,
      DATABASE_PATH: join(tmpdir(), `forma-e2e-${randomUUID()}.db`),
      ALLOW_SIGNUP: "true",
      APP_URL: baseURL,
    },
  },
});
