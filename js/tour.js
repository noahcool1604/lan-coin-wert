// Geführte Einführung: Spotlight auf einem Bereich der Seite, daneben eine kurze Erklärung.
// Die Seite ist während der Tour gesperrt, damit nichts aus Versehen geändert wird.
import { h } from "./ui.js";

const SEEN = "lancoin.tour";
const STEPS = [
  { route: "#/beitreten", sel: "#join-hero", title: "Willkommen", text: "Diese Tour zeigt dir in ein paar Schritten jede Seite der Website. Mit den Pfeiltasten oder den Knöpfen kommst du weiter, mit Esc brichst du ab." },
  { route: "#/", sel: "#q", title: "Preise suchen", text: "Tippe einen Gegenstand ein, zum Beispiel „Diamant“, und die Liste filtert sofort. Daneben sortierst du nach Name oder Wert." },
  { route: "#/", sel: ".chips[aria-label='Kategorie']", title: "Nach Kategorie filtern", text: "Mit diesen Knöpfen zeigst du nur Erze, Werkzeuge, Essen und so weiter." },
  { route: "#/", sel: ".slot-grid .slot", title: "Gegenstand antippen", text: "Jedes Feld ist ein Gegenstand. Die Zahl unten rechts ist sein Wert in LAN-Coins. Ein Klick öffnet die Details, auch mit dem Preis für einen ganzen Stapel." },
  { route: "#/rechner", sel: "#calc-item", title: "Rechner", text: "Such dir Gegenstände aus, stell die Menge ein, und der Rechner addiert alles zu einem Gesamtpreis." },
  { route: "#/laeden", sel: "main .panel", title: "Läden", text: "Hier siehst du die Läden der Spieler, was sie anbieten und was vorrätig ist." },
  { route: "#/bilder", sel: "main .panel", title: "Bilder an die Wand", text: "Lade ein Foto hoch (bis 5 × 5 Karten), ein Admin prüft es, danach bekommst du es als Wandbild ins Spiel. Dafür musst du angemeldet sein." },
  { route: "#/karte", sel: ".karte", title: "Karte", text: "Die Karte zeigt Läden und wichtige Orte der Welt. Mit der Maus oder dem Finger verschiebst und zoomst du sie." },
  { route: "#/ruhmeshalle", sel: "main .panel", title: "Ruhmeshalle", text: "Ranglisten der Spieler auf dem Server." },
  { route: "#/dienste", sel: "main .panel", title: "Dienste", text: "Hotels und Gericht mit ihren Preisen in LAN-Coins." },
  { route: "#/wirtschaft", sel: "main .panel", title: "Wirtschaft", text: "Richtwerte, damit der Einstieg auf dem Server fair bleibt." },
  { route: "#/konto", sel: "main .panel", title: "Konto", text: "Mit einem Code aus dem Spiel (Befehl /lan:login) meldest du dich an. Danach siehst du dein Guthaben, kannst überweisen und deinen Verlauf ansehen." },
  { route: "#/", sel: "#notruf-fab", title: "Notruf", text: "Im Notfall setzt du hier einen Notruf ab. Die Einsatzkräfte im Spiel bekommen ihn auf ihren Piepser." },
];

let st = null;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function find(sel) {
  for (let i = 0; i < 40; i++) {
    const el = document.querySelector(sel);
    if (el && el.getBoundingClientRect().width > 0) return el;
    await wait(100);
  }
  return null;
}

export function tourSeen() { try { return localStorage.getItem(SEEN) === "1"; } catch { return false; } }
function markSeen() { try { localStorage.setItem(SEEN, "1"); } catch { /* egal */ } document.getElementById("tour-fab")?.classList.remove("fresh"); }

function end(done) {
  if (!st) return;
  cancelAnimationFrame(st.raf);
  document.removeEventListener("keydown", st.key, true);
  st.root.remove();
  document.body.classList.remove("touring");
  const back = st.opener;
  st = null;
  if (done) markSeen();
  if (back && back.isConnected) back.focus();
}

async function show(i) {
  if (!st) return;
  i = Math.max(0, Math.min(STEPS.length - 1, i));
  const token = ++st.token;
  const s = STEPS[i];
  st.i = i;
  st.target = null;
  st.sel = s.sel;
  st.card.classList.add("swap");
  if (s.route && (location.hash || "#/") !== s.route) location.hash = s.route;
  const el = await find(s.sel);
  if (!st || token !== st.token) return;
  st.target = el;
  st.title.textContent = s.title;
  st.text.textContent = el ? s.text : s.text + " (Dieser Bereich ist gerade nicht sichtbar.)";
  st.count.textContent = `${i + 1} von ${STEPS.length}`;
  st.bar.style.setProperty("--p", String(((i + 1) / STEPS.length) * 100) + "%");
  st.prev.disabled = i === 0;
  st.next.textContent = i === STEPS.length - 1 ? "Fertig" : "Weiter";
  st.spot.classList.add("moving");
  setTimeout(() => st && st.spot.classList.remove("moving"), 450);
  if (el) el.scrollIntoView({ block: window.innerWidth < 700 ? "start" : "center", behavior: "smooth" });
  st.card.classList.remove("swap");
  st.next.focus({ preventScroll: true });
}

