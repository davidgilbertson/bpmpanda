const CACHE = "bpmpanda-static-v1";
const ASSET_EXTENSIONS = [
  ".js",
  ".css",
  ".svg",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".avif",
  ".ico",
  ".json",
  ".wasm",
  ".wav",
  ".mp3",
];

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

function shouldHandle(event) {
  const req = event.request;
  if (req.method !== "GET") return false;
  const url = new URL(req.url);
  // Don’t cache navigations (HTML) or the service worker itself
  if (event.request.mode === "navigate") return false;
  if (url.pathname === "/sw.js") return false;
  // Same-origin static assets only
  if (url.origin !== self.location.origin) return false;
  // Only cache known asset extensions
  return (
    ASSET_EXTENSIONS.some((ext) => url.pathname.endsWith(ext)) ||
    url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/sounds/")
  );
}

self.addEventListener("fetch", (event) => {
  if (!shouldHandle(event)) return; // fall through to network
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(event.request);
      if (cached) return cached;
      try {
        const res = await fetch(event.request);
        // Cache successful, same-origin basic responses
        if (res && res.status === 200 && res.type === "basic") {
          cache.put(event.request, res.clone());
        }
        return res;
      } catch {
        // Offline and not cached
        return cached || Response.error();
      }
    })(),
  );
});
