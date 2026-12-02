import { api, session } from "./api.js";
import { HOTELS, GERICHT, WIRTSCHAFT, WIRTSCHAFT_HINWEIS } from "./data.js";
import { h, clear, fmt, toast } from "./ui.js";

// Ohne Konto sieht man die Seite, kann sie aber nicht benutzen.
function gated(root, title, lead, body) {
  const locked = !session.get();
  clear(root);
  const sec = h("section", { class: "panel" }, h("h1", { text: title }), h("p", { class: "lead", text: lead }));
  root.append(sec);
  if (locked) {
    sec.append(
      h(
        "div",
        { class: "gate" },
        h("p", { text: "Zum Benutzen brauchst du ein Konto. Unten siehst du, was dich erwartet." }),
        h("a", { class: "btn btn-primary", href: "#/konto", text: "Anmelden" })
      )
    );
  }
  const box = h("div", { class: locked ? "locked" : "" }, body);
  if (locked) { box.setAttribute("inert", ""); box.setAttribute("aria-hidden", "true"); }
  root.append(box);
}

const priceCard = (s) =>
  h("li", {}, h("div", { class: "svc" }, h("div", {}, h("div", { class: "svc-name", text: s.name }), s.dauer ? h("div", { class: "hint", text: s.dauer }) : null), h("div", { class: "svc-price", text: `${fmt(s.preis)} LC` })));

export function renderDienste(root) {
  gated(root, "Dienstleistungen", "Hotels und Gericht auf dem LAN-Server. Preise in LAN-Coins.", [
    h("section", { class: "panel" }, h("h2", { text: "Hotels" }), h("ul", { class: "svc-list" }, HOTELS.map(priceCard))),
    h("section", { class: "panel" }, h("h2", { text: "Gericht" }), h("ul", { class: "svc-list" }, GERICHT.map(priceCard))),
  ]);
}

export function renderWirtschaft(root) {
  gated(root, "Wirtschaftsempfehlungen", "Richtwerte, damit der Einstieg auf dem Server fair bleibt.", [
    h("div", { class: "stats" }, WIRTSCHAFT.map((w) => h("section", { class: "panel stat" }, h("h2", { text: w.titel }), h("div", { class: "stat-n" }, h("span", { text: w.wert }), h("small", { text: " " + w.einheit })), w.text ? h("p", { class: "muted", text: w.text }) : null))),
    h("p", { class: "hint", text: WIRTSCHAFT_HINWEIS }),
  ]);
}

let calcRows = []; // { name, preis, menge }

export async function renderRechner(root) {
  let entries = [];
  if (session.get()) {
    try {
      entries = (await api.items()).items.filter((i) => i.wert !== null).map((i) => ({ name: i.name, preis: i.wert }));
    } catch (e) {
      toast(e.message, "bad");
    }
  } else {
    entries = [{ name: "Diamant", preis: 16 }];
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
  draw();
  gated(root, "Liste erstellen", "Rechne aus, was ein Einkauf in LAN-Coins kostet.", [
    h("section", { class: "panel" },
      h("div", { class: "calc-form" }, h("div", {}, h("label", { for: "calc-item", text: "Item" }), item, dl), h("div", {}, h("label", { for: "calc-qty", text: "Menge" }), qty), h("button", { class: "btn btn-primary", type: "button", text: "Hinzufügen", onclick: add })),
      list, total,
      h("div", { class: "row" }, h("button", { class: "btn", type: "button", text: "Liste kopieren", onclick: copy }), h("button", { class: "btn", type: "button", text: "Leeren", onclick: () => { calcRows = []; draw(); } }))),
  ]);
}

// Übersicht unter dem Login: Was geht mit einem Konto?
export function featureOverview() {
  const f = [["Kontostand", "Sieh dein Guthaben direkt aus dem Spiel."], ["Überweisen", "Schicke anderen Spielern LAN-Coins."], ["Dienste", "Preise für Hotels und Gericht."], ["Wirtschaft", "Empfohlener Lohn, Startkapital, Arbeitslosengeld."], ["Rechner", "Einkaufslisten in LAN-Coins ausrechnen."]];
  return h("section", { class: "panel" }, h("h2", { text: "Das kannst du mit Konto" }), h("ul", { class: "feat" }, f.map(([t, d]) => h("li", {}, h("strong", { text: t }), h("span", { class: "muted", text: " – " + d })))));
}
