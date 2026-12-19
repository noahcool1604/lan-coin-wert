// Läden: Verzeichnis, Bestand und Kauf, Verwaltung durch Besitzer und Admins, Gericht-Buchung.
import { api, session } from "./api.js";
import { h, clear, fmt, fmtDate, toast, openDialog, confirmDialog, loadIconData } from "./ui.js";
import { texNode } from "./list.js";
import { formDialog } from "./zentrale.js";
import { cartAdd } from "./cart.js";
import { statsDialog } from "./stats.js";

const call = (method, path, body) => api.call(method, path, body);

// ---------------------------------------------------------------- öffentliche Ladendaten
let data = null;
let loading = null;
let idx = null;
export function loadShops(force = false) {
  if (data && !force) return Promise.resolve(data);
  if (!loading || force) {
    loading = api.call("GET", "/api/shops", undefined, false)
      .then((d) => { data = d; idx = null; loading = null; return d; })
      .catch((e) => { loading = null; throw e; });
  }
  return loading;
}
export function stockFor(itemId) {
  if (!data) return [];
  if (!idx) {
    idx = new Map();
    const sh = new Map(data.shops.map((s) => [s.id, s]));
    for (const r of data.stock) {
      const s = sh.get(r.shop);
      if (!s) continue;
      if (!idx.has(r.item)) idx.set(r.item, []);
      idx.get(r.item).push({ ...r, s });
    }
  }
  return idx.get(itemId) || [];
}

// Kleine Punkte unten links auf dem Item in der Farbe der Läden, die es vorrätig haben.
export function addDots(btn, itemId) {
  const old = btn.querySelector(".dots");
  if (old) old.remove();
  const list = stockFor(itemId);
  if (!list.length) return;
  const box = h("span", { class: "dots", "aria-hidden": "true" });
  list.slice(0, 4).forEach((e) => {
    const d = h("i");
    d.style.background = e.s.color;
    box.append(d);
  });
  btn.append(box);
  btn.setAttribute("aria-label", `${btn.getAttribute("aria-label") || ""}, in ${list.length} ${list.length === 1 ? "Laden" : "Läden"} vorrätig`);
}

const dot = (color) => {
  const d = h("i", { class: "dot", "aria-hidden": "true" });
  d.style.background = color;
  return d;
};
const MODE = { delivery: "Lieferung", pickup: "Abholung" };
const STATUS = { waiting: "Zahlung läuft", paid: "Offen", done: "Erledigt", refunded: "Erstattet", failed: "Zahlung fehlgeschlagen" };

// ---------------------------------------------------------------- Menüs
export const menusOfShop = (shopId) => ((data && data.menus) || []).filter((m) => m.shop === shopId);
export const menuById = (id) => ((data && data.menus) || []).find((m) => m.id === id);
function partsText(m, byId) { return m.parts.map((p) => `${p.qty}× ${byId.get(p.item)?.name || p.item}`).join(", "); }
function menuList(s, byId) {
  const ms = menusOfShop(s.id).filter((m) => m.price || m.store);
  if (!ms.length) return null;
  return h("div", {}, h("h3", { text: "Menüs" }), h("ul", { class: "zlist" }, ms.map((m) => h("li", {},
    h("div", {}, h("strong", { text: "🍽 " + m.name }), h("div", { class: "hint", text: `${partsText(m, byId)}${m.price ? ` · online ${fmt(m.price)} LC` : ""}${m.store && m.store !== m.price ? ` · im Laden ${fmt(m.store)} LC` : ""} · ${m.avail > 0 ? `${fmt(m.avail)} verfügbar` : "gerade nicht verfügbar"}` })),
    s.online && m.price && m.avail > 0 ? h("button", { class: "btn btn-small btn-primary", type: "button", text: "In den Warenkorb", onclick: () => { if (!session.get()) { toast("Melde dich an, um online zu kaufen.", "bad"); location.hash = "#/konto"; return; } cartAdd(s.id, "menu:" + m.id, 1); toast(`Menü ${m.name} liegt im Warenkorb.`); } }) : null))));
}
function menuDialog(s, byId, m, act, url) {
  const inStock = s.stock.map((r) => byId.get(r.item)).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, "de"));
  if (inStock.length < 1) { toast("Trage zuerst Items in den Bestand ein.", "bad"); return; }
  openDialog((close) => {
    const name = h("input", { type: "text", maxlength: "40", value: m ? m.name : "", placeholder: "z. B. Burger-Menü", "aria-label": "Name des Menüs" });
    const price = h("input", { type: "number", min: "1", step: "1", value: m && m.price ? m.price : "", placeholder: "kein Onlinekauf", class: "numin wide", "aria-label": "Online-Preis" });
    const sp = h("input", { type: "number", min: "1", step: "1", value: m && m.store ? m.store : "", placeholder: "wie online", class: "numin wide", "aria-label": "Ladenpreis" });
    const rows = h("ul", { class: "zlist" });
    const addRow = (item, qty) => {
      const sel = h("select", { "aria-label": "Teil" }, inStock.map((i) => h("option", { value: i.id, text: i.name, selected: i.id === item })));
      const q = h("input", { type: "number", min: "1", max: "64", step: "1", value: String(qty || 1), class: "numin", "aria-label": "Menge" });
      const li = h("li", {}, sel, h("label", {}, "Menge ", q), h("button", { class: "btn btn-small", type: "button", text: "Entfernen", onclick: () => li.remove() }));
      li._get = () => ({ item: sel.value, qty: Math.floor(Number(q.value)) });
      rows.append(li);
    };
    (m ? m.parts : [{ item: inStock[0].id, qty: 1 }, { item: (inStock[1] || inStock[0]).id, qty: 1 }]).forEach((p) => addRow(p.item, p.qty));
    const sum = h("p", { class: "hint" });
    const calc = () => { let t = 0, ok = true; for (const li of rows.children) { const g = li._get(), st = s.stock.find((r) => r.item === g.item), pr = st && (st.store || st.price); if (pr) t += pr * (g.qty || 0); else ok = false; } sum.textContent = ok ? `Einzeln gekauft kostet das ${fmt(t)} LC im Laden. Das Menü sollte günstiger sein, sonst erkennt die Kasse es nicht.` : "Mindestens ein Teil hat keinen Einzelpreis. Es wird dann nur im Menü verkauft, und die Kasse erkennt das Menü immer."; };
    rows.addEventListener("change", calc);
    const err = h("p", { class: "error-text", role: "alert" });
    const save = h("button", { class: "btn btn-primary", type: "button", text: "Speichern" });
    save.addEventListener("click", async () => {
      err.textContent = "";
      const parts = [...rows.children].map((li) => li._get());
      save.disabled = true;
      try {
        await call("POST", url("menu"), { menu: m ? m.id : undefined, name: name.value.trim(), price: price.value === "" ? null : Number(price.value), storePrice: sp.value === "" ? null : Number(sp.value), parts });
        close(); toast("Menü gespeichert."); await act(async () => {});
      } catch (e) { err.textContent = e.message; save.disabled = false; }
    });
    setTimeout(calc, 0);
    return h("div", { class: "panel", role: "document" },
      h("h2", { text: m ? `Menü bearbeiten` : "Neues Menü" }),
      h("div", { class: "field" }, h("label", { text: "Name" }), name),
      h("h3", { text: "Teile" }), rows,
      h("button", { class: "btn btn-small", type: "button", text: "+ Teil hinzufügen", onclick: () => { addRow(inStock[0].id, 1); calc(); } }),
      sum,
      h("div", { class: "stockedit" }, h("label", {}, "Online-Preis (LC) ", price), h("label", {}, "Ladenpreis (LC) ", sp)),
      h("p", { class: "hint", text: "Die Ladenkasse erkennt das Menü automatisch, wenn alle Teile gescannt werden oder in der Scan-Kiste liegen. Online kaufen Kunden das Menü direkt; das Lager jedes Teils sinkt dabei." }),
      err,
      h("div", { class: "row row-end" }, h("button", { class: "btn", type: "button", text: "Abbrechen", onclick: close }), save));
  });
}

