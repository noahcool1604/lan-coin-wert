import { API_BASE } from "./config.js";
import { prefetchIcons } from "./fx.js";
import { applyPack } from "./pack.js";

const KEY = "lancoin.session";

export class ApiError extends Error {
  constructor(status, message, extra) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

// Die Sitzung liegt im localStorage (bleibt auch nach dem Schließen des Tabs). Ablauf prüft der Server (gleitend).
// Es werden niemals Passwörter gespeichert, nur die Sitzung (Token).
export const session = {
  get() {
    try {
      let raw = localStorage.getItem(KEY);
      if (!raw) { raw = sessionStorage.getItem(KEY); if (raw) { localStorage.setItem(KEY, raw); sessionStorage.removeItem(KEY); } }
      const s = JSON.parse(raw || "null");
      if (!s || !s.token) return null;
      return s;
    } catch {
      return null;
    }
  },
  set(s) {
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      /* Speicher gesperrt: Sitzung gilt dann nur bis zum Neuladen */
      memory = s;
    }
  },
  clear() {
    memory = null;
    try {
      localStorage.removeItem(KEY); sessionStorage.removeItem(KEY);
    } catch {
      /* ignorieren */
    }
  },
};
let memory = null;
const current = () => session.get() || memory;

async function request(method, path, { body, auth = true, headers = {} } = {}) {
  const h = { ...headers };
  if (body !== undefined) h["content-type"] = "application/json";
  const s = current();
  if (auth && s) h.authorization = "Bearer " + s.token;
  let res;
  try {
    res = await fetch(API_BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, "Keine Verbindung zum Server. Prüfe deine Verbindung und versuche es gleich noch einmal.");
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* leere Antwort */
  }
  if (!res.ok) {
    if (res.status === 401 && auth && s) session.clear();
    throw new ApiError(res.status, (data && data.error) || `Fehler ${res.status}`, data);
  }
  return data;
}

// Preisliste: Auf der Liste und im Rechner erscheint sofort die letzte Fassung, im Hintergrund kommt die frische.
const ITEMS_KEY = "lancoin.items";
const fastRoute = () => ["", "#", "#/", "#/rechner"].includes(location.hash);
async function loadItems() {
  let cached = null;
  if (fastRoute()) { try { cached = localStorage.getItem(ITEMS_KEY); } catch { /* ignorieren */ } }
  const fresh = request("GET", "/api/items").then((d) => {
    const j = JSON.stringify(d);
    try { localStorage.setItem(ITEMS_KEY, j); } catch { /* Speicher voll */ }
    prefetchIcons(d.items);
    return { d, j };
  });
  if (cached) {
    fresh.then(({ j }) => { if (j !== cached && fastRoute() && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "") && !document.querySelector("dialog[open]")) window.dispatchEvent(new HashChangeEvent("hashchange")); }).catch(() => {});
    try { const c = JSON.parse(cached); applyPack(c.items); return c; } catch { /* kaputter Cache: auf frische Daten warten */ }
  }
  const out = (await fresh).d;
  applyPack(out.items);
  return out;
}

export const api = {
  items: loadItems,
  call: (method, path, body, auth = true) => request(method, path, { body, auth }),
  login: (name, code) => request("POST", "/api/login", { body: { name, code }, auth: false }),
  loginPw: (name, password) => request("POST", "/api/login-pw", { body: { name, password }, auth: false }),
  setPassword: (password) => request("POST", "/api/password", { body: { password } }),
  share: (items) => request("POST", "/api/share", { body: { items } }),
  getShare: (id) => request("GET", "/api/share/" + encodeURIComponent(id), { auth: false }),
  logout: () => request("POST", "/api/logout"),
  me: () => request("GET", "/api/me"),
  players: () => request("GET", "/api/players"),
  transfer: (to, amount) => request("POST", "/api/transfer", { body: { to, amount } }),
  admin: {
    createItem: (item) => request("POST", "/api/admin/items", { body: item }),
    updateItem: (id, item) => request("PUT", "/api/admin/items/" + encodeURIComponent(id), { body: item }),
    deleteItem: (id) => request("DELETE", "/api/admin/items/" + encodeURIComponent(id), { headers: { "x-confirm": "delete" } }),
    importItems: (items) => request("POST", "/api/admin/items/import", { body: { items } }),
    log: () => request("GET", "/api/admin/log"),
    players: () => request("GET", "/api/admin/players"),
  },
};
