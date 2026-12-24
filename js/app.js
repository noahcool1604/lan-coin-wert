import { session } from "./api.js";
import { atlasReady } from "./fx.js";
import { packReady } from "./pack.js";
import { h, clear, loadIconData } from "./ui.js";
import { renderList } from "./list.js";
import { renderAccount } from "./account.js";
import { renderAdminHub } from "./adminhub.js";
import { renderLaeden } from "./shops.js";
import { renderNotifs, startNotifPoll, setBadge, badgeCount } from "./notifs.js";
import { startStatus } from "./status.js";
import { renderCart, cartCount } from "./cart.js";
import { renderKarte } from "./karte.js";
import { renderRuhm } from "./hof.js";
import { setLive } from "./live.js";
import { mountNotrufButton } from "./notruf.js";
import { renderEinsatz, einsatzMember } from "./einsatz.js";
import { renderBilder } from "./bilder.js";
import { renderBeitreten } from "./beitreten.js";
import { renderTutorials } from "./tutorials.js";
import { renderEvents, nextEventCard, mountEventBanner } from "./events.js";
import { renderDienste, renderWirtschaft, renderRechner, renderListe, featureOverview } from "./pages.js";

const main = document.getElementById("main");
const nav = document.getElementById("nav");
const footAdmin = document.getElementById("foot-admin");
let cleanup = null;
let enterT = 0;
let firstPaint = true;

// Unterreiter der Seite "Preise"
const TABS = [
  ["list", "#/", "Items", "Preise – LAN-Coin Wert"],
  ["beitreten", "#/beitreten", "Beitreten", "Beitreten – LAN-Coin Wert"],
  ["dienste", "#/dienste", "Dienste", "Dienste – LAN-Coin Wert"],
  ["wirtschaft", "#/wirtschaft", "Wirtschaft", "Wirtschaft – LAN-Coin Wert"],
  ["rechner", "#/rechner", "Rechner", "Rechner – LAN-Coin Wert"],
  ["laeden", "#/laeden", "Läden", "Läden – LAN-Coin Wert"],
  ["bilder", "#/bilder", "Bilder", "Bilder – LAN-Coin Wert"],
  ["karte", "#/karte", "Karte", "Karte – LAN-Coin Wert"],
  ["einsatz", "#/einsatz", "Einsatz", "Einsatz – LAN-Coin Wert"],
  ["ruhm", "#/ruhmeshalle", "Ruhmeshalle", "Ruhmeshalle – LAN-Coin Wert"],
  ["events", "#/events", "Events", "Events – LAN-Coin Wert"],
  ["tutorials", "#/tutorials", "Tutorials", "Video-Tutorials – LAN-Coin Wert"],
];
// Hauptmenü: jede Gruppe ist ein eigener Menüpunkt, ihre Unterseiten stehen darunter.
const GROUPS = [
  ["Preise", ["list", "rechner"]],
  ["Läden", ["laeden", "bilder"]],
  ["Welt", ["karte", "ruhm"]],
  ["Server", ["beitreten", "events", "tutorials", "dienste", "wirtschaft"]],
];
// Kurze Erklärung zu jeder Seite: steht unter den Reitern, damit man weiß, wo was ist.
const HINTS = {
  list: "Alle Gegenstände mit ihrem Wert in LAN-Coins. Suchen, filtern, antippen für Details.",
  rechner: "Mehrere Gegenstände zu einem Gesamtpreis zusammenrechnen.",
  laeden: "Die Läden der Spieler und was sie anbieten.",
  bilder: "Eigene Fotos als Wandbild ins Spiel bringen (Anmeldung nötig).",
  karte: "Grundstücke, Läden und wichtige Orte der Welt auf der Karte.",
  ruhm: "Ranglisten der Spieler.",
  beitreten: "So kommst du auf den Server.",
  events: "Termine und Aktionen auf dem Server.",
  tutorials: "Videos, die zeigen, wie Dinge auf dem Server gehen.",
  dienste: "Hotels und Gericht mit ihren Preisen.",
  wirtschaft: "Richtwerte, damit die Wirtschaft fair bleibt.",
};
const tabOf = (n) => TABS.find(([x]) => x === n);
const groupOf = (n) => GROUPS.find(([, ns]) => ns.includes(n));
let curName = "list";
let isEinsatz = false;
async function checkEinsatz() { isEinsatz = await einsatzMember(); drawNav(curName); }

function currentUser() {
  const s = session.get();
  return s ? s.user : null;
}

function drawNav(route) {
  clear(nav);
  const u = currentUser();
  const link = (href, text, active) => h("a", { href, text, "aria-current": active ? "page" : undefined });
  for (const [label, ns] of GROUPS) nav.append(link(tabOf(ns[0])[1], label, ns.includes(route)));
  if (isEinsatz) nav.append(link("#/einsatz", "Einsatz", route === "einsatz"));
  nav.append(link("#/konto", u ? "Mein Konto" : "Anmelden", route === "konto"));
  if (cartCount() > 0) nav.append(h("a", { href: "#/warenkorb", text: `Warenkorb (${cartCount()})`, "aria-current": route === "warenkorb" ? "page" : undefined }));
  if (u) { const a = h("a", { href: "#/benachrichtigungen", text: "Benachrichtigungen", "aria-current": route === "benachr" ? "page" : undefined }); nav.append(a); setBadge(badgeCount()); }
  clear(footAdmin);
  if (u && u.admin) footAdmin.append(h("a", { href: "#/admin", text: "Moderation" }));
}

