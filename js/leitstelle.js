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
let pagerBox = null, seen = null, timer = null, last = null;
function drawPager(open) {
  if (!open.length) { if (pagerBox) { pagerBox.remove(); pagerBox = null; } return; }
  if (!pagerBox) { pagerBox = h("a", { class: "pager", href: "#/leitstelle", role: "alert" }); document.body.append(pagerBox); }
  const a = open[0];
  clear(pagerBox);
  pagerBox.append(h("div", { class: "pager-led", "aria-hidden": "true" }), h("div", { class: "pager-lcd" }, h("strong", { text: `${ICON[a.svc]} ${SVC[a.svc]}` }), h("div", { text: `${a.caller}: ${a.text}`.slice(0, 80) }), open.length > 1 ? h("div", { class: "hint", text: `+ ${open.length - 1} weitere` }) : null));
}
async function pagerPoll() {
  if (!session.get()) { drawPager([]); seen = null; return; }
  try {
    const d = await api.call("GET", "/api/leitstelle");
    last = d;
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
    const mine = d.services.filter((s) => s.mine);
    box.append(h("section", { class: "panel" }, h("h1", { text: "Leitstelle" }),
      h("p", { class: "lead", text: d.member ? `Du gehörst zu: ${mine.map((s) => SVC[s.id]).join(", ")}. Neue Notrufe piepsen hier und im Spiel.` : "Du gehörst keinem Dienst an. Ein Admin kann dich zuweisen. Notrufe setzt du hier unten oder im Spiel mit !notruf ab." }),
      h("div", { class: "row" },
        h("button", { class: "btn btn-small", type: "button", text: soundOn() ? "Ton: an" : "Ton: aus", onclick: () => { setSound(!soundOn()); if (soundOn()) beepPager(1); paint(d); } }),
        h("button", { class: "btn btn-small", type: "button", text: "Piepser testen", onclick: () => beepPager(2) }),
        window.Notification && Notification.permission !== "granted" ? h("button", { class: "btn btn-small", type: "button", text: "Mitteilungen erlauben", onclick: async () => { try { await Notification.requestPermission(); } catch { /* egal */ } paint(d); } }) : null),
      h("p", { class: "hint", text: "Der Ton startet erst, nachdem du die Seite einmal angetippt hast (Browser-Regel). Sprachfunk gibt es nicht, nur Ton und Text." })));
    const sel = new Set();
    const err = h("p", { class: "error-text", role: "alert" });
    const txt = h("input", { id: "nr-text", type: "text", maxlength: "160", autocomplete: "off", placeholder: "z. B. Feuer am Marktplatz" });
    const send = h("button", { class: "btn btn-primary", type: "button", text: "Notruf absetzen" });
    send.addEventListener("click", async () => {
      err.textContent = ""; send.disabled = true;
      try {
        const r = await api.call("POST", "/api/leitstelle/alarm", { action: "call", svcs: [...sel], text: txt.value.trim() });
        toast(r.located ? "Notruf mit deiner Position abgesetzt." : "Notruf abgesetzt, aber deine Position ist unbekannt. Geh dafür online ins Spiel.");
        txt.value = ""; sel.clear(); await load();
      } catch (e) { err.textContent = e.message; send.disabled = false; }
    });
    box.append(h("section", { class: "panel" }, h("h2", { text: "Notruf absetzen" }),
      h("p", { class: "hint", text: "Für alle ohne Piepser: Der Notruf geht mit deiner aktuellen Position im Spiel an den Dienst, sofern du online bist." }),
      h("fieldset", { class: "field" }, h("legend", { text: "Welcher Dienst?" }), Object.entries(SVC).map(([k, v]) => h("label", { class: "check" }, h("input", { type: "checkbox", onchange: (ev) => (ev.target.checked ? sel.add(k) : sel.delete(k)) }), ` ${ICON[k]} ${v}`))),
      h("div", { class: "field" }, h("label", { for: "nr-text", text: "Was ist passiert?" }), txt), err, h("div", { class: "row" }, send)));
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
