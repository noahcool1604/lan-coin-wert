import { session } from "./api.js";
import { h, clear, loadIconData } from "./ui.js";
import { renderList } from "./list.js";
import { renderAccount } from "./account.js";
import { renderAdmin } from "./admin.js";

const main = document.getElementById("main");
const nav = document.getElementById("nav");
const footAdmin = document.getElementById("foot-admin");
let cleanup = null;

function currentUser() {
  const s = session.get();
  return s ? s.user : null;
}

function drawNav(route) {
  clear(nav);
  const u = currentUser();
  const link = (href, text, name) => h("a", { href, text, "aria-current": route === name ? "page" : undefined });
  nav.append(link("#/", "Liste", "list"), link("#/konto", u ? "Mein Konto" : "Anmelden", "konto"));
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
  drawNav(name);
  document.title = { list: "LAN-Coin Wert", konto: "Konto – LAN-Coin Wert", admin: "Verwaltung – LAN-Coin Wert" }[name];
  if (name === "list") await renderList(main);
  else if (name === "konto") cleanup = await renderAccount(main, { onAuthChange: () => drawNav("konto") });
  else await renderAdmin(main);
  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", route);
await loadIconData();
route();