function tabBar(route) {
  const g = groupOf(route);
  if (!g || g[1].length < 2) return document.createDocumentFragment();
  const frag = document.createDocumentFragment();
  frag.append(
    h(
      "div",
      { class: "chips subtabs", role: "navigation", "aria-label": g[0] },
      g[1].map(tabOf).map(([n, href, text]) => h("a", { class: "chip", href, text, title: HINTS[n] || "", "aria-current": n === route ? "page" : undefined, "aria-pressed": String(n === route) }))
    )
  );
  if (HINTS[route]) frag.append(h("p", { class: "subhint", text: HINTS[route] }));
  return frag;
}

async function route() {
  if (cleanup) {
    cleanup();
    cleanup = null;
  }
  const hash = location.hash || "#/";
  let name = "list";
  if (hash.startsWith("#/konto")) name = "konto";
  else if (hash.startsWith("#/zentrale") || hash.startsWith("#/admin")) name = "admin";
  else if (hash.startsWith("#/benachrichtigungen")) name = "benachr";
  else if (hash.startsWith("#/liste/")) name = "liste";
  else if (hash.startsWith("#/warenkorb")) name = "warenkorb";
  else for (const [n, href] of TABS) if (n !== "list" && hash.startsWith(href)) name = n;
  curName = name;
  setLive(null);
  drawNav(name);
  main.classList.toggle("wide", name === "admin");
  const titles = Object.fromEntries(TABS.map(([n, , , t]) => [n, t]));
  document.title = titles[name] || (name === "liste" ? "Geteilte Liste – LAN-Coin Wert" : name === "konto" ? "Konto – LAN-Coin Wert" : name === "benachr" ? "Benachrichtigungen – LAN-Coin Wert" : name === "warenkorb" ? "Warenkorb – LAN-Coin Wert" : "Admin – LAN-Coin Wert");
  if (name === "list") await renderList(main);
  else if (name === "beitreten") renderBeitreten(main);
  else if (name === "tutorials") await renderTutorials(main);
  else if (name === "events") await renderEvents(main);
  else if (name === "dienste") renderDienste(main);
  else if (name === "wirtschaft") renderWirtschaft(main);
  else if (name === "rechner") await renderRechner(main);
  else if (name === "laeden") await renderLaeden(main, hash.split("/")[2] || "");
  else if (name === "karte") cleanup = await renderKarte(main);
  else if (name === "ruhm") await renderRuhm(main);
  else if (name === "bilder") await renderBilder(main);
  else if (name === "einsatz") cleanup = await renderEinsatz(main);
  else if (name === "warenkorb") await renderCart(main);
  else if (name === "benachr") await renderNotifs(main);
  else if (name === "liste") await renderListe(main, hash.slice(8).replace(/[^a-f0-9]/g, ""));
  else if (name === "konto") {
    cleanup = await renderAccount(main, { onAuthChange: () => { drawNav("konto"); startNotifPoll(); checkEinsatz(); } });
    if (!session.get()) main.append(featureOverview());
  } else cleanup = await renderAdminHub(main);
  if (name === "list") { const ev = await nextEventCard(); if (ev) main.prepend(ev); }
  if (titles[name]) main.prepend(tabBar(name));
  mountEventBanner();
  // Live: Seiten ohne Eingabefelder laden sich alle paar Sekunden von selbst neu.
  // Neu zeichnen nur, wenn sich wirklich etwas geändert hat: erst abseits der Seite aufbauen, dann vergleichen und austauschen.
  const again = (fn) => async () => {
    const y = window.scrollY;
    const tmp = main.cloneNode(false);
    await fn(tmp);
    if (titles[name]) tmp.prepend(tabBar(name));
    if (tmp.innerHTML === main.innerHTML) return;
    main.replaceChildren(...tmp.childNodes);
    window.scrollTo(0, y);
  };
  if (name === "laeden") setLive(again((root) => renderLaeden(root, hash.split("/")[2] || "")));
  else if (name === "ruhm") setLive(again((root) => renderRuhm(root)));
  else if (name === "benachr") setLive(again((root) => renderNotifs(root)));
  window.scrollTo(0, 0);
  // Seitenwechsel: Inhalte blenden einmal weich ein (nicht bei den automatischen Auffrischungen)
  main.classList.remove("enter", "settled");
  void main.offsetWidth;
  // Beim ersten Öffnen kein Einblenden: sonst wirkt der Start wie ein Zucken.
  if (firstPaint) firstPaint = false; else main.classList.add("enter");
  clearTimeout(enterT);
  // Danach "settled": Einblend-Animationen laufen bei den automatischen Auffrischungen nicht noch einmal ab.
  enterT = setTimeout(() => { main.classList.remove("enter"); main.classList.add("settled"); }, 1100);
}

window.addEventListener("hashchange", route);
window.addEventListener("lc-cart", () => drawNav(curName));

// App installieren (Chrome/Android/Desktop) und Hinweis für iPhone
let installEv = null;
const foot = document.querySelector(".foot");
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installEv = e;
  const b = h("button", { class: "btn btn-small install-btn", type: "button", text: "Als App installieren", onclick: async () => { b.remove(); installEv.prompt(); installEv = null; } });
  foot.append(b);
});
window.addEventListener("appinstalled", () => { for (const b of document.querySelectorAll(".install-btn")) b.remove(); });
if (/iphone|ipad/i.test(navigator.userAgent) && !navigator.standalone) foot.append(h("p", { class: "hint", text: "Auf dem iPhone: Teilen-Symbol, dann „Zum Home-Bildschirm“, um die Seite als App zu starten." }));
await Promise.all([loadIconData(), atlasReady, packReady]);
route();
startStatus();
startNotifPoll();
mountNotrufButton();

checkEinsatz();

if ("serviceWorker" in navigator) {
  const reg = () => navigator.serviceWorker.register("sw.js").catch(() => {});
  if (document.readyState === "complete") reg(); else addEventListener("load", reg);
}
