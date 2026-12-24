// Grundstücke: Farben für die Karte und die Verwaltung in der Moderation (Recht "welt").
// Angelegt werden Grundstücke im Spiel mit dem Schutz-Werkzeug. Hier stehen Regeltext und Liste.
import { h, clear, toast, openDialog } from "./ui.js";
import { api } from "./api.js";

export const PLOT_COLORS = {
  gruen: ["Grün", "#3fcf5f"],
  blau: ["Blau", "#3d8bff"],
  rot: ["Rot", "#ff4d4d"],
  gelb: ["Gelb", "#ffd83d"],
  lila: ["Lila", "#b06bff"],
  orange: ["Orange", "#ff9a2e"],
  tuerkis: ["Türkis", "#2fd9d0"],
  pink: ["Pink", "#ff6fc4"],
};
const DIM = { overworld: "Oberwelt", nether: "Nether", the_end: "Ende" };

export async function renderAdminPlots(root) {
  clear(root);
  const rules = h("textarea", { id: "gs-rules", rows: "8", maxlength: "2000", placeholder: "Eine Regel pro Zeile" });
  const save = h("button", { class: "btn btn-primary", type: "button", text: "Regeln speichern", disabled: true });
  const list = h("section", { class: "panel" });
  root.append(
    h("section", { class: "panel" }, h("h1", { text: "Grundstücke" }),
      h("p", { class: "lead", text: "So legst du ein Grundstück fest: Im Spiel /lan:schutz eingeben, mit Linksklick und Rechtsklick zwei Ecken markieren, dann Sneaken + Rechtsklick und „Auswahl als Grundstück festlegen“." }),
      h("div", { class: "field" }, h("label", { for: "gs-rules", text: "Regeln für alle Grundstücke (stehen öffentlich unter der Karte)" }), rules), save),
    list);
  save.addEventListener("click", async () => {
    save.disabled = true;
    try { await api.call("POST", "/api/admin/plots", { rules: rules.value }); toast("Regeln gespeichert."); } catch (e) { toast(e.message, "bad"); }
    save.disabled = false;
  });
  const remove = (p) => openDialog((close) => h("div", { class: "panel", role: "document" }, h("h2", { text: `${p.name} löschen?` }),
    h("p", { text: `Das Grundstück von ${p.owner} verschwindet von der Karte. Im Spiel ändert sich an den Blöcken nichts.` }),
    h("div", { class: "row" },
      h("button", { class: "btn btn-danger", type: "button", text: "Löschen", onclick: async () => {
        try { await api.call("POST", "/api/admin/plots", { remove: p.id }); toast("Wird gelöscht."); close(); load(); } catch (e) { toast(e.message, "bad"); }
      } }),
      h("button", { class: "btn", type: "button", text: "Abbrechen", onclick: close }))));
  let timer = null, dead = false;
  async function load(first) {
    clearTimeout(timer);
    let d;
    try { d = await api.call("GET", "/api/admin/plots"); } catch (e) { clear(list).append(h("p", { class: "error-text", role: "alert", text: e.message })); return; }
    if (dead) return;
    if (first) { rules.value = d.rules; save.disabled = false; }
    clear(list).append(h("h2", { text: `Alle Grundstücke (${d.plots.length})` }), d.plots.length
      ? h("ul", { class: "history" }, d.plots.map((p) => h("li", {},
        h("div", {}, h("span", { class: "sym plot-" + p.color, "aria-hidden": "true" }), " ", h("strong", { text: p.name }),
          h("div", { class: "hint", text: `${p.owner} · ${DIM[p.dim] || p.dim} · X ${p.x1} bis ${p.x2}, Z ${p.z1} bis ${p.z2}` }), p.note ? h("div", { class: "hint", text: "Besondere Regel: " + p.note }) : null),
        d.deleting.includes(p.id) ? h("span", { class: "hint", text: "wird gelöscht …" }) : h("button", { class: "btn btn-small btn-danger", type: "button", text: "Löschen", "aria-label": `${p.name} löschen`, onclick: () => remove(p) }))))
      : h("p", { class: "empty", text: "Noch keine Grundstücke." }));
    if (d.deleting.length) timer = setTimeout(load, 4000);
  }
  await load(true);
  return () => { dead = true; clearTimeout(timer); };
}
