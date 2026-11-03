/* Public app shell only. Authentication and training APIs are NEVER cached. */
const CACHE = "replog-shell-v3";
const CORE = [
  "/",
  "/manifest.webmanifest",
  "/app-mark.svg",
  "/icon-192.png?v=2",
  "/icon-512.png?v=2",
];
const allowed = (value) => {
  const url = new URL(value, self.location.origin);
  return (
    url.origin === self.location.origin &&
    !url.searchParams.has("_rsc") &&
    (url.pathname === "/" ||
      url.pathname.startsWith("/_next/static/") ||
      [
        "/manifest.webmanifest",
        "/app-mark.svg",
        "/icon.svg",
        "/favicon.ico",
        "/icon-192.png",
        "/icon-512.png",
        "/icon-180.png",
      ].includes(url.pathname))
  );
};
const assetKey = (value) => {
  const url = new URL(
    typeof value === "string" ? value : value.url,
    self.location.origin,
  );
  return url.pathname.startsWith("/_next/static/")
    ? url.origin + url.pathname
    : url.href;
};
function deadline(operation, timeout, onTimeout = () => {}) {
  let timer;
  return Promise.race([
    operation,
    new Promise((_, reject) => {
      timer = setTimeout(() => {
        onTimeout();
        reject(new Error("Offline preparation timed out"));
      }, timeout);
    }),
  ]).finally(() => clearTimeout(timer));
}
async function fetchPublic(value, timeout = 8000) {
  const controller = new AbortController();
  return deadline(
    fetch(value, { cache: "no-store", signal: controller.signal }),
    timeout,
    () => controller.abort(),
  );
}
const htmlAssets = (html) =>
  [...html.matchAll(/(?:href|src)="([^" ]+\.(?:js|css|woff2)(?:\?[^\"]*)?)"/g)]
    .map((match) => new URL(match[1], self.location.origin).href)
    .filter(allowed);
const cssAssets = (css, base) =>
  [...css.matchAll(/url\(\s*["']?([^\s"')]+)["']?\s*\)/g)]
    .map((match) => new URL(match[1], base).href)
    .filter(allowed);
self.addEventListener("install", (event) =>
  event.waitUntil(self.skipWaiting()),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith("replog-shell-") && name !== CACHE)
          await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);
async function offlineShellReady() {
  const cache = await caches.open(CACHE);
  const root = await cache.match("/");
  if (!root) return false;
  const assets = htmlAssets(await root.text());
  const required = new Set([...CORE, ...assets]);
  for (const url of assets.filter((url) =>
    new URL(url).pathname.endsWith(".css"),
  )) {
    const response = await cache.match(assetKey(url));
    if (!response) return false;
    cssAssets(await response.text(), url).forEach((asset) =>
      required.add(asset),
    );
  }
  return (
    await Promise.all([...required].map((url) => cache.match(assetKey(url))))
  ).every(Boolean);
}
let preparing;
function prepareShell(urls = []) {
  // One preparation at a time; never replace a working cached page with a partial update.
  if (preparing) return preparing;
  preparing = (async () => {
    const cache = await caches.open(CACHE);
    const root = await fetchPublic(new URL("/", self.location.origin).href);
    if (!root.ok) throw new Error("App page unavailable");
    const html = await deadline(root.clone().text(), 8000);
    const assets = [...new Set([...CORE, ...htmlAssets(html)])].filter(
      (value) =>
        typeof value === "string" &&
        allowed(value) &&
        new URL(value, self.location.origin).pathname !== "/",
    );
    async function saveAsset(value) {
      const url = new URL(value, self.location.origin).href;
      const key = assetKey(url);
      const immutable =
        new URL(url).pathname.startsWith("/_next/static/") &&
        !new URL(url).searchParams.has("v");
      let response = immutable ? await cache.match(key) : undefined;
      if (!response) {
        response = await fetchPublic(url);
        if (!response.ok) throw new Error("App file unavailable");
        await deadline(cache.put(key, response.clone()), 8000);
      }
      if (new URL(url).pathname.endsWith(".css"))
        await Promise.all(
          cssAssets(await deadline(response.text(), 8000), url).map(saveAsset),
        );
    }
    const results = await Promise.allSettled(assets.map(saveAsset));
    if (results.some((result) => result.status === "rejected"))
      throw new Error("Some app files could not be saved");
    // An older open tab may reference chunks removed by the new release.
    // Keep its extra assets when available, without blocking the new shell.
    await Promise.allSettled(
      urls
        .filter(
          (value) =>
            typeof value === "string" &&
            allowed(value) &&
            new URL(value, self.location.origin).pathname !== "/" &&
            !assets.includes(value),
        )
        .map(saveAsset),
    );
    // Commit the page only after all of its scripts, styles and fonts are durable.
    await cache.put("/", root);
    const ready = await offlineShellReady();
    if (ready) {
      try {
        const clients = await self.clients.matchAll({ type: "window" });
        for (const client of clients)
          client.postMessage({
            type: "REPLOG_UPDATE_READY",
            release:
              html.match(
                /<meta name="replog-release" content="([^"<>]+)"/,
              )?.[1] ?? null,
            assets: htmlAssets(html),
          });
      } catch {} // A closing tab must not invalidate the prepared shell.
    }
    return ready;
  })().finally(() => {
    preparing = undefined;
  });
  return preparing;
}
self.addEventListener("message", (event) => {
  if (event.data?.type === "OFFLINE_STATUS") {
    event.waitUntil(
      offlineShellReady()
        .then((ok) => event.ports[0]?.postMessage({ ok }))
        .catch(() => event.ports[0]?.postMessage({ ok: false })),
    );
  } else if (
    ["PREPARE_OFFLINE", "CHECK_APP_UPDATE"].includes(event.data?.type)
  ) {
    event.waitUntil(
      prepareShell(Array.isArray(event.data.urls) ? event.data.urls : [])
        .then((ok) => event.ports[0]?.postMessage({ ok }))
        .catch(() => event.ports[0]?.postMessage({ ok: false })),
    );
  }
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || !allowed(request.url)) return;
  const url = new URL(request.url);
  if (url.pathname === "/" && request.mode !== "navigate") return;
  const refresh = () => {
    event.waitUntil(prepareShell().catch(() => false));
  };
  // Call waitUntil during dispatch so background preparation survives respondWith.
  if (url.pathname === "/") refresh();
  event.respondWith(
    (async () => {
      let cache;
      try {
        cache = await caches.open(CACHE);
      } catch {
        return fetchPublic(request);
      }
      const key = url.pathname === "/" ? "/" : assetKey(request);
      const cached = await cache.match(key);
      // A prepared app opens without waiting for Tailscale routing or DNS.
      if (
        cached &&
        ((url.pathname === "/" && (await offlineShellReady())) ||
          (url.pathname.startsWith("/_next/static/") &&
            !url.searchParams.has("v")))
      )
        return cached;
      try {
        const response = await fetchPublic(request, cached ? 1500 : 8000);
        if (response.ok && url.pathname !== "/")
          await cache.put(key, response.clone()).catch(() => {});
        return response.ok ? response : (cached ?? response);
      } catch (error) {
        if (cached) return cached;
        throw error;
      }
    })(),
  );
});
