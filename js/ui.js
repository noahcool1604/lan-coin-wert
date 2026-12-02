// Kleine Helfer. Alle Texte aus dem Backend werden ausschließlich per textContent eingesetzt,
// nie als HTML (Schutz gegen Cross-Site-Scripting).

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "dataset") Object.assign(el.dataset, v);
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, String(v));
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

// ---------- Zahlen und Daten ----------
const nf = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });
export const fmt = (n) => nf.format(n);

// Kurzform für die Stapelzahl im Slot: 12.500 -> "12,5k"
export function stackText(n) {
  if (n === null || n === undefined) return "?";
  if (n >= 1_000_000) return nf.format(Math.round(n / 10_000) / 100) + "M";
  if (n >= 10_000) return nf.format(Math.round(n / 100) / 10) + "k";
  return nf.format(n);
}

const df = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" });
export const fmtDate = (iso) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? df.format(t) : "";
};

// ---------- Hinweise ----------
export function toast(message, kind = "ok") {
  const box = document.getElementById("toasts");
  const t = h("div", { class: "toast " + kind, text: message });
  box.append(t);
  setTimeout(() => t.remove(), kind === "bad" ? 7000 : 4000);
}

// ---------- Dialoge ----------
export function openDialog(build) {
  const dlg = h("dialog");
  const close = () => {
    dlg.close();
    dlg.remove();
  };
  dlg.addEventListener("cancel", () => setTimeout(() => dlg.remove(), 0));
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) close();
  });
  dlg.append(build(close));
  document.body.append(dlg);
  dlg.showModal();
  return { dlg, close };
}

export function confirmDialog({ title, message, confirmText, danger = false }) {
  return new Promise((resolve) => {
    let answered = false;
    const { dlg } = openDialog((close) =>
      h(
        "div",
        { class: "panel", role: "document" },
        h("h2", { text: title }),
        h("p", { text: message }),
        h(
          "div",
          { class: "row row-end" },
          h("button", { class: "btn", type: "button", text: "Abbrechen", onclick: () => { answered = true; close(); resolve(false); } }),
          h("button", { class: "btn " + (danger ? "btn-danger" : "btn-primary"), type: "button", text: confirmText, onclick: () => { answered = true; close(); resolve(true); } })
        )
      )
    );
    dlg.addEventListener("close", () => {
      if (!answered) resolve(false);
    });
  });
}

// ---------- Icons ----------
let iconSet = new Set();
let nameToId = new Map();
export async function loadIconData() {
  try {
    const [icons, catalog] = await Promise.all([
      fetch("data/icons.json").then((r) => r.json()),
      fetch("data/catalog.json").then((r) => r.json()),
    ]);
    iconSet = new Set(icons);
    nameToId = new Map(catalog.map((c) => [c.name.toLowerCase(), c.id]));
    return catalog;
  } catch {
    return [];
  }
}
export function iconId(item) {
  const id = item.icon || nameToId.get(String(item.name).toLowerCase()) || "";
  return iconSet.has(id) ? id : "";
}
export function toneOf(item) {
  const s = (item.kategorie || item.name || "?").toLowerCase();
  let n = 0;
  for (const ch of s) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  return n % 8;
}
export const firstLetter = (name) => (String(name).trim()[0] || "?").toUpperCase();

export function iconImg(id, cls = "ico") {
  return h("img", { class: cls, src: `assets/icons/${id}.png`, alt: "", width: 16, height: 16, loading: "lazy" });
}

// ---------- Tooltip (wie im Spiel) ----------
const tip = () => document.getElementById("tip");
export function showTip(target, lines) {
  const t = tip();
  clear(t);
  t.append(h("span", { text: lines.name }));
  t.append(h("span", { class: "tip-val", text: lines.value }));
  if (lines.cat) t.append(h("span", { class: "tip-cat", text: lines.cat }));
  t.hidden = false;
  const r = target.getBoundingClientRect();
  const tw = t.offsetWidth;
  const th = t.offsetHeight;
  let x = r.left + r.width / 2 - tw / 2;
  let y = r.top - th - 10;
  if (y < 6) y = r.bottom + 10;
  x = Math.max(6, Math.min(x, window.innerWidth - tw - 6));
  t.style.left = x + "px";
  t.style.top = y + "px";
}
export function hideTip() {
  tip().hidden = true;
}
