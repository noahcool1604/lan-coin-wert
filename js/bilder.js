
 // Bilder: Foto hochladen, Größe wählen. Ein Admin gibt es frei, danach kommt es als Item ins Spiel.
import { api, session } from "./api.js";
import { h, clear, fmt, fmtDate, toast, confirmDialog } from "./ui.js";
import { decodeGif } from "./gif.js";

const call = (method, path, body) => api.call(method, path, body);
const TILE = 128;
const SIZES = [];
for (let c = 1; c <= 5; c++) for (let r = 1; r <= 5; r++) SIZES.push([c, r]);
SIZES.sort((a, b) => a[0] * a[1] - b[0] * b[1] || a[0] - b[0]);
const STATUS = { pending: "Wartet auf einen Admin", approved: "Freigegeben, wird um 0 Uhr eingebaut", delete_pending: "Wird entfernt", built: "Eingebaut, kommt nach dem Server-Update ins Inventar", given: "Im Inventar", rejected: "Abgelehnt" };

// Vorschau einer Karte: Einzelbild oder Animation (senkrechter Streifen aus n Bildern, wie das Spiel ihn braucht)
export function tileView(url, frames, alt) {
  if (!(frames > 1)) return h("img", { src: url, alt, width: "128", height: "128" });
  const el = h("div", { class: "anim-tile", role: "img", "aria-label": alt + " (Animation)" });
  el.style.setProperty("--src", `url("${url}")`);
  el.style.setProperty("--n", String(frames));
  return el;
}

function poster(g, bits, w = TILE, hh = TILE) {
  const d = g.getImageData(0, 0, w, hh), p = d.data, lv = (1 << bits) - 1;
  for (let i = 0; i < p.length; i += 4) for (let k = 0; k < 3; k++) p[i + k] = Math.round((p[i + k] / 255) * lv) / lv * 255;
  g.putImageData(d, 0, 0);
}

