const PREFIX = "sakura-wheel-" + self.registration.scope + "-";
const VERSION = PREFIX + "ab2014631f5d";
const FILES = ["./","./assets/dm-sans-latin-wght-normal-Xz1IZZA0.woff2","./assets/fraunces-latin-wght-normal-ukD16Tqj.woff2","./assets/index-D1ib41f6.js","./assets/index-Dj7l-kNE.css","./assets/renderer-Bg0jqeym.js","./index.html","./sakura.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((names) => Promise.all(
    names.filter((name) => name.startsWith(PREFIX) && name !== VERSION).map((name) => caches.delete(name))
  )).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.open(VERSION).then((cache) => cache.match("./index.html"))));
    return;
  }
  event.respondWith(caches.open(VERSION).then(async (cache) => (await cache.match(request)) || fetch(request)));
});
