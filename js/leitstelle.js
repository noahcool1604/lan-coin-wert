// Leitstelle: Notrufe für Feuerwehr, Rettungsdienst, Polizei und DLRG, plus virtueller Piepser auf jeder Seite.
import { api, session } from "./api.js";
import { h, clear, toast, fmtDate, openDialog } from "./ui.js";

const SVC = { ffw: "Feuerwehr", drk: "Rettungsdienst", pol: "Polizei", dlrg: "DLRG" };
const ICON = { ffw: "🚒", drk: "🚑", pol: "🚓", dlrg: "🛟" };
const STATUS = { open: "Offen", claimed: "Im Einsatz", done: "Erledigt" };

let audio = null;
const soundOn = () => { try { return localStorage.getItem("lc-pager-sound") !== "0"; } catch { return true; } };
const setSound = (v) => { try { localStorage.setItem("lc-pager-sound", v ? "1" : "0"); } catch { /* egal */ } };
function ctxAudio() {
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === "suspended") audio.resume(); } catch { audio = null; }
  return audio;
}
export function beepPager(times = 4) {
  if (!soundOn()) return;
  const c = ctxAudio();
  if (!c || c.state !== "running") return;
  for (let i = 0; i < times * 2; i++) {
    const t = c.currentTime + i * 0.18;
    const o = c.createOscillator(), g = c.createGain();
    o.type = "square"; o.frequency.value = i % 2 ? 1250 : 1750;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.16);
  }
}
// Browser erlauben Ton erst nach einer Berührung der Seite.
for (const ev of ["pointerdown", "keydown"]) window.addEventListener(ev, () => { if (!audio) ctxAudio(); else if (audio.state === "suspended") audio.resume(); }, { passive: true });

// ---------- Piepser (auf jeder Seite, nur für Mitglieder)
let pagerBox = null, seen = null, timer = null, last = null, leitMember = false;
export const isLeitMember = () => leitMember;
function setMember(v) { if (v !== leitMember) { leitMember = v; window.dispatchEvent(new Event("lc-leit")); } }
function drawPager(open) {
  if (!open.length) { if (pagerBox) { pagerBox.remove(); pagerBox = null; } return; }
  if (!pagerBox) { pagerBox = h("a", { class: "pager", href: "#/leitstelle", role: "alert" }); document.body.append(pagerBox); }
  const a = open[0];
  clear(pagerBox);
  pagerBox.append(h("div", { class: "pager-led", "aria-hidden": "true" }), h("div", { class: "pager-lcd" }, h("strong", { text: `${ICON[a.svc]} ${SVC[a.svc]}` }), h("div", { text: `${a.caller}: ${a.text}`.slice(0, 80) }), open.length > 1 ? h("div", { class: "hint", text: `+ ${open.length - 1} weitere` }) : null));
}
async function pagerPoll() {
  if (!session.get()) { drawPager([]); seen = null; setMember(false); return; }
  try {
    const d = await api.call("GET", "/api/leitstelle");
    last = d;
    setMember(!!d.member);
    const open = d.alarms.filter((a) => a.status === "open");
    drawPager(d.member ? open : []);
    if (!d.member) return;
    if (seen === null) { seen = new Set(d.alarms.map((a) => a.id)); return; }
    const fresh = d.alarms.filter((a) => !seen.has(a.id) && a.status === "open");
    for (const a of d.alarms) seen.add(a.id);
    if (fresh.length) {
      beepPager(5);
      toast(`ALARM ${SVC[fresh[0].svc]}: ${fresh[0].caller} – ${fresh[0].text}`, "bad");
      try { if (window.Notification && Notification.permission === "granted") new Notification(`Alarm ${SVC[fresh[0].svc]}`, { body: `${fresh[0].caller}: ${fresh[0].text}` }); } catch { /* egal */ }
      try { navigator.vibrate && navigator.vibrate([300, 150, 300, 150, 300]); } catch { /* egal */ }
    }
  } catch { /* nächster Takt */ }
}
export function startPager() {
  clearInterval(timer);
  pagerPoll();
  timer = setInterval(() => { if (!document.hidden) pagerPoll(); }, 4000);
}


