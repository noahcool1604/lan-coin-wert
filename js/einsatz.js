// Einsatzkräfte-Seite: nur für Mitglieder eines Dienstes (und Admins). Zeigt offene Einsätze, wer ausrückt, die Lage um den Einsatzort und den Verlauf.
import { api, session } from "./api.js";
import { h, clear, toast, openDialog, confirmDialog } from "./ui.js";

const SVC = { ffw: "Feuerwehr", drk: "Rettungsdienst", pol: "Polizei", dlrg: "DLRG" };
const ICON = { ffw: "🚒", drk: "🚑", pol: "🚓", dlrg: "🛟" };
const SPEED = { fast: "kommt schnell", slow: "kommt langsam" };
const DIM = { overworld: "Oberwelt", nether: "Nether", the_end: "Ende" };
const NS = "http://www.w3.org/2000/svg";

export async function einsatzMember() {
  if (!session.get()) return false;
  try { return !!(await api.call("GET", "/api/einsatz?brief=1")).member; } catch { return false; }
}

const ago = (iso) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return m < 1 ? "gerade eben" : m < 60 ? `vor ${m} Min.` : m < 1440 ? `vor ${Math.floor(m / 60)} Std. ${m % 60} Min.` : `vor ${Math.floor(m / 1440)} Tagen`;
};
const clock = (iso) => new Date(iso).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const place = (a) => `X ${a.x}, Z ${a.z}${a.dim && a.dim !== "unbekannt" ? " (" + (DIM[a.dim] || a.dim) + ")" : " (Ort unbekannt)"}`;
const svgEl = (tag, attrs = {}, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text !== undefined) e.textContent = text; return e; };

// Lage um den Einsatzort: Einsatz in der Mitte, Norden oben. Nur Spieler in derselben Dimension.
function radar(a, players, me) {
  const same = a.dim !== "unbekannt" && a.dim;
  const respNames = new Set(a.resp.map((r) => r.name.toLowerCase()));
  const near = same ? players.filter((p) => p.dim === a.dim).map((p) => ({ ...p, d: Math.hypot(p.x - a.x, p.z - a.z) })) : [];
  const resp = near.filter((p) => respNames.has(p.name.toLowerCase()));
  const far = Math.max(0, ...resp.map((p) => p.d));
  const R = Math.min(500, Math.max(60, Math.ceil((far * 1.2) / 20) * 20 || 100));
  const others = near.filter((p) => !respNames.has(p.name.toLowerCase()) && p.d <= R);
  const hidden = near.filter((p) => !respNames.has(p.name.toLowerCase()) && p.d > R).length;
  const S = 320, C = S / 2, k = (C - 26) / R;
  const svg = svgEl("svg", { viewBox: `0 0 ${S} ${S}`, class: "ein-radar", role: "img", "aria-label": `Lage um den Einsatzort, Radius ${R} Blöcke` });
  svg.append(svgEl("circle", { cx: C, cy: C, r: R * k, class: "ring" }), svgEl("circle", { cx: C, cy: C, r: (R * k) / 2, class: "ring" }));
  svg.append(svgEl("line", { x1: C, y1: 6, x2: C, y2: S - 6, class: "axis" }), svgEl("line", { x1: 6, y1: C, x2: S - 6, y2: C, class: "axis" }));
  svg.append(svgEl("text", { x: C, y: 14, class: "n", "text-anchor": "middle" }, "N"));
  svg.append(svgEl("text", { x: C + 4, y: C - (R * k) / 2 - 3, class: "scale" }, `${Math.round(R / 2)} m`), svgEl("text", { x: C + 4, y: C - R * k - 3, class: "scale" }, `${R} m`));
  const at = (p) => [C + (p.x - a.x) * k, C + (p.z - a.z) * k];
  for (const p of others) { const [x, y] = at(p); svg.append(svgEl("circle", { cx: x, cy: y, r: 3.5, class: "other" }), svgEl("text", { x: x + 6, y: y + 3, class: "lbl-other" }, p.name)); }
  for (const p of resp) {
    const [x, y] = at(p);
    svg.append(svgEl("line", { x1: C, y1: C, x2: x, y2: y, class: "way" }), svgEl("circle", { cx: x, cy: y, r: 5, class: "resp" }), svgEl("text", { x: x + 8, y: y + 4, class: "lbl-resp" }, `${p.name} · ${Math.round(p.d)} m`));
  }
  svg.append(svgEl("circle", { cx: C, cy: C, r: 8, class: "inc" }), svgEl("path", { d: `M${C - 4} ${C - 4}L${C + 4} ${C + 4}M${C + 4} ${C - 4}L${C - 4} ${C + 4}`, class: "inc-x" }));
  const note = !same ? "Der Einsatzort ist unbekannt, deshalb gibt es keine Lage." : !near.length ? "Im Spiel ist gerade niemand in dieser Dimension zu sehen." : "";
  return h("div", { class: "ein-lage" }, svg,
    h("p", { class: "hint", text: note || `Radius ${R} Blöcke.${hidden ? ` ${hidden} weitere Spieler sind weiter weg.` : ""} Rot: Einsatzort. Grün: rückt aus. Grau: andere Spieler.` }));
}

