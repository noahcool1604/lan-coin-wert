// Admin-Zentrale: Spieler, Bann, TP, Konten, Scoreboards, Block-Inspektor. Nur für Operatoren (prüft auch das Backend).
import { API_BASE } from "./config.js";
import { session } from "./api.js";
import { h, clear, fmt, fmtDate, toast, openDialog, confirmDialog, loadIconData } from "./ui.js";
import { texNode } from "./list.js";
import { spriteFor } from "./fx.js";

// Bedrock nennt manche Items anders als die Symbol-Sammlung (Java-Namen). Hier die Übersetzung.
const BEDROCK_ALIAS = {"noteblock":"note_block","golden_rail":"powered_rail","web":"cobweb","deadbush":"dead_bush","mob_spawner":"spawner","end_bricks":"end_stone_bricks","brick_block":"bricks","waterlily":"lily_pad","slime":"slime_block","red_nether_brick":"red_nether_bricks","magma":"magma_block","quartz_ore":"nether_quartz_ore","melon_block":"melon","stonecutter_block":"stonecutter","frame":"item_frame","glow_frame":"glow_item_frame","lit_pumpkin":"jack_o_lantern","trapdoor":"oak_trapdoor","fence_gate":"oak_fence_gate","fence":"oak_fence","wooden_button":"oak_button","wooden_pressure_plate":"oak_pressure_plate","wooden_door":"oak_door","chest_boat":"oak_chest_boat","boat":"oak_boat","empty_map":"map","netherbrick":"nether_brick","grass_path":"dirt_path","hardened_clay":"terracotta","snow_layer":"snow","sweet_berry_bush":"sweet_berries","silver_glazed_terracotta":"light_gray_glazed_terracotta","daylight_detector_inverted":"daylight_detector","lit_furnace":"furnace","lit_blast_furnace":"blast_furnace","lit_smoker":"smoker","lit_redstone_ore":"redstone_ore","lit_deepslate_redstone_ore":"deepslate_redstone_ore","lit_redstone_lamp":"redstone_lamp","unlit_redstone_torch":"redstone_torch","redstone_wire":"redstone","unpowered_repeater":"repeater","powered_repeater":"repeater","unpowered_comparator":"comparator","powered_comparator":"comparator","trip_wire":"string","carrots":"carrot","potatoes":"potato","cocoa":"cocoa_beans","pumpkin_stem":"pumpkin_seeds","melon_stem":"melon_seeds","stonebrick":"stone_bricks","zombie_pigman_spawn_egg":"zombified_piglin_spawn_egg","torchflower_crop":"torchflower_seeds","pitcher_crop":"pitcher_pod","frog_spawn":"frogspawn","end_brick_stairs":"end_stone_brick_stairs","prismarine_bricks_stairs":"prismarine_brick_stairs","bamboo_sapling":"bamboo","small_dripleaf_block":"small_dripleaf","azalea_leaves_flowered":"flowering_azalea_leaves","waxed_copper":"waxed_copper_block","dirt_with_roots":"rooted_dirt","cave_vines":"glow_berries","lodestone_compass":"compass","bed":"red_bed","powder_snow":"powder_snow_bucket","undyed_shulker_box":"shulker_box","end_portal":"end_portal_frame","chemistry_table":"crafting_table"};
const canon = (id) => BEDROCK_ALIAS[id] || id;

