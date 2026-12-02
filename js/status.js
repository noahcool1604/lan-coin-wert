// Statusleiste: Serverstatus, Minecraft-Uhrzeit (läuft zwischen den Abfragen weiter) und freie Hotelzimmer.
import { API_BASE } from "./config.js";
import { h, clear } from "./ui.js";

let st = null;
let fetchedAt = 0;
let els = null;

function mcClock() {
  const mc = st && st.mc;
  if (!st || !st.online || !mc || mc.time == null) return null;
  const age = Math.max(0, (st.now || 0) - (mc.at || 0));
  const total = mc.time + (Date.now() - fetchedAt + age) / 50; // 20 Ticks pro Sekunde
  const t = ((total % 24000) + 24000) % 24000;
  const hours = (Math.floor(t / 1000) + 6) % 24;
  const minutes = Math.floor((t % 1000) * 0.06);
  const day = mc.day == null ? null : mc.day + Math.floor(total / 24000);
  const night = hours >= 19 || hours < 5;
  return { text: String(hours).padStart(2, "0") + ":" + String(minutes).padStart(2, "0"), day, night };
}

function drawHotel() {
  clear(els.hotel);
  const mc = st && st.mc;
  const rows = st && st.online && mc && Array.isArray(mc.hotel) ? mc.hotel.filter((e) => e.t !== "Player") : [];
  if (!rows.length) return;
  if (rows.length === 1) {
    els.hotel.append("Freie Hotelzimmer: ", h("strong", { text: String(rows[0].s) }));
  } else {
    els.hotel.append("Hotelzimmer: ");
    rows.forEach((e, i) => els.hotel.append(i ? " · " : "", e.n + " ", h("strong", { text: String(e.s) })));
  }
}

function drawClock() {
  const c = mcClock();
  els.clock.textContent = c ? (c.night ? "🌙 " : "☀️ ") + c.text + (c.day != null ? " · Tag " + c.day : "") : "";
}

function draw() {
  if (!els) return;
  const known = !!st;
  els.srv.className = "mc-dot " + (known && st.online ? "on" : "off");
  els.srvText.textContent = !known ? "" : st.online ? "Server online" : "Server nicht erreichbar";
  drawClock();
  drawHotel();
}

async function poll() {
  if (document.hidden) return;
  try {
    const res = await fetch(API_BASE + "/api/status", { cache: "no-store" });
    if (res.ok) {
      st = await res.json();
      fetchedAt = Date.now();
      document.dispatchEvent(new CustomEvent("lc-status"));
    }
  } catch { /* offline: alten Stand behalten */ }
  draw();
}

export function startStatus() {
  const bar = document.getElementById("mcbar");
  if (!bar || els) return;
  els = {
    srv: h("span", { class: "mc-dot off", "aria-hidden": "true" }),
    srvText: h("span", { class: "mc-srv" }),
    clock: h("span", { class: "mc-clock", title: "Minecraft-Uhrzeit" }),
    hotel: h("span", { class: "mc-hotel" }),
  };
  bar.append(h("span", { class: "mc-item" }, els.srv, els.srvText), els.clock, els.hotel);
  poll();
  setInterval(poll, 15000);
  setInterval(drawClock, 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) poll(); });
}

// Freie Zimmer je Hotelart (Scoreboard-Eintrag -> Hotelname auf der Dienste-Seite)
const ROOM_KEYS = [["kapsel", ["capsel", "kapsel", "capsule"]], ["normal", ["basic", "normal"]], ["premium", ["premium"]]];
export function freeRooms(serviceName) {
  const mc = st && st.online && st.mc;
  if (!mc || !Array.isArray(mc.hotel)) return null;
  const svc = String(serviceName).toLowerCase();
  const hit = ROOM_KEYS.find(([k]) => svc.includes(k));
  if (!hit) return null;
  const e = mc.hotel.find((r) => r.t !== "Player" && hit[1].some((w) => String(r.n).toLowerCase().includes(w)));
  return e ? e.s : null;
}
