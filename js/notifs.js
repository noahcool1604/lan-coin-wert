// Benachrichtigungen: Überweisungen, Bestellungen, Gericht. Die Zahl in der Navigation zeigt Ungelesenes.
import { api, session } from "./api.js";
import { h, clear, fmtDate, toast } from "./ui.js";

let unread = 0;
export function setBadge(n) {
  unread = n;
  const a = document.querySelector('#nav a[href="#/benachrichtigungen"]');
  if (!a) return;
  const old = a.querySelector(".badge");
  if (old) old.remove();
  if (n > 0) a.append(h("span", { class: "badge", text: n > 99 ? "99+" : String(n), "aria-label": `${n} ungelesen` }));
}
export const badgeCount = () => unread;

let polling = false;
export function startNotifPoll() {
  const tick = async () => {
    if (!session.get() || document.hidden) return;
    try { const r = await api.call("GET", "/api/notifications/count"); setBadge(r.unread); } catch { /* offline: Zahl bleibt */ }
  };
  tick();
  if (polling) return;
  polling = true;
  setInterval(tick, 60000);
  document.addEventListener("visibilitychange", tick);
}

const KIND = { ueberweisung: "Überweisung", laden: "Laden", gericht: "Gericht" };

export async function renderNotifs(root) {
  clear(root);
  if (!session.get()) {
    root.append(h("section", { class: "panel" }, h("h1", { text: "Benachrichtigungen" }), h("p", { text: "Melde dich an, um deine Benachrichtigungen zu sehen." }), h("a", { class: "btn btn-primary", href: "#/konto", text: "Zur Anmeldung" })));
    return;
  }
  root.append(h("div", { class: "loading", text: "Lade Benachrichtigungen …" }));
  let d;
  try { d = await api.call("GET", "/api/notifications"); } catch (e) {
    clear(root);
    root.append(h("section", { class: "panel" }, h("p", { class: "error-text", role: "alert", text: e.message })));
    return;
  }
  const paint = (items) => {
    clear(root);
    const list = items.length
      ? h("ul", { class: "zlist notifs" }, items.map((n) => h("li", { class: "notif" + (n.read ? "" : " unread") },
        h("div", {}, h("strong", { text: KIND[n.kind] || "Hinweis" }), h("p", { class: "notif-text", text: n.text }), h("div", { class: "hint", text: fmtDate(n.createdAt) })),
        n.link ? h("a", { class: "btn btn-small", href: n.link, text: "Öffnen" }) : null)))
      : h("p", { class: "empty", text: "Keine Benachrichtigungen. Hier erscheinen erhaltene Überweisungen, Bestellungen in deinem Laden und Rückmeldungen zum Gericht." });
    const clearBtn = h("button", { class: "btn btn-small", type: "button", text: "Gelesene löschen", onclick: async () => {
      try { await api.call("POST", "/api/notifications/clear", {}); paint(items.filter((n) => !n.read)); toast("Gelesene Benachrichtigungen gelöscht."); } catch (e) { toast(e.message, "bad"); }
    } });
    root.append(h("section", { class: "panel" }, h("h1", { text: "Benachrichtigungen" }), d.unread ? h("p", { class: "lead", text: `${d.unread} ungelesen` }) : null, list, items.some((n) => n.read) ? clearBtn : null));
  };
  paint(d.items);
  // Beim Ansehen als gelesen markieren (die Hervorhebung bleibt, bis du die Seite verlässt)
  if (d.unread > 0) { api.call("POST", "/api/notifications/read", {}).then(() => setBadge(0)).catch(() => {}); }
}
