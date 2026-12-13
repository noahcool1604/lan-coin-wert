// Live-Aktualisierung: Die geöffnete Seite meldet hier eine Funktion an.
// Kein ständiges Neuladen mehr: aktualisiert wird nur, wenn man in den Tab zurückkehrt (und die letzte Aktualisierung über 60 Sekunden her ist).
let fn = null;
let busy = false;
let last = Date.now();
export function setLive(f) { fn = typeof f === "function" ? f : null; last = Date.now(); }
async function maybe() {
  if (!fn || busy || document.hidden || Date.now() - last < 60000) return;
  if (document.querySelector("dialog[open]")) return;
  const a = document.activeElement;
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
  busy = true;
  try { await fn(); } catch { /* beim nächsten Mal wieder */ } finally { busy = false; last = Date.now(); }
}
document.addEventListener("visibilitychange", maybe);
window.addEventListener("focus", maybe);
