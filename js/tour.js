// Geführte Einführung: Spotlight auf einem Bereich der Seite, daneben eine kurze Erklärung.
// Die Seite ist während der Tour gesperrt, damit nichts aus Versehen geändert wird.
import { h } from "./ui.js";

const SEEN = "lancoin.tour";
const nav = (h) => `#nav a[href='${h}']`;
const sub = (h) => `.subtabs a[href='${h}']`;
const STEPS = [
  { route: "#/beitreten", sel: "#join-hero", title: "Willkommen", text: "Diese Tour zeigt dir jede Seite der Website. Wo ein Knopf markiert ist, klickst du ihn selbst, so lernst du, wo alles ist. Mit Esc brichst du ab." },
  { route: "#/beitreten", sel: nav("#/"), click: true, title: "Das Hauptmenü", text: "Oben ist das Hauptmenü. Klicke jetzt auf „Preise“." },
  { route: "#/", sel: "#q", title: "Preise suchen", text: "Tippe einen Gegenstand ein, zum Beispiel „Diamant“, und die Liste filtert sofort. Daneben sortierst du nach Name oder Wert." },
  { route: "#/", sel: ".chips[aria-label='Kategorie']", title: "Nach Kategorie filtern", text: "Mit diesen Knöpfen zeigst du nur Erze, Werkzeuge, Essen und so weiter." },
  { route: "#/", sel: ".slot-grid .slot", title: "Gegenstand antippen", text: "Jedes Feld ist ein Gegenstand. Die Zahl unten rechts ist sein Wert in LAN-Coins. Ein Klick öffnet die Details, auch mit dem Preis für einen ganzen Stapel." },
  { route: "#/", sel: sub("#/rechner"), click: true, title: "Unterseiten", text: "Unter dem Menü stehen die Unterseiten. Klicke auf „Rechner“." },
  { route: "#/rechner", sel: "#calc-item", title: "Rechner", text: "Such dir Gegenstände aus, stell die Menge ein, und der Rechner addiert alles zu einem Gesamtpreis." },
  { route: "#/rechner", sel: nav("#/laeden"), click: true, title: "Läden", text: "Klicke im Hauptmenü auf „Läden“." },
  { route: "#/laeden", sel: "main .panel", title: "Läden", text: "Hier siehst du die Läden der Spieler, was sie anbieten und was vorrätig ist." },
  { route: "#/laeden", sel: sub("#/bilder"), click: true, title: "Bilder", text: "Klicke auf „Bilder“." },
  { route: "#/bilder", sel: "main .panel", title: "Bilder an die Wand", text: "Lade ein Foto hoch (bis 5 × 5 Karten), ein Admin prüft es, danach bekommst du es als Wandbild ins Spiel. Dafür musst du angemeldet sein." },
  { route: "#/bilder", sel: nav("#/karte"), click: true, title: "Welt", text: "Klicke im Hauptmenü auf „Welt“." },
  { route: "#/karte", sel: ".karte", title: "Karte", text: "Die Karte zeigt Läden und wichtige Orte der Welt. Mit der Maus oder dem Finger verschiebst und zoomst du sie." },
  { route: "#/karte", sel: sub("#/ruhmeshalle"), click: true, title: "Ruhmeshalle", text: "Klicke auf „Ruhmeshalle“." },
  { route: "#/ruhmeshalle", sel: "main .panel", title: "Ruhmeshalle", text: "Ranglisten der Spieler auf dem Server." },
  { route: "#/ruhmeshalle", sel: nav("#/beitreten"), click: true, title: "Server", text: "Klicke im Hauptmenü auf „Server“." },
  { route: "#/beitreten", sel: sub("#/dienste"), click: true, title: "Dienste", text: "Klicke auf „Dienste“." },
  { route: "#/dienste", sel: "main .panel", title: "Dienste", text: "Hotels und Gericht mit ihren Preisen in LAN-Coins." },
  { route: "#/dienste", sel: sub("#/wirtschaft"), click: true, title: "Wirtschaft", text: "Klicke auf „Wirtschaft“." },
  { route: "#/wirtschaft", sel: "main .panel", title: "Wirtschaft", text: "Richtwerte, damit der Einstieg auf dem Server fair bleibt." },
  { route: "#/wirtschaft", sel: nav("#/konto"), click: true, title: "Konto", text: "Zum Schluss: Klicke oben rechts auf „Anmelden“ (oder „Mein Konto“)." },
  { route: "#/konto", sel: "main .panel", title: "Konto", text: "Mit einem Code aus dem Spiel (Befehl /lan:login) meldest du dich an. Danach siehst du dein Guthaben, kannst überweisen und deinen Verlauf ansehen." },
  { route: "#/konto", sel: "#notruf-fab", title: "Notruf", text: "Im Notfall setzt du hier einen Notruf ab. Die Einsatzkräfte im Spiel bekommen ihn auf ihren Piepser. Das war die Tour, viel Spaß!" },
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
  document.removeEventListener("click", st.onClick, true);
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
  st.click = false;
  st.shield.style.display = "";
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
  st.click = !!s.click;
  st.next.style.display = s.click ? "none" : "";
  st.shield.style.display = s.click && el ? "none" : "";
  if (s.click && el) st.card.classList.add("clickstep"); else st.card.classList.remove("clickstep");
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
    if (st.click) {
      const sl = left, stp = top, sw = Math.min(vw - left - 4, r.width + pad * 2), sh = Math.min(r.height + pad * 2, vh * 0.8);
      const [bt, bb, bl, br] = st.blocks;
      const put = (b, x, y, w, hh) => { b.style.setProperty("left", x + "px"); b.style.setProperty("top", y + "px"); b.style.setProperty("width", Math.max(0, w) + "px"); b.style.setProperty("height", Math.max(0, hh) + "px"); b.style.setProperty("display", "block"); };
      put(bt, 0, 0, vw, stp); put(bb, 0, stp + sh, vw, vh - stp - sh); put(bl, 0, stp, sl, sh); put(br, sl + sw, stp, vw - sl - sw, sh);
    }
    if (vw >= 700) {
      const bottom = Math.min(r.bottom + pad, top + vh * 0.8);
      let y = bottom + 14 + ch < vh ? bottom + 14 : r.top - pad - 14 - ch > 8 ? r.top - pad - 14 - ch : Math.max(8, vh - ch - 12);
      const x = Math.min(Math.max(8, r.left + r.width / 2 - cw / 2), vw - cw - 8);
      card.style.setProperty("top", y + "px");
      card.style.setProperty("left", x + "px");
    }
  } else {
    st.blocks.forEach((b) => b.style.setProperty("display", "none"));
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
  const shield = h("div", { class: "tour-shield" });
  const blocks = [0, 1, 2, 3].map(() => h("div", { class: "tour-block" }));
  const root = h("div", { class: "tour" }, shield, ...blocks, spot, card);
  document.body.append(root);
  document.body.classList.add("touring");
  const key = (e) => {
    if (e.key === "Escape") { e.preventDefault(); end(false); }
    else if (e.key === "ArrowRight") { e.preventDefault(); next.click(); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); if (!prev.disabled) prev.click(); }
    else if (e.key === "Tab") { const f = [skip, prev, next].filter((b) => !b.disabled); const k = f.indexOf(document.activeElement); e.preventDefault(); f[(k + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus(); }
  };
  document.addEventListener("keydown", key, true);
  const onClick = (e) => {
    if (!st || !st.click || !st.target || !st.target.contains(e.target)) return;
    const at = st.i;
    setTimeout(() => { if (st && st.i === at) show(at + 1); }, 60);
  };
  document.addEventListener("click", onClick, true);
  st = { root, spot, card, shield, blocks, onClick, click: false, title, text, count, bar, prev, next, key, opener, i: from, token: 0, target: null, raf: 0 };
  st.raf = requestAnimationFrame(frame);
  show(from);
}

export function mountTour() { /* kein schwebender Knopf mehr: Start über „Server → Beitreten“ */ }
