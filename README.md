# Show Games ☕📺

Eine liebevoll gestaltete, statische Minispiel-Website rund um Lieblingsserien – gebaut mit reinem **HTML**, **CSS** und modularem **Vanilla JavaScript** (ES-Module, ohne Build-Tools oder Frameworks).

## Aktuelles MVP: Friends

- **Who Said It?** – Ikonische englische Zitate auf Central-Perk-Notizzetteln den sechs Hauptfiguren (Rachel, Monica, Phoebe, Joey, Chandler, Ross) zuordnen. Mit TVMaze-Cast-Porträts, Schwierigkeitsfilter (*Alle*, *Casual*, *Superfan*), Combo-Multiplikator, 3 Kaffeetassen-Leben und optionalem Szene-Tipp.
- **Echt oder erfunden? – The One Where…** – Alle echten *Friends*-Episodentitel (über die TVMaze API) gegen liebevoll erfundene 90s-Fake-Titel. Spielbar als *Endless (3 Leben)* oder *10er-Runde*, inkl. Polaroid-Auflösung mit Episodenbild, Staffel/Folge, Rating und Summary bei echten Folgen sowie augenzwinkernden Kommentaren bei erfundenen Titeln.

## Architektur & Daten

- **Multi-Show-fähig:** Serien und Spiele werden zentral in `js/registry.js` registriert. Jede Serie besitzt ein eigenes Theme (`[data-show="..."]` in `css/tokens.css`), eigene Spielmodule (`js/games/<show>/`) und eigene kuratierte Daten (`data/<show>/`).
- **Live-Daten ohne Backend & API-Keys:** Abruf über die öffentliche [TVMaze API](https://www.tvmaze.com/api) (`shows/431?embed[]=episodes&embed[]=cast`) mit 7-Tage-`localStorage`-Cache und automatischem Offline-Fallback (`data/friends/fallback-episodes.json`).
- **Lokale Highscores:** Spielstände, Best-Streaks und Runden-Statistiken werden lokal im Browser (`localStorage`) gespeichert.
- **Hash-Routing & relative Pfade:** Funktioniert direkt lokal und unter GitHub-Pages-Unterpfaden (`/show-games/`).

## Lokal starten

Da ES-Module und `fetch()` für lokale JSON-Dateien verwendet werden, bitte über einen beliebigen kleinen statischen Server öffnen (nicht direkt als `file://`), z. B.:

- VS Code Extension **Live Server**, oder
- `python -m http.server 8000` bzw. `npx serve .`

## Deployment auf GitHub Pages

Das Repository enthält bereits `.nojekyll` und verwendet ausschließlich relative Pfade:
1. GitHub-Repository öffnen → **Settings** → **Pages**
2. **Source:** *Deploy from a branch*
3. **Branch:** `main` / `/ (root)` → **Save**
