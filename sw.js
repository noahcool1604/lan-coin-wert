// Merkt sich die kleinen Minecraft-Texturen im Browser. Beim nächsten Besuch kommen sie sofort.
// Neue Texturen mit gleichem Namen? Dann CACHE hochzählen.
const CACHE = "lc-tex-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || !/\/assets\/(tex|icons)\//.test(u.pathname)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(e.request);
    if (/atlas\./.test(u.pathname)) {
      const upd = fetch(e.request).then((res) => { if (res.ok) c.put(e.request, res.clone()); return res; });
      if (hit) { upd.catch(() => {}); return hit; }
      return upd;
    }
    if (hit) return hit;
    const res = await fetch(e.request);
    if (res.ok) c.put(e.request, res.clone());
    return res;
  })());
});
