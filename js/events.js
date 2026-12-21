// Events: öffentliche Seite, nächstes Event auf der Startseite, roter Banner, Verwaltung in der Moderation (Recht "events").
import { h, clear, toast, openDialog } from "./ui.js";
import { api } from "./api.js";

let cache = null, cacheAt = 0;
async function load(force) {
  if (!force && cache && Date.now() - cacheAt < 60000) return cache;
  cache = (await api.call("GET", "/api/events")).events; cacheAt = Date.now();
  return cache;
}
const COLORS = [["rot", "Rot"], ["blau", "Blau"], ["gruen", "Grün"], ["gelb", "Gelb"], ["lila", "Lila"], ["orange", "Orange"]];
const LATE = 6 * 3600 * 1000; // Event gilt bis 6 h nach Beginn als "läuft"
const upcoming = (list) => list.filter((e) => new Date(e.startsAt).getTime() + LATE > Date.now());
const when = (iso) => new Date(iso).toLocaleString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) + " Uhr";
function until(iso) {
  const d = new Date(iso).getTime() - Date.now();
  if (d <= 0) return "läuft gerade";
  const days = Math.floor(d / 864e5), hrs = Math.floor((d % 864e5) / 36e5), min = Math.floor((d % 36e5) / 6e4);
  return "in " + (days ? `${days} Tag${days > 1 ? "en" : ""} ` : "") + (days < 3 ? `${hrs} Std. ` : "") + (!days ? `${min} Min.` : "");
}
const card = (e, big) => h("section", { class: "panel event-card" + (big ? " event-next ev-" + (e.color || "rot") : "") },
  big ? h("p", { class: "join-kicker", text: "Nächstes Event" }) : null,
  h(big ? "h2" : "h3", { text: e.title }),
  h("p", { class: "event-when" }, h("strong", { text: when(e.startsAt) }), h("span", { class: "chip", text: until(e.startsAt) })),
  e.place ? h("p", { class: "hint", text: "Ort: " + e.place }) : null,
  e.descr ? h("p", { text: e.descr }) : null,
  big ? h("a", { class: "btn btn-small", href: "#/events", text: "Alle Events" }) : null);

export async function nextEventCard() {
  try { const n = upcoming(await load())[0]; return n ? card(n, true) : null; } catch { return null; }
}

export async function mountEventBanner() {
  const bar = document.getElementById("event-banner");
  if (!bar) return;
  try {
    const n = upcoming(await load()).find((e) => e.banner);
    if (!n) { bar.hidden = true; return; }
    clear(bar).append(h("a", { href: "#/events" }, h("strong", { text: n.title }), h("span", { text: ` · ${when(n.startsAt)} · ${until(n.startsAt)}` })));
    bar.className = "event-banner ev-" + (n.color || "rot");
    bar.hidden = false;
  } catch { bar.hidden = true; }
}

export async function renderEvents(root) {
  clear(root);
  const list = h("div");
  root.append(h("section", { class: "panel" }, h("h1", { text: "Events" }), h("p", { class: "lead", text: "Was auf dem Server ansteht." })), list);
  try {
    const all = await load(true), up = upcoming(all), past = all.filter((e) => !up.includes(e)).reverse();
    if (!up.length) list.append(h("p", { class: "muted", text: "Gerade ist kein Event geplant." }));
    up.forEach((e, i) => list.append(card(e, i === 0)));
    if (past.length) list.append(h("h2", { class: "section-title", text: "Vergangene Events" }), ...past.slice(0, 10).map((e) => card(e, false)));
  } catch (e) { list.append(h("p", { class: "error-text", text: e.status === 404 ? "Events sind gleich da (der Server wird gerade aktualisiert)." : e.message })); }
}

const pad = (n) => String(n).padStart(2, "0");
const localInput = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
function editDialog(ev, done) {
  openDialog((close) => {
    const ti = h("input", { id: "ev-t", type: "text", maxlength: "100", value: ev ? ev.title : "" });
    const at = h("input", { id: "ev-a", type: "datetime-local", value: ev ? localInput(ev.startsAt) : "" });
    const pl = h("input", { id: "ev-p", type: "text", maxlength: "100", placeholder: "z. B. Spawn, Rathaus", value: ev ? ev.place : "" });
    const de = h("textarea", { id: "ev-d", maxlength: "800", rows: "4" }); de.value = ev ? ev.descr : "";
    const bn = h("input", { id: "ev-b", type: "checkbox" }); bn.checked = !!(ev && ev.banner);
    const co = h("select", { id: "ev-c" }, ...COLORS.map(([v, t]) => h("option", { value: v, text: t, selected: (ev ? ev.color : "rot") === v || undefined })));
    const err = h("p", { class: "error-text", role: "alert" });
    const go = h("button", { class: "btn btn-primary", type: "button", text: "Speichern" });
    go.addEventListener("click", async () => {
      go.disabled = true; err.textContent = "";
      try {
        await api.call("POST", "/api/mod/events", { id: ev ? ev.id : undefined, title: ti.value, startsAt: at.value ? new Date(at.value).toISOString() : "", place: pl.value, descr: de.value, banner: bn.checked, color: co.value });
        toast("Gespeichert."); close(); done(); mountEventBanner();
      } catch (e) { err.textContent = e.message; go.disabled = false; }
    });
    return h("div", { class: "panel", role: "document" }, h("h2", { text: ev ? "Event bearbeiten" : "Neues Event" }),
      h("div", { class: "field" }, h("label", { for: "ev-t", text: "Titel" }), ti),
      h("div", { class: "field" }, h("label", { for: "ev-a", text: "Beginn" }), at),
      h("div", { class: "field" }, h("label", { for: "ev-p", text: "Ort (optional)" }), pl),
      h("div", { class: "field" }, h("label", { for: "ev-d", text: "Beschreibung (optional)" }), de),
      h("label", { class: "row", for: "ev-b" }, bn, h("span", { text: "Banner oben auf jeder Seite" })),
      h("div", { class: "field" }, h("label", { for: "ev-c", text: "Farbe des Banners" }), co), err,
      h("div", { class: "row" }, go, h("button", { class: "btn", type: "button", text: "Abbrechen", onclick: close })));
  });
}

export async function renderAdminEvents(root) {
  clear(root);
  const list = h("div");
  const draw = async () => {
    clear(list);
    try {
      for (const e of (await load(true)).slice().reverse()) list.append(h("div", { class: "panel" }, h("h3", { text: `${e.title}${e.banner ? " · Banner" : ""}` }), h("p", { class: "hint", text: when(e.startsAt) + (e.place ? " · " + e.place : "") }),
        h("div", { class: "row" }, h("button", { class: "btn btn-small", type: "button", text: "Bearbeiten", onclick: () => editDialog(e, draw) }),
          h("button", { class: "btn btn-small", type: "button", text: "Löschen", onclick: async () => { try { await api.call("POST", "/api/mod/events", { id: e.id, remove: true }); toast("Gelöscht."); draw(); mountEventBanner(); } catch (x) { toast(x.message, "bad"); } } }))));
      if (!list.childNodes.length) list.append(h("p", { class: "muted", text: "Noch keine Events." }));
    } catch (x) { list.append(h("p", { class: "error-text", text: x.message })); }
  };
  root.append(h("section", { class: "panel" }, h("h1", { text: "Events" }), h("p", { class: "lead", text: "Termine anlegen. Das nächste steht auf der Startseite, mit Haken auch als roter Banner." }),
    h("button", { class: "btn btn-primary", type: "button", text: "+ Neues Event", onclick: () => editDialog(null, draw) })), list);
  await draw();
}
