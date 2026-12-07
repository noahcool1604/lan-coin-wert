import { freeRooms } from "./status.js";
import { courtButton } from "./shops.js";
import { api, session } from "./api.js";
import { HOTELS, GERICHT, WIRTSCHAFT, WIRTSCHAFT_HINWEIS } from "./data.js";
import { h, clear, fmt, toast } from "./ui.js";
import { texNode } from "./list.js";

// Diese Seiten sind für alle offen.
function page(root, title, lead, body) {
  clear(root);
  root.append(h("section", { class: "panel" }, h("h1", { text: title }), h("p", { class: "lead", text: lead })), h("div", {}, body));
}

const priceCard = (s) =>
  h("li", {}, h("div", { class: "svc" }, h("div", {}, h("div", { class: "svc-name", text: s.name }), s.dauer ? h("div", { class: "hint", text: s.dauer }) : null, s.text ? h("div", { class: "hint", text: s.text }) : null, /hotel/i.test(s.name) ? h("div", { class: "hint room-free", "data-room": s.name }) : null), h("div", { class: "svc-price", text: `${fmt(s.preis)} LC` })));

export function renderDienste(root) {
  page(root, "Dienstleistungen", "Hotels und Gericht auf dem LAN-Server. Preise in LAN-Coins.", [
    h("section", { class: "panel" }, h("h2", { text: "Hotels" }), h("ul", { class: "svc-list" }, HOTELS.map(priceCard))),
    h("section", { class: "panel" }, h("h2", { text: "Gericht" }), h("ul", { class: "svc-list" }, GERICHT.map((s) => { const li = priceCard(s); li.querySelector(".svc > div").append(h("div", { class: "row" }, courtButton(s.name === "Berufung" ? "berufung" : "verhandlung", `${s.name} buchen`))); return li; })), h("p", { class: "hint", text: "Gebucht wird direkt hier. Die Admins im Spiel bekommen eine Nachricht im Chat und melden sich bei dir." })),
  ]);
  const upd = () => {
    if (!root.isConnected) return document.removeEventListener("lc-status", upd);
    for (const el of root.querySelectorAll("[data-room]")) {
      const n = freeRooms(el.getAttribute("data-room"));
      el.textContent = n === null ? "" : n > 0 ? `Noch ${n} Zimmer frei` : "Ausgebucht";
      el.classList.toggle("full", n === 0);
    }
  };
  document.addEventListener("lc-status", upd);
  upd();
}

export function renderWirtschaft(root) {
  page(root, "Wirtschaftsempfehlungen", "Richtwerte, damit der Einstieg auf dem Server fair bleibt.", [
    h("div", { class: "stats" }, WIRTSCHAFT.map((w) => h("section", { class: "panel stat" }, h("h2", { text: w.titel }), h("div", { class: "stat-n" }, h("span", { text: w.wert }), h("small", { text: " " + w.einheit })), w.text ? h("p", { class: "muted", text: w.text }) : null))),
    h("p", { class: "hint", text: WIRTSCHAFT_HINWEIS }),
  ]);
}

const STORE = "lancoin.rechner";
const loadRows = () => {
  try {
    const a = JSON.parse(localStorage.getItem(STORE) || "[]");
    return Array.isArray(a) ? a.filter((r) => r && typeof r.name === "string" && Number.isFinite(r.preis) && Number.isInteger(r.menge) && r.menge > 0).slice(0, 200) : [];
  } catch { return []; }
};
let calcRows = loadRows(); // { name, preis, menge, icon? }
const saveRows = () => { try { localStorage.setItem(STORE, JSON.stringify(calcRows)); } catch { /* ignorieren */ } };
const stacks = (n) => (n >= 64 ? ` (${Math.floor(n / 64)} × 64${n % 64 ? " + " + (n % 64) : ""})` : "");

