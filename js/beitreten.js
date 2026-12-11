import { h, clear, toast } from "./ui.js";

const HOST = "lan-server-mc.duckdns.org";
const PORT = "19132";

async function copy(text, what) {
  try { await navigator.clipboard.writeText(text); toast(`${what} kopiert.`); }
  catch { toast("Kopieren ging nicht. Bitte von Hand markieren.", "bad"); }
}

const field = (label, value) =>
  h("div", { class: "field" },
    h("label", { text: label }),
    h("div", { class: "row" },
      h("strong", { class: "svc-price", text: value }),
      h("button", { class: "btn btn-small", type: "button", text: "Kopieren", onclick: () => copy(value, label) })));

export function renderBeitreten(root) {
  clear(root);
  root.append(
    h("section", { class: "panel" },
      h("h1", { text: "Einführung: Auf den LAN-Server kommen" }),
      h("p", { class: "lead", text: "Minecraft Bedrock mit eigener Währung (LAN-Coins), Bank, Läden, Hotels und Gericht." }),
      field("Serveradresse", HOST),
      field("Port", PORT),
      h("p", { class: "hint", text: "19132 ist der Standard-Port von Minecraft Bedrock. Du musst ihn trotzdem eintragen, wenn dein Spiel danach fragt." })),
    h("section", { class: "panel" },
      h("h2", { text: "So kommst du rein" }),
      h("ol", {},
        h("li", { text: "Minecraft Bedrock starten und auf „Spielen“ tippen." }),
        h("li", { text: "Den Reiter „Server“ öffnen und „Server hinzufügen“ wählen." }),
        h("li", { text: "Einen Namen frei wählen, Adresse und Port von oben eintragen, speichern und beitreten." })),
      h("p", { class: "hint", text: "Die Menünamen können je nach Minecraft-Version etwas anders heißen." })),
    h("section", { class: "panel" },
      h("h2", { text: "Bilder an die Wand hängen" }),
      h("ol", {},
        h("li", { text: "Auf der Seite „Bilder“ ein Foto auswählen und die Größe festlegen, bis zu 5 × 5 Karten." }),
        h("li", { text: "Titel eintragen. Mit Kopierschutz darf nur du dein Bild kopieren." }),
        h("li", { text: "Abschicken und warten. Ein Admin prüft das Bild und gibt es frei." }),
        h("li", { text: "Nach der Freigabe wird das Bild in das Spiel eingebaut. Das dauert, bis der Server das nächste Mal aktualisiert wurde." }),
        h("li", { text: "Sobald du online bist und genug freie Inventarplätze hast, liegen die Teile im Inventar. Pro Teil brauchst du einen Platz." }),
        h("li", { text: "Die Teile mit Rechtsklick flach an eine Wand setzen. In der Beschreibung jedes Teils steht, welche Spalte und welche Reihe es ist." })),
      h("p", { class: "hint", text: "Unter „Bilder“ kannst du Bilder anderer Spieler kopieren, wenn sie nicht geschützt sind. Eigene Bilder kannst du dort wieder entfernen." })),
    h("section", { class: "panel" },
      h("h2", { text: "Was es auf dieser Website gibt" }),
      h("ul", {},
        h("li", {}, h("a", { href: "#/", text: "Preise" }), h("span", { text: ": Was ein Gegenstand in LAN-Coins wert ist." })),
        h("li", {}, h("a", { href: "#/laeden", text: "Läden" }), h("span", { text: ": Läden der Spieler." })),
        h("li", {}, h("a", { href: "#/bilder", text: "Bilder" }), h("span", { text: ": Eigene Bilder hochladen, die ein Admin freigibt und die du dann im Spiel als Wandbild aufhängst." })),
        h("li", {}, h("a", { href: "#/dienste", text: "Dienste" }), h("span", { text: ": Hotels und Gericht." })),
        h("li", {}, h("a", { href: "#/konto", text: "Mein Konto" }), h("span", { text: ": Anmelden und dein Guthaben ansehen." }))),
      h("p", { class: "hint", text: "Preise sind Richtwerte. Angebot und Nachfrage regeln den Markt." })));
}
