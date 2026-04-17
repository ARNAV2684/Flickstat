// Minimal service worker for PWA installability.
// FlickStat is data-heavy and always needs fresh stats,
// so we intentionally avoid aggressive caching.

const CACHE_NAME = "flickstat-v1";

// Cache only the app shell (icons, fonts) on install
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(["/icon.png", "/logo.png"])
    )
  );
  self.skipWaiting();
});

// Clean up old caches on activate
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

// Network-first strategy: always try the network, fall back to cache only
// for assets that were pre-cached (icons/logo). Never cache HTML/API/data.
//
// CRITICAL: respondWith() MUST resolve to a valid Response, never undefined.
// If we return undefined, the browser throws
// "Failed to convert value to 'Response'" and the whole request fails.
self.addEventListener("fetch", (event) => {
  // Only handle GET requests
  if (event.request.method !== "GET") return;

  // Skip non-same-origin requests
  if (!event.request.url.startsWith(self.location.origin)) return;

  event.respondWith(
    fetch(event.request).catch(async () => {
      const cached = await caches.match(event.request);
      if (cached) return cached;
      // Fallback when fetch fails AND nothing is cached — return a minimal
      // error Response rather than undefined. The browser will surface the
      // error naturally without breaking the service-worker contract.
      return new Response("", {
        status: 504,
        statusText: "Gateway Timeout",
      });
    })
  );
});
