// Video-Tutorials: öffentliche Seite + Verwaltung in der Moderation (Recht "tutorials").
import { h, clear, toast, openDialog, fmtDate } from "./ui.js";
import { api } from "./api.js";

// YouTube-Link -> Einbett-Adresse; sonst null
function ytEmbed(url) {
  const m = /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(url);
  return m ? `https://www.youtube-nocookie.com/embed/${m[1]}` : null;
}
// Vorschaubild mit Play-Knopf; Klick lädt erst dann den eingebetteten Player
function posterBox(thumb, title, make) {
  const b = h("button", { class: "tut-poster", type: "button", "aria-label": `${title} abspielen` }, h("img", { src: thumb, alt: "" }), h("span", { class: "tut-play", "aria-hidden": "true" }));
  const box = h("div", { class: "tut-frame" }, b);
  b.addEventListener("click", () => box.replaceChildren(make(true)));
  return box;
}
function player(url, title, thumb) {
  const yt = ytEmbed(url);
  const ytf = (auto) => h("iframe", { src: yt + (auto ? "?autoplay=1" : ""), title, loading: "lazy", allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", allowfullscreen: "" });
  if (yt && thumb) return posterBox(thumb, title, ytf);
  if (yt) return h("div", { class: "tut-frame" }, ytf(false));
  const vm = /vimeo\.com\/(\d+)/.exec(url);
  if (vm) return h("div", { class: "tut-frame" }, h("iframe", { src: `https://player.vimeo.com/video/${vm[1]}`, title, loading: "lazy", allow: "fullscreen; picture-in-picture", allowfullscreen: "" }));
  const gd = /drive\.google\.com\/file\/d\/([\w-]+)/.exec(url);
  if (gd) return h("div", { class: "tut-frame" }, h("iframe", { src: `https://drive.google.com/file/d/${gd[1]}/preview`, title, loading: "lazy", allow: "fullscreen", allowfullscreen: "" }));
  // Nextcloud-Freigabe (…/s/TOKEN) -> direkte Datei; sonst jeder andere Link als Videodatei versuchen
  let src = url;
  if (/\/s\/[A-Za-z0-9]+\/?$/.test(url)) src = url.replace(/\/?$/, "/download");
  const v = h("video", { class: "tut-video", src, controls: "", preload: thumb ? "none" : "auto", playsinline: "", poster: thumb || undefined });
  const box = h("div", {}, v);
  v.addEventListener("error", () => box.replaceChildren(h("a", { class: "btn", href: url, target: "_blank", rel: "noopener", text: "Video öffnen" })));
  return box;
}
// Bild verkleinern (max. 1280 px breit) und als JPEG-Daten-URL zurückgeben
function shrink(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1280 / img.width), c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      let q = 0.82, d = c.toDataURL("image/jpeg", q);
      while (d.length > 550000 && q > 0.4) { q -= 0.1; d = c.toDataURL("image/jpeg", q); }
      res(d);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("bild")); };
    img.src = url;
  });
}
async function load() { return (await api.call("GET", "/api/tutorials")).tutorials; }

export async function renderTutorials(root) {
  clear(root);
  const list = h("div");
  root.append(h("section", { class: "panel" }, h("h1", { text: "Video-Tutorials" }), h("p", { class: "lead", text: "Kurze Videos, wie Dinge auf dem Server funktionieren." })), list);
  try {
    const t = await load();
    if (!t.length) { list.append(h("p", { class: "muted", text: "Noch keine Tutorials." })); return; }
    for (const v of t) list.append(h("section", { class: "panel" }, h("h2", { text: v.title }), v.descr ? h("p", { text: v.descr }) : null, player(v.url, v.title, v.thumb)));
  } catch (e) { list.append(h("p", { class: "error-text", text: e.status === 404 ? "Die Tutorials sind gleich da (der Server wird gerade aktualisiert)." : e.message })); }
}

