import { session } from "./api.js";
import { h, clear, loadIconData } from "./ui.js";
import { renderList } from "./list.js";
import { renderAccount } from "./account.js";
import { renderAdmin } from "./admin.js";
import { renderDienste, renderWirtschaft, renderRechner, featureOverview } from "./pages.js";

const main = document.getElementById("main");
const nav = document.getElementById("nav");
const footAdmin = document.getElementById("foot-admin");
let cleanup = null;

const ROUTES = [
  ["list", "#/", "Liste", "LAN-Coin Wert"],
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
  const link = (href, text, name) => h("a", { href, text, "aria-current": route === name ? "page" : undefined });
  nav.append(...ROUTES.map(([n, href, text]) => link(href, text, n)), link("#/konto", u ? "Mein Konto" : "Anmelden", "konto"));
  clear(footAdmin);
  if (u && u.admin) footAdmin.append(h("a", { href: "#/admin", text: "Verwaltung" }));
}

async function route() {
  if (cleanup) {
    cleanup();
    cleanup = null;
  }
  const hash = location.hash || "#/";
  let name = "list";
  if (hash.startsWith("#/konto")) name = "konto";
  else if (hash.startsWith("#/admin")) name = "admin";
  else for (const [n, href] of ROUTES) if (n !== "list" && hash.startsWith(href)) name = n;
  drawNav(name);
  const titles = Object.fromEntries(ROUTES.map(([n, , , t]) => [n, t]));
  document.title = titles[name] || (name === "konto" ? "Konto – LAN-Coin Wert" : "Verwaltung – LAN-Coin Wert");
  if (name === "list") await renderList(main);
  else if (name === "dienste") renderDienste(main);
  else if (name === "wirtschaft") renderWirtschaft(main);
  else if (name === "rechner") await renderRechner(main);
  else if (name === "konto") {
    cleanup = await renderAccount(main, { onAuthChange: () => { drawNav("konto"); } });
    if (!session.get()) main.append(featureOverview());
  } else await renderAdmin(main);
  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", route);
await loadIconData();
route();