// ---------------------------------------------------------------- Kaufen
export function buyDialog(shop, it, entry) {
  if (!session.get()) {
    toast("Melde dich an, um online zu kaufen.", "bad");
    location.hash = "#/konto";
    return;
  }
  openDialog((close) => {
    const qty = h("input", { id: "buy-qty", type: "number", min: "1", max: String(entry.qty), step: "1", value: "1", inputmode: "numeric" });
    const modes = [["delivery", shop.deliver], ["pickup", shop.pickup]].filter(([, ok]) => ok).map(([m]) => m);
    let mode = modes[0];
    const total = h("p", { class: "calc-total" });
    const err = h("p", { class: "error-text", role: "alert" });
    const upd = () => { const n = Math.max(1, Math.floor(Number(qty.value) || 1)); const sub = n * entry.price, extra = mode === "delivery" && (shop.delPct || shop.delMin) ? Math.max(shop.delMin || 0, Math.round(sub * (shop.delPct || 0) / 100)) : 0; total.textContent = `Gesamt: ${fmt(sub + extra)} LC` + (extra ? ` (davon ${fmt(extra)} LC Lieferaufpreis)` : "") + (entry.store && entry.store !== entry.price ? ` · Preis im Laden: ${fmt(entry.store)} LC pro Stück` : ""); };
    qty.addEventListener("input", upd);
    upd();
    const addr = h("input", { id: "buy-addr", type: "text", maxlength: "120", placeholder: "z. B. Koordinaten oder dein Haus", autocomplete: "off" });
    const where = h("div");
    const showWhere = () => {
      clear(where);
      if (mode === "delivery") where.append(h("div", { class: "field" }, h("label", { for: "buy-addr", text: "Lieferadresse" }), addr), (shop.delPct || shop.delMin) ? h("p", { class: "hint", text: `Lieferaufpreis: ${shop.delPct || 0} % vom Warenwert, mindestens ${shop.delMin || 0} LC. Wird beim Kauf zusätzlich abgebucht.` }) : null);
      else where.append(h("p", { class: "hint", text: shop.address ? `Abholadresse: ${shop.address}` : "Der Laden hat keine Abholadresse angegeben. Frag den Besitzer." }));
    };
    const radios = h("div", { class: "chips", role: "radiogroup", "aria-label": "Übergabe" }, modes.map((m) =>
      h("label", { class: "chip" }, h("input", { type: "radio", name: "mode", value: m, checked: m === mode, onchange: () => { mode = m; showWhere(); } }), " " + MODE[m])));
    showWhere();
    const add = h("button", { class: "btn", type: "button", text: "In den Warenkorb" });
    add.addEventListener("click", () => {
      const n = Math.floor(Number(qty.value));
      if (!(n >= 1)) { err.textContent = "Bitte eine Menge von mindestens 1 eingeben."; return; }
      cartAdd(shop.id, it.id, n);
      toast(`${n}× ${it.name} liegt im Warenkorb.`);
      close();
    });
    const go = h("button", { class: "btn btn-primary", type: "button", text: "Jetzt kaufen" });
    go.addEventListener("click", async () => {
      err.textContent = "";
      const n = Math.floor(Number(qty.value));
      if (!(n >= 1)) { err.textContent = "Bitte eine Menge von mindestens 1 eingeben."; return; }
      const address = mode === "delivery" ? addr.value.trim() : "";
      if (mode === "delivery" && !address) { err.textContent = "Bitte gib eine Lieferadresse an, zum Beispiel Koordinaten oder dein Haus."; return; }
      go.disabled = true;
      try {
        await call("POST", `/api/shop/${shop.id}/buy`, { item: it.id, qty: n, mode, address });
        toast(`Gekauft: ${n}× ${it.name} bei ${shop.name}. Der Laden meldet sich bei dir.`);
        close();
        loadShops(true).catch(() => {});
      } catch (e) { err.textContent = e.message; go.disabled = false; }
    });
    return h("div", { class: "panel", role: "document" },
      h("h2", { text: `${it.name} kaufen` }),
      h("p", { class: "muted" }, dot(shop.color), ` ${shop.name} · ${fmt(entry.price)} LC pro Stück · ${fmt(entry.qty)} auf Lager`),
      h("div", { class: "field" }, h("label", { for: "buy-qty", text: "Menge" }), qty),
      h("div", { class: "field" }, h("span", { class: "label", text: "Übergabe" }), radios),
      where,
      total,
      h("p", { class: "hint", text: "Das Geld geht sofort an das Ladenkonto. Der Besitzer bekommt eine Meldung im Spiel und übergibt dir die Ware. Bei Problemen kann er die Bestellung stornieren, dann bekommst du das Geld zurück." }),
      err,
      h("div", { class: "row row-end" }, h("button", { class: "btn", type: "button", text: "Abbrechen", onclick: close }), add, go));
  });
}

// Im Item-Fenster: Welche Läden haben es auf Lager?
export function itemShops(it) {
  const box = h("div", { class: "itemshops" });
  const draw = () => {
    clear(box);
    const list = stockFor(it.id);
    if (!list.length) return;
    box.append(h("h3", { text: "Verfügbar in Läden" }), h("ul", { class: "zlist" }, list.map((e) => {
      const canBuy = e.s.online && e.price;
      return h("li", {}, h("div", {}, h("strong", {}, dot(e.s.color), " " + e.s.name), h("div", { class: "hint", text: `${fmt(e.qty)} auf Lager${e.price ? ` · online ${fmt(e.price)} LC pro Stück` : ""}${e.store && e.store !== e.price ? ` · im Laden ${fmt(e.store)} LC` : ""}${e.s.online ? "" : " · nur im Laden"}` })),
        canBuy ? h("button", { class: "btn btn-small btn-primary", type: "button", text: "Kaufen", onclick: () => buyDialog(e.s, it, e) }) : null);
    })));
  };
  draw();
  loadShops().then(draw).catch(() => {});
  return box;
}