export async function renderRechner(root) {
  let entries = [];
  try {
    entries = (await api.items()).items.filter((i) => i.wert !== null).map((i) => ({ name: i.name, preis: i.wert, icon: i.icon, kategorie: i.kategorie }));
  } catch (e) {
    toast(e.message, "bad");
  }
  entries.push(...HOTELS.map((s) => ({ name: `${s.name} (${s.dauer})`, preis: s.preis })), ...GERICHT.map((s) => ({ name: s.name, preis: s.preis })));
  
  const list = h("ul", { class: "calc-list" });
  const total = h("p", { class: "calc-total" });
  const draw = () => {
    clear(list);
    let sum = 0;
    if (!calcRows.length) list.append(h("li", { class: "empty", text: "Noch keine Items hinzugefügt." }));
    calcRows.forEach((r, i) => {
      sum += r.preis * r.menge;
      const step = (d) => { r.menge = Math.min(100000, Math.max(1, r.menge + d)); saveRows(); draw(); };
      list.append(h("li", {},
        h("span", { class: "mini slot", "aria-hidden": "true" }, texNode({ name: r.name, icon: r.icon }, "ico")),
        h("span", { class: "rname" }, h("span", { text: r.name }), h("small", { class: "muted", text: `${fmt(r.preis)} LC pro Stück${stacks(r.menge)}` })),
        h("span", { class: "stepper" },
          h("button", { class: "btn btn-small", type: "button", "aria-label": `${r.name}: eins weniger`, text: "−", onclick: () => step(-1) }),
          h("span", { class: "qn", "aria-label": `Menge ${r.menge}`, text: String(r.menge) }),
          h("button", { class: "btn btn-small", type: "button", "aria-label": `${r.name}: eins mehr`, text: "+", onclick: () => step(1) }),
          h("button", { class: "btn btn-small", type: "button", "aria-label": `${r.name}: 64 mehr`, text: "+64", onclick: () => step(64) })),
        h("span", { class: "val", text: `${fmt(r.preis * r.menge)} LC` }),
        h("button", { class: "btn btn-small", type: "button", "aria-label": `${r.name} entfernen`, text: "Entfernen", onclick: () => { calcRows.splice(i, 1); saveRows(); draw(); } })));
    });
    total.textContent = `Gesamt: ${fmt(sum)} LC`;
  };
  const plain = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const item = h("input", { id: "calc-item", type: "search", role: "combobox", "aria-expanded": "false", "aria-controls": "calc-pick", autocomplete: "off", placeholder: "Item suchen, z. B. Diamant …" });
  const qty = h("input", { id: "calc-qty", type: "number", min: 1, step: 1, value: 1, inputmode: "numeric" });
  const pick = h("ul", { class: "pick", id: "calc-pick", role: "listbox", hidden: true });
  let shown = [];
  let active = -1;
  const closePick = () => { pick.hidden = true; item.setAttribute("aria-expanded", "false"); active = -1; };
  const mark = () => [...pick.children].forEach((li, i) => { const on = i === active; const b = li.firstElementChild; if (!b || b.tagName !== "BUTTON") return; b.setAttribute("aria-selected", String(on)); if (on) li.scrollIntoView({ block: "nearest" }); });
  const choose = (e) => {
    const n = Number(qty.value);
    if (!Number.isInteger(n) || n < 1) return toast("Die Menge muss eine ganze Zahl ab 1 sein.", "bad");
    const row = calcRows.find((r) => r.name === e.name);
    if (row) row.menge = Math.min(100000, row.menge + n); else calcRows.push({ name: e.name, preis: e.preis, menge: n, icon: e.icon });
    saveRows();
    item.value = ""; qty.value = 1; closePick(); draw(); item.focus();
    toast(`${n}× ${e.name} hinzugefügt.`);
  };
  const find = () => {
    const q = plain(item.value.trim());
    clear(pick);
    if (!q) return closePick();
    const exact = [], starts = [], has = [];
    for (const e of entries) { const n = plain(e.name); if (n === q) exact.push(e); else if (n.startsWith(q)) starts.push(e); else if (n.includes(q)) has.push(e); }
    starts.sort((x, y) => x.name.length - y.name.length);
    shown = [...exact, ...starts, ...has].slice(0, 12);
    active = shown.length ? 0 : -1;
    if (!shown.length) pick.append(h("li", { class: "none", text: "Nichts gefunden." }));
    const typed = item.value.trim();
    if (typed.length <= 64 && !shown.some((e) => plain(e.name) === q)) {
      const price = h("input", { type: "text", inputmode: "decimal", class: "custom-price", placeholder: "Preis pro Stück", "aria-label": `Preis für ${typed}`, autocomplete: "off" });
      const addCustom = () => {
        const p = Number(price.value.trim().replace(",", "."));
        const n = Number(qty.value);
        if (!Number.isFinite(p) || p < 0 || p > 1e9) return toast("Gib einen Preis ab 0 ein.", "bad");
        if (!Number.isInteger(n) || n < 1) return toast("Die Menge muss eine ganze Zahl ab 1 sein.", "bad");
        calcRows.push({ name: typed, preis: p, menge: n });
        saveRows();
        item.value = ""; qty.value = 1; closePick(); draw(); item.focus();
        toast(`${n}× ${typed} (eigener Eintrag) hinzugefügt.`);
      };
      price.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); addCustom(); } });
      pick.append(h("li", { class: "custom" }, h("span", { class: "pick-name", text: `„${typed}“ als eigenen Eintrag` }), price, h("button", { type: "button", class: "btn btn-small", text: "Hinzufügen", onclick: addCustom })));
    }
    shown.forEach((e) => pick.append(h("li", { role: "presentation" }, h("button", { type: "button", role: "option", class: "pick-btn", onmousedown: (ev) => ev.preventDefault(), onclick: () => choose(e) }, h("span", { class: "mini slot" }, texNode({ name: e.name, icon: e.icon }, "ico")), h("span", { class: "pick-name", text: e.name }), h("span", { class: "val", text: `${fmt(e.preis)} LC` })))));
    pick.hidden = false;
    item.setAttribute("aria-expanded", "true");
    mark();
  };
  item.addEventListener("input", find);
  item.addEventListener("focus", find);
  item.addEventListener("blur", () => setTimeout(() => { if (!pick.contains(document.activeElement)) closePick(); }, 120));
  item.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowDown" && shown.length) { ev.preventDefault(); active = (active + 1) % shown.length; mark(); }
    else if (ev.key === "ArrowUp" && shown.length) { ev.preventDefault(); active = (active - 1 + shown.length) % shown.length; mark(); }
    else if (ev.key === "Enter") { ev.preventDefault(); if (shown[active]) choose(shown[active]); else { const pi = pick.querySelector(".custom-price"); if (pi) pi.focus(); else toast("Dieses Item gibt es nicht.", "bad"); } }
    else if (ev.key === "Escape") closePick();
  });
  const add = () => { if (shown[active]) choose(shown[active]); else find(); item.focus(); };
  const copy = async () => {
    if (!calcRows.length) return toast("Die Liste ist leer.", "bad");
    const txt = calcRows.map((r) => `${r.menge}× ${r.name} = ${fmt(r.preis * r.menge)} LC`).join("\n") + `\nGesamt: ${fmt(calcRows.reduce((s, r) => s + r.preis * r.menge, 0))} LC`;
    try { await navigator.clipboard.writeText(txt); toast("Liste kopiert."); } catch { toast("Kopieren nicht möglich. Markiere die Liste und kopiere sie von Hand.", "bad"); }
  };
  const codeOut = h("p", { class: "calc-total" });
  const share = async (btn) => {
    if (!calcRows.length) return toast("Die Liste ist leer.", "bad");
    btn.disabled = true;
    try {
      const r = await api.share(calcRows.map(({ name, preis, menge }) => ({ name, preis, menge })));
      try { await navigator.clipboard.writeText(r.id); } catch { /* Code steht trotzdem im Chat */ }
      codeOut.textContent = `Listencode: ${r.id}`;
      toast(r.chat ? `Geteilt: Der Listencode ${r.id} steht jetzt im Minecraft-Chat. Er ist auch kopiert.` : `Listencode ${r.id} kopiert. Der Minecraft-Server ist gerade nicht erreichbar, darum steht er nicht im Chat.`);
    } catch (e) {
      toast(e.message, "bad");
    }
    btn.disabled = false;
  };
  const shareBox = session.get()
    ? h("button", { class: "btn btn-primary", type: "button", text: "Im Chat teilen", onclick: (e) => share(e.currentTarget) })
    : h("p", { class: "hint" }, h("a", { href: "#/konto", text: "Melde dich an" }), ", um die Liste im Minecraft-Chat zu teilen.");
  draw();
  page(root, "Liste erstellen", "Rechne aus, was ein Einkauf in LAN-Coins kostet.", [
    h("section", { class: "panel" },
      h("div", { class: "calc-form" }, h("div", { class: "combo" }, h("label", { for: "calc-item", text: "Item suchen" }), item, pick), h("div", {}, h("label", { for: "calc-qty", text: "Menge" }), qty), h("button", { class: "btn btn-primary", type: "button", text: "Hinzufügen", onclick: add })),
      list, total,
      h("div", { class: "row" }, h("button", { class: "btn", type: "button", text: "Liste kopieren", onclick: copy }), h("button", { class: "btn", type: "button", text: "Leeren", onclick: () => { calcRows = []; saveRows(); draw(); } }), shareBox), codeOut),
    codePanel(),
  ]);
}

