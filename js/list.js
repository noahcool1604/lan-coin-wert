import { api } from "./api.js";
import { h, clear, fmt, stackText, fmtDate, openDialog, iconId, iconImg, toneOf, firstLetter, showTip, hideTip } from "./ui.js";

const state = { items: null, q: "", cat: "", sort: "name-asc", view: "grid", wert: "all" };

const plain = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const collator = new Intl.Collator("de", { sensitivity: "base", numeric: true });

function filtered() {
  const q = plain(state.q.trim());
  let list = state.items.filter((it) => {
    if (state.cat && it.kategorie !== state.cat) return false;
    if (state.wert === "with" && it.wert === null) return false;
    if (state.wert === "without" && it.wert !== null) return false;
    if (!q) return true;
    return plain(it.name).includes(q) || plain(it.beschreibung).includes(q) || plain(it.kategorie).includes(q);
  });
  const [key, dir] = state.sort.split("-");
  const sign = dir === "desc" ? -1 : 1;
  list = list.slice().sort((a, b) => {
    if (key === "wert") {
      if (a.wert === null && b.wert === null) return collator.compare(a.name, b.name);
      if (a.wert === null) return 1; // offene Werte stehen immer hinten
      if (b.wert === null) return -1;
      return (a.wert - b.wert) * sign || collator.compare(a.name, b.name);
    }
    return collator.compare(a.name, b.name) * sign;
  });
  return list;
}

function valueLabel(it) {
  return it.wert === null ? "Wert noch nicht festgelegt" : `${fmt(it.wert)} LAN-Coins`;
}

function openDetail(it) {
  const id = iconId(it);
  openDialog((close) =>
    h(
      "div",
      { class: "panel", role: "document" },
      h(
        "div",
        { class: "detail-head" },
        h("div", { class: "slot tone-" + toneOf(it), "aria-hidden": "true" }, id ? iconImg(id) : h("span", { class: "letter", text: firstLetter(it.name) })),
        h(
          "div",
          {},
          h("h2", { text: it.name }),
          it.wert === null
            ? h("p", { class: "muted", text: "Wert noch nicht festgelegt" })
            : h("div", { class: "big-value" }, h("img", { src: "assets/lancoin.png", alt: "", width: 28, height: 28 }), h("span", { text: fmt(it.wert) }), h("span", { class: "sr", text: "LAN-Coins" }))
        )
      ),
      h(
        "dl",
        { class: "meta" },
        it.kategorie ? [h("dt", { text: "Kategorie" }), h("dd", { text: it.kategorie })] : null,
        it.beschreibung ? [h("dt", { text: "Beschreibung" }), h("dd", { text: it.beschreibung })] : null,
        h("dt", { text: "Zuletzt geändert" }),
        h("dd", { text: `${fmtDate(it.zuletztGeaendert)} von ${it.geaendertVon}` })
      ),
      h("div", { class: "row row-end" }, h("button", { class: "btn btn-primary", type: "button", text: "Schließen", onclick: close }))
    )
  );
}

function slot(it) {
  const id = iconId(it);
  const open = it.wert === null;
  const label = `${it.name}, ${valueLabel(it)}`;
  const btn = h(
    "button",
    { class: "slot tone-" + toneOf(it), type: "button", "aria-label": label, onclick: () => { hideTip(); openDetail(it); } },
    id ? iconImg(id) : h("span", { class: "letter", "aria-hidden": "true", text: firstLetter(it.name) }),
    h("span", { class: "stack" + (open ? " open" : "") + (!open && stackText(it.wert).length > 5 ? " long" : ""), "aria-hidden": "true", text: stackText(it.wert) })
  );
  const show = () => showTip(btn, { name: it.name, value: it.wert === null ? "Wert offen" : `${fmt(it.wert)} LAN-Coins`, cat: it.kategorie });
  btn.addEventListener("mouseenter", show);
  btn.addEventListener("focus", show);
  btn.addEventListener("mouseleave", hideTip);
  btn.addEventListener("blur", hideTip);
  return h("li", {}, btn);
}

function gridView(list) {
  return h("ul", { class: "slot-grid", "aria-label": "Gegenstände" }, list.map(slot));
}

function tableView(list, rerender) {
  const th = (label, key, cls = "") => {
    const active = state.sort.startsWith(key + "-");
    const dir = state.sort.endsWith("desc") ? "descending" : "ascending";
    return h(
      "th",
      { scope: "col", class: cls, "aria-sort": active ? dir : "none" },
      h("button", {
        type: "button",
        text: label,
        onclick: () => {
          state.sort = active && dir === "ascending" ? key + "-desc" : key + "-asc";
          rerender(true);
        },
      })
    );
  };
  return h(
    "div",
    { class: "table-wrap" },
    h(
      "table",
      {},
      h("caption", { class: "sr", text: "Gegenstände mit LAN-Coin-Wert" }),
      h("thead", {}, h("tr", {}, th("Gegenstand", "name"), h("th", { scope: "col", class: "hide-sm", text: "Kategorie" }), th("Wert", "wert", "num"), h("th", { scope: "col", class: "hide-sm", text: "Beschreibung" }))),
      h(
        "tbody",
        {},
        list.map((it) => {
          const id = iconId(it);
          return h(
            "tr",
            {},
            h(
              "td",
              {},
              h(
                "div",
                { class: "cell-item" },
                h("span", { class: "mini tone-" + toneOf(it), "aria-hidden": "true" }, id ? iconImg(id, "") : h("span", { class: "letter", text: firstLetter(it.name) })),
                h("button", { class: "link", type: "button", text: it.name, onclick: () => openDetail(it) })
              )
            ),
            h("td", { class: "hide-sm", text: it.kategorie }),
            h("td", { class: "num", text: it.wert === null ? "offen" : fmt(it.wert) }),
            h("td", { class: "hide-sm", text: it.beschreibung })
          );
        })
      )
    )
  );
}