// ---------------------------------------------------------------- Verzeichnis
function shopTags(s) {
  return [s.online ? h("span", { class: "tag ok", text: "Onlineshop" }) : null, s.deliver ? h("span", { class: "tag", text: "Lieferung" }) : null, s.pickup ? h("span", { class: "tag", text: "Abholung" }) : null];
}

function stockDialog(s, byId) {
  const rows = data.stock.filter((r) => r.shop === s.id).map((r) => ({ ...r, it: byId.get(r.item) })).filter((r) => r.it).sort((a, b) => a.it.name.localeCompare(b.it.name, "de"));
  openDialog((close) => h("div", { class: "panel", role: "document" },
    h("h2", {}, dot(s.color), " " + s.name),
    h("p", { class: "muted", text: `Besitzer: ${s.owner}${s.address ? " · Adresse: " + s.address : ""}` }), h("p", {}, shopTags(s)),
    rows.length ? h("ul", { class: "zlist" }, rows.map((r) => h("li", {},
      h("div", { class: "itemrow" }, h("div", { class: "slot mini-slot", "aria-hidden": "true" }, texNode(r.it, "ico")), h("div", {}, h("strong", { text: r.it.name }), h("div", { class: "hint", text: `${fmt(r.qty)} auf Lager${r.price ? ` · ${fmt(r.price)} LC` : ""}` }))),
      s.online && r.price ? h("button", { class: "btn btn-small btn-primary", type: "button", text: "Kaufen", onclick: () => buyDialog(s, r.it, r) }) : null))) : h("p", { class: "empty", text: "Dieser Laden hat gerade nichts auf Lager." }),
    menuList(s, byId),
    h("div", { class: "row row-end" }, h("button", { class: "btn", type: "button", text: "Schließen", onclick: close }))));
}

export async function renderLaeden(root, sub = "") {
  clear(root);
  root.append(h("div", { class: "loading", text: "Lade Läden …" }));
  const logged = !!session.get();
  const tabs = h("div", { class: "chips", role: "navigation", "aria-label": "Läden" },
    [["", "Alle Läden"], ["mein", "Mein Laden"], ["kaeufe", "Meine Käufe"]].filter(([k]) => logged || !k).map(([k, t]) => h("a", { class: "chip", href: "#/laeden" + (k ? "/" + k : ""), text: t, "aria-pressed": String(sub === k), "aria-current": sub === k ? "page" : undefined })));
  const head = h("section", { class: "panel" }, h("h1", { text: "Läden" }), h("p", { class: "lead", text: "Läden auf dem LAN-Server. Ein Punkt in der Ladenfarbe zeigt in der Preisliste, wo ein Item vorrätig ist." }), tabs);
  const body = h("div");
  try {
    if (sub === "mein" && logged) await manageView(body);
    else if (sub === "kaeufe" && logged) await boughtView(body);
    else await directoryView(body);
  } catch (e) {
    body.append(h("section", { class: "panel" }, h("p", { class: "error-text", role: "alert", text: e.message })));
  }
  clear(root);
  root.append(head, body);
}

async function directoryView(body) {
  const [d, items] = await Promise.all([loadShops(true), api.items()]);
  const byId = new Map(items.items.map((i) => [i.id, i]));
  if (!d.shops.length) { body.append(h("section", { class: "panel" }, h("p", { class: "empty", text: "Es gibt noch keine Läden. Admins können Läden anlegen." }))); return; }
  body.append(h("section", { class: "panel" }, h("ul", { class: "zlist shoplist" }, d.shops.map((s) => {
    const n = d.stock.filter((r) => r.shop === s.id).length, nm = (d.menus || []).filter((m) => m.shop === s.id).length;
    return h("li", {}, h("button", { class: "shopcard", type: "button", onclick: () => stockDialog(s, byId) },
      dot(s.color), h("span", { class: "shopname", text: s.name }), h("span", { class: "hint", text: `Besitzer ${s.owner} · ${n} ${n === 1 ? "Item" : "Items"} auf Lager${nm ? ` · ${nm} ${nm === 1 ? "Menü" : "Menüs"}` : ""}` }), h("span", { class: "tags" }, shopTags(s))));
  }))));
}

async function boughtView(body) {
  const m = await call("GET", "/api/shop/mine");
  body.append(h("section", { class: "panel" }, h("h2", { text: "Meine Käufe" }), m.bought.length ? h("ul", { class: "zlist" }, m.bought.map((o) =>
    h("li", {}, h("div", {}, h("strong", { text: `${o.qty}× ${o.item_name}` }), h("div", { class: "hint", text: `${o.shop_name} · ${fmt(o.total)} LC · ${MODE[o.mode]}${o.address ? " · Adresse: " + o.address : ""} · ${fmtDate(o.created_at)}` })), h("span", { class: "tag " + (o.status === "done" ? "ok" : o.status === "failed" || o.status === "refunded" ? "bad" : ""), text: STATUS[o.status] || o.status })))) : h("p", { class: "empty", text: "Du hast noch nichts online gekauft." })));
}

// ---------------------------------------------------------------- Verwaltung (Besitzer, Mitbesitzer, Admins)
async function manageView(body) {
  const items = (await api.items()).items;
  const byId = new Map(items.map((i) => [i.id, i]));
  const paint = async () => {
    const m = await call("GET", "/api/shop/mine");
    clear(body);
    if (!m.shops.length) { body.append(h("section", { class: "panel" }, h("p", { class: "empty", text: "Du gehörst zu keinem Laden. Admins können dich als Besitzer oder Mitbesitzer eintragen." }))); return; }
    m.shops.forEach((s) => body.append(shopPanel(s, m.cfg, items, byId, paint)));
  };
  await paint();
}

