// Karte: Gelände von oben, Grundstücke, Läden, Orte der Admins und (für Angemeldete) die Spieler live.
// Ziehen = verschieben, Mausrad/Kneifen = zoomen. Infos und Spielerliste liegen über der Karte.
import { api } from "./api.js";
import { h, clear, toast } from "./ui.js";
import { COLORS, SHADE } from "./mappalette.js";
import { PLOT_COLORS } from "./grundstuecke.js";

const NS = "http://www.w3.org/2000/svg";
const el = (t, a = {}, ...k) => { const n = document.createElementNS(NS, t); for (const [x, v] of Object.entries(a)) n.setAttribute(x, String(v)); for (const c of k) if (c) n.append(c); return n; };
const W = 900, H = 560;
const STEPS = [1, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 50000];
const DIMS = [["overworld", "Oberwelt"], ["nether", "Nether"], ["the_end", "Ende"]];
const COARSE = { a: "#5d9c3f", b: "#3a5fcf", c: "#dbcf9a", d: "#7d7d7d", e: "#f4f8fa", f: "#2f6b2a", g: "#6b5230", h: "#7a5a3c", i: "#868080", j: "#9cc4f0", k: "#e8641a", l: "#b08a52", m: "#a05a3c", n: "#4a4a50", o: "#7a2e2e", p: "#9a9aa2", q: "#6f5a6f", r: "#d8d8d8", s: "#b8e0e8" };
const COARSE_RGB = Object.fromEntries(Object.entries(COARSE).map(([c, v]) => [c, [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)]]));
const DETAIL_MIN = 0.5; // ab diesem Zoom (Pixel pro Block) werden die feinen Kacheln geladen

