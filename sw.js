/* Keeps the app working with no internet: every file is cached on first open. */
const CACHE = "cube-invoices-1.1";
const FILES = ["./", "index.html", "app.css", "doc.css", "app.js", "doc.js", "manifest.webmanifest",
  "img/brand-ar.png", "img/brand-en.png", "img/icon-180.png", "img/icon-192.png", "img/icon-512.png",
  "fonts/IBMPlexSansArabic-Regular.woff", "fonts/IBMPlexSansArabic-SemiBold.woff", "fonts/IBMPlexSansArabic-Bold.woff"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
