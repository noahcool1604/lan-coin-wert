import { api } from "./api.js";
import { h, fmt, fmtDate } from "./ui.js";

const NS = "http://www.w3.org/2000/svg";
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  for (const c of kids) if (c) n.append(c);
  return n;
};

export function historyPanel(name) {
  const box = h("div", { class: "verlauf-chart" });
  const list = h("div", {});
  const tabs = h("div", { class: "chips" });
  let days = 30;

  const draw = (data) => {
    box.replaceChildren();
    list.replaceChildren();
    const pts = data.points || [];
    if (pts.length < 2) {
      box.append(h("p", { class: "empty", text: "Noch keine Verlaufsdaten. Sobald sich dein Kontostand ändert, erscheint hier die Kurve." }));
    } else {
      const W = 640, H = 220, L = 52, R = 12, T = 12, B = 26;
      const t0 = pts[0].t, t1 = pts[pts.length - 1].t || t0 + 1;
      let lo = Math.min(...pts.map((p) => p.b)), hi = Math.max(...pts.map((p) => p.b));
      if (lo === hi) { lo -= 1; hi += 1; }
      const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
      const x = (t) => L + ((t - t0) / Math.max(1, t1 - t0)) * (W - L - R);
      const y = (b) => T + (1 - (b - lo) / (hi - lo)) * (H - T - B);
      let d = "";
      pts.forEach((p, i) => { d += (i ? "L" : "M") + x(p.t).toFixed(1) + " " + y(p.b).toFixed(1) + " "; });
      // Treppenkurve: Kontostand bleibt bis zur nächsten Änderung gleich
      let step = "";
      pts.forEach((p, i) => { step += i ? `H${x(p.t).toFixed(1)}V${y(p.b).toFixed(1)}` : `M${x(p.t).toFixed(1)} ${y(p.b).toFixed(1)}`; });
      const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "verlauf-svg", role: "img", "aria-label": `Kontostand der letzten ${days} Tage` });
      for (let i = 0; i <= 4; i++) {
        const v = lo + ((hi - lo) * i) / 4, yy = y(v);
        svg.append(el("line", { x1: L, x2: W - R, y1: yy, y2: yy, class: "vgrid" }));
        const t = el("text", { x: L - 6, y: yy + 4, class: "vlabel", "text-anchor": "end" });
        t.textContent = fmt(Math.round(v));
        svg.append(t);
      }
      for (let i = 0; i <= 3; i++) {
        const tt = t0 + ((t1 - t0) * i) / 3;
        const t = el("text", { x: x(tt), y: H - 6, class: "vlabel", "text-anchor": i === 0 ? "start" : i === 3 ? "end" : "middle" });
        t.textContent = new Date(tt).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
        svg.append(t);
      }
      svg.append(el("path", { d: step + `V${H - B}H${x(pts[0].t).toFixed(1)}Z`, class: "varea" }));
      svg.append(el("path", { d: step, class: "vline", fill: "none" }));
      const last = pts[pts.length - 1];
      svg.append(el("circle", { cx: x(last.t), cy: y(last.b), r: 4, class: "vdot" }));
      box.append(svg);
    }
    const mv = data.moves || [];
    if (mv.length) {
      list.append(
        h("h3", { text: "Buchungen im Spiel" }),
        h("p", { class: "hint", text: "Einzahlungen, Auszahlungen und andere Änderungen, die nicht über die Webseite liefen." }),
        h("ul", { class: "history" }, mv.map((m) =>
          h("li", {}, h("div", {}, h("strong", { text: m.d > 0 ? "Einzahlung" : "Abbuchung" }), h("div", { class: "hint", text: fmtDate(new Date(m.t).toISOString()) })), h("div", { class: "amount " + (m.d > 0 ? "in" : "out"), text: `${m.d > 0 ? "+" : "−"}${fmt(Math.abs(m.d))}` }))
        ))
      );
    }
  };

  const load = async () => {
    try {
      const q = `/api/me/history?days=${days}` + (name ? `&name=${encodeURIComponent(name)}` : "");
      draw(await api.call("GET", q));
    } catch (e) {
      box.replaceChildren(h("p", { class: "error-text", text: e.message || "Verlauf konnte nicht geladen werden." }));
    }
  };
  const mk = (n, label) => h("button", { class: "btn btn-small", type: "button", text: label, onclick: () => { days = n; load(); } });
  tabs.append(mk(7, "7 Tage"), mk(30, "30 Tage"), mk(90, "90 Tage"), mk(365, "1 Jahr"));
  load();
  return h("section", { class: "panel" }, h("h2", { text: "Kontoverlauf" }), tabs, box, list);
}
