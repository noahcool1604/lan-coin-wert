// Eine Admin-Seite: "Spieler & Server" (frühere Admin-Zentrale) und "Preise & Einträge" (frühere Verwaltung).
import { h, clear } from "./ui.js";
import { renderZentrale } from "./zentrale.js";
import { renderAdmin } from "./admin.js";

const SECTIONS = [
  ["server", "Spieler & Server", "#/admin"],
  ["preise", "Preise & Einträge", "#/admin/preise"],
];

export async function renderAdminHub(root) {
  clear(root);
  let sec = location.hash.startsWith("#/admin/preise") ? "preise" : "server";
  let stop = null;
  let token = 0;
  const bar = h("div", { class: "chips subtabs", role: "group", "aria-label": "Admin-Bereiche" });
  const body = h("div");

  async function show() {
    const my = ++token;
    if (stop) { stop(); stop = null; }
    clear(bar);
    for (const [k, t, hash] of SECTIONS) {
      bar.append(h("button", { class: "chip", type: "button", "aria-pressed": String(sec === k), text: t, onclick: () => { sec = k; history.replaceState(null, "", hash); show(); } }));
    }
    clear(body);
    const holder = h("div");
    body.append(holder);
    const c = sec === "server" ? await renderZentrale(holder, { embedded: true }) : await renderAdmin(holder, { embedded: true });
    if (my !== token) { if (typeof c === "function") c(); return; }
    stop = typeof c === "function" ? c : null;
  }

  root.append(h("section", { class: "panel" }, h("h1", { text: "Admin" }), h("p", { class: "lead", text: "Spieler und Server verwalten, Preise und Einträge bearbeiten – alles an einem Ort." }), bar), body);
  await show();
  return () => { token++; if (stop) stop(); };
}