function shopPanel(s, cfg, items, byId, paint) {
  const act = async (fn, okMsg) => { try { await fn(); if (okMsg) toast(okMsg); await paint(); } catch (e) { toast(e.message, "bad"); } };
  const url = (p) => `/api/shop/${s.id}/${p}`;
  const color = h("input", { type: "color", value: s.color, "aria-label": "Ladenfarbe" });
  color.addEventListener("change", () => act(() => call("POST", url("update"), { color: color.value }), "Farbe gespeichert."));
  const head = h("div", { class: "shophead" }, color, h("h2", { text: s.name }), h("span", { class: "hint", text: `Konto „${s.account}“: ${fmt(s.balance)} LC` }), h("button", { class: "btn btn-small", type: "button", text: "Statistik …", onclick: () => statsDialog(s) }));

  const own = [];
  if (s.isOwner) {
    const chk = (label, key) => { const c = h("input", { type: "checkbox", checked: s[key] }); c.addEventListener("change", () => act(() => call("POST", url("update"), { [key]: c.checked }), "Gespeichert.")); return h("label", { class: "chip" }, c, " " + label); };
    own.push(
      h("div", { class: "chips", role: "group", "aria-label": "Übergabe" }, chk("Lieferung", "deliver"), chk("Abholung", "pickup")),
      h("div", { class: "row" },
        h("button", { class: "btn btn-small" + (s.online ? "" : " btn-primary"), type: "button", text: s.online ? "Onlineshop abschalten" : "Onlineshop aktivieren", onclick: () => act(() => call("POST", url("update"), { online: !s.online }), s.online ? "Onlineshop ist aus." : "Onlineshop ist an.") }),
        h("button", { class: "btn btn-small", type: "button", text: "Geld auszahlen …", onclick: () => payoutDialog(s, act, url) }),
        h("button", { class: "btn btn-small", type: "button", text: "Löhne auszahlen …", onclick: () => wagesDialog(s, act, url) }),
        h("button", { class: "btn btn-small", type: "button", text: "Lieferkosten …", onclick: () => formDialog("Lieferkosten", [
          { id: "pct", label: "Lieferaufpreis in % vom Warenwert (0 bis 200)", type: "number", value: s.delPct || 0 },
          { id: "min", label: "Mindestliefergebühr in LC (gilt, wenn der Aufpreis kleiner ist)", type: "number", value: s.delMin || 0 }], "Speichern",
          async (v) => { await call("POST", url("update"), { delPct: Math.floor(Number(v.pct) || 0), delMin: Math.floor(Number(v.min) || 0) }); toast("Gespeichert."); await paint(); }) }),
        h("button", { class: "btn btn-small", type: "button", text: "Adresse …", onclick: () => formDialog("Adresse des Ladens", [{ id: "address", label: "Wo finden Kunden deinen Laden? (z. B. Koordinaten, leer = keine Angabe)", value: s.address || "" }], "Speichern", async (v) => { await call("POST", url("update"), { address: v.address || "" }); toast("Gespeichert."); await paint(); }) })),
      h("div", { class: "row" }, h("button", { class: "btn btn-small", type: "button", text: "Geräte kaufen …", onclick: () => devicesDialog(s, act) })),
      h("p", { class: "hint", text: `Adresse des Ladens: ${s.address || "nicht angegeben"}` }),
      h("p", { class: "hint", text: s.delPct || s.delMin ? `Lieferkosten: ${s.delPct || 0} % Aufpreis, mindestens ${s.delMin || 0} LC (nur bei Lieferung).` : "Lieferkosten: keine. Unter „Lieferkosten …“ kannst du Aufpreis und Mindestgebühr festlegen." }),
      h("div", { class: "row" },
        h("button", { class: "btn btn-small", type: "button", text: "Karten-Standort …", onclick: () => formDialog("Standort auf der Karte", [{ id: "locx", label: "X-Koordinate (leer lassen = nicht auf der Karte zeigen)", value: s.locx ?? "" }, { id: "locz", label: "Z-Koordinate", value: s.locz ?? "" }], "Speichern", async (v) => { await call("POST", url("update"), { locx: v.locx === "" ? null : v.locx, locz: v.locz === "" ? null : v.locz }); toast("Gespeichert."); await paint(); }) }),
        h("span", { class: "hint", text: s.locx == null ? "Noch nicht auf der Karte." : `Auf der Karte bei X ${s.locx}, Z ${s.locz}` })),
      h("p", { class: "hint", text: `Onlineshop: ${cfg.fee} LC Gebühr pro Tag vom Ladenkonto. Ist das Konto leer, schaltet er sich von selbst ab. Auszahlung auf dein Konto mit ${s.taxEff} % Steuer an die Bank.` }),
      h("div", {}, h("strong", { text: "Mitbesitzer: " }), s.members.length ? s.members.map((n) => h("span", { class: "tag" }, n + " ", h("button", { class: "link-btn", type: "button", "aria-label": `${n} entfernen`, text: "×", onclick: () => act(() => call("POST", url("members"), { name: n, remove: true })) }))) : h("span", { class: "muted", text: "keine" }), " ",
        h("button", { class: "btn btn-small", type: "button", text: "Mitbesitzer hinzufügen …", onclick: () => formDialog("Mitbesitzer hinzufügen", [{ id: "name", label: "Minecraft-Name" }], "Hinzufügen", async (v) => { await call("POST", url("members"), { name: v.name }); toast("Hinzugefügt."); await paint(); }) })));
  }

  const stock = h("ul", { class: "zlist" });
  s.stock.slice().sort((a, b) => (byId.get(a.item)?.name || "").localeCompare(byId.get(b.item)?.name || "", "de")).forEach((r) => {
    const it = byId.get(r.item);
    if (!it) return;
    const q = h("input", { type: "number", min: "0", step: "1", value: String(r.qty), "aria-label": `Bestand ${it.name}`, class: "numin" });
    const p = h("input", { type: "number", min: "1", step: "1", value: r.price ?? "", placeholder: "kein Kauf", "aria-label": `Online-Preis ${it.name}`, class: "numin wide" });
    const sp = h("input", { type: "number", min: "1", step: "1", value: r.store ?? "", placeholder: "wie online", "aria-label": `Ladenpreis ${it.name}`, class: "numin wide" });
    stock.append(h("li", {}, h("div", { class: "itemrow" }, h("div", { class: "slot mini-slot", "aria-hidden": "true" }, texNode(it, "ico")), h("strong", { text: it.name })),
      h("div", { class: "stockedit" }, h("label", {}, "Bestand ", q), h("label", {}, "Online-Preis (LC) ", p), h("label", {}, "Ladenpreis (LC) ", sp),
        h("button", { class: "btn btn-small", type: "button", text: "Speichern", onclick: () => act(() => call("POST", url("stock"), { item: r.item, qty: Math.floor(Number(q.value)), price: p.value === "" ? null : Number(p.value), storePrice: sp.value === "" ? null : Number(sp.value) }), "Gespeichert.") }),
        h("button", { class: "btn btn-small btn-danger", type: "button", text: "Entfernen", onclick: async () => { if (await confirmDialog({ title: "Eintrag entfernen?", message: `${it.name} aus dem Laden entfernen?`, confirmText: "Entfernen", danger: true })) act(() => call("POST", url("stock"), { item: r.item, remove: true })); } }))));
  });

  const search = h("input", { type: "search", placeholder: "Item hinzufügen: Name eingeben …", "aria-label": "Item hinzufügen", autocomplete: "off" });
  const results = h("ul", { class: "zlist pickres" });
  const plain = (x) => String(x).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  search.addEventListener("input", () => {
    clear(results);
    const q = plain(search.value.trim());
    if (q.length < 2) return;
    const rank = (nm) => { const p = plain(nm); return p === q ? 0 : p.startsWith(q) ? 1 : p.split(/[ _-]/).some((w) => w.startsWith(q)) ? 2 : 3; };
    items.filter((i) => plain(i.name).includes(q) && !s.stock.some((r) => r.item === i.id)).sort((a, b) => rank(a.name) - rank(b.name) || a.name.length - b.name.length || a.name.localeCompare(b.name, "de")).slice(0, 40).forEach((i) => results.append(h("li", {},
      h("div", { class: "itemrow" }, h("div", { class: "slot mini-slot", "aria-hidden": "true" }, texNode(i, "ico")), h("strong", { text: i.name })),
      h("button", { class: "btn btn-small", type: "button", text: "Hinzufügen", onclick: () => act(() => call("POST", url("stock"), { item: i.id, qty: 1, price: null }), `${i.name} hinzugefügt. Trage jetzt Bestand und Preis ein.`) }))));
  });

  const open = s.orders.filter((o) => o.status === "paid" || o.status === "waiting");
  const orders = h("div", {}, h("h3", { text: `Bestellungen${open.length ? ` (${open.length} offen)` : ""}` }), s.orders.length ? h("ul", { class: "zlist" }, s.orders.map((o) =>
    h("li", {}, h("div", {}, h("strong", { text: `${o.qty}× ${o.item_name} für ${o.buyer_name}` }), h("div", { class: "hint", text: `${fmt(o.total)} LC · ${MODE[o.mode]}${o.address ? " · Adresse: " + o.address : ""} · ${fmtDate(o.created_at)}` })),
      h("div", { class: "row" }, h("span", { class: "tag " + (o.status === "done" ? "ok" : o.status === "failed" || o.status === "refunded" ? "bad" : ""), text: STATUS[o.status] || o.status }),
        o.status === "paid" ? [
          h("button", { class: "btn btn-small btn-primary", type: "button", text: o.mode === "delivery" ? "Geliefert" : "Abgeholt", onclick: () => act(() => call("POST", `/api/shop/${s.id}/order/${o.id}`, { action: "done" }), "Als erledigt markiert.") }),
          h("button", { class: "btn btn-small btn-danger", type: "button", text: "Stornieren", onclick: async () => { if (await confirmDialog({ title: "Bestellung stornieren?", message: `${fmt(o.total)} LC gehen vom Ladenkonto zurück an ${o.buyer_name}.`, confirmText: "Stornieren und erstatten", danger: true })) act(() => call("POST", `/api/shop/${s.id}/order/${o.id}`, { action: "refund" }), "Erstattung läuft."); } })] : null)))) : h("p", { class: "empty", text: "Noch keine Online-Bestellungen." }));

  const menus = h("div", {}, h("h3", { text: "Menüs" }),
    (s.menus || []).length ? h("ul", { class: "zlist" }, s.menus.map((m) => h("li", {},
      h("div", {}, h("strong", { text: m.name }), h("div", { class: "hint", text: `${partsText(m, byId)} · ${m.price ? `online ${fmt(m.price)} LC` : "nicht online"}${m.store ? ` · im Laden ${fmt(m.store)} LC` : ""} · ${fmt(m.avail)} möglich` })),
      h("div", { class: "row" },
        h("button", { class: "btn btn-small", type: "button", text: "Bearbeiten", onclick: () => menuDialog(s, byId, m, act, url) }),
        h("button", { class: "btn btn-small btn-danger", type: "button", text: "Löschen", onclick: async () => { if (await confirmDialog({ title: "Menü löschen?", message: `„${m.name}“ löschen? Der Bestand bleibt.`, confirmText: "Löschen", danger: true })) act(() => call("POST", url("menu"), { menu: m.id, remove: true }), "Menü gelöscht."); } }))))) : h("p", { class: "empty", text: "Noch keine Menüs. Ein Menü bündelt mehrere Items zu einem Preis." }),
    h("button", { class: "btn btn-small btn-primary", type: "button", text: "+ Neues Menü", onclick: () => menuDialog(s, byId, null, act, url) }));
  return h("section", { class: "panel shoppanel" }, head, ...own, h("h3", { text: "Bestand" }), stock.children.length ? stock : h("p", { class: "empty", text: "Noch nichts im Bestand." }), search, results, menus, orders);
}

