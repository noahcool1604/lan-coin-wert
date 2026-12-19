// Warenkorb: liegt im Browser (localStorage). Gekauft wird pro Laden in einer Zahlung.
import { api, session } from "./api.js";
import { h, clear, fmt, toast } from "./ui.js";
import { loadShops, stockFor, menuById } from "./shops.js";

const KEY = "lc-cart-v1";
const read = () => {
  try { const v = JSON.parse(localStorage.getItem(KEY) || "{}"); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch { return {}; }
};
const write = (c) => {
  try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* ohne Speicher bleibt der Korb leer */ }
  window.dispatchEvent(new Event("lc-cart"));
};

export function cartCount() {
  let n = 0;
  for (const s of Object.values(read())) for (const q of Object.values(s)) n += Number(q) || 0;
  return n;
}
export function cartAdd(shopId, itemId, qty) {
  const c = read();
  c[shopId] = c[shopId] || {};
  c[shopId][itemId] = Math.min(10000, (Number(c[shopId][itemId]) || 0) + qty);
  write(c);
}
function cartSet(shopId, itemId, qty) {
  const c = read();
  if (!c[shopId]) return;
  if (!(qty >= 1)) delete c[shopId][itemId]; else c[shopId][itemId] = Math.min(10000, Math.floor(qty));
  if (!Object.keys(c[shopId]).length) delete c[shopId];
  write(c);
}
function cartDrop(shopId) { const c = read(); delete c[shopId]; write(c); }

const dot = (color) => { const d = h("i", { class: "dot", "aria-hidden": "true" }); d.style.background = color; return d; };
const MODE = { delivery: "Lieferung", pickup: "Abholung" };

