
 // Bilder: Foto hochladen, Größe wählen. Ein Admin gibt es frei, danach kommt es als Item ins Spiel.
import { api, session } from "./api.js";
import { h, clear, fmt, fmtDate, toast, confirmDialog } from "./ui.js";

const call = (method, path, body) => api.call(method, path, body);
const TILE = 128;
const SIZES = [];
for (let c = 1; c <= 5; c++) for (let r = 1; r <= 5; r++) SIZES.push([c, r]);
SIZES.sort((a, b) => a[0] * a[1] - b[0] * b[1] || a[0] - b[0]);
const STATUS = { pending: "Wartet auf einen Admin", approved: "Freigegeben, wird um 0 Uhr eingebaut", delete_pending: "Wird entfernt", built: "Eingebaut, kommt nach dem Server-Update ins Inventar", given: "Im Inventar", rejected: "Abgelehnt" };

function poster(g, bits) {
  const d = g.getImageData(0, 0, TILE, TILE), p = d.data, lv = (1 << bits) - 1;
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
  const file = h("input", { id: "bild-datei", type: "file", accept: "image/*" });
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

  const paint = (cv, c, r) => {
    cv.width = c * TILE; cv.height = r * TILE;
    const g = cv.getContext("2d");
    g.fillStyle = "#101418"; g.fillRect(0, 0, cv.width, cv.height);
    if (!img) return g;
    g.imageSmoothingQuality = "high";
    const k = fit.value === "cover" ? Math.max(cv.width / img.width, cv.height / img.height) : Math.min(cv.width / img.width, cv.height / img.height);
    const dw = img.width * k, dh = img.height * k;
    g.drawImage(img, (cv.width - dw) / 2, (cv.height - dh) / 2, dw, dh);
    return g;
  };
  const refresh = () => {
    const [c, r] = dims();
    const g = paint(canvas, c, r);
    g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 2;
    for (let x = 1; x < c; x++) { g.beginPath(); g.moveTo(x * TILE, 0); g.lineTo(x * TILE, r * TILE); g.stroke(); }
    for (let y = 1; y < r; y++) { g.beginPath(); g.moveTo(0, y * TILE); g.lineTo(c * TILE, y * TILE); g.stroke(); }
    const total = ((info.priceTile || 0) + (protectBox.checked ? info.priceProtect || 0 : 0)) * c * r;
    priceTxt.textContent = info.priceTile > 0 ? `Dein Bild besteht aus ${c * r} ${c * r === 1 ? "Karte" : "Karten"}: ${c * r} × ${fmt(info.priceTile)} LC = ${fmt(total)} LC. Abgebucht wird erst, wenn ein Admin das Bild freigibt. Du brauchst dafür genug LAN-Coins.` : "Der Preis pro Karte ist noch nicht festgelegt.";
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
      const tiles = tilesOf(c, r);
      await call("POST", "/api/images", { title: t, cols: c, rows: r, tiles, protect: protectBox.checked });
      toast("Antrag gesendet. Ein Admin prüft dein Bild.");
      title.value = ""; file.value = ""; img = null; protectBox.checked = false; refresh();
      await loadMine();
    } catch (e) { err.textContent = e.message; }
    send.disabled = false;
  });

  const loadMine = async () => {
    let d;
    try { d = await call("GET", "/api/images"); } catch (e) { clear(mine); mine.append(h("p", { class: "error-text", text: e.message })); return; }
    clear(mine);
    mine.append(h("h2", { text: "Meine Anträge" }), d.mine.length ? h("ul", { class: "zlist" }, d.mine.map((x) => h("li", {},
      h("div", {}, h("strong", { text: `${x.title} (${x.cols}×${x.rows})` }), h("div", { class: "hint", text: `${fmtDate(x.created)}${x.price ? ` · ${fmt(x.price)} LC bezahlt` : ""}${x.protect ? " · Kopierschutz" : ""}${x.reason ? " · " + x.reason : ""}` })),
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
      canvas, h("p", { class: "hint", text: "Die weißen Linien zeigen, wie das Bild auf die Karten verteilt wird." })),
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
        try { const t = await call("GET", `/api/images/${x.id}/preview`); clear(view); for (const u of t.tiles) view.append(h("img", { src: u, alt: x.title, width: "128", height: "128" })); shown = true; look.textContent = "Verbergen"; } catch (e) { toast(e.message, "bad"); }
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
