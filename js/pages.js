import { api, session } from "./api.js";
import { HOTELS, GERICHT, WIRTSCHAFT, WIRTSCHAFT_HINWEIS } from "./data.js";
import { h, clear, fmt, toast } from "./ui.js";

// Diese Seiten sind für alle offen.
function page(root, title, lead, body) {
  clear(root);
  root.append(h("section", { class: "panel" }, h("h1", { text: title }), h("p", { class: "lead", text: lead })), h("div", {}, body));
}

const priceCard = (s) =>
  h("li", {}, h("div", { class: "svc" }, h("div", {}, h("div", { class: "svc-name", text: s.name }), s.dauer ? h("div", { class: "hint", text: s.dauer }) : null, s.text ? h("div", { class: "hint", text: s.text }) : null), h("div", { class: "svc-price", text: `${fmt(s.preis)} LC` })));

export function renderDienste(root) {
  page(root, "Dienstleistungen", "Hotels und Gericht auf dem LAN-Server. Preise in LAN-Coins.", [
    h("section", { class: "panel" }, h("h2", { text: "Hotels" }), h("ul", { class: "svc-list" }, HOTELS.map(priceCard))),
    h("section", { class: "panel" }, h("h2", { text: "Gericht" }), h("ul", { class: "svc-list" }, GERICHT.map(priceCard))),
  ]);
}

export function renderWirtschaft(root) {
  page(root, "Wirtschaftsempfehlungen", "Richtwerte, damit der Einstieg auf dem Server fair bleibt.", [
    h("div", { class: "stats" }, WIRTSCHAFT.map((w) => h("section", { class: "panel stat" }, h("h2", { text: w.titel }), h("div", { class: "stat-n" }, h("span", { text: w.wert }), h("small", { text: " " + w.einheit })), w.text ? h("p", { class: "muted", text: w.text }) : null))),
    h("p", { class: "hint", text: WIRTSCHAFT_HINWEIS }),
  ]);
}

let calcRows = []; // { name, preis, menge }

export async function renderRechner(root) {
  let entries = [];
  try {
    entries = (await api.items()).items.filter((i) => i.wert !== null).map((i) => ({ name: i.name, preis: i.wert }));
  } catch (e) {
    toast(e.message, "bad");
  }
  entries.push(...HOTELS.map((s) => ({ name: `${s.name} (${s.dauer})`, preis: s.preis })), ...GERICHT.map((s) => ({ name: s.name, preis: s.preis })));
  const byName = new Map(entries.map((e) => [e.name.toLowerCase(), e]));

  const list = h("ul", { class: "calc-list" });
  const total = h("p", { class: "calc-total" });
  const draw = () => {
    clear(list);
    let sum = 0;
    if (!calcRows.length) list.append(h("li", { class: "empty", text: "Noch keine Items hinzugefügt." }));
    calcRows.forEach((r, i) => {
      sum += r.preis * r.menge;
      list.append(h("li", {}, h("span", { text: `${r.menge}× ${r.name}` }), h("span", { class: "val", text: `${fmt(r.preis * r.menge)} LC` }), h("button", { class: "btn btn-small", type: "button", "aria-label": `${r.name} entfernen`, text: "Entfernen", onclick: () => { calcRows.splice(i, 1); draw(); } })));
    });
    total.textContent = `Gesamt: ${fmt(sum)} LC`;
  };
  const dl = h("datalist", { id: "calc-names" }, entries.map((e) => h("option", { value: e.name })));
  const item = h("input", { id: "calc-item", type: "text", list: "calc-names", autocomplete: "off", placeholder: "Item suchen …" });
  const qty = h("input", { id: "calc-qty", type: "number", min: 1, step: 1, value: 1, inputmode: "numeric" });
  const add = () => {
    const e = byName.get(item.value.trim().toLowerCase());
    const n = Number(qty.value);
    if (!e) return toast("Dieses Item gibt es nicht. Wähle einen Namen aus der Liste.", "bad");
    if (!Number.isInteger(n) || n < 1) return toast("Die Menge muss eine ganze Zahl ab 1 sein.", "bad");
    const row = calcRows.find((r) => r.name === e.name);
    if (row) row.menge += n; else calcRows.push({ name: e.name, preis: e.preis, menge: n });
    item.value = ""; qty.value = 1; draw(); item.focus();
  };
  const copy = async () => {
    if (!calcRows.length) return toast("Die Liste ist leer.", "bad");
    const txt = calcRows.map((r) => `${r.menge}× ${r.name} = ${fmt(r.preis * r.menge)} LC`).join("\n") + `\nGesamt: ${fmt(calcRows.reduce((s, r) => s + r.preis * r.menge, 0))} LC`;
    try { await navigator.clipboard.writeText(txt); toast("Liste kopiert."); } catch { toast("Kopieren nicht möglich. Markiere die Liste und kopiere sie von Hand.", "bad"); }
  };
  const share = async (btn) => {
    if (!calcRows.length) return toast("Die Liste ist leer.", "bad");
    btn.disabled = true;
    try {
      const r = await api.share(calcRows.map(({ name, preis, menge }) => ({ name, preis, menge })));
      try { await navigator.clipboard.writeText(r.url); } catch { /* Link steht trotzdem im Chat */ }
      toast(r.chat ? "Geteilt: Der Link steht jetzt im Minecraft-Chat. Er ist auch kopiert." : "Link erstellt und kopiert. Der Minecraft-Server ist gerade nicht erreichbar, darum steht er nicht im Chat.");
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
      h("div", { class: "calc-form" }, h("div", {}, h("label", { for: "calc-item", text: "Item" }), item, dl), h("div", {}, h("label", { for: "calc-qty", text: "Menge" }), qty), h("button", { class: "btn btn-primary", type: "button", text: "Hinzufügen", onclick: add })),
      list, total,
      h("div", { class: "row" }, h("button", { class: "btn", type: "button", text: "Liste kopieren", onclick: copy }), h("button", { class: "btn", type: "button", text: "Leeren", onclick: () => { calcRows = []; draw(); } }), shareBox)),
  ]);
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
        h("button", { class: "btn btn-primary", type: "button", text: "In meinen Rechner übernehmen", onclick: () => { calcRows = d.items.map((r) => ({ ...r })); location.hash = "#/rechner"; } })))
  );
}

// Übersicht unter dem Login: Was geht mit einem Konto?
export function featureOverview() {
  const f = [["Kontostand", "Sieh dein Guthaben direkt aus dem Spiel."], ["Überweisen", "Schicke anderen Spielern LAN-Coins."], ["Verlauf", "Alle gesendeten und erhaltenen LAN-Coins auf einen Blick."]];
  return h("section", { class: "panel" }, h("h2", { text: "Das kannst du mit Konto" }), h("ul", { class: "feat" }, f.map(([t, d]) => h("li", {}, h("strong", { text: t }), h("span", { class: "muted", text: " – " + d })))));
}
