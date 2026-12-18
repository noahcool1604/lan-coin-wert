// Moderation: Preisfehler-Meldungen und (nur Hauptadmin) Team mit einzelnen Rechten.
import { h, clear, toast, openDialog, fmtDate } from "./ui.js";
import { api, session } from "./api.js";

const STATUS = { open: "Offen", done: "Erledigt", rejected: "Abgelehnt" };

// Knopf im Item-Dialog: meldet einen Preisfehler an die Moderation.
export function reportPriceDialog(it) {
  if (!session.get()) { toast("Melde dich an, um einen Preisfehler zu melden.", "bad"); location.hash = "#/konto"; return; }
  openDialog((close) => {
    const sug = h("input", { id: "rp-sug", type: "text", maxlength: "60", autocomplete: "off", placeholder: "z. B. 250" });
    const com = h("textarea", { id: "rp-com", maxlength: "300", rows: "3", placeholder: "Warum ist der Preis falsch? (optional)" });
    const err = h("p", { class: "error-text", role: "alert" });
    const go = h("button", { class: "btn btn-primary", type: "button", text: "Melden" });
    go.addEventListener("click", async () => {
      err.textContent = "";
      if (!sug.value.trim() && !com.value.trim()) { err.textContent = "Schreib einen Vorschlag oder einen Kommentar."; return; }
      go.disabled = true;
      try {
        await api.call("POST", "/api/report", { itemId: it.id, itemName: it.name, price: it.wert === null ? "" : String(it.wert), suggest: sug.value.trim(), comment: com.value.trim() });
        toast("Danke! Deine Meldung ist bei der Moderation.");
        close();
      } catch (e) { err.textContent = e.message; go.disabled = false; }
    });
    return h("div", { class: "panel", role: "document" },
      h("h2", { text: "Preisfehler melden" }),
      h("p", { class: "lead", text: `${it.name}: aktuell ${it.wert === null ? "kein Wert" : it.wert + " LAN-Coins"}` }),
      h("div", { class: "field" }, h("label", { for: "rp-sug", text: "Dein Preisvorschlag" }), sug),
      h("div", { class: "field" }, h("label", { for: "rp-com", text: "Kommentar" }), com), err,
      h("div", { class: "row" }, go, h("button", { class: "btn", type: "button", text: "Abbrechen", onclick: close })));
  });
}

export async function renderMeldungen(root) {
  let filter = "open";
  const list = h("div");
  const chips = h("div", { class: "row" });
  async function load() {
    clear(chips);
    for (const [k, t] of [["open", "Offen"], ["done", "Erledigt"], ["rejected", "Abgelehnt"], ["all", "Alle"]])
      chips.append(h("button", { class: "chip", type: "button", "aria-pressed": String(filter === k), text: t, onclick: () => { filter = k; load(); } }));
    clear(list).append(h("p", { class: "muted", text: "Lädt …" }));
    try {
      const d = await api.call("GET", "/api/mod/reports?status=" + filter);
      clear(list);
      if (!d.reports.length) { list.append(h("p", { class: "muted", text: "Keine Meldungen." })); return; }
      for (const r of d.reports) {
        const act = (st, t) => h("button", { class: "btn btn-small", type: "button", text: t, onclick: async () => {
          try { await api.call("POST", "/api/mod/reports/" + r.id, { status: st }); toast("Gespeichert."); load(); } catch (e) { toast(e.message, "bad"); }
        } });
        list.append(h("div", { class: "panel" },
          h("h3", { text: `${r.itemName} · ${STATUS[r.status] || r.status}` }),
          h("p", { text: `Aktuell: ${r.price || "–"} · Vorschlag: ${r.suggest || "–"}` }),
          r.comment ? h("p", { text: r.comment }) : null,
          h("p", { class: "hint", text: `Von ${r.reporter}, ${fmtDate(r.createdAt)}${r.handledBy ? ` · bearbeitet von ${r.handledBy}` : ""}` }),
          h("div", { class: "row" }, r.status !== "done" ? act("done", "Erledigt") : null, r.status !== "rejected" ? act("rejected", "Ablehnen") : null, r.status !== "open" ? act("open", "Wieder öffnen") : null, h("a", { class: "btn btn-small", href: "#/admin/preise", text: "Zu den Preisen" }))));
      }
    } catch (e) { clear(list).append(h("p", { class: "error-text", text: e.message })); }
  }
  root.append(h("section", { class: "panel" }, h("h1", { text: "Preisfehler-Meldungen" }), h("p", { class: "lead", text: "Von Spielern gemeldete falsche Preise." }), chips), list);
  await load();
}

export async function renderTeam(root) {
  const box = h("div");
  root.append(h("section", { class: "panel" }, h("h1", { text: "Team & Rechte" }),
    h("p", { class: "lead", text: "Nur du siehst diese Seite. Niemand kommt in die Moderation, den du nicht hier einträgst, auch keine Ingame-Admins. Änderungen werden nicht angekündigt und nicht protokolliert." })), box);
  async function load() {
    clear(box).append(h("p", { class: "muted", text: "Lädt …" }));
    let d;
    try { d = await api.call("GET", "/api/mod/team"); } catch (e) { clear(box).append(h("p", { class: "error-text", text: e.message })); return; }
    clear(box);
    const save = async (name, perms, remove = false) => {
      try { await api.call("POST", "/api/mod/team", remove ? { name, remove: true } : { name, perms }); toast(remove ? "Entfernt." : "Gespeichert."); load(); } catch (e) { toast(e.message, "bad"); }
    };
    // Neu hinzufügen
    const dl = h("datalist", { id: "team-players" }, d.players.map((p) => h("option", { value: p })));
    const nm = h("input", { id: "team-name", list: "team-players", autocomplete: "off", placeholder: "Spielername" });
    box.append(h("div", { class: "panel" }, h("h2", { text: "Moderator hinzufügen" }),
      h("div", { class: "row" }, nm, dl, h("button", { class: "btn btn-primary", type: "button", text: "Hinzufügen (noch ohne Rechte)", onclick: () => nm.value.trim() && save(nm.value.trim(), []) }))));
    if (!d.mods.length) box.append(h("p", { class: "muted", text: "Noch keine Moderatoren." }));
    for (const m of d.mods) {
      const set = new Set(m.perms);
      const boxes = d.permList.map((p) => {
        const id = "pm-" + m.name + "-" + p.id;
        const cb = h("input", { type: "checkbox", id, checked: set.has(p.id) });
        cb.addEventListener("change", () => { cb.checked ? set.add(p.id) : set.delete(p.id); });
        return h("label", { class: "check", for: id }, cb, " " + p.label);
      });
      box.append(h("div", { class: "panel" }, h("h2", { text: m.name }),
        h("fieldset", { class: "field" }, h("legend", { text: "Rechte" }), boxes),
        h("div", { class: "row" },
          h("button", { class: "btn btn-primary", type: "button", text: "Rechte speichern", onclick: () => save(m.name, [...set]) }),
          h("button", { class: "btn", type: "button", text: "Aus der Moderation entfernen", onclick: () => save(m.name, [], true) }))));
    }
  }
  await load();
}