// ---------- Notruf-Dialog (von jeder Seite)
const KINDS = [
  ["Brand / Feuer", ["ffw"]],
  ["Medizinischer Notfall", ["drk"]],
  ["Überfall / Verbrechen", ["pol"]],
  ["Wasser- oder Bootsunfall", ["dlrg", "drk"]],
  ["Verkehrsunfall", ["pol", "drk"]],
  ["Etwas anderes", []],
];
export function notrufDialog(after) {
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
        close(); if (after) after();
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

// Roter Notruf-Knopf, auf jeder Seite
export function mountNotrufButton() {
  if (document.getElementById("notruf-fab")) return;
  const b = h("button", { id: "notruf-fab", class: "notruf-fab", type: "button", text: "Notruf", "aria-label": "Notruf absetzen", onclick: () => notrufDialog() });
  const top = document.querySelector(".top-inner");
  if (top) top.prepend(b); else document.body.append(b);
}

// ---------- Seite
function memberDialog(svcId, onDone) {
  openDialog((close) => {
    const sel = h("select", { id: "dm-svc", "aria-label": "Dienst" }, Object.entries(SVC).map(([k, v]) => h("option", { value: k, text: v, selected: k === svcId })));
    const name = h("input", { id: "dm-name", type: "text", maxlength: "40", autocomplete: "off", placeholder: "Spielername" });
    const err = h("p", { class: "error-text", role: "alert" });
    const go = h("button", { class: "btn btn-primary", type: "button", text: "Hinzufügen" });
    go.addEventListener("click", async () => {
      err.textContent = ""; go.disabled = true;
      try { await api.call("POST", "/api/leitstelle/members", { svc: sel.value, name: name.value.trim() }); toast("Dem Dienst hinzugefügt."); close(); onDone(); }
      catch (e) { err.textContent = e.message; go.disabled = false; }
    });
    return h("div", { class: "panel", role: "document" }, h("h2", { text: "Mitglied hinzufügen" }),
      h("div", { class: "field" }, h("label", { for: "dm-svc", text: "Dienst" }), sel),
      h("div", { class: "field" }, h("label", { for: "dm-name", text: "Spieler" }), name), err,
      h("div", { class: "row" }, go, h("button", { class: "btn", type: "button", text: "Abbrechen", onclick: close })));
  });
}

export async function renderLeitstelle(root) {
  clear(root);
  if (!session.get()) {
    root.append(h("section", { class: "panel" }, h("h1", { text: "Leitstelle" }), h("p", { class: "lead", text: "Melde dich an, um Notrufe zu sehen. Mitglieder von Feuerwehr, Rettungsdienst, Polizei und DLRG bekommen hier ihren Piepser." }), h("a", { class: "btn btn-primary", href: "#/konto", text: "Zum Login" })));
    return null;
  }
  let dead = false, tm = null;
  const box = h("div");
  root.append(box);
  const act = async (fn, msg) => { try { await fn(); if (msg) toast(msg); await load(); } catch (e) { toast(e.message, "bad"); } };
  function paint(d) {
    clear(box);
    if (!d.member) {
      box.append(h("section", { class: "panel" }, h("h1", { text: "Notruf" }),
        h("p", { class: "lead", text: "Die Leitstelle ist nur für Mitglieder von Feuerwehr, Rettungsdienst, Polizei und DLRG. Einen Notruf kannst du trotzdem jederzeit absetzen." }),
        h("div", { class: "row" }, h("button", { class: "btn btn-primary", type: "button", text: "Notruf absetzen …", onclick: () => notrufDialog() }))));
      return;
    }
    const mine = d.services.filter((s) => s.mine);
    box.append(h("section", { class: "panel" }, h("h1", { text: "Leitstelle" }),
      h("p", { class: "lead", text: d.member ? `Du gehörst zu: ${mine.map((s) => SVC[s.id]).join(", ")}. Neue Notrufe piepsen hier und im Spiel.` : "Du gehörst keinem Dienst an. Ein Admin kann dich zuweisen. Notrufe setzt du hier unten oder im Spiel mit !notruf ab." }),
      h("div", { class: "row" },
        h("button", { class: "btn btn-small", type: "button", text: soundOn() ? "Ton: an" : "Ton: aus", onclick: () => { setSound(!soundOn()); if (soundOn()) beepPager(1); paint(d); } }),
        h("button", { class: "btn btn-small", type: "button", text: "Piepser testen", onclick: () => beepPager(2) }),
        window.Notification && Notification.permission !== "granted" ? h("button", { class: "btn btn-small", type: "button", text: "Mitteilungen erlauben", onclick: async () => { try { await Notification.requestPermission(); } catch { /* egal */ } paint(d); } }) : null),
      h("p", { class: "hint", text: "Der Ton startet erst, nachdem du die Seite einmal angetippt hast (Browser-Regel). Sprachfunk gibt es nicht, nur Ton und Text." })));
    box.append(h("section", { class: "panel" }, h("h2", { text: "Notruf absetzen" }),
      h("p", { class: "hint", text: "Geht von jeder Seite aus: Den roten Notruf-Knopf unten links findest du überall auf der Website." }),
      h("div", { class: "row" }, h("button", { class: "btn btn-primary", type: "button", text: "Notruf absetzen …", onclick: () => notrufDialog(load) }))));
    const list = d.alarms;
    box.append(h("section", { class: "panel" }, h("h2", { text: "Einsätze" }),
      list.length ? h("ul", { class: "history alarms" }, list.map((a) => h("li", { class: "alarm alarm-" + a.status },
        h("div", {}, h("strong", { text: `${ICON[a.svc]} ${SVC[a.svc]} · ${a.caller}` }), h("div", { text: a.text }),
          h("div", { class: "hint", text: `${fmtDate(a.ts)} · ${STATUS[a.status]}${a.claimedBy ? " (" + a.claimedBy + ")" : ""}${a.caller !== "Leitstelle" ? ` · X ${a.x}, Y ${a.y}, Z ${a.z}` : ""}` })),
        h("div", { class: "row" },
          a.status === "open" ? h("button", { class: "btn btn-small btn-primary", type: "button", text: "Ich rücke aus", onclick: () => act(() => api.call("POST", "/api/leitstelle/alarm", { id: a.id, action: "claim" }), "Du bist im Einsatz.") }) : null,
          a.status !== "done" ? h("button", { class: "btn btn-small", type: "button", text: "Erledigt", onclick: () => act(() => api.call("POST", "/api/leitstelle/alarm", { id: a.id, action: "done" })) }) : null,
          a.caller !== "Leitstelle" && a.dim === "overworld" ? h("a", { class: "btn btn-small", href: "#/karte", text: "Karte" }) : null)))) : h("p", { class: "empty", text: "Noch keine Einsätze." })));
    box.append(h("section", { class: "panel" }, h("h2", { text: "Dienste" }),
      h("div", { class: "two" }, d.services.map((s) => h("div", {}, h("h3", { text: `${ICON[s.id]} ${SVC[s.id]}` }),
        s.members.length ? h("ul", { class: "karte-list" }, s.members.map((n) => h("li", {}, n, d.admin ? h("button", { class: "link-btn", type: "button", text: " entfernen", onclick: () => act(() => api.call("POST", "/api/leitstelle/members", { svc: s.id, name: n, remove: true }), "Entfernt.") }) : null))) : h("p", { class: "empty", text: "Noch niemand." }),
        d.admin ? h("button", { class: "btn btn-small", type: "button", text: "Probealarm", onclick: () => act(() => api.call("POST", "/api/leitstelle/alarm", { action: "create", svc: s.id, text: "Probealarm" }), "Probealarm ausgelöst.") }) : null))),
      d.admin ? h("div", { class: "row" }, h("button", { class: "btn btn-primary", type: "button", text: "Mitglied hinzufügen …", onclick: () => memberDialog("ffw", load) })) : null));
  }
  async function load() {
    if (dead) return;
    try { const d = await api.call("GET", "/api/leitstelle"); if (!dead) paint(d); }
    catch (e) { clear(box); box.append(h("section", { class: "panel" }, h("p", { class: "error-text", role: "alert", text: e.message }))); }
  }
  await load();
  const loop = () => { tm = setTimeout(async () => { if (!document.hidden && !document.querySelector("dialog[open]") && !box.contains(document.activeElement)) await load(); if (!dead) loop(); }, 5000); };
  loop();
  return () => { dead = true; clearTimeout(tm); };
}
