// Live-Aktualisierung: Die geöffnete Seite meldet hier eine Funktion an, die alle paar Sekunden neu lädt.
// Pausiert, wenn der Tab im Hintergrund ist, ein Dialog offen ist oder gerade getippt wird.
let fn = null;
let busy = false;
export function setLive(f) { fn = typeof f === "function" ? f : null; }
setInterval(async () => {
  if (!fn || busy || document.hidden) return;
  if (document.querySelector("dialog[open]")) return;
  const a = document.activeElement;
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
  busy = true;
  try { await fn(); } catch { /* beim nächsten Takt wieder */ } finally { busy = false; }
}, 10000);