function wagesDialog(s, act, url) {
  openDialog((close) => {
    const area = h("textarea", { id: "wg-list", rows: "6", placeholder: "Eine Person pro Zeile, z. B.\nSteve 200\nAlex 150", "aria-label": "Löhne" });
    const info = h("p", { class: "hint" });
    const parse = () => area.value.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const m = /^(.+?)\s+(\d+)$/.exec(l); return m ? { name: m[1].trim(), amount: Number(m[2]) } : { bad: l }; });
    const upd = () => {
      const rows = parse(), bad = rows.find((r) => r.bad), sum = rows.reduce((a, r) => a + (r.amount || 0), 0), tax = Math.ceil(sum * s.taxEff / 100);
      info.textContent = bad ? `Zeile nicht lesbar: „${bad.bad}“. Schreibe Name, Leerzeichen, Betrag.` : rows.length ? `Löhne ${fmt(sum)} LC + ${fmt(tax)} LC Steuer (${s.taxEff} %, oben drauf) = ${fmt(sum + tax)} LC vom Ladenkonto. Frei: ${fmt(s.free)} LC.` : `Die Steuer (${s.taxEff} %) kommt oben auf die Löhne. Frei auf dem Ladenkonto: ${fmt(s.free)} LC.`;
    };
    area.addEventListener("input", upd); upd();
    const err = h("p", { class: "error-text", role: "alert" });
    const go = h("button", { class: "btn btn-primary", type: "button", text: "Löhne auszahlen" });
    go.addEventListener("click", async () => {
      err.textContent = "";
      const rows = parse();
      if (!rows.length || rows.some((r) => r.bad)) { err.textContent = "Bitte jede Zeile als „Name Betrag“ schreiben."; return; }
      go.disabled = true;
      try { await call("POST", url("wages"), { pays: rows }); toast("Löhne werden ausgezahlt."); close(); await act(async () => {}); }
      catch (e) { err.textContent = e.message; go.disabled = false; }
    });
    return h("div", { class: "panel", role: "document" }, h("h2", { text: "Löhne auszahlen" }),
      h("p", { class: "hint", text: "Das Ladenkonto zahlt jedem den Lohn. Die Steuer wird zusätzlich vom Ladenkonto an die Bank bezahlt." }),
      h("div", { class: "field" }, h("label", { for: "wg-list", text: "Name und Betrag (LC)" }), area), info, err,
      h("div", { class: "row" }, go, h("button", { class: "btn", type: "button", text: "Abbrechen", onclick: close })));
  });
}

