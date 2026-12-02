import { api, session } from "./api.js";
import { LOGIN_EXTRA_HELP } from "./config.js";
import { h, clear, fmt, fmtDate, toast, confirmDialog } from "./ui.js";

export async function renderAccount(root, { onAuthChange }) {
  let timer = null;
  let dead = false;
  let players = null; // Liste der Empfänger, wird beim ersten Zeichnen geladen
  const cleanup = () => {
    dead = true;
    clearTimeout(timer);
  };

  function showLogin(message = "") {
    clear(root);
    const err = h("p", { class: "error-text", role: "alert", text: message });
    const name = h("input", { id: "name", type: "text", autocomplete: "username", autocapitalize: "off", spellcheck: "false", required: true, maxlength: 32 });
    const code = h("input", { id: "code", class: "code-input", type: "text", inputmode: "numeric", autocomplete: "one-time-code", pattern: "[0-9]{8}", maxlength: 8, required: true, placeholder: "00000000", "aria-describedby": "code-hint" });
    const btn = h("button", { class: "btn btn-primary", type: "submit", text: "Anmelden" });
    const form = h(
      "form",
      {
        novalidate: true,
        onsubmit: async (e) => {
          e.preventDefault();
          err.textContent = "";
          const n = name.value.trim();
          const c = code.value.replace(/\s+/g, "");
          name.removeAttribute("aria-invalid");
          code.removeAttribute("aria-invalid");
          if (!n) { name.setAttribute("aria-invalid", "true"); err.textContent = "Gib deinen Minecraft-Namen ein."; name.focus(); return; }
          if (!/^\d{8}$/.test(c)) { code.setAttribute("aria-invalid", "true"); err.textContent = "Der Code besteht aus genau 8 Ziffern."; code.focus(); return; }
          btn.disabled = true;
          btn.textContent = "Prüfe …";
          try {
            const r = await api.login(n, c);
            session.set({ token: r.token, expiresAt: r.expiresAt, user: r.user });
            onAuthChange();
            toast(`Angemeldet als ${r.user.name}.`);
            load();
          } catch (ex) {
            err.textContent = ex.message;
            btn.disabled = false;
            btn.textContent = "Anmelden";
          }
        },
      },
      h("div", { class: "field" }, h("label", { for: "name", text: "Minecraft-Name" }), name),
      h("div", { class: "field" }, h("label", { for: "code", text: "Login-Code aus dem Spiel" }), code, h("p", { class: "hint", id: "code-hint", text: "8 Ziffern, 5 Minuten gültig, nur einmal benutzbar." })),
      err,
      btn
    );
    root.append(
      h(
        "section",
        { class: "panel" },
        h("h1", { text: "Anmelden" }),
        h("p", { class: "lead", text: "Hier siehst du dein Guthaben und kannst anderen Spielern LAN-Coins schicken. Du brauchst kein Passwort, nur einen Code aus dem Spiel." }),
        h(
          "ol",
          { class: "steps" },
          h("li", { text: "Halte im Spiel die Bank-Karte in der Hand und mache einen Rechtsklick. Die Bank-Karte ist ein Papier, das du im Amboss „Bank-Karte“ nennst." }),
          h("li", { text: "Es öffnet sich ein Fenster mit deinem Code. Der Code kommt auch in den Chat." }),
          h("li", { text: "Gib hier deinen Namen und den Code ein." })
        ),
        LOGIN_EXTRA_HELP ? h("p", { text: LOGIN_EXTRA_HELP }) : null,
        form
      )
    );
    name.focus({ preventScroll: true });
  }

  if (!session.get()) {
    showLogin();
    return cleanup;
  }

  async function load() {
    let me;
    try {
      me = await api.me();
    } catch (e) {
      if (dead) return;
      if (e.status === 401) {
        onAuthChange();
        showLogin("Deine Sitzung ist abgelaufen. Melde dich bitte neu an.");
      } else {
        clear(root);
        root.append(
          h("div", { class: "panel" }, h("h1", { text: "Konto" }), h("p", { class: "error-text", role: "alert", text: e.message }), h("button", { class: "btn btn-primary", type: "button", text: "Nochmal versuchen", onclick: load }))
        );
      }
      return;
    }
    if (dead) return;
    draw(me);
    if (me.transfers.some((t) => t.status === "pending")) timer = setTimeout(load, 4000);
  }

  async function logout() {
    try {
      await api.logout();
    } catch {
      /* Sitzung wird lokal trotzdem beendet */
    }
    session.clear();
    onAuthChange();
    toast("Abgemeldet.");
    showLogin();
  }

  function draw(me) {
    clear(root);
    const u = me.user;
    const amount = h("input", { id: "amount", type: "number", inputmode: "numeric", min: 1, step: 1, required: true, placeholder: "z. B. 50" });
    const to = h("input", { id: "to", type: "text", list: "player-list", autocomplete: "off", autocapitalize: "off", spellcheck: "false", required: true, maxlength: 32, placeholder: "Name eintippen oder auswählen" });
    const dl = h("datalist", { id: "player-list" });
    const err = h("p", { class: "error-text", role: "alert" });
    const send = h("button", { class: "btn btn-primary", type: "submit", text: "LAN-Coins senden" });
    if (!me.serverOnline) send.disabled = true;

    const fillPlayers = async () => {
      try {
        players = players || (await api.players()).players;
        for (const p of players) dl.append(h("option", { value: p }));
      } catch {
        /* Eingabe per Hand bleibt möglich */
      }
    };
    fillPlayers();

    const form = h(
      "form",
      {
        novalidate: true,
        onsubmit: async (e) => {
          e.preventDefault();
          err.textContent = "";
          to.removeAttribute("aria-invalid");
          amount.removeAttribute("aria-invalid");
          const target = to.value.trim();
          const n = Number(amount.value);
          const known = players ? players.find((p) => p.toLowerCase() === target.toLowerCase()) : target;
          if (!target || !known) { to.setAttribute("aria-invalid", "true"); err.textContent = "Diesen Spieler gibt es nicht. Wähle einen Namen aus der Liste."; to.focus(); return; }
          if (!Number.isInteger(n) || n < 1) { amount.setAttribute("aria-invalid", "true"); err.textContent = "Der Betrag muss eine ganze Zahl von mindestens 1 sein."; amount.focus(); return; }
          if (n > u.balance) { amount.setAttribute("aria-invalid", "true"); err.textContent = `Dein Kontostand reicht nicht aus. Du hast ${fmt(u.balance)} LAN-Coins.`; amount.focus(); return; }
          const yes = await confirmDialog({
            title: "Überweisung bestätigen",
            message: `${fmt(n)} LAN-Coins an ${known} senden? Eine Überweisung kann nicht rückgängig gemacht werden.`,
            confirmText: "LAN-Coins senden",
          });
          if (!yes) return;
          send.disabled = true;
          try {
            await api.transfer(known, n);
            toast("Überweisung angelegt. Sie wird in wenigen Sekunden im Spiel ausgeführt.");
            load();
          } catch (ex) {
            err.textContent = ex.message;
            toast(ex.message, "bad");
            send.disabled = !me.serverOnline;
          }
        },
      },
      h("div", { class: "field" }, h("label", { for: "to", text: "Empfänger" }), to, dl),
      h("div", { class: "field" }, h("label", { for: "amount", text: "Betrag in LAN-Coins" }), amount),
      err,
      send
    );

    const history = me.transfers.length
      ? h(
          "ul",
          { class: "history" },
          me.transfers.map((t) => {
            const out = t.richtung === "aus";
            const statusText = t.status === "pending" ? "Wartet auf den Spielserver" : t.status === "done" ? "Ausgeführt" : "Fehlgeschlagen";
            return h(
              "li",
              {},
              h("div", {}, h("strong", { text: out ? `An ${t.an}` : `Von ${t.von}` }), h("div", { class: "hint", text: fmtDate(t.erstellt) })),
              h("div", { class: "amount " + (out ? "out" : "in"), text: `${out ? "−" : "+"}${fmt(t.betrag)}` }),
              h("div", { class: "status " + t.status, text: statusText + (t.status === "failed" && t.grund ? ": " + t.grund : "") })
            );
          })
        )
      : h("p", { class: "empty", text: "Noch keine Überweisungen. Hier erscheinen deine gesendeten und erhaltenen LAN-Coins." });

    root.append(
      h(
        "section",
        { class: "panel" },
        h("h1", { text: `Hallo, ${u.name}` }),
        h("div", { class: "balance" }, h("img", { src: "assets/lancoin.png", alt: "", width: 48, height: 48 }), h("span", { text: fmt(u.balance) }), h("span", { class: "sr", text: "LAN-Coins" })),
        h("p", { class: "muted", text: u.balanceAt ? `Stand ${fmtDate(u.balanceAt)}. Der Kontostand kommt direkt aus dem Spiel.` : "Der Kontostand kommt direkt aus dem Spiel." }),
        h("p", { class: "hint", text: `Du bleibst angemeldet bis ${fmtDate(me.expiresAt)}.` }),
        h("button", { class: "btn btn-small", type: "button", text: "Abmelden", onclick: logout })
      ),
      me.serverOnline ? null : h("div", { class: "notice bad", role: "alert", text: "Der Minecraft-Server ist gerade nicht erreichbar. Überweisungen sind erst wieder möglich, wenn er läuft." }),
      h(
        "div",
        { class: "two" },
        h("section", { class: "panel" }, h("h2", { text: "LAN-Coins senden" }), form),
        h("section", { class: "panel" }, h("h2", { text: "Verlauf" }), history)
      )
    );
  }

  await load();
  return cleanup;
}