export async function renderList(root) {
  clear(root);
  root.append(h("div", { class: "loading", text: "Lade Liste …" }));
  try {
    const data = await api.items();
    state.items = data.items;
  } catch (e) {
    clear(root);
    root.append(
      h(
        "div",
        { class: "panel" },
        h("h1", { text: "LAN-Coin Wert" }),
        h("p", { class: "error-text", role: "alert", text: e.message }),
        h("button", { class: "btn btn-primary", type: "button", text: "Nochmal versuchen", onclick: () => renderList(root) })
      )
    );
    return;
  }

  const cats = [...new Set(state.items.map((i) => i.kategorie).filter(Boolean))].sort(collator.compare);
  if (state.cat && !cats.includes(state.cat)) state.cat = "";

  const results = h("div", { id: "results" });
  const count = h("p", { class: "count", role: "status" });

  function rerender(keepFocus = false) {
    const list = filtered();
    clear(results);
    count.textContent = `${list.length} von ${state.items.length} Einträgen`;
    if (state.items.length === 0) {
      results.append(h("div", { class: "empty" }, h("p", { text: "Die Liste ist noch leer." })));
      return;
    }
    if (list.length === 0) {
      results.append(
        h(
          "div",
          { class: "empty" },
          h("p", { text: "Nichts gefunden. Probiere einen anderen Suchbegriff oder entferne einen Filter." }),
          h("button", { class: "btn", type: "button", text: "Filter zurücksetzen", onclick: () => { state.q = ""; state.cat = ""; state.wert = "all"; renderList(root); } })
        )
      );
      return;
    }
    results.append(state.view === "grid" ? gridView(list) : tableView(list, rerender));
    if (keepFocus) results.querySelector('th[aria-sort="ascending"] button, th[aria-sort="descending"] button')?.focus();
  }

  let timer;
  const search = h("input", {
    id: "q", type: "search", value: state.q, placeholder: "z. B. Plattenspieler", autocomplete: "off", enterkeyhint: "search",
    oninput: (e) => { clearTimeout(timer); timer = setTimeout(() => { state.q = e.target.value; rerender(); }, 120); },
  });
  const sort = h(
    "select",
    { id: "sort", onchange: (e) => { state.sort = e.target.value; rerender(); } },
    [["name-asc", "Name von A bis Z"], ["name-desc", "Name von Z bis A"], ["wert-asc", "Wert aufsteigend"], ["wert-desc", "Wert absteigend"]].map(([v, t]) =>
      h("option", { value: v, selected: state.sort === v, text: t })
    )
  );
  const viewBtn = (v, t) =>
    h("button", { class: "chip", type: "button", "aria-pressed": String(state.view === v), text: t, onclick: (e) => {
      state.view = v;
      e.currentTarget.parentElement.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === e.currentTarget)));
      rerender();
    } });
  const chip = (label, active, onclick) => h("button", { class: "chip", type: "button", "aria-pressed": String(active), text: label, onclick });

  const catRow = h("div", { class: "chips", role: "group", "aria-label": "Kategorie" });
  const wertRow = h("div", { class: "chips", role: "group", "aria-label": "Wert" });
  function drawChips() {
    clear(catRow);
    catRow.append(chip("Alle Kategorien", state.cat === "", () => { state.cat = ""; drawChips(); rerender(); }));
    for (const c of cats) catRow.append(chip(c, state.cat === c, () => { state.cat = state.cat === c ? "" : c; drawChips(); rerender(); }));
    clear(wertRow);
    for (const [v, t] of [["all", "Alle Werte"], ["with", "Mit Wert"], ["without", "Wert noch offen"]]) {
      wertRow.append(chip(t, state.wert === v, () => { state.wert = v; drawChips(); rerender(); }));
    }
  }
  drawChips();

  clear(root);
  root.append(
    h(
      "section",
      { class: "panel" },
      h("h1", { text: "LAN-Coin Wert" }),
      h("p", { class: "lead", text: "Hier steht, wie viele LAN-Coins ein Minecraft-Gegenstand auf dem LAN-Server wert ist. Suche einen Gegenstand oder stöbere durch die Liste." }),
      h(
        "div",
        { class: "controls" },
        h("div", {}, h("label", { for: "q", text: "Gegenstand suchen" }), search),
        h("div", {}, h("label", { for: "sort", text: "Sortieren" }), sort),
        h("div", { class: "seg", role: "group", "aria-label": "Ansicht" }, viewBtn("grid", "Raster"), viewBtn("table", "Tabelle"))
      ),
      catRow,
      wertRow,
      count
    ),
    h("section", { class: "panel", "aria-label": "Ergebnisse" }, results)
  );
  rerender();
}