// Liste mit Code öffnen: Der Code steht im Chat, ein Link wäre dort nicht anklickbar.
function codePanel() {
  const code = h("input", { id: "liste-code", type: "text", maxlength: "12", placeholder: "z. B. 3fa9c21b", autocomplete: "off", spellcheck: "false", "aria-label": "Listencode" });
  const err = h("p", { class: "error-text", role: "alert" });
  const open = () => {
    const c = code.value.toLowerCase().replace(/[^a-f0-9]/g, "");
    if (c.length !== 8) { err.textContent = "Der Listencode hat 8 Zeichen (Ziffern 0 bis 9 und Buchstaben a bis f)."; return; }
    err.textContent = "";
    location.hash = "#/liste/" + c;
  };
  code.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); open(); } });
  return h("section", { class: "panel" }, h("h2", { text: "Liste mit Code öffnen" }),
    h("p", { class: "hint", text: "Hat dir jemand im Minecraft-Chat einen Listencode geschickt? Gib ihn hier ein." }),
    h("div", { class: "row" }, code, h("button", { class: "btn btn-primary", type: "button", text: "Liste öffnen", onclick: open })), err);
}

// Geteilte Liste ansehen (öffentlich)
export async function renderListe(root, id) {
  clear(root);
  root.append(h("div", { class: "loading", text: "Lade Liste …" }));
  let d;
  try {
    d = await api.getShare(id);
  } catch (e) {
    clear(root);
    root.append(h("section", { class: "panel" }, h("h1", { text: "Liste nicht gefunden" }), h("p", { class: "error-text", role: "alert", text: e.message }), h("a", { class: "btn", href: "#/rechner", text: "Eigene Liste erstellen" })));
    return;
  }
  const sum = d.items.reduce((t, i) => t + i.menge * i.preis, 0);
  const list = h("ul", { class: "calc-list" }, d.items.map((r) => h("li", {}, h("span", { text: `${r.menge}× ${r.name}` }), h("span", { class: "val", text: `${fmt(r.preis * r.menge)} LC` }))));
  const txt = d.items.map((r) => `${r.menge}× ${r.name} = ${fmt(r.preis * r.menge)} LC`).join("\n") + `\nGesamt: ${fmt(sum)} LC`;
  clear(root);
  root.append(
    h("section", { class: "panel" },
      h("h1", { text: `Liste von ${d.owner}` }),
      h("p", { class: "hint", text: `Geteilt am ${new Date(d.created).toLocaleString("de-DE")}. Die Preise sind die vom Zeitpunkt des Teilens.` }),
      list,
      h("p", { class: "calc-total", text: `Gesamt: ${fmt(sum)} LC` }),
      h("div", { class: "row" },
        h("button", { class: "btn", type: "button", text: "Kopieren", onclick: async () => { try { await navigator.clipboard.writeText(txt); toast("Liste kopiert."); } catch { toast("Kopieren nicht möglich.", "bad"); } } }),
        h("button", { class: "btn btn-primary", type: "button", text: "In meinen Rechner übernehmen", onclick: () => { calcRows = d.items.map((r) => ({ ...r })); saveRows(); location.hash = "#/rechner"; } })))
  );
}

// Übersicht unter dem Login: Was geht mit einem Konto?
export function featureOverview() {
  const f = [["Kontostand", "Sieh dein Guthaben direkt aus dem Spiel."], ["Überweisen", "Schicke anderen Spielern LAN-Coins."], ["Verlauf", "Alle gesendeten und erhaltenen LAN-Coins auf einen Blick."]];
  return h("section", { class: "panel" }, h("h2", { text: "Das kannst du mit Konto" }), h("ul", { class: "feat" }, f.map(([t, d]) => h("li", {}, h("strong", { text: t }), h("span", { class: "muted", text: " – " + d })))));
}
