// Minimal service worker: makes the site installable and keeps the shell and icons
// cached. Pages are always fetched fresh from the network first.
const CACHE = "mp-v2";
const ASSETS = ["/offline.html", "/favicon.ico", "/icon-192.png", "/icon-512.png"];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.delete("mp-v1").then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin || req.url.includes("/api/")) return;
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).catch(() => caches.match("/offline.html")));
  } else if (ASSETS.includes(new URL(req.url).pathname)) {
    e.respondWith(caches.match(req).then((r) => r || fetch(req)));
  }
});
