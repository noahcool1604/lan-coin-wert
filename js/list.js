import { api } from "./api.js";
import { reportPriceDialog } from "./moderation.js";
import { h, clear, fmt, fmtDate, openDialog, iconId, toneOf, firstLetter, stackText, showTip, hideTip } from "./ui.js";
import { spriteFor } from "./fx.js";
import { packOf } from "./pack.js";
import { addDots, itemShops, loadShops } from "./shops.js";

const SAVE = "lancoin.filter";
const state = { items: null, q: "", cat: "", sort: "name-asc", view: "grid", wert: "all" };
try { Object.assign(state, JSON.parse(sessionStorage.getItem(SAVE) || "{}")); } catch { /* ignorieren */ }
const saveState = () => { try { sessionStorage.setItem(SAVE, JSON.stringify({ q: state.q, cat: state.cat, sort: state.sort })); } catch { /* ignorieren */ } };

const plain = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const collator = new Intl.Collator("de", { sensitivity: "base", numeric: true });

function filtered() {
  const q = plain(state.q.trim());
  let list = state.items.filter((it) => {
    if (state.cat && it.kategorie !== state.cat) return false;
    if (state.wert === "with" && it.wert === null) return false;
    if (state.wert === "without" && it.wert !== null) return false;
    if (!q) return true;
    return plain(it.name).includes(q) || plain(it.altName).includes(q) || plain(it.beschreibung).includes(q) || plain(it.kategorie).includes(q) || mcId(it).includes(q.replace(/\s+/g, "_"));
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

// Items, die es nur als Block, Sonderform oder Server-Item gibt: Das Icon ist ein Platzhalter, eine passende Minecraft-ID gibt es nicht.
const CUSTOM = new Set(["Ominöses Banner", "Seelenfeuer", "TP Item", "Verschlossene Truhe"]);
function mcId(it) {
  if (CUSTOM.has(it.name)) return "";
  const m = /^(?:item|block)_([a-z0-9_]+)$/.exec(it.icon || "");
  return m ? "minecraft:" + m[1] : "";
}

async function copy(text, btn) {
  const old = btn.textContent;
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = "Kopiert ✓";
  } catch {
    btn.textContent = "Nicht möglich";
  }
  btn.classList.add("done");
  setTimeout(() => { btn.textContent = old; btn.classList.remove("done"); }, 1400);
}

function idRow(label, value) {
  const b = h("button", { class: "btn btn-small copy", type: "button", text: "Kopieren" });
  b.addEventListener("click", () => copy(value, b));
  return [h("dt", { text: label }), h("dd", { class: "idrow" }, h("code", { text: value }), b)];
}

function valueLabel(it) {
  return it.wert === null ? "Wert noch nicht festgelegt" : `${fmt(it.wert)} LAN-Coins`;
}

function openDetail(it) {
  openDialog((close) =>
    h(
      "div",
      { class: "panel", role: "document" },
      h(
        "div",
        { class: "detail-head" },
        h("div", { class: "slot tone-" + toneOf(it), "aria-hidden": "true" }, texNode(it, "ico")),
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
        mcId(it) ? idRow("Item-ID", mcId(it)) : null,
        mcId(it) ? idRow("Befehl", `/give @s ${mcId(it)} 1`) : null,
        h("dt", { text: "Zuletzt geändert" }),
        h("dd", { text: `${fmtDate(it.zuletztGeaendert)} von ${it.geaendertVon}` }),
        h("dt", { text: "Interne ID" }),
        h("dd", { class: "muted" }, h("code", { text: it.id }))
      ),
      itemShops(it),
      mcId(it)
        ? h("p", { class: "hint", text: "Die Item-ID ist aus dem Icon abgeleitet. Bei seltenen Items kann sie abweichen." })
        : CUSTOM.has(it.name) ? h("p", { class: "hint", text: "Sonderitem: Das Icon ist nur ein Platzhalter, eine einfache Minecraft-ID gibt es dafür nicht." }) : null,
      h("div", { class: "row row-end" }, h("button", { class: "btn", type: "button", text: "Preisfehler melden", onclick: () => { close(); reportPriceDialog(it); } }), h("button", { class: "btn btn-primary", type: "button", text: "Schließen", onclick: close }))
    )
  );
}

const CAT_ORDER = ["Edelsteine & Wertvolles", "Erze & Barren", "Holz", "Stein & Erde", "Glas & Keramik", "Farben & Stoffe", "Bauteile & Deko", "Pflanzen & Saatgut", "Essen & Trank", "Tierprodukte & Beute", "Ozean", "Werkzeuge", "Waffen", "Rüstung", "Redstone & Technik", "Transport", "Zaubern & Brauen", "Nether & End", "Musik", "Spawn-Eier", "Sonstiges"];

// Textur: "item_xyz" / "block_xyz" kommen aus den Minecraft-Texturen, alte IDs aus assets/icons.
function texSrc(it) {
  const m = /^(item|block)_([a-z0-9_]+)$/.exec(it.icon || "");
  if (m) return `assets/tex/${m[1]}/${m[2]}.png`;
  const id = iconId(it);
  return id ? `assets/icons/${id}.png` : "";
}
export function texNode(it, cls) {
  const pk = packOf(it.icon);
  if (pk) {
    const pimg = h("img", { class: cls, src: `assets/pack/${pk.tex}.png`, alt: "", width: 32, height: 32, loading: "lazy" });
    pimg.addEventListener("error", () => pimg.replaceWith(h("span", { class: "letter", "aria-hidden": "true", text: firstLetter(it.name) })), { once: true });
    return pimg;
  }
  const sp = spriteFor(it.icon);
  if (sp) {
    const s = h("span", { class: cls + " sp", "aria-hidden": "true" });
    s.style.backgroundPosition = sp;
    return s;
  }
  const src = texSrc(it);
  const letter = () => h("span", { class: "letter", "aria-hidden": "true", text: firstLetter(it.name) });
  if (!src) return letter();
  const img = h("img", { class: cls, src, alt: "", width: 32, height: 32, loading: "lazy" });
  img.addEventListener("error", () => img.replaceWith(letter()), { once: true });
  return img;
}

function slot(it) {
  const open = it.wert === null;
  const btn = h(
    "button",
    { class: "slot tone-" + toneOf(it), type: "button", "aria-label": `${it.name}, ${valueLabel(it)}`, onclick: () => { hideTip(); openDetail(it); } },
    texNode(it, "ico"),
    h("span", { class: "stack" + (open ? " open" : "") + (!open && stackText(it.wert).length > 5 ? " long" : ""), "aria-hidden": "true", text: stackText(it.wert) })
  );
  btn.dataset.item = it.id;
  addDots(btn, it.id);
  const show = () => showTip(btn, { name: it.name, value: open ? "Wert offen" : `${fmt(it.wert)} LAN-Coins`, cat: it.kategorie });
  btn.addEventListener("mouseenter", show);
  btn.addEventListener("focus", show);
  btn.addEventListener("mouseleave", hideTip);
  btn.addEventListener("blur", hideTip);
  return h("li", {}, btn);
}

let renderToken = 0;
function cardView() {
  return h("ul", { class: "slot-grid", "aria-label": "Gegenstände" });
}

export async function renderList(root) {
  if (!state.items) {
    clear(root);
    root.append(h("div", { class: "loading", text: "Lade Liste …" }));
  }
  try {
    const data = await api.items();
    state.items = data.items;
  } catch (e) {
    if (state.items) { /* alte Liste bleibt sichtbar */ } else {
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
  }

  const present = new Set(state.items.map((i) => i.kategorie).filter(Boolean));
  const cats = [...CAT_ORDER.filter((c) => present.has(c)), ...[...present].filter((c) => !CAT_ORDER.includes(c)).sort(collator.compare)];
  if (state.cat && !cats.includes(state.cat)) state.cat = "";

  const results = h("div", { id: "results" });
  const count = h("p", { class: "count", role: "status" });

  function rerender() {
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
    const grid = cardView(list);
    results.append(grid);
    const stagger = () => [...grid.children].slice(0, 40).forEach((li, i) => li.style.setProperty("--i", i));
    const token = ++renderToken;
    const rest = list.slice(240);
    if (rest.length) {
      grid.replaceChildren(...list.slice(0, 240).map(slot));
      stagger();
      let i = 0;
      const step = () => {
        if (token !== renderToken || !grid.isConnected) return;
        grid.append(...rest.slice(i, i + 360).map(slot));
        i += 360;
        if (i < rest.length) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    } else {
      grid.replaceChildren(...list.map(slot));
      stagger();
    }
  }

  let timer;
  const search = h("input", {
    id: "q", type: "search", value: state.q, placeholder: "Item suchen …", autocomplete: "off", enterkeyhint: "search",
    oninput: (e) => { clearTimeout(timer); timer = setTimeout(() => { state.q = e.target.value; saveState(); rerender(); }, 120); },
  });
  const sort = h(
    "select",
    { id: "sort", onchange: (e) => { state.sort = e.target.value; saveState(); rerender(); } },
    [["name-asc", "Name von A bis Z"], ["name-desc", "Name von Z bis A"], ["wert-asc", "Wert aufsteigend"], ["wert-desc", "Wert absteigend"]].map(([v, t]) =>
      h("option", { value: v, selected: state.sort === v, text: t })
    )
  );
  const chip = (label, active, onclick) => h("button", { class: "chip", type: "button", "aria-pressed": String(active), text: label, onclick });

  const catRow = h("div", { class: "chips", role: "group", "aria-label": "Kategorie" });
  function drawChips() {
    clear(catRow);
    catRow.append(chip("Alle", state.cat === "", () => { state.cat = ""; saveState(); drawChips(); rerender(); }));
    for (const c of cats) catRow.append(chip(c, state.cat === c, () => { state.cat = state.cat === c ? "" : c; saveState(); drawChips(); rerender(); }));
  }
  drawChips();
  const keys = (e) => {
    if (!search.isConnected) { document.removeEventListener("keydown", keys); return; }
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
    if (e.key === "/" && !typing && !document.querySelector("dialog[open]")) { e.preventDefault(); search.focus(); search.select(); }
    else if (e.key === "Escape" && document.activeElement === search && search.value) { search.value = ""; state.q = ""; saveState(); rerender(); }
  };
  document.addEventListener("keydown", keys);
  search.placeholder = "Item suchen … (Taste / )";

  clear(root);
  root.append(
    h(
      "section",
      { class: "panel" },
      h("h1", { text: "LAN-Coin Wert" }),
      h("p", { class: "lead", text: "Was ist ein Gegenstand auf dem LAN-Server wert? Preise in LAN-Coins (LC)." }),
      h(
        "div",
        { class: "controls" },
        h("div", {}, h("label", { for: "q", text: "Gegenstand suchen" }), search),
        h("div", {}, h("label", { for: "sort", text: "Sortieren" }), sort)
      ),
      catRow,
      count
    ),
    h("section", { class: "panel", "aria-label": "Ergebnisse" }, results)
  );
  rerender();
  loadShops(true).then(() => { for (const b of results.querySelectorAll("[data-item]")) addDots(b, b.dataset.item); }).catch(() => {});
}
