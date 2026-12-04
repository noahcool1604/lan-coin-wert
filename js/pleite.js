// Admin: Pleite-Sperre. Wer sein Konto um die eingestellte Grenze überzogen hat, kann nicht mehr spielen, bis das Konto wieder darüber liegt.
import { h, clear, fmt, toast, confirmDialog } from "./ui.js";
import { api } from "./api.js";

export async function renderAdminPleite(root) {
  clear(root);
  const box = h("div");
  root.append(box);
  const load = async () => {
    let d;
    try { d = await api.call("GET", "/api/admin/pleite"); } catch (e) { clear(box); box.append(h("section", { class: "panel" }, h("p", { class: "error-text", role: "alert", text: e.message }))); return; }
    clear(box);
    const on = h("input", { type: "checkbox", id: "pl-on" });
    on.checked = d.on;
    on.addEventListener("change", async () => {
      try { await api.call("POST", "/api/admin/pleite", { on: on.checked }); toast(on.checked ? "Pleite-Sperre ist an." : "Pleite-Sperre ist aus."); load(); } catch (e) { on.checked = !on.checked; toast(e.message, "bad"); }
    });
    const lim = h("input", { type: "number", id: "pl-lim", min: "1", max: "1000000", step: "1", value: String(d.limit) });
    const save = h("button", { class: "btn btn-small btn-primary", type: "button", text: "Grenze speichern", onclick: async () => {
      try { await api.call("POST", "/api/admin/pleite", { limit: Number(lim.value) }); toast("Gespeichert."); load(); } catch (e) { toast(e.message, "bad"); }
    } });
    const mode = h("select", { id: "pl-mode" }, h("option", { value: "hold", text: "Am Einzahlblock festhalten (kann dort einzahlen)" }), h("option", { value: "kick", text: "Aus dem Spiel werfen" }));
    mode.value = d.mode || "hold";
    mode.addEventListener("change", async () => { try { await api.call("POST", "/api/admin/pleite", { mode: mode.value }); toast("Gespeichert."); } catch (e) { toast(e.message, "bad"); load(); } });
    const bankrupt = d.players.filter((p) => p.bankrupt);
    box.append(
      h("section", { class: "panel" }, h("h1", { text: "Pleite-Sperre" }),
        h("p", { class: "lead", text: `Wer ${fmt(d.limit)} Coins oder mehr im Minus ist, kann nicht mehr spielen, bis das Konto besser steht: Je nach Einstellung wird der Spieler am Einzahlblock festgehalten oder aus dem Spiel geworfen. Admins sind ausgenommen.` }),
        h("div", { class: "field" }, h("label", { class: "check", for: "pl-on" }, on, " Pleite-Sperre einschalten")),
        h("div", { class: "field" }, h("label", { for: "pl-lim", text: "Sperre ab diesem Minus (Coins)" }), h("div", { class: "row" }, lim, save)),
        h("div", { class: "field" }, h("label", { for: "pl-mode", text: "Was passiert mit Pleite-Spielern?" }), mode),
        h("p", { class: "hint", text: "Die Grenze sollte zum Überziehungsrahmen am Geldautomaten passen. Der Server prüft alle paar Sekunden, ob der Server Kontostände meldet." })),
      h("section", { class: "panel" }, h("h2", { text: `Gesperrt (${bankrupt.length})` }),
        bankrupt.length ? h("ul", { class: "history" }, bankrupt.map((p) => h("li", {}, h("div", {}, h("strong", { text: p.name }), h("div", { class: "hint", text: `Kontostand ${fmt(p.balance)}${p.online ? " · gerade im Spiel" : ""}${p.free ? " · Sperre aufgehoben" : ""}` })),
          h("button", { class: "btn btn-small" + (p.free ? "" : " btn-danger"), type: "button", text: p.free ? "Sperre wieder aktivieren" : "Sperre aufheben", onclick: async () => {
            if (!p.free && !(await confirmDialog({ title: `Sperre für ${p.name} aufheben?`, message: "Der Spieler kann wieder spielen, auch wenn das Konto im Minus bleibt. Die Ausnahme endet, sobald das Konto wieder über der Grenze liegt.", confirmText: "Sperre aufheben" }))) return;
            try { await api.call("POST", "/api/admin/pleite", { name: p.name, free: !p.free }); toast(p.free ? "Sperre ist wieder aktiv." : "Sperre aufgehoben."); load(); } catch (e) { toast(e.message, "bad"); }
          } }))))
          : h("p", { class: "empty", text: "Niemand ist gerade pleite." })),
      h("section", { class: "panel" }, h("h2", { text: "Im Minus, aber noch nicht gesperrt" }),
        d.players.filter((p) => !p.bankrupt).length ? h("ul", { class: "history" }, d.players.filter((p) => !p.bankrupt).map((p) => h("li", {}, h("div", {}, h("strong", { text: p.name }), h("div", { class: "hint", text: `Kontostand ${fmt(p.balance)}${p.online ? " · gerade im Spiel" : ""}` }))))) : h("p", { class: "empty", text: "Niemand." })));
  };
  await load();
}
