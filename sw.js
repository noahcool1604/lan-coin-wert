// Zwei Dinge: (1) kleine Minecraft-Texturen merken, (2) die Seite selbst, damit sie sich als App starten lässt.
// Texturen mit gleichem Namen aktualisiert? Dann TEX hochzählen.
const TEX = "lc-tex-v1";
const SHELL = "lc-shell-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== TEX && k !== SHELL) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (/\/assets\/(tex|icons)\//.test(u.pathname)) {
    e.respondWith((async () => {
      const c = await caches.open(TEX);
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
    return;
  }
  // Seite und Skripte: immer zuerst das Netz (damit Updates sofort ankommen), ohne Netz der gemerkte Stand.
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(async () => (await caches.match(e.request)) || (e.request.mode === "navigate" ? caches.match("./") : Response.error())));
});
