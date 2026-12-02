// Bilder und Bewegung: Texturen laden flüssig, werden vorgeladen und blenden weich ein.
const EAGER = 160;

const prep = (img, eager) => {
  if (img.dataset.fx) return;
  img.dataset.fx = "1";
  img.decoding = "async";
  if (eager) img.loading = "eager";
  if (!img.complete) {
    img.classList.add("wait");
    const done = () => img.classList.remove("wait");
    img.addEventListener("load", done, { once: true });
    img.addEventListener("error", done, { once: true });
  }
};

const rowKey = (li) => li.querySelector(".rname span")?.textContent || li.firstElementChild?.textContent || "";

function watchList(ul, animate = true) {
  let snap = {};
  try { snap = JSON.parse(ul.dataset.snap || "{}"); } catch { /* neu anfangen */ }
  const next = {};
  for (const li of ul.children) {
    if (li.classList.contains("empty")) continue;
    const key = rowKey(li);
    const val = li.querySelector(".val")?.textContent || "";
    next[key] = val;
    if (!animate) continue;
    if (!(key in snap)) li.classList.add("rowin");
    else if (snap[key] !== val) li.querySelector(".val")?.classList.add("pulse");
  }
  ul.dataset.snap = JSON.stringify(next);
}

const obs = new MutationObserver((recs) => {
  let n = 0;
  const lists = new Set();
  for (const r of recs) {
    if (r.target.classList?.contains("calc-total")) {
      r.target.classList.remove("bump");
      void r.target.offsetWidth;
      r.target.classList.add("bump");
    }
    if (r.target.classList?.contains("calc-list")) lists.add(r.target);
    for (const node of r.addedNodes) {
      if (node.nodeType !== 1) continue;
      if (node.matches("img.ico")) prep(node, n++ < EAGER);
      else for (const img of node.querySelectorAll("img.ico")) prep(img, n++ < EAGER);
      if (node.matches(".calc-list")) watchList(node, false);
      else for (const ul of node.querySelectorAll(".calc-list")) watchList(ul, false);
    }
  }
  lists.forEach(watchList);
});
obs.observe(document.body, { childList: true, subtree: true });

// Alle Icons stecken in einem einzigen Sammelbild (Atlas), gebaut beim Veröffentlichen.
let atlas = null;
export const atlasReady = fetch("assets/tex/atlas.json")
  .then((r) => (r.ok ? r.json() : null))
  .then((j) => {
    if (!j || !Array.isArray(j.n)) return;
    const m = new Map();
    j.n.forEach((n, i) => m.set("item_" + n, i));
    atlas = { ...j, m };
    const root = document.documentElement.style;
    root.setProperty("--atlas-w", (j.w / j.t) * 100 + "%");
    root.setProperty("--atlas-h", (j.h / j.t) * 100 + "%");
  })
  .catch(() => {});

// Liefert die Position des Icons im Sammelbild oder null (dann wird das Einzelbild geladen).
export function spriteFor(icon) {
  if (!atlas) return null;
  const i = atlas.m.get(icon);
  if (i === undefined) return null;
  const x = (i % atlas.c) * atlas.s + 1;
  const y = Math.floor(i / atlas.c) * atlas.s + 1;
  return `${(x / (atlas.w - atlas.t)) * 100}% ${(y / (atlas.h - atlas.t)) * 100}%`;
}

export function prefetchIcons() {}