function editDialog(v, done) {
  openDialog((close) => {
    const ti = h("input", { id: "tu-t", type: "text", maxlength: "100", value: v ? v.title : "" });
    const ur = h("input", { id: "tu-u", type: "url", maxlength: "500", placeholder: "https://youtu.be/… oder Link zu einer .mp4", value: v ? v.url : "" });
    const de = h("textarea", { id: "tu-d", maxlength: "500", rows: "3" }); de.value = v ? v.descr : "";
    let thumb = v ? v.thumb || "" : "";
    const prev = h("img", { class: "tut-thumb-prev", alt: "Vorschau", hidden: !thumb || undefined, src: thumb || undefined });
    const fi = h("input", { id: "tu-i", type: "file", accept: "image/*" });
    const rm = h("button", { class: "btn btn-small", type: "button", text: "Bild entfernen", onclick: () => { thumb = ""; prev.hidden = true; fi.value = ""; } });
    fi.addEventListener("change", async () => {
      const f = fi.files[0]; if (!f) return;
      try { thumb = await shrink(f); prev.src = thumb; prev.hidden = false; } catch { toast("Das Bild ließ sich nicht lesen.", "bad"); }
    });
    const err = h("p", { class: "error-text", role: "alert" });
    const go = h("button", { class: "btn btn-primary", type: "button", text: "Speichern" });
    go.addEventListener("click", async () => {
      go.disabled = true; err.textContent = "";
      try { await api.call("POST", "/api/mod/tutorials", { id: v ? v.id : undefined, title: ti.value, url: ur.value, descr: de.value, thumb }); toast("Gespeichert."); close(); done(); }
      catch (e) { err.textContent = e.message; go.disabled = false; }
    });
    return h("div", { class: "panel", role: "document" }, h("h2", { text: v ? "Tutorial bearbeiten" : "Neues Tutorial" }),
      h("div", { class: "field" }, h("label", { for: "tu-t", text: "Titel" }), ti),
      h("div", { class: "field" }, h("label", { for: "tu-u", text: "Video-Link (YouTube oder Videodatei, z. B. Nextcloud-Freigabe mit /download)" }), ur),
      h("div", { class: "field" }, h("label", { for: "tu-d", text: "Beschreibung (optional)" }), de),
      h("div", { class: "field" }, h("label", { for: "tu-i", text: "Vorschaubild (optional)" }), fi, prev, rm), err,
      h("div", { class: "row" }, go, h("button", { class: "btn", type: "button", text: "Abbrechen", onclick: close })));
  });
}

export async function renderAdminTutorials(root) {
  clear(root);
  const list = h("div");
  const draw = async () => {
    clear(list);
    try {
      for (const v of await load()) list.append(h("div", { class: "panel" }, h("h3", { text: v.title }), h("p", { class: "hint", text: `${v.url} · von ${v.by}, ${fmtDate(v.createdAt)}` }),
        h("div", { class: "row" }, h("button", { class: "btn btn-small", type: "button", text: "Bearbeiten", onclick: () => editDialog(v, draw) }),
          h("button", { class: "btn btn-small", type: "button", text: "Löschen", onclick: async () => { try { await api.call("POST", "/api/mod/tutorials", { id: v.id, remove: true }); toast("Gelöscht."); draw(); } catch (e) { toast(e.message, "bad"); } } }))));
      if (!list.childNodes.length) list.append(h("p", { class: "muted", text: "Noch keine Tutorials." }));
    } catch (e) { list.append(h("p", { class: "error-text", text: e.message })); }
  };
  root.append(h("section", { class: "panel" }, h("h1", { text: "Video-Tutorials" }), h("p", { class: "lead", text: "Videos für die Seite „Tutorials“ verwalten." }),
    h("button", { class: "btn btn-primary", type: "button", text: "+ Neues Tutorial", onclick: () => editDialog(null, draw) })), list);
  await draw();
}
