// Werte der Zusatzseiten, 1:1 von der Canva-Seite übernommen (Stand 02.12.2026).
export const HOTELS = [
  { name: "Kapselhotel", dauer: "1 Nacht", preis: 8 },
  { name: "Normalhotel", dauer: "1 Nacht", preis: 15 },
  { name: "Premiumhotel", dauer: "1 Nacht", preis: 30 },
];
export const GERICHT = [
  { name: "Verhandlung", dauer: "", preis: 40, text: "Gerichtsverhandlung auf dem Server: Beide Seiten tragen ihren Fall vor, danach wird ein Urteil gesprochen. Die Gebühr zahlst du, um die Verhandlung zu eröffnen." },
  { name: "Berufung", dauer: "", preis: 50, text: "Wenn du mit dem Urteil nicht einverstanden bist, lässt du den Fall noch einmal von einer höheren Stelle prüfen. Das Urteil kann bestätigt, geändert oder aufgehoben werden." },
];
export const WIRTSCHAFT = [
  { titel: "Empfohlener Tageslohn", wert: "20", einheit: "LC / Tag", text: "Deckt Kapselhotel (8 LC) + Essen (6 LC) + Rest des Tages ab." },
  { titel: "Empfohlenes Startkapital", wert: "50", einheit: "LC", text: "Reicht für ~4 Tage Kapselhotel + Grundversorgung." },
  { titel: "Arbeitslosengeld", wert: "12", einheit: "LC", text: "" },
];
export const WIRTSCHAFT_HINWEIS = "1 Diamant ≈ 16 LC. Preise orientieren sich an Sammelaufwand und Seltenheit.";
