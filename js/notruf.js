// Notruf-Dialog: von jeder Seite erreichbar (roter Knopf oben links). Der Alarm geht an die Melder im Spiel.
import { api, session } from "./api.js";
import { h, toast, openDialog } from "./ui.js";

const SVC = { ffw: "Feuerwehr", drk: "Rettungsdienst", pol: "Polizei", dlrg: "DLRG" };
const ICON = { ffw: "🚒", drk: "🚑", pol: "🚓", dlrg: "🛟" };
const KINDS = [
  ["Brand / Feuer", ["ffw"]],
  ["Medizinischer Notfall", ["drk"]],
  ["Überfall / Verbrechen", ["pol"]],
  ["Wasser- oder Bootsunfall", ["dlrg", "drk"]],
  ["Verkehrsunfall", ["pol", "drk"]],
  ["Etwas anderes", []],
];

export function notrufDialog() {
  if (!session.get()) { toast("Melde dich an, damit dein Notruf einem Spieler zugeordnet werden kann.", "bad"); location.hash = "#/konto"; return; }
  openDialog((close) => {
    const svcSel = new Set();
    const svcBoxes = {};
    let kind = "";
    const checks = Object.entries(SVC).map(([k, v]) => {
      const cb = h("input", { type: "checkbox", id: "nr-s-" + k });
      cb.addEventListener("change", () => (cb.checked ? svcSel.add(k) : svcSel.delete(k)));
      svcBoxes[k] = cb;
      return h("label", { class: "check", for: "nr-s-" + k }, cb, ` ${ICON[k]} ${v}`);
    });
    const kinds = KINDS.map(([label, svcs], i) => {
      const r = h("input", { type: "radio", name: "nr-kind", id: "nr-k" + i });
      r.addEventListener("change", () => {
        kind = label === "Etwas anderes" ? "" : label;
        if (svcs.length) for (const k of Object.keys(SVC)) { svcBoxes[k].checked = svcs.includes(k); svcBoxes[k].checked ? svcSel.add(k) : svcSel.delete(k); }
      });
      return h("label", { class: "check", for: "nr-k" + i }, r, " " + label);
    });
    const posSelf = h("input", { type: "radio", name: "nr-pos", id: "nr-p1", checked: true });
    const posCo = h("input", { type: "radio", name: "nr-pos", id: "nr-p2" });
    const cx = h("input", { type: "number", id: "nr-x", placeholder: "X", "aria-label": "X-Koordinate", step: "1" });
    const cy = h("input", { type: "number", id: "nr-y", placeholder: "Y (optional)", "aria-label": "Y-Koordinate", step: "1" });
    const cz = h("input", { type: "number", id: "nr-z", placeholder: "Z", "aria-label": "Z-Koordinate", step: "1" });
    const dim = h("select", { id: "nr-dim", "aria-label": "Dimension" }, [["overworld", "Oberwelt"], ["nether", "Nether"], ["the_end", "Ende"]].map(([v, t]) => h("option", { value: v, text: t })));
    const coBox = h("div", { class: "row nr-coords", hidden: true }, cx, cy, cz, dim);
    const sync = () => { coBox.hidden = !posCo.checked; };
    posSelf.addEventListener("change", sync); posCo.addEventListener("change", sync);
    const txt = h("input", { id: "nr-text", type: "text", maxlength: "160", autocomplete: "off", placeholder: "Was ist passiert? (optional)" });
    const err = h("p", { class: "error-text", role: "alert" });
    const go = h("button", { class: "btn btn-primary", type: "button", text: "Notruf absetzen" });
    go.addEventListener("click", async () => {
      err.textContent = "";
      if (!svcSel.size) { err.textContent = "Wähle mindestens einen Dienst."; return; }
      const body = { action: "call", svcs: [...svcSel], kind, text: txt.value.trim() };
      if (posCo.checked) {
        if (!cx.value || !cz.value) { err.textContent = "Trage X und Z ein."; return; }
        Object.assign(body, { pos: "coords", x: Number(cx.value), z: Number(cz.value), dim: dim.value });
        if (cy.value) body.y = Number(cy.value);
      } else body.pos = "self";
      go.disabled = true;
      try {
        const r = await api.call("POST", "/api/leitstelle/alarm", body);
        toast(r.located ? "Notruf abgesetzt." : "Notruf abgesetzt, aber deine Position ist unbekannt. Geh dazu online ins Spiel oder gib Koordinaten an.");
        close();
      } catch (e) { err.textContent = e.message; go.disabled = false; }
    });
    return h("div", { class: "panel notruf-dialog", role: "document" }, h("h2", { text: "Notruf absetzen" }),
      h("fieldset", { class: "field" }, h("legend", { text: "Was ist passiert?" }), kinds),
      h("fieldset", { class: "field" }, h("legend", { text: "Wer soll kommen?" }), checks),
      h("fieldset", { class: "field" }, h("legend", { text: "Wo?" }),
        h("label", { class: "check", for: "nr-p1" }, posSelf, " Meine aktuelle Position im Spiel (du musst online sein)"),
        h("label", { class: "check", for: "nr-p2" }, posCo, " Koordinaten eingeben"), coBox),
      h("div", { class: "field" }, h("label", { for: "nr-text", text: "Beschreibung" }), txt), err,
      h("div", { class: "row" }, go, h("button", { class: "btn", type: "button", text: "Abbrechen", onclick: close })));
  });
}

export function mountNotrufButton() {
  if (document.getElementById("notruf-fab")) return;
  const b = h("button", { id: "notruf-fab", class: "notruf-fab", type: "button", text: "Notruf", "aria-label": "Notruf absetzen", onclick: () => notrufDialog() });
  const top = document.querySelector(".top-inner");
  if (top) top.prepend(b); else document.body.append(b);
}
