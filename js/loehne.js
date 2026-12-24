// Löhne pro Minecraft-Tag und Arbeitslosengeld (Moderation, Recht "loehne").
// Gespeichert und ausgezahlt wird im Spiel, die Website schickt nur Änderungen und zeigt den Stand.
import { h, clear, fmt, toast } from "./ui.js";
import { api } from "./api.js";

export async function renderAdminWages(root) {
  clear(root);
  let timer = null, dead = false;
  const names = h("datalist", { id: "lo-names" });
  const name = h("input", { id: "lo-name", type: "text", maxlength: "32", autocomplete: "off", list: "lo-names", placeholder: "Spielername" });
  const amount = h("input", { id: "lo-amount", type: "number", min: "1", max: "100000", step: "1", placeholder: "z. B. 30" });
  const pay = h("p", { class: "hint" });
  const list = h("section", { class: "panel" });
  const send = async (body, msg) => {
    if (!body.name) return toast("Gib einen Spielernamen an.", "bad");
    try { await api.call("POST", "/api/admin/wages", body); toast(msg); name.value = ""; amount.value = ""; load(); } catch (e) { toast(e.message, "bad"); }
  };
  root.append(h("section", { class: "panel" }, h("h1", { text: "Löhne & Arbeitslose" }),
    h("p", { class: "lead", text: "Wer hier steht, bekommt für jeden Minecraft-Tag (etwa 20 Minuten), an dem er online war, automatisch LAN-Coins auf sein Konto." }), pay, names,
    h("div", { class: "field" }, h("label", { for: "lo-name", text: "Spieler" }), name),
    h("div", { class: "field" }, h("label", { for: "lo-amount", text: "Lohn in LAN-Coins pro Minecraft-Tag" }), amount),
    h("div", { class: "row" },
      h("button", { class: "btn btn-primary", type: "button", text: "Lohn festlegen", onclick: () => {
        const n = Number(amount.value);
        if (!Number.isInteger(n) || n < 1) return toast("Gib den Lohn als ganze Zahl ab 1 an.", "bad");
        send({ name: name.value.trim(), kind: "lohn", amount: n }, "Lohn wird eingetragen.");
      } }),
      h("button", { class: "btn", type: "button", text: "Arbeitslos melden", onclick: () => send({ name: name.value.trim(), kind: "arbeitslos" }, "Wird arbeitslos gemeldet.") }))), list);
  async function load() {
    clearTimeout(timer);
    let d;
    try { d = await api.call("GET", "/api/admin/wages"); } catch (e) { clear(list).append(h("p", { class: "error-text", role: "alert", text: e.message })); return; }
    if (dead) return;
    pay.textContent = `Arbeitslose bekommen ${d.unemployedPay} LAN-Coins pro Minecraft-Tag. Jede Person hat einen Eintrag: Ein neuer Lohn beendet die Arbeitslosigkeit und umgekehrt.`;
    clear(names).append(...d.players.map((n) => h("option", { value: n })));
    const waiting = new Set(d.pending.map((p) => p.player.toLowerCase()));
    const block = (title, rows, empty) => [h("h2", { text: `${title} (${rows.length})` }), rows.length
      ? h("ul", { class: "history" }, rows.map((w) => h("li", {},
        h("div", {}, h("strong", { text: w.name }), h("div", { class: "hint", text: `${fmt(w.amount)} LC pro Minecraft-Tag` })),
        waiting.has(w.name.toLowerCase()) ? h("span", { class: "hint", text: "wird geändert …" })
          : h("button", { class: "btn btn-small", type: "button", text: w.kind === "arbeitslos" ? "Abmelden" : "Lohn beenden", "aria-label": `${w.name}: beenden`, onclick: () => send({ name: w.name, kind: "aus" }, "Wird beendet.") }))))
      : h("p", { class: "empty", text: empty })];
    const sorted = d.wages.slice().sort((a, b) => a.name.localeCompare(b.name));
    clear(list).append(...block("Löhne", sorted.filter((w) => w.kind === "lohn"), "Noch kein Lohn festgelegt."), ...block("Arbeitslos gemeldet", sorted.filter((w) => w.kind === "arbeitslos"), "Niemand ist arbeitslos gemeldet."));
    if (d.pending.length) { list.append(h("p", { class: "hint", text: "Änderungen werden gerade an den Server geschickt …" })); timer = setTimeout(load, 4000); }
  }
  await load();
  return () => { dead = true; clearTimeout(timer); };
}
