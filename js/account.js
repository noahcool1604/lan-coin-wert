import { api, session } from "./api.js";
import { LOGIN_EXTRA_HELP } from "./config.js";
import { h, clear, fmt, fmtDate, toast, confirmDialog } from "./ui.js";
import { historyPanel } from "./verlauf.js";
import { setLive } from "./live.js";

export async function renderAccount(root, { onAuthChange }) {
  let timer = null;
  let dead = false;
  let players = null; // Liste der Empfänger, wird beim ersten Zeichnen geladen
  const cleanup = () => {
    dead = true;
    clearTimeout(timer);
  };

  function showLogin(message = "", mode = "pw") {
    if (mode === "pw") return showPwLogin(message);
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
            if (!r.user.hasPassword) toast("Lege jetzt dein Passwort fest.");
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
        h("p", { class: "lead", text: "Beim ersten Mal und wenn du dein Passwort vergessen hast, brauchst du einen Code aus dem Spiel." }),
        h(
          "ol",
          { class: "steps" },
          h("li", { text: "Gib im Spiel den Befehl /lan:login ein." }),
          h("li", { text: "Du bekommst einen 8-stelligen Code im Chat und als Meldung." }),
          h("li", { text: "Gib hier deinen Namen und den Code ein." }),
          h("li", { text: "Danach legst du ein Passwort fest. Beim nächsten Mal meldest du dich damit an." })
        ),
        LOGIN_EXTRA_HELP ? h("p", { text: LOGIN_EXTRA_HELP }) : null,
        form,
        h("p", { class: "hint" }, "Du hast schon ein Passwort? ", h("a", { href: "#/konto", onclick: (e) => { e.preventDefault(); showLogin("", "pw"); }, text: "Mit Passwort anmelden" }))
      )
    );
    name.focus({ preventScroll: true });
  }

  function showPwLogin(message = "") {
    clear(root);
    const err = h("p", { class: "error-text", role: "alert", text: message });
    const name = h("input", { id: "name", type: "text", autocomplete: "username", autocapitalize: "off", spellcheck: "false", required: true, maxlength: 32 });
    const pw = h("input", { id: "pw", type: "password", autocomplete: "current-password", required: true, maxlength: 100 });
    const btn = h("button", { class: "btn btn-primary", type: "submit", text: "Anmelden" });
    const form = h(
      "form",
      {
        novalidate: true,
        onsubmit: async (e) => {
          e.preventDefault();
          err.textContent = "";
          const n = name.value.trim();
          if (!n) { err.textContent = "Gib deinen Minecraft-Namen ein."; name.focus(); return; }
          if (!pw.value) { err.textContent = "Gib dein Passwort ein."; pw.focus(); return; }
          btn.disabled = true;
          btn.textContent = "Prüfe …";
          try {
            const r = await api.loginPw(n, pw.value);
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
      h("div", { class: "field" }, h("label", { for: "pw", text: "Passwort" }), pw),
      err,
      btn
    );
    root.append(
      h(
        "section",
        { class: "panel" },
        h("h1", { text: "Anmelden" }),
        h("p", { class: "lead", text: "Hier siehst du dein Guthaben und kannst anderen Spielern LAN-Coins schicken." }),
        form,
        h("p", { class: "hint" }, "Das erste Mal hier oder Passwort vergessen? ", h("a", { href: "#/konto", onclick: (e) => { e.preventDefault(); showLogin("", "code"); }, text: "Mit Code aus dem Spiel anmelden" }))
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
        showLogin("Deine Sitzung ist abgelaufen. Melde dich bitte neu an.", "pw");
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
    // Live: Kontostand und Verlauf aktualisieren, solange nichts eingetippt ist.
    setLive(async () => {
      if ([...root.querySelectorAll("input")].some((i) => i.value && !["checkbox", "radio", "submit"].includes(i.type))) return;
      await load();
    });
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
    showLogin("", "pw");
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

    const pwNew = h("input", { id: "pwnew", type: "password", autocomplete: "new-password", minlength: 8, maxlength: 100, required: true });
    const pwErr = h("p", { class: "error-text", role: "alert" });
    const pwForm = h(
      "form",
      {
        novalidate: true,
        onsubmit: async (e) => {
          e.preventDefault();
          pwErr.textContent = "";
          if (pwNew.value.length < 8) { pwErr.textContent = "Das Passwort muss mindestens 8 Zeichen lang sein."; pwNew.focus(); return; }
          try {
            await api.setPassword(pwNew.value);
            toast("Passwort gespeichert. Beim nächsten Mal meldest du dich damit an.");
            const s = session.get();
            if (s) session.set({ ...s, user: { ...s.user, hasPassword: true } });
            load();
          } catch (ex) {
            pwErr.textContent = ex.message;
          }
        },
      },
      h("div", { class: "field" }, h("label", { for: "pwnew", text: u.hasPassword ? "Neues Passwort" : "Dein Passwort" }), pwNew, h("p", { class: "hint", text: "Mindestens 8 Zeichen. Nimm kein Passwort, das du anderswo benutzt." })),
      pwErr,
      h("button", { class: "btn btn-primary", type: "submit", text: u.hasPassword ? "Passwort ändern" : "Passwort festlegen" })
    );
    const pwPanel = h("section", { class: "panel" }, h("h2", { text: u.hasPassword ? "Passwort ändern" : "Passwort festlegen" }), u.hasPassword ? null : h("p", { text: "Lege jetzt ein Passwort fest. Damit meldest du dich beim nächsten Mal ohne Code an." }), pwForm);

    root.append(
      u.hasPassword ? null : pwPanel,
      h(
        "section",
        { class: "panel" },
        h("h1", { text: `Hallo, ${u.name}` }),
        h("div", { class: "balance" }, h("img", { src: "assets/lancoin.png", alt: "", width: 48, height: 48 }), h("span", { text: fmt(u.balance) }), h("span", { class: "sr", text: "LAN-Coins" })),
        h("p", { class: "muted", text: u.balanceAt ? `Stand ${fmtDate(u.balanceAt)}. Der Kontostand kommt direkt aus dem Spiel.` : "Der Kontostand kommt direkt aus dem Spiel." }),
        h("p", { class: "hint", text: `Du bleibst angemeldet bis ${fmtDate(me.expiresAt)}.` }),
        h("button", { class: "btn btn-small", type: "button", text: "Abmelden", onclick: logout })
      ),
      historyPanel(),
      me.serverOnline ? null : h("div", { class: "notice bad", role: "alert", text: "Der Minecraft-Server ist gerade nicht erreichbar. Überweisungen sind erst wieder möglich, wenn er läuft." }),
      h(
        "div",
        { class: "two" },
        h("section", { class: "panel" }, h("h2", { text: "LAN-Coins senden" }), form),
        h("section", { class: "panel" }, h("h2", { text: "Verlauf" }), history)
      ),
      funkPanel(),
      u.hasPassword ? pwPanel : null
    );
  }

  await load();
  return cleanup;
}

// Funkgerät online kaufen: Der Server legt es ins Inventar (Spieler muss online sein).
function funkPanel() {
  const b = h("button", { class: "btn btn-primary", type: "button", text: "Funkgerät kaufen (40 LC)" });
  b.addEventListener("click", async () => {
    b.disabled = true;
    try {
      await api.call("POST", "/api/funk", {});
      toast("Bestellt! Wenn du online bist, liegt das Funkgerät gleich in deinem Inventar. Das Ergebnis kommt als Benachrichtigung.");
    } catch (e) { toast(e.message, "bad"); }
    setTimeout(() => { b.disabled = false; }, 5000);
  });
  return h("section", { class: "panel" }, h("h2", { text: "Funkgerät" }),
    h("p", { text: "Mit dem Funkgerät sprichst du über Kanäle mit anderen. Einsatzkräfte bekommen es gratis, alle anderen zahlen 40 LC. Du musst dafür online im Spiel sein." }), b);
}
