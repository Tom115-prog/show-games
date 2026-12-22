# Show Games 🎬📺

Eine liebevoll gestaltete, statische Minispiel-Website rund um Lieblingsserien – gebaut mit reinem **HTML**, **CSS** und modularem **Vanilla JavaScript** (ES-Module, ohne Build-Tools oder Frameworks).

## Serien-Welten

- **Hollywood-Startseite (`#/`)** – Film-Arcade-Übersicht mit drei eigenen Serien-Designs.
- **Friends (`#/friends`)** – **6 spielbare Minispiele** + lokale Bestenliste & Spieler-Profile (*Tom*, *Tyra*, … inkl. Umbenennen & Punkte zurücksetzen):
  1. **Who Said It?** – 402 Zitate (inkl. **Tyra-Modus**), abgerissener Central-Perk-Notizzettel, Nebeneinander-Layout.
  2. **Echt oder erfunden?** – 234 echte *„The One…“*-Folgen gegen 234 geprüfte 90s-Fake-Titel.
  3. **Episode-Detektiv** – Auto-Complete-Suche, 6 Versuche, Wärme-Tipps, Rating/Jahr/Titel-Muster/Laufzeit-Vergleich & schärfer werdendes Bild.
  4. **Friends-GeoGuessr** – 5 Runden mit HD-Szenenbildern auf dem proportionalen S1–S10-Zeitstrahl.
  5. **Higher or Lower** – Direktes Duell zweier Folgen auf Basis echter **IMDb-Fan-Ratings** (`data/friends/ratings.json`).
  6. **Parallel-Plot** – Zero-Backend A/B-Plot-Spiel mit 150+ Episoden (`data/friends/subplots.json`) in 2 Modi: *Was machten die anderen?* (4er-Auswahl) & *Plot-Mix (3 Paare)*.
- **Brooklyn Nine-Nine (`#/brooklyn-99`)** – Eigenes 99th-Precinct-Design mit Absperrband & Polizeimarke *(Design-Vorschau, Spiele folgen)*.
- **How I Met Your Mother (`#/himym`)** – Eigenes MacLaren’s-Pub-Design mit gelbem Regenschirm & blauem Waldhorn *(Design-Vorschau, Spiele folgen)*.

## Optionale Offline-Skripte (`scripts/`)

Alle Skripte liegen als **PowerShell (`.ps1`)** und **Python (`.py`)** bereit:
- `build-friends-quotes` – Transkript-Zitate aus `emorynlp/character-mining`
- `fetch-tmdb-stills` – TMDB-Episodenbilder via lokaler `.env` (`TMDB_READ_TOKEN` oder `TMDB_API_KEY`)
- `fetch-imdb-ratings` – Offizielle IMDb-Episoden-Ratings (`datasets.imdbws.com`)
- `build-friends-subplots` – A/B-Plot-Extraktion aus TVMaze + TMDB

## Lokal starten & Deployment

Lokal über einen beliebigen statischen Server öffnen (z. B. VS Code **Live Server**, `python -m http.server 8000` oder `npx serve .`). GitHub Pages deployt direkt aus `main` / `/ (root)` mit `.nojekyll` und relativen Pfaden.
