import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { afterEach, describe, expect, it, vi } from "vitest";
const origin = "https://replog.test";
const script = readFileSync("public/sw.js", "utf8");
function worker() {
  let storageDisabled = false;
  let writeFailure = false;
  let disconnected = false;
  const entries = new Map<string, Response>();
  const key = (value: string | { url: string }) =>
    new URL(typeof value === "string" ? value : value.url, origin).href;
  const cache = {
    match: async (value: string | { url: string }) =>
      entries.get(key(value))?.clone(),
    put: async (value: string | { url: string }, response: Response) => {
      if (writeFailure) throw new Error("Quota exceeded");
      entries.set(key(value), response.clone());
    },
  };
  const handlers = new Map<string, (event: any) => void>();
  const notifications: { type: string; release: string; assets: string[] }[] =
    [];
  let revision = 1;
  let missing = "";
  let hanging = false;
  const requests: string[] = [];
  const html = () =>
    `<html><head><meta name="replog-release" content="${revision}"><link rel="stylesheet" href="/_next/static/app.css"><script src="/_next/static/app-${revision}.js"></script></head><body>RepLog ${revision}</body></html>`;
  const fetch = vi.fn(async (value: string | { url: string }) => {
    const url = key(value);
    requests.push(url);
    if (disconnected) throw new Error("Offline");
    if (hanging) return new Promise<Response>(() => {});
    if (url.includes(missing) && missing)
      return new Response("Missing", { status: 404 });
    const path = new URL(url).pathname;
    return new Response(
      path === "/"
        ? html()
        : path.endsWith(".css")
          ? '@font-face {src:url("./media/font.woff2")}'
          : "App file",
      { status: 200 },
    );
  });
  runInNewContext(script, {
    self: {
      location: { origin },
      addEventListener: (name: string, handler: (event: any) => void) =>
        handlers.set(name, handler),
      skipWaiting: async () => {},
      clients: {
        claim: async () => {},
        matchAll: async () => [
          { postMessage: (message: any) => notifications.push(message) },
        ],
      },
    },
    caches: {
      open: async () => {
        if (storageDisabled) throw new Error("Storage disabled");
        return cache;
      },
      keys: async () => ["replog-shell-v3"],
      delete: async () => true,
    },
    URL,
    Response,
    AbortController,
    fetch,
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
    clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
  });
  const message = (type: string, urls: string[] = []) =>
    new Promise<{ ok: boolean }>((resolve) => {
      handlers.get("message")!({
        data: { type, urls },
        ports: [{ postMessage: resolve }],
        waitUntil: () => {},
      });
    });
  const request = (path: string, method = "GET", mode = "navigate") => {
    let response: Promise<Response> | undefined;
    const background: Promise<unknown>[] = [];
    handlers.get("fetch")!({
      request: { url: origin + path, method, mode },
      waitUntil: (p: Promise<unknown>) => background.push(p),
      respondWith: (p: Promise<Response>) => {
        response = p;
      },
    });
    return { response, background };
  };
  return {
    entries,
    requests,
    notifications,
    fetch,
    message,
    request,
    revision: (n: number) => {
      revision = n;
    },
    missing: (value: string) => {
      missing = value;
    },
    hang: () => {
      hanging = true;
    },
    failStorage: () => {
      storageDisabled = true;
    },
    failWrites: () => {
      writeFailure = true;
    },
    disconnect: () => {
      disconnected = true;
    },
  };
}
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});
describe("prepared offline shell", () => {
  it("keeps online assets available when cache writes fail", async () => {
    const w = worker();
    w.failWrites();
    expect(
      await (
        await w.request("/_next/static/app.js", "GET", "cors").response!
      ).text(),
    ).toBe("App file");
  });
  it("still loads online when CacheStorage itself is unavailable", async () => {
    const w = worker();
    w.failStorage();
    expect(
      await (
        await w.request("/_next/static/app.js", "GET", "cors").response!
      ).text(),
    ).toBe("App file");
  });
  it("serves a cached asset across changing development timestamps", async () => {
    const w = worker();
    w.entries.set(origin + "/_next/static/app.js", new Response("Cached app"));
    w.disconnect();
    expect(
      await (
        await w.request("/_next/static/app.js?v=123", "GET", "cors").response!
      ).text(),
    ).toBe("Cached app");
  });
  it("saves the page only after its scripts, styles, fonts and icons are present", async () => {
    const w = worker();
    expect(await w.message("OFFLINE_STATUS")).toEqual({ ok: false });
    expect(await w.message("PREPARE_OFFLINE")).toEqual({ ok: true });
    expect(w.requests).toContain(origin + "/_next/static/media/font.woff2");
    expect(await w.message("OFFLINE_STATUS")).toEqual({ ok: true });
  });
  it("keeps the previous complete page when an updated script cannot be downloaded", async () => {
    const w = worker();
    await w.message("PREPARE_OFFLINE");
    w.revision(2);
    w.missing("app-2.js");
    expect(await w.message("PREPARE_OFFLINE")).toEqual({ ok: false });
    expect(
      await w.entries
        .get(origin + "/")!
        .clone()
        .text(),
    ).toContain("RepLog 1");
    expect(await w.message("OFFLINE_STATUS")).toEqual({ ok: true });
    expect(w.notifications).toHaveLength(1);
  });
  it("prepares a new release even if an older open tab references a removed chunk", async () => {
    const w = worker();
    await w.message("PREPARE_OFFLINE");
    w.revision(2);
    w.missing("removed-old-chunk.js");
    expect(
      await w.message("PREPARE_OFFLINE", [
        origin + "/_next/static/removed-old-chunk.js",
      ]),
    ).toEqual({ ok: true });
    expect(
      await w.entries
        .get(origin + "/")!
        .clone()
        .text(),
    ).toContain("RepLog 2");
    expect(w.notifications.at(-1)?.assets).toContain(
      origin + "/_next/static/app-2.js",
    );
    expect(await w.message("OFFLINE_STATUS")).toEqual({ ok: true });
  });
  it("announces a fully prepared release without reloading any client", async () => {
    const w = worker();
    expect(await w.message("CHECK_APP_UPDATE")).toEqual({ ok: true });
    expect(w.notifications).toEqual([
      {
        type: "REPLOG_UPDATE_READY",
        release: "1",
        assets: [
          origin + "/_next/static/app.css",
          origin + "/_next/static/app-1.js",
        ],
      },
    ]);
  });
  it("does not claim readiness when a cached font is missing", async () => {
    const w = worker();
    await w.message("PREPARE_OFFLINE");
    w.entries.delete(origin + "/_next/static/media/font.woff2");
    expect(await w.message("OFFLINE_STATUS")).toEqual({ ok: false });
  });
  it("opens the prepared page without waiting for a hanging VPN or DNS connection", async () => {
    vi.useFakeTimers();
    const w = worker();
    await w.message("PREPARE_OFFLINE");
    w.hang();
    const navigation = w.request("/");
    const response = await navigation.response!;
    expect(await response.text()).toContain("RepLog 1");
    // No clock advance is needed to open; only the background refresh times out.
    await vi.advanceTimersByTimeAsync(8001);
    await Promise.all(navigation.background);
  });
  it("never intercepts authentication, training APIs or writes", () => {
    const w = worker();
    for (const path of [
      "/api/state",
      "/api/auth/session",
      "/api/avatar",
      "/?_rsc=private",
    ])
      expect(w.request(path).response).toBeUndefined();
    expect(w.request("/", "POST").response).toBeUndefined();
    expect(w.request("/", "GET", "cors").response).toBeUndefined();
    expect(w.entries.size).toBe(0);
  });
});