export async function renderBilder(root) {
  clear(root);
  if (!session.get()) {
    root.append(h("section", { class: "panel" }, h("h1", { text: "Bilder" }), h("p", { text: "Melde dich an, um ein eigenes Bild für den Server zu beantragen." }), h("a", { class: "btn btn-primary", href: "#/konto", text: "Anmelden" })));
    return;
  }
  let info = { priceTile: 0 };
  try { info = await call("GET", "/api/images/info"); } catch { /* Preis bleibt unbekannt */ }
  let img = null;
  const title = h("input", { id: "bild-titel", type: "text", maxlength: "40", placeholder: "z. B. Skyline vom Spawn", autocomplete: "off" });
  const file = h("input", { id: "bild-datei", type: "file", accept: "image/*,.gif" });
  let anim = null, cur = 0, playT = 0;
  const animInfo = h("p", { class: "hint" });
  const size = { value: "1x1" };
  const fit = h("select", { id: "bild-modus" }, [["cover", "Zuschneiden: füllt die ganze Fläche"], ["contain", "Einpassen: zeigt das ganze Bild, mit Rand"]].map(([v, t]) => h("option", { value: v, text: t })));
  const canvas = h("canvas", { class: "bild-vorschau", "aria-label": "Vorschau des Bildes mit Kartenraster" });
  const priceTxt = h("p", { class: "hint" });
  const protectBox = h("input", { type: "checkbox", id: "bild-schutz" });
  protectBox.addEventListener("change", () => refresh());
  const gallery = h("section", { class: "panel" });
  const err = h("p", { class: "error-text", role: "alert" });
  const send = h("button", { class: "btn btn-primary", type: "button", text: "Antrag senden" });
  const mine = h("section", { class: "panel" });
  const dims = () => size.value.split("x").map(Number);

  // Bei einer Animation: wie viele Einzelbilder passen in diese Größe, und wie schnell? (Spiel: 20 Ticks pro Sekunde)
  const animPlan = (c, r) => {
    if (!anim) return null;
    // Alle Einzelbilder des GIFs werden übernommen (bis 60). Damit das Spiel wenig Speicher braucht,
    // sinkt dafür die Auflösung pro Karte: 128, 64, 32 oder 16 Pixel (Pixelbudget gesamt ca. 0,5 Mio.).
    const n = Math.max(1, Math.min(anim.frames.length, 60));
    const pick = Array.from({ length: n }, (_, i) => Math.floor((i * anim.frames.length) / n));
    const ticks = Math.max(1, Math.min(40, Math.round(anim.total / n / 50)));
    const tf = c * r * n;
    const res = tf * 128 * 128 <= 6e5 ? 128 : tf * 64 * 64 <= 6e5 ? 64 : tf * 32 * 32 <= 6e5 ? 32 : 16;
    return { n, pick, ticks, res };
  };
  const paint = (cv, c, r, src = img) => {
    cv.width = c * TILE; cv.height = r * TILE;
    const g = cv.getContext("2d");
    g.fillStyle = "#101418"; g.fillRect(0, 0, cv.width, cv.height);
    if (!src) return g;
    g.imageSmoothingQuality = "high";
    const k = fit.value === "cover" ? Math.max(cv.width / src.width, cv.height / src.height) : Math.min(cv.width / src.width, cv.height / src.height);
    const dw = src.width * k, dh = src.height * k;
    g.drawImage(src, (cv.width - dw) / 2, (cv.height - dh) / 2, dw, dh);
    return g;
  };
  const refresh = () => {
    const [c, r] = dims();
    const plan = animPlan(c, r);
    clearInterval(playT);
    if (plan) {
      cur %= plan.n;
      playT = setInterval(() => { if (!canvas.isConnected) { clearInterval(playT); return; } cur = (cur + 1) % plan.n; drawGrid(c, r, plan); }, plan.ticks * 50);
      animInfo.textContent = `Animation: ${plan.n} von ${anim.frames.length} Einzelbildern, ${(20 / plan.ticks).toFixed(1).replace(".", ",")} Bilder pro Sekunde, ${plan.res}×${plan.res} Pixel pro Karte${plan.res < 128 ? " (kleiner, damit das Spiel wenig Speicher braucht)" : ""}.`;
    } else animInfo.textContent = "";
    drawGrid(c, r, plan);
  };
  const drawGrid = (c, r, plan) => {
    const g = paint(canvas, c, r, plan ? anim.frames[plan.pick[cur % plan.n]] : img);
    g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 2;
    for (let x = 1; x < c; x++) { g.beginPath(); g.moveTo(x * TILE, 0); g.lineTo(x * TILE, r * TILE); g.stroke(); }
    for (let y = 1; y < r; y++) { g.beginPath(); g.moveTo(0, y * TILE); g.lineTo(c * TILE, y * TILE); g.stroke(); }
    const total = ((info.priceTile || 0) + (protectBox.checked ? info.priceProtect || 0 : 0)) * c * r;
    priceTxt.textContent = info.priceTile > 0 ? `Dein Bild besteht aus ${c * r} ${c * r === 1 ? "Karte" : "Karten"}: ${c * r} × ${fmt(info.priceTile)} LC = ${fmt(total)} LC. Abgebucht wird erst, wenn ein Admin das Bild freigibt. Du brauchst dafür genug LAN-Coins.` : "Der Preis pro Karte ist noch nicht festgelegt.";
  };
  const tilesAnim = (c, r, plan) => {
    const out = [];
    const fulls = plan.pick.map((fi) => { const f = document.createElement("canvas"); paint(f, c, r, anim.frames[fi]); return f; });
    const maxLen = 3e4 * plan.n + 18000;
    for (let y = 0; y < r; y++) for (let x = 0; x < c; x++) {
      const t = document.createElement("canvas");
      const res = plan.res;
      t.width = res; t.height = res * plan.n;
      const g = t.getContext("2d");
      fulls.forEach((f, i) => g.drawImage(f, x * TILE, y * TILE, TILE, TILE, 0, i * res, res, res));
      let url = t.toDataURL("image/png");
      for (const bits of [5, 4, 3, 2]) { if (url.length <= maxLen) break; poster(g, bits, plan.res, plan.res * plan.n); url = t.toDataURL("image/png"); }
      if (url.length > maxLen) throw new Error("Die Animation ist zu detailreich. Nimm ein einfacheres GIF, weniger Bilder oder eine kleinere Größe.");
      out.push(url);
    }
    return out;
  };
  const tilesOf = (c, r) => {
    const full = document.createElement("canvas");
    paint(full, c, r);
    const out = [];
    for (let y = 0; y < r; y++) for (let x = 0; x < c; x++) {
      const t = document.createElement("canvas");
      t.width = TILE; t.height = TILE;
      const g = t.getContext("2d");
      g.drawImage(full, x * TILE, y * TILE, TILE, TILE, 0, 0, TILE, TILE);
      let url = t.toDataURL("image/png");
      for (const bits of [5, 4, 3]) { if (url.length <= 90000) break; poster(g, bits); url = t.toDataURL("image/png"); }
      if (url.length > 95000) throw new Error("Das Bild ist zu detailreich. Nimm ein einfacheres Bild oder eine kleinere Größe.");
      out.push(url);
    }
    return out;
  };

  file.addEventListener("change", async () => {
    err.textContent = "";
    const f = file.files[0];
    if (!f) return;
    if (!f.type.startsWith("image/")) { err.textContent = "Das ist keine Bilddatei."; return; }
    if (f.size > 12e6) { err.textContent = "Die Datei ist zu groß (höchstens 12 MB)."; return; }
    anim = null; cur = 0;
    if (f.type === "image/gif" || /\.gif$/i.test(f.name)) {
      try {
        const frames = []; let total = 0;
        decodeGif(await f.arrayBuffer(), (rgba, w, hh, delay) => {
          // Jedes Einzelbild gleich verkleinern (höchstens 640 Pixel), damit der Speicher reicht
          const k = Math.min(1, 640 / Math.max(w, hh));
          const full = document.createElement("canvas"); full.width = w; full.height = hh;
          full.getContext("2d").putImageData(new ImageData(rgba, w, hh), 0, 0);
          let cv = full;
          if (k < 1) { cv = document.createElement("canvas"); cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(hh * k)); cv.getContext("2d").drawImage(full, 0, 0, cv.width, cv.height); }
          frames.push(cv); total += delay;
        });
        if (!frames.length) throw new Error("leer");
        img = frames[0];
        if (frames.length > 1) anim = { frames, total };
      } catch { img = null; err.textContent = "Das GIF lässt sich nicht öffnen."; }
      refresh();
      return;
    }
    try { img = await createImageBitmap(f); } catch { img = null; err.textContent = "Das Bild lässt sich nicht öffnen."; }
    refresh();
  });
  fit.addEventListener("change", refresh);
  send.addEventListener("click", async () => {
    err.textContent = "";
    if (!img) { err.textContent = "Wähle zuerst ein Bild."; return; }
    const t = title.value.trim();
    if (!t) { err.textContent = "Gib dem Bild einen Titel."; title.focus(); return; }
    const [c, r] = dims();
    send.disabled = true;
    try {
      const plan = animPlan(c, r);
      if (plan) {
        // GIF: erst den Antrag anlegen, dann jede Karte einzeln senden, zuletzt abschließen
        send.textContent = "Bereite Bilder vor …";
        await new Promise((ok) => setTimeout(ok, 30));
        const tiles = tilesAnim(c, r, plan);
        const start = await call("POST", "/api/images", { title: t, cols: c, rows: r, chunked: true, protect: protectBox.checked, frames: plan.n, ticks: plan.ticks });
        for (let i = 0; i < tiles.length; i++) {
          send.textContent = `Sende Karte ${i + 1} von ${tiles.length} …`;
          await call("POST", `/api/images/${start.id}/tile`, { idx: i, data: tiles[i] });
        }
        await call("POST", `/api/images/${start.id}/finish`, {});
      } else {
        await call("POST", "/api/images", { title: t, cols: c, rows: r, tiles: tilesOf(c, r), protect: protectBox.checked });
      }
      toast("Antrag gesendet. Ein Admin prüft dein Bild.");
      title.value = ""; file.value = ""; img = null; anim = null; protectBox.checked = false; refresh();
      await loadMine();
    } catch (e) { err.textContent = e.message; }
    send.textContent = "Antrag senden";
    send.disabled = false;
  });

  const loadMine = async () => {
    let d;
    try { d = await call("GET", "/api/images"); } catch (e) { clear(mine); mine.append(h("p", { class: "error-text", text: e.message })); return; }
    clear(mine);
    mine.append(h("h2", { text: "Meine Anträge" }), d.mine.length ? h("ul", { class: "zlist" }, d.mine.map((x) => h("li", {},
      h("div", {}, h("strong", { text: `${x.title} (${x.cols}×${x.rows}${x.frames > 1 ? ", Animation" : ""})` }), h("div", { class: "hint", text: `${fmtDate(x.created)}${x.price ? ` · ${fmt(x.price)} LC bezahlt` : ""}${x.protect ? " · Kopierschutz" : ""}${x.reason ? " · " + x.reason : ""}` })),
      h("div", { class: "row" }, h("span", { class: "tag" + (x.status === "rejected" ? " bad" : x.status === "pending" ? "" : " ok"), text: STATUS[x.status] || x.status }),
        h("button", { class: "btn btn-small btn-danger", type: "button", text: "Entfernen", onclick: async () => {
          const eingebaut = ["approved", "built", "given"].includes(x.status);
          if (!(await confirmDialog({ title: "Bild entfernen?", message: eingebaut ? `„${x.title}“ wird beim nächsten Update um 0 Uhr aus dem Pack entfernt. Karten im Inventar werden dann unbrauchbar. Bezahlte LAN-Coins gibt es nicht zurück.` : `„${x.title}“ wird gelöscht.`, confirmText: "Entfernen", danger: true }))) return;
          try { await call("POST", "/api/images/" + x.id + "/delete", {}); toast(eingebaut ? "Zum Entfernen vorgemerkt." : "Entfernt."); await loadMine(); } catch (e) { toast(e.message, "bad"); }
        } }))))) : h("p", { class: "empty", text: "Du hast noch kein Bild beantragt." }));
  };

  const wSel = h("select", { id: "bild-breite", "aria-label": "Breite in Karten" }, [1, 2, 3, 4, 5].map((n) => h("option", { value: String(n), text: `${n} breit` })));
  const hSel = h("select", { id: "bild-hoehe", "aria-label": "Höhe in Karten" }, [1, 2, 3, 4, 5].map((n) => h("option", { value: String(n), text: `${n} hoch` })));
  wSel.addEventListener("change", () => { size.value = `${wSel.value}x${hSel.value}`; refresh(); });
  hSel.addEventListener("change", () => { size.value = `${wSel.value}x${hSel.value}`; refresh(); });
  const prices = h("ul", { class: "zlist" });
  const paintPrices = () => {
    clear(prices);
    if (!(info.priceTile > 0)) { prices.append(h("li", {}, h("span", { text: "Der Preis ist noch nicht festgelegt." }))); return; }
    for (const [c, r] of [[1, 1], [2, 1], [2, 2], [3, 2], [3, 3], [4, 4], [5, 5]]) prices.append(h("li", {}, h("span", { text: `${c}×${r} Karten (${c * r} ${c * r === 1 ? "Karte" : "Karten"})` }), h("strong", { text: `${fmt(info.priceTile * c * r)} LC` })));
  };
  const step = (n, title, ...kids) => h("section", { class: "panel" }, h("h2", { text: `${n}. ${title}` }), ...kids);
  root.append(
    h("section", { class: "panel" }, h("h1", { text: "Bilder für den Server" }),
      h("p", { class: "lead", text: "Lade ein eigenes Bild hoch. Ein Admin prüft es und gibt es frei. Du bekommst es als Item und hängst es in Rahmen an die Wand. Große Bilder bestehen aus mehreren Karten, die du nebeneinander aufhängst." }),
      h("p", { class: "hint", text: "Ablauf: Antrag senden, Admin gibt frei (dabei zahlst du die LAN-Coins), der Server wird um 0 Uhr aktualisiert, danach liegt das Bild in deinem Inventar." })),
    step(1, "Bild auswählen", h("div", { class: "field" }, h("label", { for: "bild-datei", text: "Bilddatei" }), file), err),
    step(2, "Größe und Ausschnitt",
      h("div", { class: "row" }, h("div", { class: "field" }, h("label", { for: "bild-breite", text: "Breite" }), wSel), h("div", { class: "field" }, h("label", { for: "bild-hoehe", text: "Höhe" }), hSel)),
      h("div", { class: "field" }, h("label", { for: "bild-modus", text: "Anpassung" }), fit),
      canvas, h("p", { class: "hint", text: "Die weißen Linien zeigen, wie das Bild auf die Karten verteilt wird. Auch GIFs gehen: Sie laufen dann im Spiel als Animation an der Wand." }), animInfo),
    step(3, "Titel und Kosten",
      h("div", { class: "field" }, h("label", { for: "bild-titel", text: "Titel" }), title),
      h("div", { class: "field" }, h("label", { for: "bild-schutz" }, protectBox, ` Kopierschutz${info.priceProtect > 0 ? ` (+${fmt(info.priceProtect)} LC pro Karte)` : ""}`),
        h("p", { class: "hint", text: "Ohne Kopierschutz darf jeder Spieler dein Bild gegen Bezahlung kopieren. Mit Kopierschutz darfst nur du es kopieren." })),
      priceTxt, h("details", {}, h("summary", { text: "Preisliste ansehen" }), prices),
      h("div", { class: "row" }, send)),
    mine, gallery);
  paintPrices();
  const loadGallery = async () => {
    let d;
    try { d = await call("GET", "/api/images/gallery"); } catch (e) { clear(gallery); gallery.append(h("p", { class: "error-text", text: e.message })); return; }
    clear(gallery);
    gallery.append(h("h2", { text: "Bilder kopieren" }), h("p", { class: "hint", text: d.priceCopy > 0 ? `Eine Kopie kostet ${fmt(d.priceCopy)} LC pro Karte. Du bekommst sie ohne Neustart ins Inventar, sobald du online bist und Platz hast.` : "Der Kopie-Preis ist noch nicht festgelegt, Kopien sind gerade kostenlos." }));
    if (!d.items.length) { gallery.append(h("p", { class: "empty", text: "Es gibt noch keine eingebauten Bilder." })); return; }
    gallery.append(h("ul", { class: "zlist" }, d.items.map((x) => {
      const view = h("div", { class: "bild-gitter bild-c" + x.cols });
      let shown = false;
      const look = h("button", { class: "btn btn-small", type: "button", text: "Ansehen", onclick: async () => {
        if (shown) { clear(view); shown = false; look.textContent = "Ansehen"; return; }
        try { const t = await call("GET", `/api/images/${x.id}/preview`); clear(view); for (const u of t.tiles) view.append(tileView(u, x.frames, x.title)); shown = true; look.textContent = "Verbergen"; } catch (e) { toast(e.message, "bad"); }
      } });
      const copy = x.copyable ? h("button", { class: "btn btn-small btn-primary", type: "button", text: x.price > 0 ? `Kopie bestellen (${fmt(x.price)} LC)` : "Kopie bestellen", onclick: async () => {
        if (!(await confirmDialog({ title: "Kopie bestellen?", message: `„${x.title}“ von ${x.owner}: ${x.cols * x.rows} ${x.cols * x.rows === 1 ? "Karte" : "Karten"}${x.price > 0 ? `, ${fmt(x.price)} LC werden abgebucht` : ""}.`, confirmText: "Bestellen" }))) return;
        try { await call("POST", `/api/images/${x.id}/copy`); toast("Kopie bestellt. Sie kommt ins Inventar, sobald du online bist und Platz hast."); await loadGallery(); } catch (e) { toast(e.message, "bad"); }
      } }) : h("span", { class: "tag", text: "Kopierschutz" });
      return h("li", { class: "bild-zeile" }, h("div", {}, h("strong", { text: `${x.title} (${x.cols}×${x.rows})` }), h("div", { class: "hint", text: `von ${x.owner}${x.protect ? " · geschützt" : ""}${x.mine ? " · dein Bild" : ""}` })), h("div", { class: "row" }, (x.protect && !x.mine) ? h("span", { class: "hint", text: "Kopiergeschützt: keine Vorschau" }) : look, copy), view);
    })));
  };
  refresh();
  await loadMine();
  await loadGallery();
}
