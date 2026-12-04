// Admin: Tag „Pleite“ geben oder entfernen. Die Wirkung (Sperre usw.) läuft im Spiel über die Befehlsblöcke.
import { h, clear, fmt, toast } from "./ui.js";
import { api } from "./api.js";

export async function renderAdminPleite(root) {
  clear(root);
  const box = h("div");
  root.append(box);
  const setTag = async (name, on) => {
    try { await api.call("POST", "/api/admin/pleite", { name, on }); toast(on ? `Tag Pleite für ${name} wird gegeben.` : `Tag Pleite für ${name} wird entfernt.`); setTimeout(load, 1500); }
    catch (e) { toast(e.message, "bad"); }
  };
  const load = async () => {
    let d;
    try { d = await api.call("GET", "/api/admin/pleite"); } catch (e) { clear(box); box.append(h("section", { class: "panel" }, h("p", { class: "error-text", role: "alert", text: e.message }))); return; }
    clear(box);
    const nameIn = h("input", { type: "text", id: "pl-name", maxlength: "40", autocomplete: "off", placeholder: "Spielername" });
    const tagged = d.players.filter((p) => p.tagged);
    const others = d.players.filter((p) => !p.tagged);
    const row = (p) => h("li", {}, h("div", {}, h("strong", { text: p.name }), h("div", { class: "hint", text: `${p.balance === null ? "Kontostand unbekannt" : "Kontostand " + fmt(p.balance)}${p.online ? " · gerade im Spiel" : " · nicht im Spiel"}` })),
      h("button", { class: "btn btn-small" + (p.tagged ? "" : " btn-danger"), type: "button", text: p.tagged ? "Tag entfernen" : "Tag Pleite geben", onclick: () => setTag(p.name, !p.tagged) }));
    box.append(
      h("section", { class: "panel" }, h("h1", { text: "Tag Pleite" }),
        h("p", { class: "lead", text: `Hier gibst du einem Spieler das Tag „${d.tag}“ oder nimmst es wieder weg. Die Sperre selbst machen die Befehlsblöcke im Spiel.` }),
        h("p", { class: "hint", text: "Das Tag lässt sich nur ändern, wenn der Spieler gerade im Spiel ist. Die Liste unten zeigt, wer das Tag hat, soweit der Server es meldet." }),
        h("div", { class: "field" }, h("label", { for: "pl-name", text: "Spieler" }), h("div", { class: "row" }, nameIn,
          h("button", { class: "btn btn-danger", type: "button", text: "Tag Pleite geben", onclick: () => { if (nameIn.value.trim()) setTag(nameIn.value.trim(), true); else toast("Gib einen Spielernamen an.", "bad"); } }),
          h("button", { class: "btn", type: "button", text: "Tag entfernen", onclick: () => { if (nameIn.value.trim()) setTag(nameIn.value.trim(), false); else toast("Gib einen Spielernamen an.", "bad"); } })))),
      h("section", { class: "panel" }, h("h2", { text: `Haben das Tag (${tagged.length})` }),
        tagged.length ? h("ul", { class: "history" }, tagged.map(row)) : h("p", { class: "empty", text: "Niemand hat gerade das Tag." })),
      h("section", { class: "panel" }, h("h2", { text: "Im Minus, ohne Tag" }),
        others.length ? h("ul", { class: "history" }, others.map(row)) : h("p", { class: "empty", text: "Niemand." })));
  };
  await load();
}