function frame() {
  if (!st) return;
  const { spot, card } = st;
  let target = st.target;
  const vw = window.innerWidth, vh = window.innerHeight;
  const cw = card.offsetWidth, ch = card.offsetHeight;
  // Die Seite baut sich manchmal nach dem Finden neu auf: dann das Ziel erneut suchen.
  if ((!target || !target.isConnected) && st.sel) {
    const again = document.querySelector(st.sel);
    if (again && again.getBoundingClientRect().width > 0) {
      target = st.target = again;
      again.scrollIntoView({ block: vw < 700 ? "start" : "center", behavior: "smooth" });
    } else target = null;
  }
  if (target && target.isConnected) {
    const r = target.getBoundingClientRect();
    const pad = 8;
    const top = Math.max(4, r.top - pad), left = Math.max(4, r.left - pad);
    spot.style.setProperty("top", top + "px");
    spot.style.setProperty("left", left + "px");
    spot.style.setProperty("width", Math.min(vw - left - 4, r.width + pad * 2) + "px");
    spot.style.setProperty("height", Math.min(r.height + pad * 2, vh * 0.8) + "px");
    spot.classList.remove("none");
    if (vw >= 700) {
      const bottom = Math.min(r.bottom + pad, top + vh * 0.8);
      let y = bottom + 14 + ch < vh ? bottom + 14 : r.top - pad - 14 - ch > 8 ? r.top - pad - 14 - ch : Math.max(8, vh - ch - 12);
      const x = Math.min(Math.max(8, r.left + r.width / 2 - cw / 2), vw - cw - 8);
      card.style.setProperty("top", y + "px");
      card.style.setProperty("left", x + "px");
    }
  } else {
    spot.classList.add("none");
    spot.style.setProperty("top", vh / 2 + "px");
    spot.style.setProperty("left", vw / 2 + "px");
    spot.style.setProperty("width", "0px");
    spot.style.setProperty("height", "0px");
    if (vw >= 700) { card.style.setProperty("top", Math.max(8, (vh - ch) / 2) + "px"); card.style.setProperty("left", Math.max(8, (vw - cw) / 2) + "px"); }
  }
  st.raf = requestAnimationFrame(frame);
}

export function startTour(from = 0) {
  if (st) return;
  const opener = document.activeElement;
  const spot = h("div", { class: "tour-spot none" });
  const title = h("h2", { class: "tour-title", id: "tour-title" });
  const text = h("p", { class: "tour-text" });
  const count = h("span", { class: "tour-count" });
  const bar = h("div", { class: "tour-bar", "aria-hidden": "true" }, h("span"));
  const prev = h("button", { class: "btn btn-small", type: "button", text: "Zurück", onclick: () => show(st.i - 1) });
  const next = h("button", { class: "btn btn-small btn-primary", type: "button", text: "Weiter", onclick: () => (st.i >= STEPS.length - 1 ? end(true) : show(st.i + 1)) });
  const skip = h("button", { class: "btn btn-small tour-skip", type: "button", text: "Beenden", onclick: () => end(false) });
  const card = h("div", { class: "tour-card swap", role: "dialog", "aria-labelledby": "tour-title", "aria-modal": "true" }, bar, title, text, h("div", { class: "tour-foot" }, count, h("div", { class: "row" }, skip, prev, next)));
  const root = h("div", { class: "tour" }, h("div", { class: "tour-shield" }), spot, card);
  document.body.append(root);
  document.body.classList.add("touring");
  const key = (e) => {
    if (e.key === "Escape") { e.preventDefault(); end(false); }
    else if (e.key === "ArrowRight") { e.preventDefault(); next.click(); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); if (!prev.disabled) prev.click(); }
    else if (e.key === "Tab") { const f = [skip, prev, next].filter((b) => !b.disabled); const k = f.indexOf(document.activeElement); e.preventDefault(); f[(k + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus(); }
  };
  document.addEventListener("keydown", key, true);
  st = { root, spot, card, title, text, count, bar, prev, next, key, opener, i: from, token: 0, target: null, raf: 0 };
  st.raf = requestAnimationFrame(frame);
  show(from);
}

// Schwebender Knopf unten links, bis die Tour einmal bis zum Ende gesehen wurde.
export function mountTour() {
  if (document.getElementById("tour-fab")) return;
  document.body.append(h("button", { id: "tour-fab", class: "tour-fab" + (tourSeen() ? "" : " fresh"), type: "button", "aria-label": "Einführung starten", text: "Tour", onclick: () => startTour(0) }));
}
