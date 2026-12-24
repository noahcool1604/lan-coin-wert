// Die Moderation (früher Admin-Bereich) im Vollbild-Layout: Menü links (nach Aufgaben gruppiert), Inhalt rechts.
import { h, clear } from "./ui.js";
import { api } from "./api.js";
import { renderZentrale } from "./zentrale.js";
import { renderAdmin } from "./admin.js";
import { renderAdminShops, renderAdminDevices } from "./shops.js";
import { renderAdminAudit } from "./auditlog.js";
import { renderAdminPleite } from "./pleite.js";
import { renderAdminBilder } from "./adminbilder.js";
import { renderMeldungen, renderTeam } from "./moderation.js";
import { renderAdminTutorials } from "./tutorials.js";
import { renderAdminEvents } from "./events.js";
import { renderAdminPlots } from "./grundstuecke.js";
import { renderAdminWages } from "./loehne.js";

const GROUPS = [
  ["", [["start", "Start", "Überblick und Abkürzungen."]]],
  ["Leute", [
    ["spieler", "Spieler", "Konten, Guthaben, Rechte und Spieler suchen."],
    ["bann", "Bann", "Spieler sperren oder wieder freigeben."],
    ["inventare", "Inventare", "In die Taschen der Spieler schauen."],
  ]],
  ["Welt", [
    ["orte", "Orte", "Orte für die Karte und Schnellreise eintragen."],
    ["grundstuecke", "Grundstücke", "Regeln festlegen, Grundstücke ansehen und löschen."],
    ["aktionen", "Aktionen", "Befehle im Spiel auslösen, zum Beispiel Nachrichten oder Items."],
    ["scoreboards", "Scoreboards", "Punktetafeln des Servers ansehen."],
  ]],
  ["Wirtschaft", [
    ["loehne", "Löhne & Arbeitslose", "Wer bekommt pro Minecraft-Tag wie viele LAN-Coins?"],
    ["laeden", "Läden & Gericht", "Läden anlegen und bearbeiten, Gerichtstermine abarbeiten."],
    ["preise", "Preise & Einträge", "Item-Preise und Katalog pflegen."],
    ["geraete", "Geräte", "Kartenlesegeräte, Gebühren und Einzahl-Blöcke."],
    ["bilder", "Bildanträge", "Bilder von Spielern prüfen und freigeben."],
    ["pleite", "Tag Pleite", "Das Tag Pleite einem Spieler geben oder wieder entfernen."],
  ]],
  ["Kontrolle", [
    ["meldungen", "Preisfehler", "Von Spielern gemeldete falsche Preise."],
    ["events", "Events", "Termine anlegen, nächstes Event auf der Startseite, roter Banner."],
    ["tutorials", "Video-Tutorials", "Videos für die Tutorial-Seite hinzufügen."],
    ["protokoll", "Protokoll", "Wer hat wann was geändert? Mit Suche."],
    ["team", "Team & Rechte", "Moderatoren hinzufügen und ihre Rechte verwalten."],
  ]],
];
// Welche Rechte ein Bereich braucht (das Backend prüft es zusätzlich).
const NEED = { spieler: "spieler", bann: "bannen", inventare: "spieler", orte: "welt", aktionen: "aktionen", scoreboards: "aktionen", laeden: "laeden", preise: "preise", geraete: "laeden", bilder: "bilder", pleite: "laeden", protokoll: "protokoll", meldungen: "meldungen", tutorials: "tutorials", events: "events", grundstuecke: "welt", loehne: "loehne", team: "owner" };
let SECTIONS = GROUPS.flatMap(([, l]) => l);
let groups = GROUPS;