function payoutDialog(s, act, url) {
  openDialog((close) => {
    const amount = h("input", { id: "po-amount", type: "number", min: "1", step: "1", inputmode: "numeric", max: String(Math.max(1, s.free)) });
    const info = h("p", { class: "hint" });
    const upd = () => { const a = Math.floor(Number(amount.value) || 0); const tax = Math.floor(a * s.taxEff / 100); info.textContent = a > 0 ? `Du bekommst ${fmt(a - tax)} LC, ${fmt(tax)} LC (${s.taxEff} %) gehen als Steuer an die Bank.` : `Steuer: ${s.taxEff} %. Frei auf dem Ladenkonto: ${fmt(s.free)} LC.`; };
    amount.addEventListener("input", upd); upd();
    const err = h("p", { class: "error-text", role: "alert" });
    const go = h("button", { class: "btn btn-primary", type: "button", text: "Auszahlen" });
    go.addEventListener("click", async () => {
      err.textContent = ""; go.disabled = true;
      try { await call("POST", url("payout"), { amount: Math.floor(Number(amount.value)) }); toast("Auszahlung läuft. Das Geld ist gleich auf deinem Konto."); close(); await act(async () => {}); }
      catch (e) { err.textContent = e.message; go.disabled = false; }
    });
    return h("div", { class: "panel", role: "document" }, h("h2", { text: "Geld auszahlen" }), h("p", { class: "muted", text: `Vom Ladenkonto „${s.account}“ auf dein privates Konto.` }),
      h("div", { class: "field" }, h("label", { for: "po-amount", text: "Betrag in LC" }), amount), info, err, h("div", { class: "row row-end" }, h("button", { class: "btn", type: "button", text: "Abbrechen", onclick: close }), go));
  });
}

// Geräte für den Laden: einmaliger Festpreis vom Ladenkonto, ein Admin richtet das Gerät danach ein.
function devicesDialog(s, act) {
  openDialog((close) => {
    const box = h("div", { class: "panel", role: "document" }, h("h2", { text: "Geräte kaufen" }),
      h("p", { class: "muted", text: `Einmaliger Festpreis, bezahlt vom Ladenkonto „${s.account}“. Danach richtet ein Admin das Gerät für dich ein.` }));
    const list = h("div");
    const load = async () => {
      let d;
      try { d = await call("GET", `/api/shop/${s.id}/device`); } catch (e) { clear(list); list.append(h("p", { class: "error-text", role: "alert", text: e.message })); return; }
      clear(list);
      const dev = (kind, name, text) => {
        const price = d.prices[kind];
        return h("div", { class: "row" }, h("div", {}, h("strong", { text: name }), h("div", { class: "hint", text })),
          h("button", { class: "btn btn-primary btn-small", type: "button", text: price > 0 ? `Kaufen für ${fmt(price)} LC` : "Nicht erhältlich", onclick: async () => {
            if (!(price > 0)) return toast("Dieses Gerät ist gerade nicht erhältlich.", "bad");
            if (!(await confirmDialog({ title: `${name} kaufen?`, message: `${fmt(price)} LC werden einmalig vom Ladenkonto abgebucht.`, confirmText: "Kaufen" }))) return;
            try { await call("POST", `/api/shop/${s.id}/device`, { kind }); toast("Gekauft. Ein Admin richtet das Gerät ein."); await load(); } catch (err) { toast(err.message, "bad"); }
          } }));
      };
      list.append(
        dev("hand", "Mobiles Kassensystem", "Kartenlesegerät fürs Inventar: kassieren und Online-Bestellungen sehen."),
        dev("block", "Kassenblock", "Stationäre Kasse mit Rechtsklick, von einem Admin aufgestellt."),
        h("h3", { text: "Bisherige Käufe" }),
        d.orders.length ? h("ul", { class: "zlist" }, d.orders.map((o) => h("li", {}, h("div", {}, h("strong", { text: o.kind === "hand" ? "Mobiles Kassensystem" : "Kassenblock" }), h("div", { class: "hint", text: `${fmt(o.price)} LC · ${fmtDate(o.created_at)} · von ${o.buyer}` })), h("span", { class: "tag" + (o.status === "done" ? " ok" : ""), text: o.status === "done" ? "Eingerichtet" : "Wartet auf Admin" })))) : h("p", { class: "hint", text: "Noch nichts gekauft." }));
    };
    load();
    box.append(list, h("div", { class: "row row-end" }, h("button", { class: "btn", type: "button", text: "Schließen", onclick: () => { close(); act(async () => {}); } })));
    return box;
  });
}

