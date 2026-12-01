const CACHE_NAME = "advent-more-v1";

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  // Network-first passthrough so updates to data.js always appear immediately
  event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
});
