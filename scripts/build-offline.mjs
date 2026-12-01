import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const dist = new URL("../dist/", import.meta.url);
const files = (await readdir(dist, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile() && !["sw.js", ".nojekyll"].includes(entry.name))
  .map((entry) => path.relative(dist.pathname, path.join(entry.parentPath, entry.name))).sort();
const version = createHash("sha256");
for (const file of files) version.update(await readFile(new URL(file, dist)));

const source = `
const PREFIX = "sakura-wheel-" + self.registration.scope + "-";
const VERSION = PREFIX + ${JSON.stringify(version.digest("hex").slice(0, 12))};
const FILES = ${JSON.stringify(["./", ...files.map((file) => "./" + file)])};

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
`;
await writeFile(new URL("sw.js", dist), source.trimStart());
await writeFile(new URL(".nojekyll", dist), "");
