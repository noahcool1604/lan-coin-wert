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

// Alle Texturen leise im Hintergrund holen, damit Suchen und Scrollen sofort bunt sind.
const queued = new Set();
export function prefetchIcons(items) {
  if (navigator.connection?.saveData || !Array.isArray(items)) return;
  const todo = [];
  for (const it of items) {
    const m = /^(item|block)_([a-z0-9_]+)$/.exec(it.icon || "");
    if (!m) continue;
    const src = `assets/tex/${m[1]}/${m[2]}.png`;
    if (!queued.has(src)) { queued.add(src); todo.push(src); }
  }
  let i = 0;
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 60));
  const step = () => {
    for (const src of todo.slice(i, i + 24)) { const im = new Image(); im.decoding = "async"; im.src = src; }
    i += 24;
    if (i < todo.length) idle(step);
  };
  if (todo.length) setTimeout(() => idle(step), 600);
}
