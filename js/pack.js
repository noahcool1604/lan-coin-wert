// Texturen und Namen aus dem Resource Pack (LAN PACK 4.0): Sie ersetzen die Standard-Symbole und -Namen dieser Gegenstände.
let pack = {};
export const packReady = fetch("data/pack.json")
  .then((r) => (r.ok ? r.json() : {}))
  .then((j) => { pack = j || {}; })
  .catch(() => {});
export const packOf = (icon) => pack[icon] || null;
export function applyPack(items) {
  if (!Array.isArray(items)) return items;
  for (const it of items) {
    const p = pack[it.icon];
    if (p && p.name && it.name !== p.name) { it.altName = it.name; it.name = p.name; }
  }
  return items;
}
