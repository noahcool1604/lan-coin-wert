# LAN-Coin Wert

Website mit der Werteliste für den LAN-Server (GitHub Pages). Die Seite wird bei jedem Push automatisch gebaut (`.github/workflows/pages.yml`).

- Backend (Cloudflare Worker) und Minecraft-Pack liegen nicht in diesem Repo.
- Die Adresse des Backends steht in `js/config.js` (`API_BASE`).
- Die offizielle deutsche Namensliste liegt als `data/catalog-a.tsv` und `data/catalog-b.tsv` und wird beim Bauen zu `data/catalog.json` zusammengesetzt. Die Schriften (OFL) holt der Bau aus npm.