function reportDialog(a, done) {
  openDialog((close) => {
    const t = h("textarea", { id: "ein-report", rows: "6", maxlength: "600", placeholder: "Was war los, was wurde getan, wie ist der Stand?" });
    const cnt = h("p", { class: "hint", text: "0 / 600 (mindestens 10 Zeichen)" });
    t.addEventListener("input", () => { cnt.textContent = `${t.value.length} / 600 (mindestens 10 Zeichen)`; });
    const err = h("p", { class: "error-text", role: "alert" });
    const go = h("button", { class: "btn btn-primary", type: "button", text: "Einsatz abschließen" });
    go.addEventListener("click", async () => {
      err.textContent = "";
      if (t.value.trim().length < 10) { err.textContent = "Schreibe einen Lagebericht mit mindestens 10 Zeichen."; return; }
      go.disabled = true;
      try { await api.call("POST", "/api/einsatz/close", { id: a.id, report: t.value.trim() }); toast("Einsatz abgeschlossen."); close(); done(); }
      catch (e) { err.textContent = e.message; go.disabled = false; }
    });
    return h("div", { class: "panel", role: "document" }, h("h2", { text: "Lagebericht" }),
      h("p", { text: `${SVC[a.svc]}: ${a.caller} – ${a.text}` }),
      h("div", { class: "field" }, h("label", { for: "ein-report", text: "Lagebericht (Pflicht)" }), t, cnt), err,
      h("div", { class: "row row-end" }, h("button", { class: "btn", type: "button", text: "Abbrechen", onclick: close }), go));
  });
}