export async function renderAdminHub(root) {
  clear(root);
  let me = null;
  try { me = (await api.me()).user; } catch { /* unten Fehlermeldung */ }
  if (!me || !me.admin) { root.append(h("section", { class: "panel" }, h("h1", { text: "Moderation" }), h("p", { text: "Dafür fehlt dir die Berechtigung." }))); return; }
  const allowed = (k) => k === "start" || me.owner || (NEED[k] && NEED[k] !== "owner" && (me.perms || []).includes(NEED[k]));
  groups = GROUPS.map(([g, l]) => [g, l.filter(([k]) => allowed(k))]).filter(([, l]) => l.length);
  SECTIONS = groups.flatMap(([, l]) => l);
  const fromHash = location.hash.replace(/^#\/admin\/?/, "");
  let sec = SECTIONS.some(([k]) => k === fromHash) ? fromHash : "start";
  let stop = null;
  let token = 0;
  const nav = h("nav", { class: "sidenav", "aria-label": "Moderations-Bereiche" });
  const body = h("div", { class: "adminbody" });
  const fs = h("button", { class: "btn btn-small", type: "button", text: "Vollbild", onclick: () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); } });
  document.addEventListener("fullscreenchange", () => { fs.textContent = document.fullscreenElement ? "Vollbild beenden" : "Vollbild"; });

  const go = (k) => { sec = k; history.replaceState(null, "", "#/admin/" + k); show(); };

  async function start(holder) {
    const cards = h("div", { class: "admin-cards" });
    for (const [, list] of groups) for (const [k, t, d] of list) {
      if (k === "start") continue;
      cards.append(h("button", { class: "admin-card", type: "button", onclick: () => go(k) }, h("strong", { text: t }), h("span", { class: "hint", text: d })));
    }
    const facts = h("p", { class: "hint", text: "" });
    holder.append(h("section", { class: "panel" }, h("h1", { text: "Moderation" }), h("p", { class: "lead", text: "Wähle links einen Bereich oder springe direkt hierher." }), facts), cards);
    try {
      const d = await api.call("GET", "/api/admin/shops");
      const shops = Array.isArray(d.shops) ? d.shops.length : null;
      const court = Array.isArray(d.court) ? d.court.filter((c) => c.status === "open").length : null;
      facts.textContent = [shops !== null ? `${shops} Läden` : "", court !== null ? `${court} offene Gerichtstermine` : ""].filter(Boolean).join(" · ");
    } catch { /* Kennzahlen sind optional */ }
  }

  async function show() {
    const my = ++token;
    if (stop) { stop(); stop = null; }
    clear(nav);
    for (const [g, list] of groups) {
      if (g) nav.append(h("p", { class: "sidehead", text: g }));
      for (const [k, t] of list) nav.append(h("button", { class: "chip side", type: "button", "aria-pressed": String(sec === k), "aria-current": sec === k ? "page" : undefined, text: t, onclick: () => go(k) }));
    }
    nav.append(fs);
    clear(body);
    const holder = h("div");
    body.append(holder);
    const c = sec === "start" ? await start(holder)
      : ["laeden", "geraete", "protokoll", "pleite", "bilder"].includes(sec) ? await ({ laeden: renderAdminShops, geraete: renderAdminDevices, protokoll: renderAdminAudit, pleite: renderAdminPleite, bilder: renderAdminBilder }[sec])(holder).catch((e) => { holder.append(h("p", { class: "error-text", role: "alert", text: e.message })); })
      : sec === "meldungen" ? await renderMeldungen(holder)
      : sec === "tutorials" ? await renderAdminTutorials(holder)
      : sec === "events" ? await renderAdminEvents(holder)
      : sec === "grundstuecke" ? await renderAdminPlots(holder)
      : sec === "loehne" ? await renderAdminWages(holder)
      : sec === "team" ? await renderTeam(holder)
      : sec === "preise" ? await renderAdmin(holder, { embedded: true })
      : await renderZentrale(holder, { embedded: true, sidebar: true, tab: sec });
    if (my !== token) { if (typeof c === "function") c(); return; }
    stop = typeof c === "function" ? c : null;
  }

  root.append(h("div", { class: "adminlayout" }, nav, body));
  await show();
  return () => { token++; if (stop) stop(); };
}
