import { h, clear, toast } from "./ui.js";
import { startTour } from "./tour.js";

const HOST = "lan-server-mc.duckdns.org";
const PORT = "19132";

async function copy(text, what, btn) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${what} kopiert.`);
    if (btn) { btn.textContent = "Kopiert"; btn.classList.add("done"); setTimeout(() => { btn.textContent = "Kopieren"; btn.classList.remove("done"); }, 1600); }
  } catch { toast("Kopieren ging nicht. Bitte von Hand markieren.", "bad"); }
}

const field = (label, value) => {
  const b = h("button", { class: "btn btn-small", type: "button", text: "Kopieren" });
  b.addEventListener("click", () => copy(value, label, b));
  return h("div", { class: "join-field" }, h("span", { class: "join-label", text: label }), h("strong", { class: "join-value", text: value }), b);
};

const steps = (items) => h("ol", { class: "steps" }, items.map((t, i) => h("li", { class: "step", dataset: { n: String(i + 1) } }, h("span", { text: t }))));

const tile = (href, title, text) => h("a", { class: "tile", href }, h("strong", { text: title }), h("span", { text }));

export function renderBeitreten(root) {
  clear(root);
  root.append(
    h("section", { class: "panel join-hero", id: "join-hero" },
      h("p", { class: "join-kicker", text: "Einführung" }),
      h("h1", { text: "Auf den LAN-Server kommen" }),
      h("p", { class: "lead", text: "Minecraft Bedrock mit eigener Währung (LAN-Coins), Bank, Läden, Hotels und Gericht." }),
      h("div", { class: "join-fields" }, field("Serveradresse", HOST), field("Port", PORT)),
      h("p", { class: "row" }, h("a", { class: "btn discord-btn", href: "https://discord.gg/FfCzA54hW2", target: "_blank", rel: "noopener", text: "Discord beitreten" }), h("span", { class: "muted", text: "News, Events und Hilfe." })),
      h("p", { class: "hint", text: "19132 ist der Standard-Port von Minecraft Bedrock. Du musst ihn trotzdem eintragen, wenn dein Spiel danach fragt." }),
      h("div", { class: "row" }, h("button", { class: "btn btn-primary", type: "button", text: "Geführte Tour starten", onclick: () => startTour(0) }), h("span", { class: "muted", text: "Zeigt dir jede Seite der Website. Die markierten Knöpfe klickst du selbst." }))),
    h("section", { class: "panel" },
      h("h2", { text: "So kommst du rein" }),
      steps(["Minecraft Bedrock starten und auf „Spielen“ tippen.", "Den Reiter „Server“ öffnen und „Server hinzufügen“ wählen.", "Einen Namen frei wählen, Adresse und Port von oben eintragen, speichern und beitreten."]),
      h("p", { class: "hint", text: "Die Menünamen können je nach Minecraft-Version etwas anders heißen." })),
    h("section", { class: "panel" },
      h("h2", { text: "Bilder an die Wand hängen" }),
      steps([
        "Auf der Seite „Bilder“ ein Foto auswählen und die Größe festlegen, bis zu 5 × 5 Karten.",
        "Titel eintragen. Mit Kopierschutz darf nur du dein Bild kopieren.",
        "Abschicken und warten. Ein Admin prüft das Bild und gibt es frei.",
        "Nach der Freigabe wird das Bild in das Spiel eingebaut. Das dauert, bis der Server das nächste Mal aktualisiert wurde.",
        "Sobald du online bist und genug freie Inventarplätze hast, liegen die Teile im Inventar. Pro Teil brauchst du einen Platz.",
        "Die Teile mit Rechtsklick flach an eine Wand setzen. In der Beschreibung jedes Teils steht, welche Spalte und welche Reihe es ist.",
      ]),
      h("p", { class: "hint", text: "Unter „Bilder“ kannst du Bilder anderer Spieler kopieren, wenn sie nicht geschützt sind. Eigene Bilder kannst du dort wieder entfernen." })),
    h("section", { class: "panel" },
      h("h2", { text: "Was es auf dieser Website gibt" }),
      h("div", { class: "tiles" },
        tile("#/", "Preise", "Was ein Gegenstand in LAN-Coins wert ist."),
        tile("#/laeden", "Läden", "Läden der Spieler."),
        tile("#/bilder", "Bilder", "Eigene Wandbilder hochladen."),
        tile("#/karte", "Karte", "Läden und Orte der Welt."),
        tile("#/dienste", "Dienste", "Hotels und Gericht."),
        tile("#/konto", "Mein Konto", "Guthaben ansehen und überweisen.")),
      h("p", { class: "hint", text: "Preise sind Richtwerte. Angebot und Nachfrage regeln den Markt." }))
  );
}