// ---------------------------------------------------------------- Admin: Läden und Gericht
export async function renderAdminShops(root) {
  const paint = async () => {
    const d = await call("GET", "/api/admin/shops");
    clear(root);
    const reload = async () => { try { await paint(); } catch (e) { toast(e.message, "bad"); } };
    const settings = h("section", { class: "panel" }, h("h2", { text: "Einstellungen für alle Läden" }),
      h("p", { class: "muted", text: `Standard-Steuer ${d.cfg.tax} % bei Auszahlungen · Onlineshop-Gebühr ${d.cfg.fee} LC pro Tag · Bankkonto „${d.cfg.bank}“` }),
      h("button", { class: "btn", type: "button", text: "Einstellungen ändern …", onclick: () => formDialog("Einstellungen", [
        { id: "tax", label: "Standard-Steuer bei Auszahlung in % (0 bis 90)", type: "number", value: d.cfg.tax },
        { id: "fee", label: "Onlineshop-Gebühr in LC pro Tag", type: "number", value: d.cfg.fee },
        { id: "bank", label: "Name des Bankkontos (bekommt Steuern und Gebühren)", value: d.cfg.bank }], "Speichern", async (v) => { await call("POST", "/api/admin/shopcfg", { tax: v.tax, fee: v.fee, bank: v.bank }); toast("Gespeichert."); await reload(); }) }));
    const create = h("button", { class: "btn btn-primary", type: "button", text: "Laden anlegen …", onclick: () => formDialog("Laden anlegen", [
      { id: "name", label: "Name des Ladens" }, { id: "color", label: "Farbe", type: "color", value: "#f4a62a" }, { id: "owner", label: "Besitzer (Minecraft-Name)" },
      { id: "account", label: "Bestehendes Konto (leer lassen = neues Konto mit dem Ladennamen)" }], "Anlegen", async (v) => { await call("POST", "/api/admin/shops", { name: v.name, color: v.color, owner: v.owner, account: v.account }); toast("Laden angelegt. Das Konto wird beim nächsten Abgleich im Spiel erstellt."); await reload(); }) });
    const list = d.shops.length ? h("ul", { class: "zlist" }, d.shops.map((s) => h("li", {},
      h("div", {}, h("strong", {}, dot(s.color), " " + s.name), h("div", { class: "hint", text: `Besitzer ${s.owner}${s.members.length ? ` · Mitbesitzer ${s.members.join(", ")}` : ""} · Konto „${s.account}“ ${fmt(s.balance)} LC · Steuer ${s.tax == null ? d.cfg.tax + " % (Standard)" : s.tax + " %"}` }), h("div", {}, shopTags(s))),
      h("div", { class: "row" },
        h("button", { class: "btn btn-small", type: "button", text: "Steuer …", onclick: () => formDialog(`Steuer für ${s.name}`, [{ id: "tax", label: "Steuer in % (leer = Standard)", type: "number", value: s.tax == null ? "" : s.tax }], "Speichern", async (v) => { await call("PUT", `/api/admin/shops/${s.id}`, { tax: Number.isNaN(v.tax) ? null : v.tax }); toast("Gespeichert."); await reload(); }) }),
        h("button", { class: "btn btn-small", type: "button", text: "Gerätegebühr …", onclick: () => formDialog(`Gerätegebühr für ${s.name}`, [{ id: "fee", label: "Gebühr des Kartenlesegeräts in % (leer = Standard)", type: "number", value: "" }], "Speichern", async (v) => { await call("PUT", `/api/admin/shops/${s.id}`, { readerFee: Number.isNaN(v.fee) ? null : v.fee }); toast("Gespeichert."); await reload(); }) }),
        h("button", { class: "btn btn-small", type: "button", text: "Besitzer …", onclick: () => formDialog(`Besitzer von ${s.name}`, [{ id: "owner", label: "Neuer Besitzer", value: s.owner }], "Speichern", async (v) => { await call("PUT", `/api/admin/shops/${s.id}`, { owner: v.owner }); toast("Gespeichert."); await reload(); }) }),
        h("button", { class: "btn btn-small", type: "button", text: "Umbenennen …", onclick: () => formDialog("Laden umbenennen", [{ id: "name", label: "Name", value: s.name }], "Speichern", async (v) => { await call("PUT", `/api/admin/shops/${s.id}`, { name: v.name }); toast("Gespeichert."); await reload(); }) }),
        h("button", { class: "btn btn-small btn-danger", type: "button", text: "Löschen", onclick: async () => { if (await confirmDialog({ title: "Laden löschen?", message: `„${s.name}“ mit allem Bestand löschen? Das Ladenkonto bleibt in der Bank bestehen.`, confirmText: "Löschen", danger: true })) { try { await call("DELETE", `/api/admin/shops/${s.id}`); toast("Gelöscht."); await reload(); } catch (e) { toast(e.message, "bad"); } } } })))))
      : h("p", { class: "empty", text: "Noch keine Läden." });
    const shops = h("section", { class: "panel" }, h("h2", { text: "Läden" }), h("p", { class: "muted" }, "Bestand, Farbe, Mitbesitzer und Bestellungen bearbeitest du unter ", h("a", { href: "#/laeden/mein", text: "Läden → Mein Laden" }), ". Als Admin siehst du dort alle Läden."), create, list);
    const open = d.court.filter((c) => c.status === "open");
    const court = h("section", { class: "panel" }, h("h2", { text: `Gericht${open.length ? ` (${open.length} offen)` : ""}` }), d.court.length ? h("ul", { class: "zlist" }, d.court.map((c) => h("li", {},
      h("div", {}, h("strong", { text: `${c.kind === "berufung" ? "Berufung" : "Verhandlung"}: ${c.player_name}` }), h("div", { class: "hint", text: `${c.note} · ${fmtDate(c.created_at)}${c.handled_by ? " · bearbeitet von " + c.handled_by : ""}` })),
      h("div", { class: "row" },
        c.status === "open" ? h("button", { class: "btn btn-small btn-primary", type: "button", text: "Erledigt", onclick: async () => { try { await call("POST", `/api/admin/court/${c.id}`, {}); await reload(); } catch (e) { toast(e.message, "bad"); } } }) : h("span", { class: "tag ok", text: "erledigt" }),
        h("button", { class: "btn btn-small btn-danger", type: "button", text: "Löschen", onclick: async () => {
          if (!(await confirmDialog({ title: "Buchung löschen?", message: `${c.kind === "berufung" ? "Berufung" : "Verhandlung"} von ${c.player_name} endgültig löschen?`, confirmText: "Löschen", danger: true }))) return;
          try { await call("DELETE", `/api/admin/court/${c.id}`); toast("Gelöscht."); await reload(); } catch (e) { toast(e.message, "bad"); }
        } }))))) : h("p", { class: "empty", text: "Noch keine Buchungen." }),
      d.court.some((c) => c.status !== "open") ? h("button", { class: "btn btn-small btn-danger", type: "button", text: "Alle erledigten löschen", onclick: async () => {
        if (!(await confirmDialog({ title: "Erledigte löschen?", message: "Alle erledigten Buchungen endgültig löschen? Offene bleiben.", confirmText: "Löschen", danger: true }))) return;
        try { await call("DELETE", "/api/admin/court"); toast("Gelöscht."); await reload(); } catch (e) { toast(e.message, "bad"); }
      } }) : null);
    root.append(settings, shops, court);
  };
  await paint();
}

// ---------------------------------------------------------------- Gericht buchen
export function courtButton(kind, label) {
  return h("button", { class: "btn btn-small btn-primary", type: "button", text: label, onclick: () => {
    if (!session.get()) { toast("Melde dich an, um zu buchen.", "bad"); location.hash = "#/konto"; return; }
    formDialog(label, [{ id: "note", label: "Worum geht es? (Namen, Fall, gewünschter Termin)" }], "Buchen", async (v) => {
      if (!v.note) throw new Error("Bitte kurz beschreiben, worum es geht.");
      await call("POST", "/api/court", { kind, note: v.note });
      toast("Gebucht. Die Admins im Spiel wurden benachrichtigt und melden sich bei dir.");
    });
  } });
}

