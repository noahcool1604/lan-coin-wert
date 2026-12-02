import { session } from "./api.js";
import { atlasReady } from "./fx.js";
import { h, clear, loadIconData } from "./ui.js";
import { renderList } from "./list.js";
import { renderAccount } from "./account.js";
import { renderAdmin } from "./admin.js";
import { renderZentrale } from "./zentrale.js";
import { renderDienste, renderWirtschaft, renderRechner, renderListe, featureOverview } from "./pages.js";

const main = document.getElementById("main");
const nav = document.getElementById("nav");
const footAdmin = document.getElementById("foot-admin");
let cleanup = null;

// Unterreiter der Seite "Preise"
const TABS = [
  ["list", "#/", "Items", "Preise – LAN-Coin Wert"],
  ["dienste", "#/dienste", "Dienste", "Dienste – LAN-Coin Wert"],
  ["wirtschaft", "#/wirtschaft", "Wirtschaft", "Wirtschaft – LAN-Coin Wert"],
  ["rechner", "#/rechner", "Rechner", "Rechner – LAN-Coin Wert"],
];

function currentUser() {
  const s = session.get();
  return s ? s.user : null;
}

function drawNav(route) {
  clear(nav);
  const u = currentUser();
  const link = (href, text, active) => h("a", { href, text, "aria-current": active ? "page" : undefined });
  const isPreise = TABS.some(([n]) => n === route);
  nav.append(link("#/", "Preise", isPreise), link("#/konto", u ? "Mein Konto" : "Anmelden", route === "konto"));
  clear(footAdmin);
  if (u && u.admin) footAdmin.append(h("a", { href: "#/zentrale", text: "Admin-Zentrale" }), " · ", h("a", { href: "#/admin", text: "Verwaltung" }));
}

function tabBar(route) {
  return h(
    "div",
    { class: "chips subtabs", role: "navigation", "aria-label": "Preise" },
    TABS.map(([n, href, text]) => h("a", { class: "chip", href, text, "aria-current": n === route ? "page" : undefined, "aria-pressed": String(n === route) }))
  );
}

async function route() {
  if (cleanup) {
    cleanup();
    cleanup = null;
  }
  const hash = location.hash || "#/";
  let name = "list";
  if (hash.startsWith("#/konto")) name = "konto";
  else if (hash.startsWith("#/zentrale")) name = "zentrale";
  else if (hash.startsWith("#/admin")) name = "admin";
  else if (hash.startsWith("#/liste/")) name = "liste";
  else for (const [n, href] of TABS) if (n !== "list" && hash.startsWith(href)) name = n;
  drawNav(name);
  const titles = Object.fromEntries(TABS.map(([n, , , t]) => [n, t]));
  document.title = titles[name] || (name === "liste" ? "Geteilte Liste – LAN-Coin Wert" : name === "konto" ? "Konto – LAN-Coin Wert" : name === "zentrale" ? "Admin-Zentrale – LAN-Coin Wert" : "Verwaltung – LAN-Coin Wert");
  if (name === "list") await renderList(main);
  else if (name === "dienste") renderDienste(main);
  else if (name === "wirtschaft") renderWirtschaft(main);
  else if (name === "rechner") await renderRechner(main);
  else if (name === "liste") await renderListe(main, hash.slice(8).replace(/[^a-f0-9]/g, ""));
  else if (name === "konto") {
    cleanup = await renderAccount(main, { onAuthChange: () => { drawNav("konto"); } });
    if (!session.get()) main.append(featureOverview());
  } else if (name === "zentrale") cleanup = await renderZentrale(main);
  else await renderAdmin(main);
  if (titles[name]) main.prepend(tabBar(name));
  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", route);
await Promise.all([loadIconData(), atlasReady]);
route();

if ("serviceWorker" in navigator) {
  const reg = () => navigator.serviceWorker.register("sw.js").catch(() => {});
  if (document.readyState === "complete") reg(); else addEventListener("load", reg);
}
