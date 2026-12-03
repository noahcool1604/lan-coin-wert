// Eine Admin-Seite im Vollbild-Layout: Menü links, Inhalt rechts.
import { h, clear } from "./ui.js";
import { renderZentrale } from "./zentrale.js";
import { renderAdmin } from "./admin.js";
import { renderAdminShops, renderAdminDevices } from "./shops.js";
import { renderAdminAudit } from "./auditlog.js";

const SECTIONS = [
  ["spieler", "Spieler"],
  ["orte", "Orte"],
  ["inventare", "Inventare"],
  ["bann", "Bann"],
  ["aktionen", "Aktionen"],
  ["scoreboards", "Scoreboards"],
  ["laeden", "Läden & Gericht"],
  ["geraete", "Geräte"],
  ["protokoll", "Protokoll"],
  ["preise", "Preise & Einträge"],
];

export async function renderAdminHub(root) {
  clear(root);
  const fromHash = location.hash.replace(/^#\/admin\/?/, "");
  let sec = SECTIONS.some(([k]) => k === fromHash) ? fromHash : "spieler";
  let stop = null;
  let token = 0;
  const nav = h("nav", { class: "sidenav", "aria-label": "Admin-Bereiche" });
  const body = h("div", { class: "adminbody" });
  const fs = h("button", { class: "btn btn-small", type: "button", text: "Vollbild", onclick: () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); } });
  document.addEventListener("fullscreenchange", () => { fs.textContent = document.fullscreenElement ? "Vollbild beenden" : "Vollbild"; });

  async function show() {
    const my = ++token;
    if (stop) { stop(); stop = null; }
    clear(nav);
    for (const [k, t] of SECTIONS) nav.append(h("button", { class: "chip side", type: "button", "aria-pressed": String(sec === k), text: t, onclick: () => { sec = k; history.replaceState(null, "", "#/admin/" + k); show(); } }));
    nav.append(fs);
    clear(body);
    const holder = h("div");
    body.append(holder);
    const c = ["laeden", "geraete", "protokoll"].includes(sec) ? await ({ laeden: renderAdminShops, geraete: renderAdminDevices, protokoll: renderAdminAudit }[sec])(holder).catch((e) => { holder.append(h("p", { class: "error-text", role: "alert", text: e.message })); }) : sec === "preise" ? await renderAdmin(holder, { embedded: true }) : await renderZentrale(holder, { embedded: true, sidebar: true, tab: sec });
    if (my !== token) { if (typeof c === "function") c(); return; }
    stop = typeof c === "function" ? c : null;
  }

  root.append(h("div", { class: "adminlayout" }, nav, body));
  await show();
  return () => { token++; if (stop) stop(); };
}
