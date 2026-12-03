// Ladenstatistik der letzten 30 Tage: Einnahmen online und per Kartenlesegerät.
import { api } from "./api.js";
import { h, fmt, openDialog } from "./ui.js";

const NS = "http://www.w3.org/2000/svg";
const el = (t, a = {}, ...k) => { const n = document.createElementNS(NS, t); for (const [x, v] of Object.entries(a)) n.setAttribute(x, String(v)); for (const c of k) if (c) n.append(c); return n; };

function chart(days) {
  const W = 640, H = 200, L = 46, R = 8, T = 10, B = 24;
  const max = Math.max(1, ...days.map((d) => d.online + d.reader));
  const bw = (W - L - R) / days.length;
  const y = (v) => T + (1 - v / max) * (H - T - B);
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "verlauf-svg", role: "img", "aria-label": "Einnahmen pro Tag der letzten 30 Tage" });
  for (let i = 0; i <= 3; i++) {
    const v = (max * i) / 3, yy = y(v);
    svg.append(el("line", { x1: L, x2: W - R, y1: yy, y2: yy, class: "vgrid" }));
    const t = el("text", { x: L - 6, y: yy + 4, class: "vlabel", "text-anchor": "end" });
    t.textContent = fmt(Math.round(v));
    svg.append(t);
  }
  days.forEach((d, i) => {
    const x = L + i * bw + 1, w = Math.max(1, bw - 2);
    const yo = y(d.online), yr = y(d.online + d.reader);
    if (d.online) svg.append(el("rect", { x, y: yo, width: w, height: H - B - yo, class: "bar-online" }));
    if (d.reader) svg.append(el("rect", { x, y: yr, width: w, height: yo - yr, class: "bar-reader" }));
  });
  [0, 14, 29].forEach((i) => {
    const dt = new Date(days[i].d + "T12:00:00Z");
    const t = el("text", { x: L + i * bw + bw / 2, y: H - 6, class: "vlabel", "text-anchor": i === 0 ? "start" : i === 29 ? "end" : "middle" });
    t.textContent = dt.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
    svg.append(t);
  });
  return svg;
}

export function statsDialog(shop) {
  openDialog((close) => {
    const body = h("div", { class: "loading", text: "Lade Statistik …" });
    api.call("GET", `/api/shop/${shop.id}/stats`).then((d) => {
      const tile = (label, value) => h("div", { class: "stat" }, h("strong", { text: value }), h("span", { class: "hint", text: label }));
      body.className = "";
      body.replaceChildren(
        h("div", { class: "stats-grid" },
          tile("Online eingenommen (30 Tage)", `${fmt(d.online.total)} LC`),
          tile("Per Kartenlesegerät (30 Tage)", `${fmt(d.reader.total)} LC`),
          tile("Bestellungen online", fmt(d.online.orders)),
          tile("Offene Bestellungen", fmt(d.open))),
        chart(d.days),
        h("p", { class: "legend" }, h("i", { class: "dot swatch-online" }), " Onlineshop  ", h("i", { class: "dot swatch-reader" }), " Kartenlesegerät (nach Gebühr)"),
        d.items.length ? h("div", {}, h("h3", { text: "Meistverkauft online" }), h("ul", { class: "history" }, d.items.map((i) =>
          h("li", {}, h("div", {}, h("strong", { text: i.name }), h("div", { class: "hint", text: `${fmt(i.qty)} Stück` })), h("div", { class: "amount in", text: `${fmt(i.total)} LC` }))))) : h("p", { class: "empty", text: "Noch keine Online-Verkäufe in den letzten 30 Tagen." }),
        h("p", { class: "hint", text: d.note }));
    }).catch((e) => { body.className = ""; body.replaceChildren(h("p", { class: "error-text", role: "alert", text: e.message })); });
    return h("div", { class: "panel", role: "document" }, h("h2", { text: `Statistik: ${shop.name}` }), body,
      h("div", { class: "row row-end" }, h("button", { class: "btn", type: "button", text: "Schließen", onclick: close })));
  });
}
