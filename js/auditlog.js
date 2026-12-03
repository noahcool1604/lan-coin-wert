// Admin-Protokoll: Website-Aktionen und Aktionen von Admins im Spiel, mit Suche.
import { api } from "./api.js";
import { h, clear, fmtDate, toast } from "./ui.js";

const KIND = { chat: "Chat", scriptevent: "Befehl", gamemode: "Spielmodus", befehl: "Befehl" };
const SRC = { website: "Website", spiel: "Im Spiel" };

export async function renderAdminAudit(root) {
  clear(root);
  const q = h("input", { type: "search", placeholder: "Suchen: Name, Befehl, Text …", "aria-label": "Protokoll durchsuchen", autocomplete: "off" });
  const src = h("select", { "aria-label": "Quelle" }, [["", "Alles"], ["spiel", "Nur im Spiel"], ["website", "Nur Website"]].map(([v, t]) => h("option", { value: v, text: t })));
  const out = h("div");
  const count = h("p", { class: "hint", role: "status" });
  let seq = 0;
  const load = async () => {
    const my = ++seq;
    try {
      const r = await api.call("GET", `/api/admin/auditlog?q=${encodeURIComponent(q.value.trim())}&source=${src.value}&limit=300`);
      if (my !== seq) return;
      clear(out);
      count.textContent = r.items.length ? `${r.items.length} Einträge${r.items.length >= 300 ? " (die neuesten 300, grenze die Suche ein)" : ""}` : "";
      out.append(r.items.length ? h("ul", { class: "zlist auditlist" }, r.items.map((e) => h("li", {},
        h("div", {}, h("strong", { text: e.actor || "System" }), " ", h("span", { class: "tag" + (e.source === "spiel" ? " ok" : ""), text: SRC[e.source] || e.source }), " ", h("span", { class: "tag", text: KIND[e.kind] || e.kind }),
          h("div", { class: "audit-text", text: [e.target, e.details].filter(Boolean).join(" · ") || "–" }), h("div", { class: "hint", text: fmtDate(e.ts) })))))
        : h("p", { class: "empty", text: "Nichts gefunden." }));
    } catch (e) { if (my === seq) { clear(out); out.append(h("p", { class: "error-text", role: "alert", text: e.message })); } }
  };
  let t = 0;
  q.addEventListener("input", () => { clearTimeout(t); t = setTimeout(load, 300); });
  src.addEventListener("change", load);
  root.append(h("section", { class: "panel" }, h("h2", { text: "Protokoll" }),
    h("p", { class: "muted", text: "Alles, was Admins auf der Website getan haben, und was das Spiel von Admins melden kann: Chatnachrichten, /scriptevent-Befehle und Spielmodus-Wechsel." }),
    h("p", { class: "hint", text: "Normale Befehle wie /give, /tp oder /gamemode kann das Spiel nicht an die Website melden. Dafür gibt es in Minecraft Bedrock keine Schnittstelle, deshalb tauchen sie hier nicht auf." }),
    h("div", { class: "row" }, q, src, h("button", { class: "btn", type: "button", text: "Aktualisieren", onclick: () => { load().then(() => toast("Aktualisiert.")); } })), count, out));
  await load();
}
