// Karte: Läden, Orte der Admins und (für Angemeldete) die Spieler live. Ziehen = verschieben, Mausrad = zoomen.
import { api, session } from "./api.js";
import { h, clear, toast } from "./ui.js";

const NS = "http://www.w3.org/2000/svg";
const el = (t, a = {}, ...k) => { const n = document.createElementNS(NS, t); for (const [x, v] of Object.entries(a)) n.setAttribute(x, String(v)); for (const c of k) if (c) n.append(c); return n; };
const W = 900, H = 560;
const STEPS = [1, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 50000];
const PALETTE = { a: "#5d9c3f", b: "#3a5fcf", c: "#dbcf9a", d: "#7d7d7d", e: "#f4f8fa", f: "#2f6b2a", g: "#6b5230", h: "#7a5a3c", i: "#868080", j: "#9cc4f0", k: "#e8641a", l: "#b08a52", m: "#a05a3c", n: "#4a4a50", o: "#7a2e2e", p: "#9a9aa2", q: "#6f5a6f", r: "#d8d8d8", s: "#b8e0e8" };
const RGB = Object.fromEntries(Object.entries(PALETTE).map(([c, v]) => [c, [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)]]));
const DIMS = [["overworld", "Oberwelt"], ["nether", "Nether"], ["the_end", "Ende"]];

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
  let sel = null;
  const view = { x: 0, z: 0, s: 0.5 };
  let dead = false;
  let timer = null;
  let tick = 0;
  const tiles = new Map(); // "tx,tz" -> Canvas (16x16 Felder)
  let tileInfo = { step: 4, size: 64 };
  const canvas = h("canvas", { width: W, height: H, class: "karte-canvas", "aria-hidden": "true" });
  const ctx = canvas.getContext("2d");
  const loadTiles = async () => {
    try {
      const d = await api.call("GET", "/api/maptiles", undefined, false);
      tileInfo = { step: d.step, size: d.size };
      for (const t of d.tiles) {
        const cv = document.createElement("canvas");
        cv.width = 16; cv.height = 16;
        const c2 = cv.getContext("2d");
        const img = c2.createImageData(16, 16);
        for (let i = 0; i < 256; i++) {
          const rgb = RGB[t.c[i]];
          if (!rgb) continue;
          img.data[i * 4] = rgb[0]; img.data[i * 4 + 1] = rgb[1]; img.data[i * 4 + 2] = rgb[2]; img.data[i * 4 + 3] = 255;
        }
        c2.putImageData(img, 0, 0);
        tiles.set(t.tx + "," + t.tz, cv);
      }
      if (!dead) draw();
    } catch { /* Karte geht auch ohne Gelände */ }
  };

  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "karte-svg", role: "img", "aria-label": "Karte der Welt mit Läden, Orten und Spielern", tabindex: "0" });
  const info = h("div", { class: "karte-info", "aria-live": "polite" });
  const coord = h("span", { class: "hint", text: "" });
  const list = h("div");

  const pts = () => {
    const out = [];
    if (dim === "overworld") for (const s of data.shops) out.push([s.x, s.z]);
    for (const p of data.pois) if (p.dim === dim) out.push([p.x, p.z]);
    for (const p of data.players || []) if (p.dim === dim) out.push([p.x, p.z]);
    return out;
  };
  const fit = () => {
    const p = pts();
    if (dim === "overworld") for (const key of tiles.keys()) { const [tx, tz] = key.split(",").map(Number); p.push([tx * 64, tz * 64], [tx * 64 + 64, tz * 64 + 64]); }
    if (!p.length) { view.x = 0; view.z = 0; view.s = 0.5; return; }
    const xs = p.map((a) => a[0]), zs = p.map((a) => a[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    view.x = (x0 + x1) / 2; view.z = (z0 + z1) / 2;
    view.s = Math.min(4, Math.max(0.05, Math.min(W / (x1 - x0 + 240), H / (z1 - z0 + 240))));
  };
  const X = (x) => W / 2 + (x - view.x) * view.s;
  const Z = (z) => H / 2 + (z - view.z) * view.s;

  const show = (title, lines) => {
    sel = title;
    clear(info);
    info.append(h("strong", { text: title }), ...lines.map((l) => h("div", { class: "hint", text: l })));
  };
  const hit = (node, title, lines) => {
    node.setAttribute("class", (node.getAttribute("class") || "") + " clickable");
    node.addEventListener("click", (e) => { e.stopPropagation(); show(title, lines); });
    return node;
  };

  function drawTerrain() {
    ctx.clearRect(0, 0, W, H);
    if (dim !== "overworld") return;
    ctx.imageSmoothingEnabled = false;
    const size = tileInfo.size * view.s;
    for (const [key, cv] of tiles) {
      const [tx, tz] = key.split(",").map(Number);
      const px = X(tx * tileInfo.size), pz = Z(tz * tileInfo.size);
      if (px > W || pz > H || px + size < 0 || pz + size < 0) continue;
      ctx.drawImage(cv, px, pz, size + 0.5, size + 0.5);
    }
  }

  function draw() {
    drawTerrain();
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    svg.append(el("rect", { x: 0, y: 0, width: W, height: H, class: "karte-bg" }));
    const step = STEPS.find((s) => s * view.s >= 70) || STEPS[STEPS.length - 1];
    const gx0 = Math.floor((view.x - W / 2 / view.s) / step) * step, gx1 = view.x + W / 2 / view.s;
    const gz0 = Math.floor((view.z - H / 2 / view.s) / step) * step, gz1 = view.z + H / 2 / view.s;
    for (let x = gx0; x <= gx1; x += step) {
      svg.append(el("line", { x1: X(x), x2: X(x), y1: 0, y2: H, class: x === 0 ? "karte-axis" : "karte-grid" }));
      const t = el("text", { x: X(x) + 3, y: 12, class: "karte-lbl" }); t.textContent = x; svg.append(t);
    }
    for (let z = gz0; z <= gz1; z += step) {
      svg.append(el("line", { x1: 0, x2: W, y1: Z(z), y2: Z(z), class: z === 0 ? "karte-axis" : "karte-grid" }));
      const t = el("text", { x: 3, y: Z(z) - 3, class: "karte-lbl" }); t.textContent = z; svg.append(t);
    }
    const label = (x, z, text, dy = -12) => { const t = el("text", { x, y: z + dy, class: "karte-name", "text-anchor": "middle" }); t.textContent = text; svg.append(t); };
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
      const x = X(p.x), z = Z(p.z);
      svg.append(hit(el("circle", { cx: x, cy: z, r: 7, class: "karte-player" + (p.hidden ? " is-hidden" : "") }), p.name, [`Spieler · X ${p.x}, Y ${p.y}, Z ${p.z}`, p.hidden ? "Für andere versteckt (nur du und Admins sehen das)" : ""].filter(Boolean)));
      label(x, z, p.name, -13);
    }
    svg.append(el("circle", { cx: X(0), cy: Z(0), r: 3, class: "karte-origin" }));
  }

  function paintList() {
    clear(list);
    if (!data.loggedIn) { list.append(h("p", { class: "hint" }, "Melde dich an, um zu sehen, wo die Spieler gerade sind. ", h("a", { href: "#/konto", text: "Zum Login" }))); return; }
    const here = (data.players || []);
    list.append(h("h2", { text: "Spieler online" }), here.length
      ? h("ul", { class: "history" }, here.map((p) => h("li", {}, h("div", {}, h("strong", { text: p.name }), h("div", { class: "hint", text: `${DIMS.find(([k]) => k === p.dim)?.[1] || p.dim} · X ${p.x}, Y ${p.y}, Z ${p.z}` })), h("button", { class: "btn btn-small", type: "button", text: "Hinzoomen", onclick: () => { dim = p.dim; dimSel.value = dim; view.x = p.x; view.z = p.z; view.s = Math.max(view.s, 1.5); draw(); } }))))
      : h("p", { class: "empty", text: "Gerade keine Positionen. Entweder ist niemand online, oder der Server hat das aktualisierte Pack noch nicht." }));
    if (data.me) {
      const c = h("input", { type: "checkbox", checked: !!data.me.hidden });
      c.addEventListener("change", async () => {
        try { await api.call("POST", "/api/me/maphide", { hidden: c.checked }); data.me.hidden = c.checked; toast(c.checked ? "Dein Standort ist für andere versteckt." : "Dein Standort ist wieder sichtbar."); }
        catch (e) { c.checked = !c.checked; toast(e.message, "bad"); }
      });
      list.append(h("label", { class: "chip" }, c, " Meinen Standort für andere verstecken"));
    }
  }

  const dimSel = h("select", { "aria-label": "Dimension" }, DIMS.map(([k, t]) => h("option", { value: k, text: t })));
  dimSel.addEventListener("change", () => { dim = dimSel.value; fit(); draw(); });
  const zoom = (f, cx = W / 2, cz = H / 2) => {
    const bx = view.x + (cx - W / 2) / view.s, bz = view.z + (cz - H / 2) / view.s;
    view.s = Math.min(20, Math.max(0.03, view.s * f));
    view.x = bx - (cx - W / 2) / view.s; view.z = bz - (cz - H / 2) / view.s;
    draw();
  };
  const toSvg = (e) => { const r = svg.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
  let drag = null;
  svg.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, vx: view.x, vz: view.z, moved: false }; svg.setPointerCapture(e.pointerId); });
  svg.addEventListener("pointermove", (e) => {
    const [sx, sz] = toSvg(e);
    coord.textContent = `X ${Math.round(view.x + (sx - W / 2) / view.s)}, Z ${Math.round(view.z + (sz - H / 2) / view.s)}`;
    if (!drag) return;
    const r = svg.getBoundingClientRect();
    const dx = ((e.clientX - drag.x) / r.width) * W, dz = ((e.clientY - drag.y) / r.height) * H;
    if (Math.abs(dx) + Math.abs(dz) > 3) drag.moved = true;
    view.x = drag.vx - dx / view.s; view.z = drag.vz - dz / view.s;
    draw();
  });
  svg.addEventListener("pointerup", () => { drag = null; });
  svg.addEventListener("wheel", (e) => { e.preventDefault(); const [sx, sz] = toSvg(e); zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, sx, sz); }, { passive: false });
  svg.addEventListener("keydown", (e) => {
    const m = 60 / view.s;
    if (e.key === "+" || e.key === "=") zoom(1.25); else if (e.key === "-") zoom(0.8);
    else if (e.key === "ArrowLeft") { view.x -= m; draw(); } else if (e.key === "ArrowRight") { view.x += m; draw(); }
    else if (e.key === "ArrowUp") { view.z -= m; draw(); } else if (e.key === "ArrowDown") { view.z += m; draw(); } else return;
    e.preventDefault();
  });

  clear(root);
  root.append(
    h("section", { class: "panel" },
      h("h1", { text: "Karte" }),
      h("p", { class: "lead", text: "Läden, Orte der Admins und – wenn du angemeldet bist – die Spieler live. Das Gelände füllt sich von selbst, während Spieler die Welt erkunden. Ein Laden erscheint hier, sobald sein Besitzer unter „Mein Laden“ einen Karten-Standort einträgt." }),
      h("div", { class: "row" }, dimSel,
        h("button", { class: "btn btn-small", type: "button", text: "Näher", onclick: () => zoom(1.4) }),
        h("button", { class: "btn btn-small", type: "button", text: "Weiter weg", onclick: () => zoom(1 / 1.4) }),
        h("button", { class: "btn btn-small", type: "button", text: "Alles zeigen", onclick: () => { fit(); draw(); } }), coord),
      h("div", { class: "karte" }, canvas, svg),
      h("p", { class: "legend" }, h("i", { class: "sym sym-shop" }), " Laden  ", h("i", { class: "sym sym-poi" }), " Ort  ", h("i", { class: "sym sym-player" }), " Spieler"),
      info),
    h("section", { class: "panel" }, list));
  show("Tipp", ["Ziehen verschiebt die Karte, das Mausrad zoomt. Tippe auf einen Punkt für Details."]);
  fit(); draw(); paintList();
  loadTiles();

  const refresh = async () => {
    if (dead) return;
    try { const d = await api.call("GET", "/api/map"); data = d; if (++tick % 10 === 0) await loadTiles(); draw(); if (!list.querySelector("button:focus")) paintList(); } catch { /* beim nächsten Mal */ }
    if (!dead) timer = setTimeout(refresh, 6000);
  };
  timer = setTimeout(refresh, 6000);
  return () => { dead = true; clearTimeout(timer); };
}
