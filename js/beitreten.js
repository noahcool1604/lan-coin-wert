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
      h("h1", { text: "Auf den LAN-Server kommen" }),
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
      h("h2", { text: "Was es auf dieser Website gibt" }),
      h("ul", {},
        h("li", {}, h("a", { href: "#/", text: "Preise" }), h("span", { text: ": Was ein Gegenstand in LAN-Coins wert ist." })),
        h("li", {}, h("a", { href: "#/laeden", text: "Läden" }), h("span", { text: ": Läden der Spieler." })),
        h("li", {}, h("a", { href: "#/bilder", text: "Bilder" }), h("span", { text: ": Eigene Bilder hochladen, die ein Admin freigibt und die du dann im Spiel als Wandbild aufhängst." })),
        h("li", {}, h("a", { href: "#/dienste", text: "Dienste" }), h("span", { text: ": Hotels und Gericht." })),
        h("li", {}, h("a", { href: "#/konto", text: "Mein Konto" }), h("span", { text: ": Anmelden und dein Guthaben ansehen." }))),
      h("p", { class: "hint", text: "Preise sind Richtwerte. Angebot und Nachfrage regeln den Markt." })));
}