export async function renderKarte(root) {
  clear(root);
  root.append(h("div", { class: "loading", text: "Lade Karte …" }));
  let data;
  try { data = await api.call("GET", "/api/map"); } catch (e) {
    clear(root);
    root.append(h("section", { class: "panel" }, h("p", { class: "error-text", role: "alert", text: e.message })));
    return null;
  }
  let dim = "overworld";
  const view = { x: 0, z: 0, s: 0.5 };
  let dead = false, timer = null, tick = 0, fitted = false;
  const coarse = new Map(); // "tx,tz" -> Canvas 16x16 (4 Blöcke pro Pixel)
  const fine = new Map();   // "tx,tz" -> Canvas 64x64 (1 Block pro Pixel) oder null (leer)
  const asked = new Set();
  const shown = new Map();  // Spieler -> angezeigte Position (gleitet zur echten)

  const canvas = h("canvas", { width: W, height: H, class: "karte-canvas", "aria-hidden": "true" });
  const ctx = canvas.getContext("2d");
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "karte-svg", role: "img", "aria-label": "Karte der Welt mit Läden, Orten und Spielern", tabindex: "0" });
  const coord = h("div", { class: "karte-coord", text: "" });
  const live = h("span", { class: "karte-live", text: "" });
  const liveBadge = (ok) => {
    const age = data && data.posAge;
    if (!ok) { live.textContent = "● Keine Verbindung zum Server"; live.className = "karte-live is-off"; }
    else if (age == null) { live.textContent = "● Der Server meldet keine Spielerpositionen"; live.className = "karte-live is-warn"; }
    else if (age > 60) { live.textContent = `● Positionen ${age} s alt – der Server meldet nicht`; live.className = "karte-live is-warn"; }
    else { live.textContent = `● Live · Positionen vor ${age} s`; live.className = "karte-live"; }
  };
  const info = h("div", { class: "karte-card", hidden: true, "aria-live": "polite" });
  const playersBox = h("div", { class: "karte-card karte-players" });
  const plotsBox = h("section", { class: "panel" });
  const plotLines = (p) => [`Besitzer: ${p.owner}`, `X ${p.x1} bis ${p.x2}, Z ${p.z1} bis ${p.z2} (${p.x2 - p.x1 + 1} × ${p.z2 - p.z1 + 1} Blöcke)`, p.note ? `Besondere Regel: ${p.note}` : "", data.plotRules ? "Hier gelten die Grundstücksregeln (unter der Karte)." : ""].filter(Boolean);
  const X = (x) => W / 2 + (x - view.x) * view.s;
  const Z = (z) => H / 2 + (z - view.z) * view.s;

  // ---------- Gelände laden
  const loadCoarse = async () => {
    try {
      const d = await api.call("GET", "/api/maptiles", undefined, false);
      for (const t of d.tiles) {
        const cv = document.createElement("canvas"); cv.width = 16; cv.height = 16;
        const c2 = cv.getContext("2d"), img = c2.createImageData(16, 16);
        for (let i = 0; i < 256; i++) { const rgb = COARSE_RGB[t.c[i]]; if (!rgb) continue; img.data.set([rgb[0], rgb[1], rgb[2], 255], i * 4); }
        c2.putImageData(img, 0, 0);
        coarse.set(t.tx + "," + t.tz, cv);
      }
      if (!fitted) { fitted = true; fit(); }
      draw();
    } catch { /* Karte geht auch ohne Gelände */ }
  };
  const makeFine = (c) => {
    const cv = document.createElement("canvas"); cv.width = 64; cv.height = 64;
    const c2 = cv.getContext("2d"), img = c2.createImageData(64, 64);
    let any = false;
    for (let i = 0; i < 4096; i++) {
      const rgb = COLORS[c[i]]; if (!rgb) continue;
      const f = SHADE[Number(c[4096 + i])] / 255;
      img.data.set([Math.floor(rgb[0] * f), Math.floor(rgb[1] * f), Math.floor(rgb[2] * f), 255], i * 4);
      any = true;
    }
    if (!any) return null;
    c2.putImageData(img, 0, 0);
    return cv;
  };
  let fineTimer = null;
  const wantFine = () => {
    clearTimeout(fineTimer);
    if (dim !== "overworld" || view.s < DETAIL_MIN) return;
    fineTimer = setTimeout(async () => {
      const x0 = Math.floor((view.x - W / 2 / view.s) / 64), x1 = Math.floor((view.x + W / 2 / view.s) / 64);
      const z0 = Math.floor((view.z - H / 2 / view.s) / 64), z1 = Math.floor((view.z + H / 2 / view.s) / 64);
      if ((x1 - x0 + 1) * (z1 - z0 + 1) > 250) return;
      let need = false;
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (!asked.has(x + "," + z)) need = true;
      if (!need) return;
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) asked.add(x + "," + z);
      try {
        const d = await api.call("GET", `/api/maptiles2?x0=${x0}&z0=${z0}&x1=${x1}&z1=${z1}`, undefined, false);
        for (const t of d.tiles) fine.set(t.tx + "," + t.tz, makeFine(t.c));
        if (!dead) draw();
      } catch { for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) asked.delete(x + "," + z); }
    }, 180);
  };

  const pts = () => {
    const out = [];
    if (dim === "overworld") {
      for (const s of data.shops) out.push([s.x, s.z]);
      for (const key of coarse.keys()) { const [tx, tz] = key.split(",").map(Number); out.push([tx * 64, tz * 64], [tx * 64 + 64, tz * 64 + 64]); }
    }
    for (const p of data.pois) if (p.dim === dim) out.push([p.x, p.z]);
    for (const p of data.plots || []) if (p.dim === dim) out.push([p.x1, p.z1], [p.x2 + 1, p.z2 + 1]);
    for (const p of data.players || []) if (p.dim === dim) out.push([p.x, p.z]);
    return out;
  };
  function fit() {
    const p = pts();
    if (!p.length) { view.x = 0; view.z = 0; view.s = 0.5; return; }
    const xs = p.map((a) => a[0]), zs = p.map((a) => a[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    view.x = (x0 + x1) / 2; view.z = (z0 + z1) / 2;
    view.s = Math.min(4, Math.max(0.05, Math.min(W / (x1 - x0 + 240), H / (z1 - z0 + 240))));
  }

  // ---------- Zeichnen
  function drawTerrain() {
    ctx.clearRect(0, 0, W, H);
    if (dim !== "overworld") return;
    ctx.imageSmoothingEnabled = false;
    const vis = (px, pz, size) => !(px > W || pz > H || px + size < 0 || pz + size < 0);
    const size = 64 * view.s;
    for (const [key, cv] of coarse) { const [tx, tz] = key.split(",").map(Number), px = X(tx * 64), pz = Z(tz * 64); if (vis(px, pz, size)) ctx.drawImage(cv, px, pz, size + 0.5, size + 0.5); }
    if (view.s >= DETAIL_MIN) for (const [key, cv] of fine) { if (!cv) continue; const [tx, tz] = key.split(",").map(Number), px = X(tx * 64), pz = Z(tz * 64); if (vis(px, pz, size)) ctx.drawImage(cv, px, pz, size + 0.5, size + 0.5); }
  }
  const show = (title, lines) => {
    clear(info);
    info.hidden = false;
    info.append(h("button", { class: "karte-x", type: "button", "aria-label": "Schließen", text: "×", onclick: () => { info.hidden = true; } }), h("strong", { text: title }), ...lines.map((l) => h("div", { class: "hint", text: l })));
  };
  // Das Ziehen fängt den Zeiger ein, deshalb kommt ein Klick immer am SVG an: dort nachsehen, was darunter liegt.
  const hits = new WeakMap();
  const hit = (node, title, lines) => {
    node.setAttribute("class", (node.getAttribute("class") || "") + " clickable");
    hits.set(node, () => show(title, lines));
    return node;
  };
  function draw() {
    drawTerrain();
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    svg.append(el("rect", { x: 0, y: 0, width: W, height: H, class: "karte-bg" }));
    const step = STEPS.find((s) => s * view.s >= 70) || STEPS[STEPS.length - 1];
    const gx0 = Math.floor((view.x - W / 2 / view.s) / step) * step, gx1 = view.x + W / 2 / view.s;
    const gz0 = Math.floor((view.z - H / 2 / view.s) / step) * step, gz1 = view.z + H / 2 / view.s;
    for (let x = gx0; x <= gx1; x += step) { svg.append(el("line", { x1: X(x), x2: X(x), y1: 0, y2: H, class: x === 0 ? "karte-axis" : "karte-grid" })); const t = el("text", { x: X(x) + 3, y: 12, class: "karte-lbl" }); t.textContent = x; svg.append(t); }
    for (let z = gz0; z <= gz1; z += step) { svg.append(el("line", { x1: 0, x2: W, y1: Z(z), y2: Z(z), class: z === 0 ? "karte-axis" : "karte-grid" })); const t = el("text", { x: 3, y: Z(z) - 3, class: "karte-lbl" }); t.textContent = z; svg.append(t); }
    const label = (x, z, text, dy = -12) => { const t = el("text", { x, y: z + dy, class: "karte-name", "text-anchor": "middle" }); t.textContent = text; svg.append(t); };
    // Grundstücke zuerst, damit Orte, Läden und Spieler darüber liegen
    for (const p of data.plots || []) {
      if (p.dim !== dim) continue;
      const x = X(p.x1), z = Z(p.z1), w = (p.x2 - p.x1 + 1) * view.s, d = (p.z2 - p.z1 + 1) * view.s;
      if (x > W || z > H || x + w < 0 || z + d < 0) continue;
      const c = (PLOT_COLORS[p.color] || PLOT_COLORS.gruen)[1];
      svg.append(hit(el("rect", { x, y: z, width: Math.max(w, 5), height: Math.max(d, 5), class: "karte-plot", fill: c, stroke: c }), p.name, plotLines(p)));
      if (w >= 60) label(x + w / 2, z + d / 2, p.name, 4);
    }
    for (const p of data.pois) {
      if (p.dim !== dim) continue;
      const x = X(p.x), z = Z(p.z);
      svg.append(hit(el("polygon", { points: `${x},${z - 9} ${x + 9},${z} ${x},${z + 9} ${x - 9},${z}`, class: "karte-poi" }), p.name, [`Ort · X ${p.x}, Y ${p.y}, Z ${p.z}`]));
      label(x, z, p.name);
    }
    if (dim === "overworld") for (const s of data.shops) {
      const x = X(s.x), z = Z(s.z);
      const r = el("rect", { x: x - 8, y: z - 8, width: 16, height: 16, class: "karte-shop" });
      r.setAttribute("fill", s.color);
      svg.append(hit(r, s.name, [`Laden · X ${s.x}, Z ${s.z}`, s.address ? `Adresse: ${s.address}` : "", s.online ? "Onlineshop aktiv" : ""].filter(Boolean)));
      label(x, z, s.name);
    }
    for (const p of data.players || []) {
      if (p.dim !== dim) continue;
      const pos = shown.get(p.name) || p;
      const x = X(pos.x), z = Z(pos.z);
      svg.append(hit(el("circle", { cx: x, cy: z, r: 7, class: "karte-player" + (p.hidden ? " is-hidden" : "") }), p.name, [`Spieler · X ${p.x}, Y ${p.y}, Z ${p.z}`, p.hidden ? "Für andere versteckt (nur du und Admins sehen das)" : ""].filter(Boolean)));
      label(x, z, p.name, -13);
    }
    svg.append(el("circle", { cx: X(0), cy: Z(0), r: 3, class: "karte-origin" }));
    wantFine();
  }

  // ---------- Spieler gleiten live zur neuen Position
  let anim = null;
  const glide = () => {
    if (anim) cancelAnimationFrame(anim);
    const step = () => {
      let moving = false;
      for (const p of data.players || []) {
        const s = shown.get(p.name);
        if (!s || s.dim !== p.dim) { shown.set(p.name, { x: p.x, z: p.z, dim: p.dim }); continue; }
        const dx = p.x - s.x, dz = p.z - s.z;
        if (Math.abs(dx) + Math.abs(dz) > 0.2) { s.x += dx * 0.12; s.z += dz * 0.12; moving = true; } else { s.x = p.x; s.z = p.z; }
      }
      draw();
      if (moving && !dead) anim = requestAnimationFrame(step); else anim = null;
    };
    step();
  };

  // ---------- Spielerliste (liegt über der Karte)
  function paintPlayers() {
    clear(playersBox);
    if (!data.loggedIn) { playersBox.append(h("strong", { text: "Spieler" }), h("p", { class: "hint" }, "Melde dich an, um zu sehen, wo die Spieler sind. ", h("a", { href: "#/konto", text: "Zum Login" }))); return; }
    const here = data.players || [];
    playersBox.append(h("strong", { text: `Spieler online (${here.length})` }),
      here.length ? h("ul", { class: "karte-list" }, here.map((p) => h("li", {}, h("button", { class: "link-btn", type: "button", text: p.name, onclick: () => { dim = p.dim; dimSel.value = dim; view.x = p.x; view.z = p.z; view.s = Math.max(view.s, 2); draw(); show(p.name, [`X ${p.x}, Y ${p.y}, Z ${p.z}`]); } }), h("span", { class: "hint", text: ` ${p.x}, ${p.z}` }))))
        : h("p", { class: "hint", text: "Gerade niemand online." }));
    if (data.me) {
      const c = h("input", { type: "checkbox", checked: !!data.me.hidden });
      c.addEventListener("change", async () => {
        try { await api.call("POST", "/api/me/maphide", { hidden: c.checked }); data.me.hidden = c.checked; toast(c.checked ? "Dein Standort ist für andere versteckt." : "Dein Standort ist wieder sichtbar."); }
        catch (e) { c.checked = !c.checked; toast(e.message, "bad"); }
      });
      playersBox.append(h("label", { class: "karte-hide" }, c, " Mich verstecken"));
    }
  }

  // ---------- Grundstücke: Regeln und Liste unter der Karte
  let plotsShown = "";
  function paintPlots() {
    const list = data.plots || [], sig = JSON.stringify([list, data.plotRules]);
    if (sig === plotsShown) return;
    plotsShown = sig;
    clear(plotsBox);
    plotsBox.append(h("h2", { text: `Grundstücke (${list.length})` }));
    if (data.plotRules) plotsBox.append(h("h3", { text: "Regeln auf Grundstücken" }), h("p", { class: "plot-rules", text: data.plotRules }));
    plotsBox.append(list.length
      ? h("ul", { class: "history" }, list.map((p) => h("li", {}, h("div", {},
        h("span", { class: "sym plot-" + p.color, "aria-hidden": "true" }), " ", h("strong", { text: p.name }),
        ...plotLines(p).slice(0, p.note ? 3 : 2).map((l) => h("div", { class: "hint", text: l }))),
      h("button", { class: "btn btn-small", type: "button", "aria-label": `${p.name} auf der Karte zeigen`, text: "Zeigen", onclick: () => {
        dim = p.dim; dimSel.value = dim; view.x = (p.x1 + p.x2 + 1) / 2; view.z = (p.z1 + p.z2 + 1) / 2;
        view.s = Math.min(8, W / (p.x2 - p.x1 + 1) / 2, H / (p.z2 - p.z1 + 1) / 2);
        draw(); show(p.name, plotLines(p)); svg.scrollIntoView({ block: "center" });
      } }))))
      : h("p", { class: "empty", text: "Es gibt noch keine Grundstücke." }));
  }

  // ---------- Bedienung
  const dimSel = h("select", { "aria-label": "Dimension" }, DIMS.map(([k, t]) => h("option", { value: k, text: t })));
  dimSel.addEventListener("change", () => { dim = dimSel.value; fit(); draw(); });
  const zoom = (f, cx = W / 2, cz = H / 2) => {
    const bx = view.x + (cx - W / 2) / view.s, bz = view.z + (cz - H / 2) / view.s;
    view.s = Math.min(24, Math.max(0.03, view.s * f));
    view.x = bx - (cx - W / 2) / view.s; view.z = bz - (cz - H / 2) / view.s;
    draw();
  };
  const toSvg = (e) => { const r = svg.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
  const ptrs = new Map();
  let pinch = 0, drag = null, downAt = null;
  svg.addEventListener("click", (e) => {
    if (downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return; // war Ziehen
    const open = hits.get(document.elementFromPoint(e.clientX, e.clientY));
    if (open) open();
  });
  svg.addEventListener("pointerdown", (e) => { downAt = [e.clientX, e.clientY]; ptrs.set(e.pointerId, e); svg.setPointerCapture(e.pointerId); if (ptrs.size === 1) drag = { x: e.clientX, y: e.clientY, vx: view.x, vz: view.z }; else { drag = null; pinch = 0; } });
  svg.addEventListener("pointermove", (e) => {
    const [sx, sz] = toSvg(e);
    coord.textContent = `X ${Math.round(view.x + (sx - W / 2) / view.s)}, Z ${Math.round(view.z + (sz - H / 2) / view.s)}`;
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, e);
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (pinch) { const r = svg.getBoundingClientRect(); zoom(d / pinch, (((a.clientX + b.clientX) / 2 - r.left) / r.width) * W, (((a.clientY + b.clientY) / 2 - r.top) / r.height) * H); }
      pinch = d; return;
    }
    if (!drag) return;
    const r = svg.getBoundingClientRect();
    view.x = drag.vx - (((e.clientX - drag.x) / r.width) * W) / view.s;
    view.z = drag.vz - (((e.clientY - drag.y) / r.height) * H) / view.s;
    draw();
  });
  const up = (e) => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = 0; if (!ptrs.size) drag = null; };
  svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);
  svg.addEventListener("wheel", (e) => { e.preventDefault(); const [sx, sz] = toSvg(e); zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, sx, sz); }, { passive: false });
  svg.addEventListener("keydown", (e) => {
    const m = 60 / view.s;
    if (e.key === "+" || e.key === "=") zoom(1.25); else if (e.key === "-") zoom(0.8);
    else if (e.key === "ArrowLeft") { view.x -= m; draw(); } else if (e.key === "ArrowRight") { view.x += m; draw(); }
    else if (e.key === "ArrowUp") { view.z -= m; draw(); } else if (e.key === "ArrowDown") { view.z += m; draw(); } else return;
    e.preventDefault();
  });

  clear(root);
  root.append(h("section", { class: "panel" },
    h("h1", { text: "Karte" }),
    h("p", { class: "lead", text: "Gelände von oben, Grundstücke (farbig), Läden, Orte und – wenn du angemeldet bist – die Spieler live. Ein Laden erscheint, sobald sein Besitzer unter „Mein Laden“ einen Karten-Standort einträgt." }),
    h("div", { class: "karte" }, canvas, svg,
      h("div", { class: "karte-bar" }, dimSel, live,
        h("button", { class: "btn btn-small", type: "button", "aria-label": "Näher", text: "+", onclick: () => zoom(1.4) }),
        h("button", { class: "btn btn-small", type: "button", "aria-label": "Weiter weg", text: "−", onclick: () => zoom(1 / 1.4) }),
        h("button", { class: "btn btn-small", type: "button", text: "Alles", onclick: () => { fit(); draw(); } })),
      h("div", { class: "karte-side" }, info, playersBox),
      coord)), plotsBox);
  paintPlots(); paintPlayers(); fit(); fitted = false; draw(); glide();
  loadCoarse();

  const refresh = async () => {
    if (dead) return;
    if (!document.hidden) {
      try { data = await api.call("GET", "/api/map?t=" + Date.now()); if (++tick % 30 === 0) loadCoarse(); paintPlots(); paintPlayers(); glide(); liveBadge(true); if (tick % 3 === 0) { asked.clear(); wantFine(); } } catch { liveBadge(false); }
    }
    if (!dead) timer = setTimeout(refresh, 2000);
  };
  timer = setTimeout(refresh, 1500);
  return () => { dead = true; clearTimeout(timer); clearTimeout(fineTimer); if (anim) cancelAnimationFrame(anim); };
}
