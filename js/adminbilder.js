// Admin: Bildanträge ansehen, freigeben oder ablehnen.
import { api } from "./api.js";
import { h, clear, fmt, fmtDate, toast, confirmDialog } from "./ui.js";
import { formDialog } from "./zentrale.js";
import { tileView } from "./bilder.js";

const call = (method, path, body) => api.call(method, path, body);
const STATUS = { delete_pending: "Wird beim Update gelöscht", pending: "Offen", approved: "Freigegeben", built: "Eingebaut", given: "Im Inventar", rejected: "Abgelehnt" };

export async function renderAdminBilder(root) {
  const paint = async () => {
    const d = await call("GET", "/api/admin/images");
    clear(root);
    const reload = async () => { try { await paint(); } catch (e) { toast(e.message, "bad"); } };
    const pend = d.items.filter((x) => x.status === "pending");
    const rest = d.items.filter((x) => x.status !== "pending");
    const row = (x) => {
      const view = h("div", { class: "bild-gitter bild-c" + x.cols });
      const price = (d.priceTile || 0) * x.cols * x.rows;
      let shown = false;
      const look = h("button", { class: "btn btn-small", type: "button", text: "Ansehen", onclick: async () => {
        if (shown) { clear(view); shown = false; look.textContent = "Ansehen"; return; }
        try { const t = await call("GET", "/api/admin/images/" + x.id); clear(view); for (const u of t.tiles) view.append(tileView(u, x.frames, x.title)); shown = true; look.textContent = "Verbergen"; } catch (e) { toast(e.message, "bad"); }
      } });
      const ok = h("button", { class: "btn btn-small btn-primary", type: "button", text: price > 0 ? `Freigeben (${fmt(price)} LC)` : "Freigeben", onclick: async () => {
        if (!(await confirmDialog({ title: "Bild freigeben?", message: price > 0 ? `${x.owner} zahlt ${fmt(price)} LC an die Bank. Der Server wird um 0 Uhr aktualisiert, dann wird das Bild eingebaut.` : "Der Server wird um 0 Uhr aktualisiert, dann wird das Bild eingebaut.", confirmText: "Freigeben" }))) return;
        try { await call("POST", "/api/admin/images/" + x.id, { action: "approve" }); toast("Freigegeben."); await reload(); } catch (e) { toast(e.message, "bad"); }
      } });
      const no = h("button", { class: "btn btn-small btn-danger", type: "button", text: "Ablehnen …", onclick: () => formDialog("Bild ablehnen", [{ id: "reason", label: "Grund (der Spieler sieht ihn, leer möglich)" }], "Ablehnen", async (v) => { await call("POST", "/api/admin/images/" + x.id, { action: "reject", reason: v.reason }); toast("Abgelehnt."); await reload(); }) });
      const del = h("button", { class: "btn btn-small", type: "button", text: "Entfernen", onclick: async () => {
        if (!(await confirmDialog({ title: "Antrag entfernen?", message: `„${x.title}“ von ${x.owner} wird ohne Rückmeldung gelöscht.`, confirmText: "Entfernen", danger: true }))) return;
        try { await call("POST", "/api/admin/images/" + x.id, { action: "delete" }); toast("Entfernt."); await reload(); } catch (e) { toast(e.message, "bad"); }
      } });
      return h("li", { class: "bild-zeile" }, h("div", {}, h("strong", { text: `${x.title} (${x.cols}×${x.rows} Karten${x.frames > 1 ? ", Animation mit " + x.frames + " Bildern" : ""})` }), h("div", { class: "hint", text: `${x.owner} · ${fmtDate(x.created)}${x.protect ? " · mit Kopierschutz" : ""}` })), h("div", { class: "row" }, look, ok, no, del), view);
    };
    root.append(
      h("section", { class: "panel" }, h("h1", { text: "Bildanträge" }), h("p", { class: "muted", text: `Preis pro Karte: ${fmt(d.priceTile || 0)} LC (unter Geräte einstellbar). Beim Freigeben zahlt der Spieler an die Bank. Freigegebene Bilder werden um 0 Uhr beim Server-Update eingebaut. Neue Anträge melden sich im Spiel und als Benachrichtigung auf der Website.` })),
      h("section", { class: "panel" }, h("h2", { text: `Offen (${pend.length})` }), pend.length ? h("ul", { class: "zlist" }, pend.map(row)) : h("p", { class: "empty", text: "Keine offenen Anträge." })),
      h("section", { class: "panel" }, h("h2", { text: "Bearbeitet" }), rest.length ? h("ul", { class: "zlist" }, rest.map((x) => h("li", {}, h("div", {}, h("strong", { text: `${x.title} (${x.cols}×${x.rows})` }), h("div", { class: "hint", text: `${x.owner} · ${fmtDate(x.created)}${x.by ? " · von " + x.by : ""}${x.reason ? " · " + x.reason : ""}` })), h("div", { class: "row" }, h("span", { class: "tag" + (x.status === "rejected" ? " bad" : " ok"), text: STATUS[x.status] || x.status }), ["pending", "rejected", "approved", "built", "given"].includes(x.status) ? h("button", { class: "btn btn-small btn-danger", type: "button", text: x.status === "rejected" ? "Entfernen" : "Aus dem Pack löschen", onclick: async () => {
          if (!(await confirmDialog({ title: "Bild löschen?", message: `„${x.title}“ von ${x.owner} wird beim nächsten Update um 0 Uhr aus dem Pack entfernt. Karten, die schon im Inventar liegen, werden dann unbrauchbar. Es gibt keine automatische Rückzahlung.`, confirmText: "Löschen", danger: true }))) return;
          try { await call("POST", "/api/admin/images/" + x.id, { action: "delete" }); toast("Zum Löschen vorgemerkt."); await reload(); } catch (e) { toast(e.message, "bad"); }
        } }) : null)))) : h("p", { class: "empty", text: "Noch nichts bearbeitet." })));
  };
  await paint();
}