export async function renderCart(root) {
  clear(root);
  root.append(h("div", { class: "loading", text: "Lade Warenkorb …" }));
  let d, items;
  try { [d, items] = await Promise.all([loadShops(true), api.items()]); } catch (e) {
    clear(root);
    root.append(h("section", { class: "panel" }, h("p", { class: "error-text", role: "alert", text: e.message })));
    return;
  }
  const byId = new Map(items.items.map((i) => [i.id, i]));

  const block = (shop, lines) => {
    const modes = [["delivery", shop.deliver], ["pickup", shop.pickup]].filter(([, ok]) => ok).map(([m]) => m);
    let mode = modes[0];
    const addr = h("input", { type: "text", maxlength: "120", placeholder: "z. B. Koordinaten oder dein Haus", autocomplete: "off", "aria-label": "Lieferadresse" });
    const where = h("div");
    const err = h("p", { class: "error-text", role: "alert" });
    const showWhere = () => {
      clear(where);
      if (mode === "delivery") where.append(h("div", { class: "field" }, h("label", { text: "Lieferadresse" }), addr));
      else where.append(h("p", { class: "hint", text: shop.address ? `Abholadresse: ${shop.address}` : "Der Laden hat keine Abholadresse angegeben. Frag den Besitzer." }));
    };
    showWhere();
    let total = 0;
    let ok = true;
    const rows = Object.entries(lines).map(([itemId, qty]) => {
      if (itemId.startsWith("menu:")) {
        const m = menuById(itemId.slice(5));
        if (!m || m.shop !== shop.id || !m.price) { ok = false; return h("li", {}, h("strong", { text: m ? "Menü " + m.name : "Menü" }), h("span", { class: "tag bad", text: "nicht mehr online kaufbar" }), h("button", { class: "btn btn-small", type: "button", text: "Entfernen", onclick: () => { cartSet(shop.id, itemId, 0); draw(); } })); }
        if (qty > m.avail) ok = false;
        total += m.price * qty;
        const q = h("input", { type: "number", min: "1", max: String(Math.max(1, m.avail)), step: "1", value: String(qty), class: "numin", "aria-label": `Menge Menü ${m.name}` });
        q.addEventListener("change", () => { cartSet(shop.id, itemId, Number(q.value)); draw(); });
        const parts = m.parts.map((p) => `${p.qty}× ${byId.get(p.item)?.name || p.item}`).join(", ");
        return h("li", {},
          h("div", {}, h("strong", { text: "🍽 Menü " + m.name }), h("div", { class: "hint", text: `${parts} · ${fmt(m.price)} LC pro Menü · ${fmt(m.avail)} verfügbar${qty > m.avail ? " – so viele gibt es nicht mehr" : ""}` })),
          h("label", {}, "Menge ", q),
          h("div", { class: "amount", text: `${fmt(m.price * qty)} LC` }),
          h("button", { class: "btn btn-small", type: "button", text: "Entfernen", onclick: () => { cartSet(shop.id, itemId, 0); draw(); } }));
      }
      const it = byId.get(itemId);
      const entry = stockFor(itemId).find((e) => e.s.id === shop.id);
      const name = it ? it.name : itemId;
      if (!entry || !entry.price) { ok = false; return h("li", {}, h("strong", { text: name }), h("span", { class: "tag bad", text: "nicht mehr online kaufbar" }), h("button", { class: "btn btn-small", type: "button", text: "Entfernen", onclick: () => { cartSet(shop.id, itemId, 0); draw(); } })); }
      if (qty > entry.qty) ok = false;
      total += entry.price * qty;
      const cheaper = stockFor(itemId).filter((e) => e.s.id !== shop.id && e.s.online && e.price && e.price < entry.price).sort((a, b) => a.price - b.price)[0];
      const q = h("input", { type: "number", min: "1", max: String(entry.qty), step: "1", value: String(qty), class: "numin", "aria-label": `Menge ${name}` });
      q.addEventListener("change", () => { cartSet(shop.id, itemId, Number(q.value)); draw(); });
      return h("li", {},
        h("div", {}, h("strong", { text: name }), h("div", { class: "hint", text: `${fmt(entry.price)} LC pro Stück · ${fmt(entry.qty)} auf Lager${qty > entry.qty ? " – so viele gibt es nicht mehr" : ""}` }),
          cheaper ? h("div", { class: "hint cheaper", text: `Günstiger bei ${cheaper.s.name}: ${fmt(cheaper.price)} LC pro Stück` }) : null),
        h("label", {}, "Menge ", q),
        h("div", { class: "amount", text: `${fmt(entry.price * qty)} LC` }),
        h("button", { class: "btn btn-small", type: "button", text: "Entfernen", onclick: () => { cartSet(shop.id, itemId, 0); draw(); } }));
    });
    const radios = h("div", { class: "chips", role: "radiogroup", "aria-label": "Übergabe" }, modes.map((m) =>
      h("label", { class: "chip" }, h("input", { type: "radio", name: "mode-" + shop.id, value: m, checked: m === mode, onchange: () => { mode = m; showWhere(); } }), " " + MODE[m])));
    const go = h("button", { class: "btn btn-primary", type: "button", text: `Jetzt kaufen: ${fmt(total)} LC` });
    if (!ok || !modes.length) go.disabled = true;
    go.addEventListener("click", async () => {
      err.textContent = "";
      if (!session.get()) { location.hash = "#/konto"; return; }
      const address = mode === "delivery" ? addr.value.trim() : "";
      if (mode === "delivery" && !address) { err.textContent = "Bitte gib eine Lieferadresse an, zum Beispiel Koordinaten oder dein Haus."; return; }
      go.disabled = true;
      try {
        await api.call("POST", `/api/shop/${shop.id}/buymulti`, { items: Object.entries(lines).map(([item, qty]) => (item.startsWith("menu:") ? { menu: item.slice(5), qty } : { item, qty })), mode, address });
        cartDrop(shop.id);
        toast(`Gekauft bei ${shop.name}. Der Laden meldet sich bei dir.`);
        await loadShops(true).catch(() => {});
        draw();
      } catch (e) { err.textContent = e.message; go.disabled = false; }
    });
    return h("section", { class: "panel" },
      h("h2", {}, dot(shop.color), " " + shop.name),
      h("ul", { class: "zlist cartlist" }, rows),
      modes.length ? h("div", { class: "field" }, h("span", { class: "label", text: "Übergabe" }), radios) : h("p", { class: "error-text", text: "Dieser Laden bietet gerade keine Übergabe an." }),
      where, err,
      h("div", { class: "row row-end" }, h("button", { class: "btn", type: "button", text: "Korb leeren", onclick: () => { cartDrop(shop.id); draw(); } }), go));
  };

  function draw() {
    clear(root);
    const cart = read();
    const ids = Object.keys(cart).filter((id) => d.shops.some((s) => s.id === id));
    root.append(h("section", { class: "panel" }, h("h1", { text: "Warenkorb" }), h("p", { class: "lead", text: "Du bezahlst pro Laden einmal. Wenn ein anderer Laden dasselbe Item günstiger anbietet, steht das direkt dabei." })));
    if (!ids.length) {
      root.append(h("section", { class: "panel" }, h("p", { class: "empty", text: "Dein Warenkorb ist leer. Öffne ein Item oder einen Laden und wähle „In den Warenkorb“." }), h("a", { class: "btn btn-primary", href: "#/laeden", text: "Läden ansehen" })));
      return;
    }
    for (const id of ids) root.append(block(d.shops.find((s) => s.id === id), cart[id]));
  }
  draw();
}
