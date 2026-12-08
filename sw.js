/* Quiz Platform web service worker. OWNER: SuiteIntellect.
 * scripts/postbuild.mjs stamps 65dc939acd with a content hash and writes
 * precache.json ({build, files}: the app shell; the seven packs are bundled into it).
 * App shell and navigations: network first, cache fallback (a new deploy shows at once).
 * Hashed assets, icons, fonts: cache first. Old qpweb-* caches are dropped on activate.
 * History, My Pack and templates live in localStorage, never in these caches. */
const VERSION = "65dc939acd";
const SHELL = `qpweb-shell-${VERSION}`;

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    let files = ["./", "./manifest.webmanifest"];
    try {
      const r = await fetch("./precache.json", { cache: "no-store" });
      if (r.ok) { const j = await r.json(); if (Array.isArray(j.files)) files = j.files.map((f) => (f.startsWith("./") ? f : "./" + f)); }
    } catch { /* dev server: no precache.json */ }
    await Promise.all(files.map((u) => cache.add(new Request(u, { cache: "reload" })).catch(() => undefined)));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith("qpweb-") && k !== SHELL).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function networkFirst(req, fallbackUrl) {
  const cache = await caches.open(SHELL);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    return (await cache.match(req, { ignoreSearch: true, ignoreVary: true }))
      || (fallbackUrl && (await cache.match(fallbackUrl)))
      || Response.error();
  }
}

async function cacheFirst(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req, { ignoreSearch: true, ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // relays, STUN/TURN go straight to the network
  if (req.mode === "navigate") { event.respondWith(networkFirst(req, "./")); return; }
  if (/(\.webmanifest|\/precache\.json)$/.test(url.pathname)) { event.respondWith(networkFirst(req)); return; }
  if (/\/(assets|icons|fonts|packs)\//.test(url.pathname)) { event.respondWith(cacheFirst(req, SHELL)); return; }
});
