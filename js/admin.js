import { api, session } from "./api.js";
import { h, clear, fmt, fmtDate, toast, openDialog, confirmDialog, loadIconData } from "./ui.js";

const DEFAULT_CATS = ["Edelsteine & Wertvolles", "Erze & Barren", "Holz", "Stein & Erde", "Glas & Keramik", "Farben & Stoffe", "Bauteile & Deko", "Pflanzen & Saatgut", "Essen & Trank", "Tierprodukte & Beute", "Ozean", "Werkzeuge", "Waffen", "Rüstung", "Redstone & Technik", "Transport", "Zaubern & Brauen", "Nether & End", "Musik", "Spawn-Eier", "Sonstiges"];
const collator = new Intl.Collator("de", { sensitivity: "base", numeric: true });

let catalog = [];
let catalogByName = new Map();

export async function renderAdmin(root, opts = {}) {
  const s = session.get();
  clear(root);
  if (!s) {
    root.append(h("section", { class: "panel" }, h("h1", { text: "Verwaltung" }), h("p", { text: "Bitte melde dich zuerst an." }), h("a", { class: "btn btn-primary", href: "#/konto", text: "Zur Anmeldung" })));
    return;
  }
  let me;
  try {
    me = await api.me();
  } catch (e) {
    root.append(h("section", { class: "panel" }, h("h1", { text: "Verwaltung" }), h("p", { class: "error-text", role: "alert", text: e.message }), h("a", { class: "btn", href: "#/konto", text: "Zum Konto" })));
    return;
  }
  if (!me.user.admin) {
    root.append(h("section", { class: "panel" }, h("h1", { text: "Verwaltung" }), h("p", { text: "Dafür fehlt dir die Berechtigung. Die Verwaltung ist nur für Operatoren des Servers." }), h("a", { class: "btn", href: "#/konto", text: "Zum Konto" })));
    return;
  }

  catalog = await loadIconData();
  catalogByName = new Map(catalog.map((c) => [c.name.toLowerCase(), c]));

  const panel = h("div");
  const tabs = h("div", { class: "tabs", role: "group", "aria-label": "Bereiche der Verwaltung" });
  let tab = "items";
  const views = { items: itemsTab, import: importTab, log: logTab };
  const names = { items: "Einträge", import: "Import", log: "Protokoll" };

  function drawTabs() {
    clear(tabs);
    for (const [k, t] of Object.entries(names)) {
      tabs.append(h("button", { class: "chip", type: "button", "aria-pressed": String(tab === k), text: t, onclick: () => { tab = k; drawTabs(); show(); } }));
    }
  }
  async function show() {
    clear(panel);
    panel.append(h("div", { class: "loading", text: "Lade …" }));
    try {
      const el = await views[tab]();
      clear(panel);
      panel.append(el);
    } catch (e) {
      clear(panel);
      if (e.status === 401 || e.status === 403) {
        session.clear();
        location.hash = "#/konto";
        return;
      }
      panel.append(h("p", { class: "error-text", role: "alert", text: e.message }));
    }
  }
  drawTabs();
  root.append(h("section", { class: "panel" }, ...(opts.embedded ? [] : [h("h1", { text: "Verwaltung" }), h("p", { class: "lead", text: "Änderungen werden erst sichtbar, wenn du sie speicherst." })]), tabs), h("section", { class: "panel" }, panel));
  show();

  // ---------------------------------------------------------------- Einträge
  async function itemsTab() {
    const { items } = await api.items();
    let q = "";
    let onlyReview = false;
    const body = h("div");
    const count = h("p", { class: "count", role: "status" });

    function draw() {
      const list = items
        .filter((i) => (!onlyReview || i.needsReview) && (!q || i.name.toLowerCase().includes(q.toLowerCase())))
        .sort((a, b) => collator.compare(a.name, b.name));
      count.textContent = `${list.length} von ${items.length} Einträgen`;
      clear(body);
      if (!list.length) {
        body.append(h("p", { class: "empty", text: items.length ? "Nichts gefunden." : "Noch keine Einträge. Lege den ersten mit „Neuer Eintrag“ an oder nutze den Import." }));
        return;
      }
      body.append(
        h(
          "div",
          { class: "table-wrap" },
          h(
            "table",
            {},
            h("caption", { class: "sr", text: "Alle Einträge" }),
            h("thead", {}, h("tr", {}, h("th", { scope: "col", text: "Name" }), h("th", { scope: "col", class: "hide-sm", text: "Kategorie" }), h("th", { scope: "col", class: "num", text: "Wert" }), h("th", { scope: "col", class: "hide-sm", text: "Geändert" }), h("th", { scope: "col", text: "Aktionen" }))),
            h(
              "tbody",
              {},
              list.map((it) =>
                h(
                  "tr",
                  {},
                  h("td", {}, it.name, it.needsReview ? [" ", h("span", { class: "tag", text: "prüfen" })] : null),
                  h("td", { class: "hide-sm", text: it.kategorie }),
                  h("td", { class: "num", text: it.wert === null ? "offen" : fmt(it.wert) }),
                  h("td", { class: "hide-sm", text: `${it.geaendertVon}, ${fmtDate(it.zuletztGeaendert)}` }),
                  h(
                    "td",
                    {},
                    h("div", { class: "row" },
                      h("button", { class: "btn btn-small", type: "button", text: "Bearbeiten", "aria-label": `${it.name} bearbeiten`, onclick: () => editItem(it) }),
                      h("button", { class: "btn btn-small btn-danger", type: "button", text: "Löschen", "aria-label": `${it.name} löschen`, onclick: () => removeItem(it) }))
                  )
                )
              )
            )
          )
        )
      );
    }

    async function refresh() {
      const r = await api.items();
      items.length = 0;
      items.push(...r.items);
      draw();
    }
    function editItem(it) {
      openEditor(it, refresh);
    }
    async function removeItem(it) {
      const yes = await confirmDialog({ title: `„${it.name}“ löschen?`, message: "Der Eintrag wird endgültig entfernt. Das lässt sich nicht rückgängig machen.", confirmText: "Endgültig löschen", danger: true });
      if (!yes) return;
      try {
        await api.admin.deleteItem(it.id);
        toast(`„${it.name}“ gelöscht.`);
        await refresh();
      } catch (e) {
        toast(e.message, "bad");
      }
    }

    draw();
    return h(
      "div",
      {},
      h(
        "div",
        { class: "admin-bar" },
        h("div", { class: "grow" }, h("label", { for: "aq", text: "Eintrag suchen" }), h("input", { id: "aq", type: "search", autocomplete: "off", oninput: (e) => { q = e.target.value; draw(); } })),
        h("label", { class: "row" }, h("input", { type: "checkbox", onchange: (e) => { onlyReview = e.target.checked; draw(); } }), h("span", { text: "Nur Einträge zum Prüfen" })),
        h("button", { class: "btn btn-primary", type: "button", text: "Neuer Eintrag", onclick: () => openEditor(null, refresh) })
      ),
      count,
      body
    );
  }

  // ---------------------------------------------------------------- Editor
  function openEditor(item, done) {
    const isNew = !item;
    const cats = [...new Set([...DEFAULT_CATS])].sort(collator.compare);
    const name = h("input", { id: "e-name", type: "text", list: "e-names", required: true, maxlength: 64, autocomplete: "off", value: item ? item.name : "" });
    const names = h("datalist", { id: "e-names" }, catalog.map((c) => h("option", { value: c.name })));
    const wert = h("input", { id: "e-wert", type: "text", inputmode: "decimal", autocomplete: "off", placeholder: "leer lassen = noch nicht festgelegt", value: item && item.wert !== null ? String(item.wert).replace(".", ",") : "", "aria-describedby": "e-wert-hint" });
    const kat = h("input", { id: "e-kat", type: "text", list: "e-cats", maxlength: 40, autocomplete: "off", value: item ? item.kategorie : "" });
    const katList = h("datalist", { id: "e-cats" }, cats.map((c) => h("option", { value: c })));
    const desc = h("textarea", { id: "e-desc", maxlength: 300, rows: 3, text: item ? item.beschreibung : "" });
    const icon = h("input", { id: "e-icon", type: "text", maxlength: 64, autocomplete: "off", value: item ? item.icon : "", placeholder: "wird aus dem Namen erkannt" });
    const review = h("input", { id: "e-review", type: "checkbox" });
    if (item && item.needsReview) review.checked = true;
    const reviewHint = h("p", { class: "hint", id: "e-review-hint" });
    const err = h("p", { class: "error-text", role: "alert" });

    function checkName() {
      const c = catalogByName.get(name.value.trim().toLowerCase());
      if (c) {
        if (!icon.value || icon.dataset.auto === "1") { icon.value = c.id; icon.dataset.auto = "1"; }
        review.checked = false;
        reviewHint.textContent = "Der Name steht im offiziellen deutschen Namensverzeichnis.";
      } else if (name.value.trim()) {
        review.checked = true;
        reviewHint.textContent = "Dieser Name steht nicht im offiziellen deutschen Namensverzeichnis. Der Eintrag wird zum Prüfen markiert.";
      } else reviewHint.textContent = "";
    }
    name.addEventListener("input", checkName);
    if (item) checkName();
    if (item) review.checked = item.needsReview; // gespeicherte Markierung bleibt maßgeblich

    const save = h("button", { class: "btn btn-primary", type: "submit", text: "Speichern" });
    openDialog((close) =>
      h(
        "form",
        {
          class: "panel",
          novalidate: true,
          onsubmit: async (e) => {
            e.preventDefault();
            err.textContent = "";
            if (!name.value.trim()) { err.textContent = "Der Name darf nicht leer sein."; name.focus(); return; }
            const raw = wert.value.trim().replace(",", ".");
            if (raw && !/^\d+(\.\d{1,2})?$/.test(raw)) { err.textContent = "Der Wert muss eine Zahl ab 0 sein, mit höchstens 2 Nachkommastellen."; wert.focus(); return; }
            const payload = { name: name.value.trim(), wert: raw === "" ? null : Number(raw), kategorie: kat.value.trim(), beschreibung: desc.value.trim(), icon: icon.value.trim(), needsReview: review.checked };
            save.disabled = true;
            try {
              if (isNew) await api.admin.createItem(payload);
              else await api.admin.updateItem(item.id, payload);
              toast(isNew ? "Eintrag hinzugefügt." : "Änderungen gespeichert.");
              close();
              await done();
            } catch (ex) {
              err.textContent = ex.message;
              save.disabled = false;
            }
          },
        },
        h("h2", { text: isNew ? "Neuer Eintrag" : "Eintrag bearbeiten" }),
        h(
          "div",
          { class: "form-grid" },
          h("div", { class: "field full" }, h("label", { for: "e-name", text: "Name (offizielle deutsche Bezeichnung)" }), name, names),
          h("div", { class: "field" }, h("label", { for: "e-wert", text: "LAN-Coin-Wert" }), wert, h("p", { class: "hint", id: "e-wert-hint", text: "Eine Zahl ab 0. Nachkommastellen mit Komma." })),
          h("div", { class: "field" }, h("label", { for: "e-kat", text: "Kategorie" }), kat, katList),
          h("div", { class: "field full" }, h("label", { for: "e-desc", text: "Beschreibung (optional)" }), desc),
          h("div", { class: "field" }, h("label", { for: "e-icon", text: "Icon-ID (optional)" }), icon),
          h("div", { class: "field" }, h("div", { class: "row" }, review, h("label", { for: "e-review", text: "Zum Prüfen markieren" })), reviewHint)
        ),
        err,
        h("div", { class: "row row-end" }, h("button", { class: "btn", type: "button", text: "Abbrechen", onclick: close }), save)
      )
    );
    name.focus();
  }

  // ---------------------------------------------------------------- Import
  async function importTab() {
    const ta = h("textarea", { id: "imp", rows: 10, spellcheck: "false", placeholder: "Plattenspieler;12;Redstone;Spielt Musikplatten ab\nDiamant;50;Rohstoffe\nKohle" });
    const info = h("p", { class: "hint", role: "status" });
    const err = h("p", { class: "error-text", role: "alert" });

    function parse() {
      const rows = [];
      const lines = ta.value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      for (const line of lines) {
        const sep = line.includes(";") ? ";" : "\t";
        const [n, w, k, d] = line.split(sep).map((x) => (x ?? "").trim());
        if (!n) continue;
        const known = catalogByName.has(n.toLowerCase());
        const c = catalogByName.get(n.toLowerCase());
        rows.push({ name: n, wert: w === "" || w === undefined ? null : w, kategorie: k || "", beschreibung: d || "", icon: c ? c.id : "", needsReview: !known });
      }
      return rows;
    }
    ta.addEventListener("input", () => {
      const rows = parse();
      const unk = rows.filter((r) => r.needsReview).length;
      info.textContent = rows.length ? `${rows.length} Zeilen erkannt. ${unk} davon mit Namen, die nicht im Namensverzeichnis stehen (werden zum Prüfen markiert).` : "";
    });
    return h(
      "div",
      {},
      h("p", { text: "Eine Zeile pro Gegenstand: Name;Wert;Kategorie;Beschreibung. Wert, Kategorie und Beschreibung dürfen fehlen. Ohne Wert bleibt der Eintrag auf „Wert noch nicht festgelegt“. Vorhandene Einträge mit gleichem Namen werden aktualisiert." }),
      h("div", { class: "field" }, h("label", { for: "imp", text: "Einträge" }), ta, info),
      err,
      h("button", {
        class: "btn btn-primary", type: "button", text: "Importieren",
        onclick: async (ev) => {
          const btn = ev.currentTarget;
          err.textContent = "";
          const rows = parse();
          if (!rows.length) { err.textContent = "Es gibt nichts zu importieren."; return; }
          const yes = await confirmDialog({ title: "Import starten?", message: `${rows.length} Zeilen werden importiert. Vorhandene Einträge mit gleichem Namen werden überschrieben.`, confirmText: "Importieren" });
          if (!yes) return;
          btn.disabled = true;
          try {
            const r = await api.admin.importItems(rows);
            toast(`${r.verarbeitet} Zeilen importiert. Es gibt jetzt ${r.gesamt} Einträge.`);
            ta.value = "";
            info.textContent = "";
          } catch (ex) {
            err.textContent = ex.message + (ex.extra && ex.extra.errors ? " " + ex.extra.errors.slice(0, 5).map((x) => `Zeile ${x.zeile}: ${x.fehler}`).join(" ") : "");
          }
          btn.disabled = false;
        },
      })
    );
  }

  // ---------------------------------------------------------------- Spieler
  async function playersTab() {
    const { players } = await api.admin.players();
    return h(
      "div",
      {},
      h("p", { text: "Nur zum Ansehen. Das Guthaben wird im Spiel verwaltet, nicht hier." }),
      h("div", { class: "table-wrap" }, h("table", {}, h("caption", { class: "sr", text: "Spielerkonten" }), h("thead", {}, h("tr", {}, h("th", { scope: "col", text: "Spieler" }), h("th", { scope: "col", class: "num", text: "Guthaben" }), h("th", { scope: "col", class: "hide-sm", text: "Stand" }))),
        h("tbody", {}, players.map((p) => h("tr", {}, h("td", {}, p.name, p.admin ? [" ", h("span", { class: "tag", text: "Operator" })] : null), h("td", { class: "num", text: fmt(p.balance) }), h("td", { class: "hide-sm", text: p.balanceAt ? fmtDate(p.balanceAt) : "" }))))))
    );
  }

  // ---------------------------------------------------------------- Protokoll
  async function logTab() {
    const { log } = await api.admin.log();
    if (!log.length) return h("p", { class: "empty", text: "Noch nichts protokolliert." });
    return h("div", { class: "table-wrap" }, h("table", { class: "log" }, h("caption", { class: "sr", text: "Protokoll der letzten 100 Aktionen" }), h("thead", {}, h("tr", {}, h("th", { scope: "col", text: "Zeit" }), h("th", { scope: "col", text: "Wer" }), h("th", { scope: "col", text: "Aktion" }), h("th", { scope: "col", class: "hide-sm", text: "Betrifft" }))),
      h("tbody", {}, log.map((l) => h("tr", {}, h("td", { text: fmtDate(l.ts) }), h("td", { text: l.actor }), h("td", { text: l.action.replaceAll("_", " ") + (l.details ? ` (${l.details})` : "") }), h("td", { class: "hide-sm", text: l.target }))))));
  }
}
