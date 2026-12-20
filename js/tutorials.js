// Video-Tutorials: öffentliche Seite + Verwaltung in der Moderation (Recht "tutorials").
import { h, clear, toast, openDialog, fmtDate } from "./ui.js";
import { api } from "./api.js";

// YouTube-Link -> Einbett-Adresse; sonst null
function ytEmbed(url) {
  const m = /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(url);
  return m ? `https://www.youtube-nocookie.com/embed/${m[1]}` : null;
}
function player(url, title) {
  const yt = ytEmbed(url);
  if (yt) return h("div", { class: "tut-frame" }, h("iframe", { src: yt, title, loading: "lazy", allow: "encrypted-media; picture-in-picture; fullscreen", allowfullscreen: "" }));
  const vm = /vimeo\.com\/(\d+)/.exec(url);
  if (vm) return h("div", { class: "tut-frame" }, h("iframe", { src: `https://player.vimeo.com/video/${vm[1]}`, title, loading: "lazy", allow: "fullscreen; picture-in-picture", allowfullscreen: "" }));
  const gd = /drive\.google\.com\/file\/d\/([\w-]+)/.exec(url);
  if (gd) return h("div", { class: "tut-frame" }, h("iframe", { src: `https://drive.google.com/file/d/${gd[1]}/preview`, title, loading: "lazy", allow: "fullscreen", allowfullscreen: "" }));
  // Nextcloud-Freigabe (…/s/TOKEN) -> direkte Datei; sonst jeder andere Link als Videodatei versuchen
  let src = url;
  if (/\/s\/[A-Za-z0-9]+\/?$/.test(url)) src = url.replace(/\/?$/, "/download");
  const v = h("video", { class: "tut-video", src, controls: "", preload: "metadata", playsinline: "" });
  const box = h("div", {}, v);
  v.addEventListener("error", () => box.replaceChildren(h("a", { class: "btn", href: url, target: "_blank", rel: "noopener", text: "Video öffnen" })));
  return box;
}
async function load() { return (await api.call("GET", "/api/tutorials")).tutorials; }

export async function renderTutorials(root) {
  clear(root);
  const list = h("div");
  root.append(h("section", { class: "panel" }, h("h1", { text: "Video-Tutorials" }), h("p", { class: "lead", text: "Kurze Videos, wie Dinge auf dem Server funktionieren." })), list);
  try {
    const t = await load();
    if (!t.length) { list.append(h("p", { class: "muted", text: "Noch keine Tutorials." })); return; }
    for (const v of t) list.append(h("section", { class: "panel" }, h("h2", { text: v.title }), v.descr ? h("p", { text: v.descr }) : null, player(v.url, v.title)));
  } catch (e) { list.append(h("p", { class: "error-text", text: e.status === 404 ? "Die Tutorials sind gleich da (der Server wird gerade aktualisiert)." : e.message })); }
}

function editDialog(v, done) {
  openDialog((close) => {
    const ti = h("input", { id: "tu-t", type: "text", maxlength: "100", value: v ? v.title : "" });
    const ur = h("input", { id: "tu-u", type: "url", maxlength: "500", placeholder: "https://youtu.be/… oder Link zu einer .mp4", value: v ? v.url : "" });
    const de = h("textarea", { id: "tu-d", maxlength: "500", rows: "3" }); de.value = v ? v.descr : "";
    const err = h("p", { class: "error-text", role: "alert" });
    const go = h("button", { class: "btn btn-primary", type: "button", text: "Speichern" });
    go.addEventListener("click", async () => {
      go.disabled = true; err.textContent = "";
      try { await api.call("POST", "/api/mod/tutorials", { id: v ? v.id : undefined, title: ti.value, url: ur.value, descr: de.value }); toast("Gespeichert."); close(); done(); }
      catch (e) { err.textContent = e.message; go.disabled = false; }
    });
    return h("div", { class: "panel", role: "document" }, h("h2", { text: v ? "Tutorial bearbeiten" : "Neues Tutorial" }),
      h("div", { class: "field" }, h("label", { for: "tu-t", text: "Titel" }), ti),
      h("div", { class: "field" }, h("label", { for: "tu-u", text: "Video-Link (YouTube oder Videodatei, z. B. Nextcloud-Freigabe mit /download)" }), ur),
      h("div", { class: "field" }, h("label", { for: "tu-d", text: "Beschreibung (optional)" }), de), err,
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