export async function renderEinsatz(main) {
  clear(main);
  const box = h("div", { class: "einsatz" });
  main.append(box);
  if (!session.get()) { box.append(h("section", { class: "panel" }, h("h1", { text: "Einsatz" }), h("p", { text: "Melde dich an, um die Einsatzseite zu sehen." }), h("a", { class: "btn btn-primary", href: "#/konto", text: "Zum Login" }))); return null; }
  let dead = false, timer = null, data = null, tab = "aktiv", sel = null, last = "";
  const myResp = (a) => data && a.resp.find((r) => r.name.toLowerCase() === data.me.name.toLowerCase());

  const act = async (a, speed) => {
    try { await api.call("POST", "/api/einsatz/respond", { id: a.id, speed }); toast(speed === "leave" ? "Du bist nicht mehr dabei." : speed === "fast" ? "Du kommst schnell." : "Du kommst langsam."); await load(true); }
    catch (e) { toast(e.message, "bad"); }
  };

  const detail = (a) => h("section", { class: "panel ein-detail" },
    h("h2", { text: `${ICON[a.svc]} ${SVC[a.svc]}: ${a.caller}` }),
    h("p", { class: "ein-text", text: a.text }),
    h("p", { class: "hint", text: `${ago(a.ts)} gemeldet · ${place(a)}` }),
    h("h3", { text: `Zugesagt (${a.resp.length})` }),
    a.resp.length ? h("ul", { class: "ein-resp" }, a.resp.map((r) => h("li", {}, h("strong", { text: r.name }), ` ${SPEED[r.speed] || r.speed}`, r.live ? "" : h("span", { class: "hint", text: " (gerade nicht im Spiel zu sehen)" }))))
      : h("p", { class: "ein-open", text: "Noch niemand hat zugesagt." }),
    h("div", { class: "row ein-actions" },
      h("button", { class: "btn" + (myResp(a)?.speed === "fast" ? " btn-primary" : ""), type: "button", text: "Ich komme schnell", onclick: () => act(a, "fast") }),
      h("button", { class: "btn" + (myResp(a)?.speed === "slow" ? " btn-primary" : ""), type: "button", text: "Ich komme langsam", onclick: () => act(a, "slow") }),
      myResp(a) ? h("button", { class: "btn", type: "button", text: "Nicht mehr dabei", onclick: () => act(a, "leave") }) : null,
      h("button", { class: "btn btn-danger", type: "button", text: "Einsatz abschließen …", onclick: () => reportDialog(a, () => load(true)) })),
    radar(a, data.players, data.me));

  const draw = () => {
    clear(box);
    const age = data.posAge;
    const live = h("span", { class: "karte-live" + (age == null || age > 60 ? " is-warn" : ""), text: age == null ? "● Keine Spielerpositionen vom Server" : age > 60 ? `● Positionen ${age} s alt – der Server meldet nicht` : `● Live · Positionen vor ${age} s` });
    box.append(h("section", { class: "panel" }, h("div", { class: "ein-head" }, h("h1", { text: "Einsatz" }), live),
      h("p", { class: "hint", text: `Du siehst Einsätze von: ${data.mine.map((k) => SVC[k]).join(", ")}. Diese Seite ist nur für Einsatzkräfte sichtbar.` }),
      h("div", { class: "chips", role: "tablist" },
        h("button", { class: "chip", type: "button", role: "tab", "aria-selected": String(tab === "aktiv"), "aria-pressed": String(tab === "aktiv"), text: `Offen (${data.active.length})`, onclick: () => { tab = "aktiv"; draw(); } }),
        h("button", { class: "chip", type: "button", role: "tab", "aria-selected": String(tab === "verlauf"), "aria-pressed": String(tab === "verlauf"), text: `Verlauf (${data.history.length})`, onclick: () => { tab = "verlauf"; draw(); } }))));
    if (tab === "aktiv") {
      if (!data.active.length) { box.append(h("section", { class: "panel" }, h("p", { class: "empty", text: "Gerade ist kein Einsatz offen. Neue Notrufe erscheinen hier von selbst." }))); return; }
      if (!data.active.some((a) => a.id === sel)) sel = data.active[0].id;
      const cur = data.active.find((a) => a.id === sel);
      box.append(h("div", { class: "two ein-two" },
        h("section", { class: "panel" }, h("h2", { text: "Offene Einsätze" }),
          h("ul", { class: "ein-list" }, data.active.map((a) => h("li", {}, h("button", { type: "button", class: "ein-item" + (a.id === sel ? " is-sel" : ""), onclick: () => { sel = a.id; draw(); } },
          h("strong", { text: `${ICON[a.svc]} ${SVC[a.svc]}` }), h("span", { text: `${a.caller}: ${a.text}` }), h("span", { class: "hint", text: `${ago(a.ts)} · ${a.resp.length ? a.resp.length + " zugesagt" : "noch niemand"}` })))))),
        detail(cur)));
    } else {
      if (!data.history.length) { box.append(h("section", { class: "panel" }, h("p", { class: "empty", text: "Noch keine abgeschlossenen Einsätze." }))); return; }
      if (data.me.admin) box.append(h("section", { class: "panel" }, h("button", { class: "btn btn-danger btn-small", type: "button", text: "Einsatzprotokoll löschen …", onclick: async () => {
        if (!(await confirmDialog({ title: "Einsatzprotokoll löschen?", message: "Alle abgeschlossenen Einsätze samt Lagebericht werden unwiderruflich gelöscht. Offene Einsätze bleiben.", confirmText: "Protokoll löschen", danger: true }))) return;
        try { await api.call("POST", "/api/admin/einsatzclear"); toast("Einsatzprotokoll gelöscht."); await load(true); } catch (e) { toast(e.message, "bad"); }
      } })));
      box.append(h("ul", { class: "ein-hist" }, data.history.map((a) => h("li", { class: "panel" },
        h("h3", { text: `${ICON[a.svc]} ${SVC[a.svc]}: ${a.caller}` }), h("p", { text: a.text }),
        h("p", { class: "hint", text: `${clock(a.ts)} · ${place(a)} · abgeschlossen von ${a.closedBy || "unbekannt"}${a.doneAt ? " nach " + Math.max(1, Math.round((Date.parse(a.doneAt) - Date.parse(a.ts)) / 60000)) + " Min." : ""}` }),
        h("p", { class: "hint", text: a.resp.length ? "Dabei: " + a.resp.map((r) => `${r.name} (${r.speed === "fast" ? "schnell" : "langsam"})`).join(", ") : "Niemand hatte zugesagt." }),
        h("p", { class: "ein-report" }, h("strong", { text: "Lagebericht: " }), a.report || "–")))));
    }
  };

  const load = async (force) => {
    try {
      const d = await api.call("GET", "/api/einsatz");
      if (dead) return;
      if (!d.member) { clear(box); box.append(h("section", { class: "panel" }, h("h1", { text: "Einsatz" }), h("p", { text: "Diese Seite ist nur für Mitglieder eines Dienstes (Feuerwehr, Rettungsdienst, Polizei, DLRG). Ein Admin kann dich im Spiel oder auf der Website eintragen." }))); return; }
      const key = JSON.stringify(d);
      data = d;
      if (force || key !== last) { last = key; if (!document.querySelector("dialog[open]")) draw(); }
    } catch (e) {
      if (!dead && !data) { clear(box); box.append(h("section", { class: "panel" }, h("h1", { text: "Einsatz" }), h("p", { class: "error-text", text: e.message }))); }
    }
  };
  await load(true);
  const loop = async () => { if (dead) return; if (!document.hidden) await load(false); if (!dead) timer = setTimeout(loop, 3000); };
  timer = setTimeout(loop, 3000);
  return () => { dead = true; clearTimeout(timer); };
}
