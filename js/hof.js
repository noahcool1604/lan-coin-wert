// Ruhmeshalle: Wer stirbt am häufigsten, wer erledigt andere mit dem Kartenlesegerät.
import { api } from "./api.js";
import { h, clear, fmt, fmtDate } from "./ui.js";

const CAUSE = {
  entityAttack: "im Nahkampf", projectile: "durch ein Geschoss", fall: "beim Sturz", lava: "in der Lava", fire: "im Feuer", fireTick: "im Feuer",
  drowning: "beim Ertrinken", suffocation: "durch Ersticken", starve: "verhungert", void: "im Nichts", entityExplosion: "durch eine Explosion",
  blockExplosion: "durch eine Explosion", contact: "an einem Kaktus", magic: "durch Magie", lightning: "durch einen Blitz", freezing: "erfroren",
  suicide: "selbstverschuldet", thorns: "an Dornen", flyIntoWall: "an einer Wand", anvil: "unter einem Amboss", fallingBlock: "unter einem Block",
};

function story(r) {
  const how = CAUSE[r.cause] || "";
  if (r.reader) return `${r.victim} wurde von ${r.killer} mit dem Kartenlesegerät erledigt. Zahlung abgelehnt.`;
  if (r.killer) return `${r.victim} wurde von ${r.killer} erwischt${how ? " (" + how + ")" : ""}.`;
  return `${r.victim} ist gestorben${how ? " " + how : ""}.`;
}

function ranking(title, rows, unit, empty) {
  return h("section", { class: "panel" }, h("h2", { text: title }),
    rows.length ? h("ol", { class: "rank" }, rows.map((r) => h("li", {}, h("strong", { text: r.name }), h("span", { class: "amount", text: `${fmt(r.n)} ${unit}` })))) : h("p", { class: "empty", text: empty }));
}

export async function renderRuhm(root) {
  clear(root);
  root.append(h("div", { class: "loading", text: "Lade Ruhmeshalle …" }));
  let d;
  try { d = await api.call("GET", "/api/halloffame", undefined, false); } catch (e) {
    clear(root);
    root.append(h("section", { class: "panel" }, h("p", { class: "error-text", role: "alert", text: e.message })));
    return;
  }
  clear(root);
  root.append(
    h("section", { class: "panel" }, h("h1", { text: "Ruhmeshalle" }),
      h("p", { class: "lead", text: d.total ? `${fmt(d.total)} Tode wurden aufgezeichnet, davon ${fmt(d.readerTotal)} durch das Kartenlesegerät.` : "Noch keine Tode aufgezeichnet. Sobald das Spiel-Pack läuft, erscheinen sie hier." })),
    h("div", { class: "two" },
      ranking("Die meisten Tode", d.deaths, "Tode", "Noch niemand gestorben."),
      ranking("Kartenlesegerät-Killer", d.readerKills, "Opfer", "Noch niemand wurde mit dem Kartenlesegerät erledigt.")),
    h("div", { class: "two" },
      ranking("Die meisten Spieler-Kills", d.killers || [], "Kills", "Noch niemand hat einen anderen Spieler erledigt."),
      ranking("Meistgejagt", d.prey || [], "Mal erledigt", "Noch niemand wurde von einem Spieler erledigt.")),
    ranking("Häufigste Todesursachen", (d.causes || []).map((c) => ({ name: CAUSE[c.name] || c.name, n: c.n })), "Tode", "Noch keine Todesursachen."),
    h("section", { class: "panel" }, h("h2", { text: "Zuletzt gestorben" }),
      d.recent.length ? h("ul", { class: "history" }, d.recent.map((r) => h("li", {}, h("div", {}, h("strong", { text: story(r) }), h("div", { class: "hint", text: fmtDate(r.ts) }))))) : h("p", { class: "empty", text: "Noch keine Einträge." })));
}
