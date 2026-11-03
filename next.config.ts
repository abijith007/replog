import type { NextConfig } from "next";
import { randomUUID } from "node:crypto";
// Next evaluates this config more than once during a build; child workers inherit the same release.
const release = (process.env.REPLOG_BUILD_ID ??= randomUUID());
const config: NextConfig = {
  generateBuildId: async () => release,
  env: { NEXT_PUBLIC_REPLOG_RELEASE: release },
  output: "standalone",
  distDir: process.env.NEXT_DIST_DIR || ".next",
  serverExternalPackages: ["better-sqlite3"],
  poweredByHeader: false,
  devIndicators: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};
export default config;