// ---------------------------------------------------------------- Admin: Geräte (Einzahl-Block, Kartenlesegerät)
const DIM_NAMES = { overworld: "Oberwelt", nether: "Nether", the_end: "Ende" };
export async function renderAdminDevices(root) {
  const paint = async () => {
    const d = await call("GET", "/api/admin/devices");
    clear(root);
    const reload = async () => { try { await paint(); } catch (e) { toast(e.message, "bad"); } };
    const save = (patch) => call("POST", "/api/admin/devcfg", { rate: d.cfg.rate, fee: d.cfg.fee, blocks: d.cfg.blocks, ...patch });
    const settings = h("section", { class: "panel" }, h("h2", { text: "Einstellungen" }),
      h("p", { class: "muted", text: `Einzahlkurs ${d.cfg.rate} LC pro Emerald · Standardgebühr des Kartenlesegeräts ${d.cfg.fee} % (wird vom Betrag der Firma abgezogen und geht an das Bankkonto)` }),
      h("button", { class: "btn", type: "button", text: "Einstellungen ändern …", onclick: () => formDialog("Geräte-Einstellungen", [
        { id: "rate", label: "Einzahlkurs: LC pro Emerald", type: "number", value: d.cfg.rate },
        { id: "fee", label: "Standardgebühr des Kartenlesegeräts in % (0 bis 50)", type: "number", value: d.cfg.fee }], "Speichern", async (v) => { await save({ rate: v.rate, fee: v.fee }); toast("Gespeichert."); await reload(); }) }),
      h("p", { class: "hint", text: "Die Gebühr pro Laden stellst du unter „Läden & Gericht“ mit „Gerätegebühr …“ ein. Das Empfangskonto eines Kartenlesegeräts legst du im Spiel fest: Gerät in die Hand nehmen, Rechtsklick, „Empfangskonto festlegen“. Dieser Knopf erscheint nur für Admins." }));
    const blocks = h("section", { class: "panel" }, h("h2", { text: "Einzahl-Blöcke in der Bank" }),
      h("p", { class: "muted", text: "Nur freigeschaltete Befehlsblöcke zahlen Emeralds auf ein Geschäftskonto ein. Befehl im Block: /scriptevent lan:upload" }),
      d.cfg.blocks.length ? h("ul", { class: "zlist" }, d.cfg.blocks.map((b, i) => h("li", {}, h("div", {}, h("strong", { text: b.name || "Einzahl-Block" }), h("div", { class: "hint", text: `x ${b.x}, y ${b.y}, z ${b.z} · ${DIM_NAMES[b.dim] || b.dim}` })),
        h("button", { class: "btn btn-small btn-danger", type: "button", text: "Entfernen", onclick: async () => { if (await confirmDialog({ title: "Block entfernen?", message: "Dieser Block zahlt danach nicht mehr ein.", confirmText: "Entfernen", danger: true })) { try { await save({ blocks: d.cfg.blocks.filter((_, j) => j !== i) }); await reload(); } catch (e) { toast(e.message, "bad"); } } } })))) : h("p", { class: "empty", text: "Noch kein Einzahl-Block eingetragen." }),
      h("button", { class: "btn btn-primary", type: "button", text: "Einzahl-Block hinzufügen …", onclick: () => formDialog("Einzahl-Block hinzufügen", [
        { id: "name", label: "Name (optional)", placeholder: "z. B. Schalter 1" },
        { id: "x", label: "x", type: "number" }, { id: "y", label: "y", type: "number" }, { id: "z", label: "z", type: "number" },
        { id: "dim", label: "Dimension", options: [["overworld", "Oberwelt"], ["nether", "Nether"], ["the_end", "Ende"]] }], "Hinzufügen", async (v) => {
        if (![v.x, v.y, v.z].every(Number.isInteger)) throw new Error("Bitte ganze Koordinaten eintragen.");
        await save({ blocks: [...d.cfg.blocks, { x: v.x, y: v.y, z: v.z, dim: v.dim, name: v.name }] }); toast("Eingetragen."); await reload(); }) }),
      h("p", { class: "hint", text: "Tipp: Löst ein Admin einen nicht eingetragenen Block aus, zeigt der Chat die Koordinaten zum Übernehmen." }));
    const prices = h("section", { class: "panel" }, h("h2", { text: "Festpreise für Geräte und Bilder" }),
      h("p", { class: "muted", text: `Mobiles Kassensystem: ${fmt(d.cfg.price_hand || 0)} LC · Kassenblock: ${fmt(d.cfg.price_block || 0)} LC · Bild pro Karte: ${fmt(d.cfg.price_tile || 0)} LC · Kopierschutz pro Karte: ${fmt(d.cfg.price_protect || 0)} LC extra · Kopie pro Karte: ${fmt(d.cfg.price_copy || 0)} LC. Alles einmalig, das Geld geht an die Bank. Bei 0 ist ein Gerät nicht kaufbar.` }),
      h("button", { class: "btn", type: "button", text: "Preise ändern …", onclick: () => formDialog("Festpreise", [
        { id: "hand", label: "Mobiles Kassensystem in LC (einmalig)", type: "number", value: d.cfg.price_hand || 0 },
        { id: "block", label: "Kassenblock in LC (einmalig, teurer als das mobile Gerät)", type: "number", value: d.cfg.price_block || 0 },
        { id: "tile", label: "Bild: LC pro Karte (ein 2×2-Bild kostet das Vierfache)", type: "number", value: d.cfg.price_tile || 0 },
        { id: "protect", label: "Kopierschutz: Aufpreis in LC pro Karte", type: "number", value: d.cfg.price_protect || 0 },
        { id: "copy", label: "Kopie eines Bildes: LC pro Karte", type: "number", value: d.cfg.price_copy || 0 }], "Speichern", async (v) => {
        for (const x of [v.hand, v.block, v.tile, v.protect, v.copy]) if (!Number.isInteger(x) || x < 0) throw new Error("Bitte ganze Zahlen ab 0 eintragen.");
        await save({ price_hand: v.hand, price_block: v.block, price_tile: v.tile, price_protect: v.protect, price_copy: v.copy }); toast("Gespeichert."); await reload(); }) }));
    const openOrders = (d.orders || []).filter((o) => o.status === "open");
    const orders = h("section", { class: "panel" }, h("h2", { text: `Gerätebestellungen (${openOrders.length} offen)` }),
      (d.orders || []).length ? h("ul", { class: "zlist" }, d.orders.map((o) => h("li", {}, h("div", {}, h("strong", { text: `${o.kind === "hand" ? "Mobiles Kassensystem" : "Kassenblock"} für ${o.shop_name}` }), h("div", { class: "hint", text: `${fmt(o.price)} LC · bestellt von ${o.buyer} · ${fmtDate(o.created_at)}` })),
        o.status === "open" ? h("button", { class: "btn btn-small btn-primary", type: "button", text: "Erledigt", onclick: async () => { try { await call("POST", "/api/admin/devorder/" + o.id); toast("Als erledigt markiert."); await reload(); } catch (e) { toast(e.message, "bad"); } } }) : h("span", { class: "tag ok", text: "Erledigt" })))) : h("p", { class: "empty", text: "Noch keine Bestellungen." }),
      h("p", { class: "hint", text: "Mobiles Kassensystem: im Admin-Handy „Kartenleser geben“. Kassenblock: im Admin-Handy „Kassenblock geben“, aufstellen und mit Sneak plus Rechtsklick dem Laden zuweisen." }));
    const KIND = { upload: "Einzahlung", pay: "Kartenzahlung" };
    const log = h("section", { class: "panel" }, h("h2", { text: "Protokoll" }), d.log.length ? h("ul", { class: "zlist" }, d.log.map((e) => h("li", {},
      h("div", {}, h("strong", { text: `${KIND[e.kind] || e.kind}: ${fmt(e.amount)} LC` }), h("div", { class: "hint", text: `${e.account} · ${e.kind === "pay" ? `kassiert von ${e.player}, bezahlt von ${e.info}, Gebühr ${fmt(e.fee)} LC` : `${e.player}, ${e.info}`} · ${fmtDate(e.created_at)}` }))))) : h("p", { class: "empty", text: "Noch keine Einzahlungen oder Zahlungen." }));
    root.append(settings, prices, orders, blocks, log);
  };
  await paint();
}