async function call(method, path, body) {
  const s = session.get();
  if (!s) throw Object.assign(new Error("Bitte neu anmelden."), { status: 401 });
  let res;
  try {
    res = await fetch(API_BASE + path, {
      method,
      headers: { authorization: "Bearer " + s.token, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Keine Verbindung zum Server.");
  }
  let data = null;
  try { data = await res.json(); } catch { /* leer */ }
  if (!res.ok) {
    if (res.status === 401) session.clear();
    throw Object.assign(new Error((data && data.error) || `Fehler ${res.status}`), { status: res.status });
  }
  return data;
}

export function formDialog(title, fields, submitText, onSubmit) {
  openDialog((close) => {
    const err = h("p", { class: "error-text", role: "alert" });
    const inputs = {};
    const form = h(
      "form",
      {
        novalidate: true,
        onsubmit: async (e) => {
          e.preventDefault();
          err.textContent = "";
          const v = {};
          for (const f of fields) v[f.id] = f.type === "number" ? (inputs[f.id].value === "" ? NaN : Number(inputs[f.id].value)) : inputs[f.id].value.trim();
          try { await onSubmit(v); close(); } catch (ex) { err.textContent = ex.message; }
        },
      },
      fields.map((f) => {
        const el = f.options
          ? h("select", { id: "f-" + f.id }, f.options.map(([val, text]) => h("option", { value: val, text })))
          : h("input", { id: "f-" + f.id, type: f.type || "text", value: f.value ?? "", placeholder: f.placeholder || "", list: f.list, autocomplete: "off", step: f.type === "number" ? "any" : undefined });
        inputs[f.id] = el;
        return h("div", { class: "field" }, h("label", { for: "f-" + f.id, text: f.label }), el);
      }),
      err,
      h("div", { class: "row row-end" }, h("button", { class: "btn", type: "button", text: "Abbrechen", onclick: close }), h("button", { class: "btn btn-primary", type: "submit", text: submitText }))
    );
    return h("div", { class: "panel", role: "document" }, h("h2", { text: title }), form);
  });
}

const DURS = [["0", "Dauerhaft"], ["1", "1 Stunde"], ["6", "6 Stunden"], ["12", "12 Stunden"], ["24", "1 Tag"], ["72", "3 Tage"], ["168", "7 Tage"], ["336", "14 Tage"], ["720", "30 Tage"]];
const DUR_FIELDS = [{ id: "dauer", label: "Dauer (danach wird der Bann automatisch aufgehoben)", options: DURS }, { id: "eigen", label: "Oder eigene Dauer in Stunden (optional)", type: "number", placeholder: "z. B. 48" }];
const banHours = (v) => (Number.isFinite(v.eigen) && v.eigen > 0 ? v.eigen : Number(v.dauer) || 0);
const TYPES = { tp: "Teleport", kick: "Kick", balance: "Konto", score: "Scoreboard", inspector: "Inspektor", invdelete: "Item löschen", account: "Konto anlegen", notify: "Chat-Meldung" };
const STATUS = { pending: "wartet", done: "ausgeführt", failed: "fehlgeschlagen" };

export async function renderZentrale(root, opts = {}) {
  clear(root);
  if (!session.get()) {
    root.append(h("section", { class: "panel" }, h("h1", { text: "Admin-Zentrale" }), h("p", { text: "Bitte melde dich zuerst an." }), h("a", { class: "btn btn-primary", href: "#/konto", text: "Zur Anmeldung" })));
    return () => {};
  }
  let me;
  try { me = await call("GET", "/api/me"); } catch (e) {
    root.append(h("section", { class: "panel" }, h("h1", { text: "Admin-Zentrale" }), h("p", { class: "error-text", role: "alert", text: e.message })));
    return () => {};
  }
  if (!me.user.admin) {
    root.append(h("section", { class: "panel" }, h("h1", { text: "Admin-Zentrale" }), h("p", { text: "Dafür fehlt dir die Berechtigung. Die Zentrale ist nur für Operatoren (OP) des Servers." })));
    return () => {};
  }

  let data = null;
  let tab = opts.tab || "spieler";
  let q = "";
  let sbName = "";
  let dead = false;
  const body = h("div");
  const tabs = h("div", { class: "chips", role: "group", "aria-label": "Bereiche der Zentrale" });
  const names = h("datalist", { id: "zn" });
  const status = h("p", { class: "count", role: "status" });

  const act = async (payload, okText = "Aktion angelegt. Sie wird in wenigen Sekunden im Spiel ausgeführt.") => {
    await call("POST", "/api/admin/action", payload);
    toast(okText);
    await load();
  };
  const banDialog = (name) =>
    formDialog(`${name} bannen`, [{ id: "reason", label: "Grund (optional)" }, ...DUR_FIELDS], "Bannen", async (v) => {
      const hours = banHours(v);
      await call("POST", "/api/admin/ban", { name, reason: v.reason, hours });
      toast(`${name} ist ${hours ? "für " + hours + " Std. " : ""}gebannt und wird gekickt, sobald er online ist.`);
      await load();
    });
  const unban = async (name) => {
    if (!(await confirmDialog({ title: "Bann aufheben", message: `${name} wieder zulassen?`, confirmText: "Entbannen" }))) return;
    try { await call("POST", "/api/admin/unban", { name }); toast(`${name} ist entbannt.`); await load(); } catch (e) { toast(e.message, "bad"); }
  };
  const kick = (name) => formDialog(`${name} kicken`, [{ id: "reason", label: "Grund (optional)" }], "Kicken", (v) => act({ type: "kick", player: name, reason: v.reason }));
  const tp = (name) =>
    formDialog(`${name} teleportieren`, [
      { id: "to", label: "Zu Spieler (leer lassen für Koordinaten)", list: "zn" },
      { id: "x", label: "x", type: "number" }, { id: "y", label: "y", type: "number" }, { id: "z", label: "z", type: "number" },
      { id: "dimension", label: "Dimension", options: [["overworld", "Oberwelt"], ["nether", "Nether"], ["the_end", "Ende"]] },
    ], "Teleportieren", (v) => act({ type: "tp", player: name, to: v.to || undefined, x: v.x, y: v.y, z: v.z, dimension: v.dimension }));
  const konto = (name) =>
    formDialog(`Konto von ${name}`, [
      { id: "mode", label: "Aktion", options: [["add", "Betrag addieren (negativ = abziehen)"], ["set", "Stand setzen"]] },
      { id: "value", label: "LAN-Coins", type: "number" },
    ], "Ausführen", (v) => act({ type: "balance", player: name, mode: v.mode, value: v.value }));
  const score = (objective, name) =>
    formDialog(`${name} in „${objective}“`, [
      { id: "mode", label: "Aktion", options: [["set", "Stand setzen"], ["add", "Betrag addieren"]] },
      { id: "value", label: "Wert", type: "number" },
    ], "Ausführen", (v) => act({ type: "score", objective, player: name, mode: v.mode, value: v.value }));

  const allow = async (name, on) => {
    try {
      await call("POST", "/api/admin/inspector", { name, allow: on });
      toast(on ? `${name} darf den Block-Inspektor benutzen.` : `${name} darf den Block-Inspektor nicht mehr benutzen.`);
      await load();
    } catch (e) { toast(e.message, "bad"); }
  };
  const giveInspector = (name) => act({ type: "inspector", player: name }, "Der Block-Inspektor wird im Spiel ins Inventar gelegt.").catch((e) => toast(e.message, "bad"));

  const btn = (text, fn, cls = "btn btn-small") => h("button", { class: cls, type: "button", text, onclick: fn });

  const isInsp = (p) => (data.inspectors || []).some((n) => n.toLowerCase() === p.name.toLowerCase());

  const sure = (title, message, confirmText) => confirmDialog({ title, message, confirmText });
  const DIMS = [["overworld", "Oberwelt"], ["nether", "Nether"], ["the_end", "Ende"]];
  const dimOf = (d) => (["overworld", "nether", "the_end"].includes(String(d)) ? String(d) : "overworld");
  const tpAll = () =>
    formDialog("Alle Online-Spieler teleportieren", [
      { id: "to", label: "Zu Spieler (leer lassen für Koordinaten)", list: "zn" },
      { id: "x", label: "x", type: "number" }, { id: "y", label: "y", type: "number" }, { id: "z", label: "z", type: "number" },
      { id: "dimension", label: "Dimension", options: DIMS },
    ], "Weiter", async (v) => {
      if (!(await sure("Wirklich alle teleportieren?", "Alle Spieler, die gerade online sind, werden sofort teleportiert.", "Ja, alle teleportieren"))) throw new Error("Abgebrochen.");
      await act({ type: "tp", player: "*", to: v.to || undefined, x: v.x, y: v.y, z: v.z, dimension: v.dimension });
    });
  const goPlace = (pl) =>
    formDialog(`Zu „${pl.name}“ teleportieren`, [{ id: "who", label: "Wer? (Spielername, leer lassen = alle Online-Spieler)", list: "zn" }], "Weiter", async (v) => {
      const all = !v.who;
      if (!(await sure(all ? "Wirklich alle teleportieren?" : `${v.who} teleportieren?`, all ? `Alle Online-Spieler werden zu „${pl.name}“ teleportiert.` : `${v.who} wird zu „${pl.name}“ teleportiert.`, "Ja, teleportieren"))) throw new Error("Abgebrochen.");
      await act({ type: "tp", player: all ? "*" : v.who, x: pl.x, y: pl.y, z: pl.z, dimension: dimOf(pl.dimension || pl.dim) });
    });

  // Orte (eigene Marker der Website) und Marker der TP-Mod (nur lesen, falls das Pack sie sehen kann)
  let places = null;
  const loadPlaces = async () => {
    try { places = await call("GET", "/api/admin/markers"); } catch (e) { places = { markers: [], mod: null, error: e.message }; }
    if (!dead) draw();
  };
  const savePlaces = async (list) => {
    const r = await call("POST", "/api/admin/markers", { markers: list });
    places = { ...(places || {}), markers: r.markers };
    draw();
  };
  const addPlace = (pre = {}) =>
    formDialog("Ort hinzufügen", [
      { id: "name", label: "Name", value: pre.name || "" },
      { id: "x", label: "x", type: "number", value: pre.x }, { id: "y", label: "y", type: "number", value: pre.y }, { id: "z", label: "z", type: "number", value: pre.z },
      { id: "dimension", label: "Dimension", options: DIMS },
    ], "Speichern", async (v) => {
      if (!v.name) throw new Error("Der Name fehlt.");
      if (![v.x, v.y, v.z].every(Number.isFinite)) throw new Error("Gib x, y und z an.");
      await savePlaces([...(places.markers || []), { name: v.name, x: v.x, y: v.y, z: v.z, dimension: v.dimension }]);
      toast("Ort gespeichert.");
    });
  const delPlace = async (i) => {
    const pl = places.markers[i];
    if (!(await sure("Ort löschen", `„${pl.name}“ von der Website entfernen? Im Spiel ändert sich nichts.`, "Löschen"))) return;
    try { await savePlaces(places.markers.filter((_, k) => k !== i)); toast("Ort gelöscht."); } catch (e) { toast(e.message, "bad"); }
  };

  // Inventare: Raster wie im Spiel. Online-Spieler live, Offline-Spieler als letzter bekannter Stand.
  // Die Ender-Kiste kann ein Bedrock-Pack nicht auslesen.
  let invActive = false;
  let invData = {};
  let invNames = ["*"];
  let invSel = null;
  let invWatch = 0;
  let lastInvPost = 0;
  let catById = null;
  loadIconData().then((c) => { catById = new Map(c.map((x) => [x.id, x.name])); }).catch(() => {});
  const keyOfName = (n) => String(n).trim().toLowerCase();
  const requestInv = async (names) => {
    await call("POST", "/api/admin/inv", { names });
    lastInvPost = Date.now();
    invActive = true;
    await refreshInv();
  };
  const refreshInv = async () => {
    if (!invActive) return;
    if (!(invWatch > 0 || tab === "inventare")) { invActive = false; return; }
    try {
      if (Date.now() - lastInvPost > 30000) { await call("POST", "/api/admin/inv", { names: invNames }); lastInvPost = Date.now(); }
      invData = { ...invData, ...((await call("GET", "/api/admin/inv")).inv || {}) };
    } catch { /* nächster Versuch */ }
  };
  const isOnline = (name) => !!(data && data.players.find((p) => keyOfName(p.name) === keyOfName(name) && p.online));
  const ensureInv = async (name) => {
    try {
      if (isOnline(name)) { invNames = [name]; await requestInv([name]); }
      else { invData = { ...invData, ...((await call("GET", "/api/admin/inv?name=" + encodeURIComponent(name))).inv || {}) }; }
    } catch (e) { toast(e.message, "bad"); }
  };
  const ARMOR = ["Kopf", "Brust", "Beine", "Füße"];
  const itemName = (i) => (catById && catById.get("item_" + canon(i.id))) || i.id.replaceAll("_", " ");
  const slotLabel = (k) => (typeof k === "number" ? (k < 9 ? `Hotbar ${k + 1}` : `Inventar ${k - 8}`) : k);
  const invGrid = (e, name, live) => {
    if (!e) return h("p", { class: "hint", text: "Noch kein Stand vorhanden. Er wird gespeichert, sobald der Spieler online war und das Inventar abgefragt oder beim Verlassen gesichert wurde." });
    const bySlot = new Map(e.items.map((i) => [i.s, i]));
    const del = async (key, i) => {
      if (!(await sure("Item löschen?", `${i.n}× ${itemName(i)} aus dem Inventar von ${name} entfernen? Das lässt sich nicht rückgängig machen.`, "Ja, löschen"))) return;
      try { await act({ type: "invdelete", player: name, slot: key, item: i.id }, "Das Item wird im Spiel entfernt."); } catch (ex) { toast(ex.message, "bad"); }
    };
    const cell = (key) => {
      const i = bySlot.get(key);
      const label = slotLabel(key);
      const b = h("button", { class: "cell" + (i ? "" : " empty"), type: "button", disabled: !i || !live, title: i ? `${i.n}× ${itemName(i)}${i.nm ? ` („${i.nm}“)` : ""} · ${label}${live ? " · Klick zum Löschen" : ""}` : label, "aria-label": i ? `${i.n}× ${itemName(i)}, ${label}` : `${label}, leer`, onclick: () => i && del(key, i) });
      if (i) {
        let ico = null;
        try { if (spriteFor("item_" + canon(i.id))) ico = texNode({ name: itemName(i), icon: "item_" + canon(i.id) }, "ico"); } catch { /* Buchstabe statt Symbol */ }
        b.append(ico || h("span", { class: "letter", text: itemName(i).slice(0, 1).toUpperCase() }), i.n > 1 ? h("span", { class: "cnt", text: String(i.n) }) : null);
      }
      return b;
    };
    const range = (a, z) => Array.from({ length: z - a + 1 }, (_, k) => a + k);
    return h("div", { class: "invview" },
      h("div", { class: "invside" }, h("div", { class: "invcap", text: "Rüstung" }), ARMOR.map(cell), h("div", { class: "invcap", text: "Nebenhand" }), cell("Nebenhand")),
      h("div", { class: "invmain" }, h("div", { class: "invgrid" }, range(9, 35).map(cell)), h("div", { class: "invgrid hot" }, range(0, 8).map(cell))));
  };
  const invBlock = (name) => {
    const e = invData[keyOfName(name)];
    const live = isOnline(name);
    const state = live
      ? h("p", { class: "hint", text: e ? "Live vom Spielserver. Ein Klick auf ein Item löscht es nach Rückfrage." : "Wird geladen …" })
      : h("p", { class: "hint", text: e ? `Spieler ist offline. Letzter bekannter Stand: ${fmtDate(new Date(e.at).toISOString())}. Löschen geht nur bei Online-Spielern.` : "Spieler ist offline." });
    return h("div", { class: "invblock" }, state, e || !live ? invGrid(e, name, live) : null, h("p", { class: "hint", text: "Ender-Kiste: Bedrock stellt sie Packs nicht zur Verfügung, deshalb kann sie hier nicht angezeigt werden." }));
  };

  const playerDialog = (name) => {
    invWatch++;
    ensureInv(name);
    openDialog((close) => {
      const p = data.players.find((x) => keyOfName(x.name) === keyOfName(name)) || { name, balance: 0 };
      const sbRows = (data.scoreboards || []).flatMap((s) => s.scores.filter((e) => keyOfName(e.name) === keyOfName(name)).map((e) => ({ obj: s.name, label: s.displayName && s.displayName !== s.name ? s.displayName : s.name, score: e.score })));
      const invBox = h("div");
      let timer = null;
      const drawInv = () => {
        if (!invBox.isConnected) { clearInterval(timer); invWatch = Math.max(0, invWatch - 1); return; }
        clear(invBox);
        invBox.append(h("h3", { text: "Inventar" }), invBlock(name));
      };
      invBox.append(h("h3", { text: "Inventar" }), invBlock(name));
      timer = setInterval(async () => { await refreshInv(); drawInv(); }, 4000);
      const row = h("div", { class: "row" },
        btn("Konto ändern", () => konto(name)),
        p.banned ? btn("Entbannen", () => unban(name)) : p.admin ? null : btn("Bannen", () => banDialog(name), "btn btn-small btn-danger"),
        p.online ? btn("Teleportieren", () => tp(name)) : null,
        p.online && !p.admin ? btn("Kicken", () => kick(name)) : null,
        p.online && (p.admin || isInsp(p)) ? btn("Inspektor geben", () => giveInspector(name)) : null);
      return h("div", { class: "panel player-view", role: "document" },
        h("h2", { text: name }),
        h("p", {}, p.online ? h("span", { class: "tag ok", text: "online" }) : h("span", { class: "tag", text: "offline" }), " ", p.admin ? h("span", { class: "tag", text: "OP" }) : null, p.banned ? h("span", { class: "tag bad", text: "gebannt" }) : null),
        h("p", { text: `Kontostand: ${fmt(p.balance)} LC · Zuletzt online: ${p.online ? "jetzt" : p.lastSeen ? fmtDate(p.lastSeen) : "unbekannt"}` }),
        row,
        h("h3", { text: "Scoreboards" }),
        sbRows.length ? h("ul", { class: "zlist" }, sbRows.map((r) => h("li", {}, h("div", {}, h("strong", { text: r.label }), h("div", { class: "hint", text: fmt(r.score) })), btn("Ändern", () => score(r.obj, name))))) : h("p", { class: "hint", text: "Keine Einträge in den bekannten Scoreboards." }),
        invBox,
        h("div", { class: "row row-end" }, h("button", { class: "btn", type: "button", text: "Schließen", onclick: close })));
    });
  };

  const views = {
    orte() {
      if (!places) { loadPlaces(); return h("p", { class: "loading", text: "Lade …" }); }
      const own = places.markers || [];
      const mod = Array.isArray(places.mod) ? places.mod : null;
      return h("div", {},
        h("div", { class: "row" }, btn("Ort hinzufügen …", () => addPlace(), "btn btn-primary"), btn("Alle Online-Spieler teleportieren …", tpAll)),
        h("h3", { text: "Eigene Orte" }),
        own.length ? h("ul", { class: "zlist" }, own.map((pl, i) => h("li", {}, h("div", {}, h("strong", { text: pl.name }), h("div", { class: "hint", text: `${pl.x} ${pl.y} ${pl.z} (${pl.dimension})` })), h("div", { class: "row" }, btn("Hin …", () => goPlace(pl)), btn("Löschen", () => delPlace(i), "btn btn-small btn-danger"))))) : h("p", { class: "empty", text: "Noch keine Orte. Lege einen an, dann kannst du Spieler dorthin teleportieren." }),
        h("h3", { text: "Marker der TP-Mod" }),
        mod ? (mod.length ? h("ul", { class: "zlist" }, mod.map((m) => h("li", {}, h("div", {}, h("strong", { text: m.name }), h("div", { class: "hint", text: `${m.x} ${m.y} ${m.z} (${dimOf(m.dim)})${m.hid ? " · privat" : ""}` })), h("div", { class: "row" }, btn("Hin …", () => goPlace({ name: m.name, x: m.x, y: m.y, z: m.z, dimension: dimOf(m.dim) })), btn("Als Ort übernehmen", () => addPlace({ name: m.name, x: m.x, y: m.y, z: m.z })))))) : h("p", { class: "empty", text: "Die Mod hat keine Marker." })) : h("p", { class: "hint", text: "Die Marker der TP-Mod kann das Pack nicht lesen (Bedrock speichert solche Daten getrennt je Pack). Lege die Orte hier von Hand an, am besten mit „Ort hinzufügen“." }));
    },
    inventare() {
      const all = data.players;
      if (!all.length) return h("p", { class: "empty", text: "Noch keine Spieler bekannt." });
      if (!invSel || !all.some((p) => p.name === invSel)) { invSel = (all.find((p) => p.online) || all[0]).name; ensureInv(invSel).then(() => { if (root.isConnected) draw(); }); }
      const pick = h("div", { class: "invpick", role: "group", "aria-label": "Spieler wählen" }, all.slice().sort((x, y) => (y.online - x.online) || x.name.localeCompare(y.name)).map((p) =>
        h("button", { class: "chip", type: "button", "aria-pressed": String(p.name === invSel), text: p.name + (p.online ? " · online" : ""), onclick: async () => { invSel = p.name; draw(); await ensureInv(p.name); if (root.isConnected) draw(); } })));
      const allBtn = btn("Alle Online-Spieler neu laden …", async () => {
        if (!(await sure("Alle Inventare laden?", "Die Inventare aller Spieler, die gerade online sind, werden vom Spielserver abgefragt.", "Ja, alle laden"))) return;
        invNames = ["*"];
        try { await requestInv(["*"]); draw(); } catch (e) { toast(e.message, "bad"); }
      });
      return h("div", { class: "invlayout" }, h("div", {}, allBtn, pick), h("div", { class: "invshow" }, h("h3", { text: invSel }), invBlock(invSel)));
    },
    spieler() {
      const list = data.players.filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()));
      const search = h("input", { type: "search", placeholder: "Spieler suchen …", value: q, "aria-label": "Spieler suchen", oninput: (e) => { q = e.target.value; draw(); const i = body.querySelector("input[type=search]"); if (i) { i.focus(); i.setSelectionRange(q.length, q.length); } } });
      return h("div", {}, search, h("div", { class: "row" }, btn("Alle Online-Spieler teleportieren …", tpAll)), list.length === 0 ? h("p", { class: "empty", text: "Keine Spieler gefunden." }) : h("ul", { class: "zlist" }, list.map((p) =>
        h("li", {},
          h("div", { class: "zname" }, h("button", { class: "link-btn", type: "button", text: p.name, "aria-label": `${p.name}: Details öffnen`, onclick: () => playerDialog(p.name) }), " ", p.online ? h("span", { class: "tag ok", text: "online" }) : null, p.admin ? h("span", { class: "tag", text: "OP" }) : null, p.banned ? h("span", { class: "tag bad", text: "gebannt" }) : null, isInsp(p) && !p.admin ? h("span", { class: "tag", text: "Inspektor" }) : null, h("div", { class: "hint", text: `${fmt(p.balance)} LC` })),
          h("div", { class: "row" },
            p.online ? btn("TP", () => tp(p.name)) : null,
            (p.admin || isInsp(p)) ? btn("Inspektor geben", () => giveInspector(p.name)) : null,
            !p.admin ? btn(isInsp(p) ? "Inspektor entziehen" : "Inspektor erlauben", () => allow(p.name, !isInsp(p))) : null,
            p.online && !p.admin ? btn("Kick", () => kick(p.name)) : null,
            btn("Konto", () => konto(p.name)),
            p.banned ? btn("Entbannen", () => unban(p.name)) : p.admin ? null : btn("Bannen", () => banDialog(p.name), "btn btn-small btn-danger"))))));
    },
    bann() {
      const form = h("div", {}, btn("Spieler bannen …", () => formDialog("Spieler bannen", [{ id: "name", label: "Minecraft-Name", list: "zn" }, { id: "reason", label: "Grund (optional)" }, ...DUR_FIELDS], "Bannen", async (v) => { await call("POST", "/api/admin/ban", { name: v.name, reason: v.reason, hours: banHours(v) }); toast("Gebannt."); await load(); }), "btn btn-primary"));
      const rows = [...data.bans.map((b) => ({ name: b.name, text: `${b.reason || "kein Grund"} · von ${b.by}, ${fmtDate(b.since)} · ${b.until ? "bis " + fmtDate(b.until) : "dauerhaft"}` }))];
      return h("div", {}, h("p", { class: "muted", text: "Gebannte werden sofort und immer wieder gekickt, ganz ohne Tags. Bannen geht hier und im Spiel (Admin-Menü oder /scriptevent lan:ban Name Grund), beides gilt überall. Operatoren kann man nicht bannen." }), form, rows.length === 0 ? h("p", { class: "empty", text: "Niemand ist gebannt." }) : h("ul", { class: "zlist" }, rows.map((r) => h("li", {}, h("div", {}, h("strong", { text: r.name }), h("div", { class: "hint", text: r.text })), btn("Entbannen", () => unban(r.name))))));
    },
    aktionen() {
      if (!data.actions.length) return h("p", { class: "empty", text: "Noch keine Aktionen." });
      return h("ul", { class: "zlist" }, data.actions.map((a) => {
        const p = a.payload;
        const detail = a.type === "tp" ? (p.to ? `zu ${p.to}` : `${p.x} ${p.y} ${p.z} (${p.dimension})`) : a.type === "kick" ? p.reason || "" : a.type === "inspector" ? "Block-Inspektor geben" : a.type === "notify" ? p.text : a.type === "account" ? `Konto „${p.name}“ in der Bank` : a.type === "invdelete" ? `${p.item} aus Platz ${p.slot} entfernen` : a.type === "balance" ? `${p.mode === "add" ? "addieren" : "setzen"} ${fmt(p.value)}` : `${p.objective}: ${p.mode === "add" ? "addieren" : "setzen"} ${fmt(p.value)}`;
        return h("li", {}, h("div", {}, h("strong", { text: `${TYPES[a.type] || a.type}: ${p.player}` }), h("div", { class: "hint", text: `${detail} · ${a.actor}, ${fmtDate(a.created)}${a.result ? " · " + a.result : ""}` })), h("span", { class: "tag " + (a.status === "done" ? "ok" : a.status === "failed" ? "bad" : ""), text: STATUS[a.status] || a.status }));
      }));
    },
    scoreboards() {
      const sbs = data.scoreboards || [];
      if (!sbs.length) return h("p", { class: "empty", text: "Noch keine Scoreboards empfangen. Der Spielserver sendet sie etwa einmal pro Minute." });
      if (!sbs.some((s) => s.name === sbName)) sbName = sbs.find((s) => s.name === "Bank") ? "Bank" : sbs[0].name;
      const cur = sbs.find((s) => s.name === sbName);
      const sel = h("select", { "aria-label": "Scoreboard", onchange: (e) => { sbName = e.target.value; draw(); } }, sbs.map((s) => h("option", { value: s.name, selected: s.name === sbName, text: s.displayName && s.displayName !== s.name ? `${s.displayName} (${s.name})` : s.name })));
      const sorted = cur.scores.slice().sort((a, b) => b.score - a.score);
      return h("div", {}, sel, h("p", { class: "hint", text: `Stand ${data.scoreboardsAt ? fmtDate(data.scoreboardsAt) : "?"}. Angezeigt werden höchstens 150 Einträge.` }), btn("Eintrag hinzufügen …", () => formDialog("Eintrag hinzufügen", [{ id: "name", label: "Spielername", list: "zn" }], "Weiter", (v) => { score(sbName, v.name); }), "btn"),
        h("ul", { class: "zlist" }, sorted.map((e) => h("li", {}, h("div", {}, h("strong", { text: e.name }), h("div", { class: "hint", text: fmt(e.score) })), btn("Ändern", () => score(sbName, e.name))))));
    },
  };
  const labels = { spieler: "Spieler", orte: "Orte", inventare: "Inventare", bann: "Bann", aktionen: "Aktionen", scoreboards: "Scoreboards" };

  function draw() {
    clear(tabs);
    for (const [k, t] of Object.entries(labels)) tabs.append(h("button", { class: "chip", type: "button", "aria-pressed": String(tab === k), text: t, onclick: () => { tab = k; draw(); } }));
    if (!data) return;
    clear(names);
    for (const p of data.players) names.append(h("option", { value: p.name }));
    status.textContent = data.serverOnline ? "Spielserver ist online." : "Spielserver ist gerade nicht erreichbar. Aktionen werden erst danach ausgeführt.";
    clear(body);
    body.append(views[tab]());
  }
  let lastKey = "";
  async function load() {
    try { data = await call("GET", "/api/admin/overview"); } catch (e) {
      if (e.status === 401 || e.status === 403) { session.clear(); location.hash = "#/konto"; return; }
      toast(e.message, "bad");
      return;
    }
    if (invActive) await refreshInv();
    const key = JSON.stringify(data);
    const a = document.activeElement;
    const typing = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && body.contains(a);
    if (!dead && key !== lastKey && !typing) { lastKey = key; draw(); }
  }

  root.append(h("section", { class: "panel" }, ...(opts.embedded ? [] : [h("h1", { text: "Admin-Zentrale" }), h("p", { class: "lead", text: "Spieler verwalten, bannen, teleportieren, Konten und Scoreboards ändern, Block-Inspektor vergeben. Aktionen laufen über den Spielserver." })]), ...(opts.sidebar ? [] : [tabs]), status, names), h("section", { class: "panel" }, body));
  draw();
  await load();
  const timer = setInterval(() => { if (!document.querySelector("dialog[open]")) load(); }, 6000);
  return () => { dead = true; clearInterval(timer); };
}
