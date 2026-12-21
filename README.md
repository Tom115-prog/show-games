# Show Games ☕📺

Eine liebevoll gestaltete, statische Minispiel-Website rund um Lieblingsserien – gebaut mit reinem **HTML**, **CSS** und modularem **Vanilla JavaScript** (ES-Module, ohne Build-Tools oder Frameworks).

## Aktuelles MVP: Friends (4 Spiele)

1. **Who Said It?** – ~400 Zitate (kuratierte Klassiker + echte Original-Transkripte über alle 10 Staffeln) den sechs Hauptfiguren zuordnen. Mit TVMaze-Cast-Porträts, Schwierigkeitsfilter (*Alle*, *Casual*, *Superfan*, *Hardcore 1,5×*), Combo-Multiplikator, 3 Kaffeetassen-Leben und optionalem Szene-Tipp inkl. Episodentitel.
2. **Echt oder erfunden? – The One Where…** – Alle echten *Friends*-Episodentitel (über die TVMaze API) gegen liebevoll erfundene 90s-Fake-Titel. Spielbar als *Endless (3 Leben)* oder *10er-Runde*, inkl. Polaroid-Auflösung mit Episodenbild, Staffel/Folge, Rating und Summary.
3. **Episode-Detektiv (Globle-Stil)** – Ein stark geblurrtes/gezoomtes Episodenbild, 6 Versuche. Jeder Fehlversuch liefert *Staffel höher/niedriger*, *Folge höher/niedriger*, eine Wärme-Distanz-Anzeige, macht das Bild schärfer und schaltet schrittweise Tipps frei (Jahr → maskierter Titel → Plot-Hinweis).
4. **Friends-GeoGuessr (Zeitstrahl-Pin)** – 5 Runden mit klaren Szenenbildern. Setze deinen Pin möglichst genau auf den 10-Staffeln-Zeitstrahl (`S1`–`S10`), kassiere bis zu 1.000 Punkte pro Runde (max. 5.000) und sieh dir die Distanz mit beiden Pins im Vergleich an.

## Architektur & Daten

- **Multi-Show-fähig:** Serien und Spiele werden zentral in `js/registry.js` registriert. Jede Serie besitzt ein eigenes Theme (`[data-show="..."]` in `css/tokens.css`), eigene Spielmodule (`js/games/<show>/`) und eigene kuratierte Daten (`data/<show>/`).
- **Live-Daten ohne Backend & API-Keys:** Abruf über die öffentliche [TVMaze API](https://www.tvmaze.com/api) (`shows/431?embed[]=episodes&embed[]=cast`) mit 7-Tage-`localStorage`-Cache (inkl. `medium` & `original` HD-Bildern) und automatischem Offline-Fallback (`data/friends/fallback-episodes.json`).
- **Erweiterbarer Bilder-Pool (`data/friends/stills.json`):** Funktioniert sofort mit allen 236 TVMaze-Episodenbildern und lädt automatisch zusätzliche Szenenbilder dazu, sobald `stills.json` per TMDB-Skript befüllt wird.
- **Lokale Highscores:** Spielstände, Best-Streaks und Runden-Statistiken bleiben lokal im Browser (`localStorage`).
- **Hash-Routing & relative Pfade:** Funktioniert direkt lokal und unter GitHub-Pages-Unterpfaden (`/show-games/`).

## Optionale Offline-Skripte (`scripts/`)

Beide Skripte sind als **PowerShell (`.ps1`)** und **Python (`.py`)** enthalten.

### 1. Zitate-Datenbank aus echten Transkripten erweitern
Lädt die öffentlichen *Friends*-Transkripte (`emorynlp/character-mining` auf GitHub), filtert anspruchsvolle, spoilerfreie Zeilen (ohne Charakternamen im Text) über alle 6 Figuren und 10 Staffeln und ergänzt `data/friends/quotes.json`:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\build-friends-quotes.ps1
# oder mit Python:
python scripts/build-friends-quotes.py --target-per-character 55
```

### 2. Optional: Bilder-Datenbank mit TMDB auf 1.000+ Szenenbilder erweitern
TMDB bietet für nicht-kommerzielle Hobbyprojekte einen **dauerhaft kostenlosen Zugang**. Die Zugangsdaten bleiben **nur lokal** in einer `.env`-Datei (steht in `.gitignore`) und landen niemals auf GitHub — nur die öffentlichen Bild-URLs werden in `data/friends/stills.json` gespeichert:

1. `.env.example` kopieren und als `.env` im Projektordner speichern.
2. **Einen** der beiden Werte eintragen (empfohlen: `TMDB_READ_TOKEN`):
   - `TMDB_READ_TOKEN=...` (*API-Lesezugriffstoken / v4 auth*)
   - `TMDB_API_KEY=...` (*API-Schlüssel / v3 auth*)
3. Skript starten:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\fetch-tmdb-stills.ps1
# oder mit Python:
python scripts/fetch-tmdb-stills.py
```

## Lokal starten

Da ES-Module und `fetch()` verwendet werden, bitte über einen statischen Server öffnen (nicht direkt als `file://`), z. B. VS Code **Live Server**, `python -m http.server 8000` oder `npx serve .`.

## Deployment auf GitHub Pages

Das Repository enthält `.nojekyll` und nutzt ausschließlich relative Pfade:
1. GitHub-Repository öffnen → **Settings** → **Pages**
2. **Source:** *Deploy from a branch*
3. **Branch:** `main` / `/ (root)` → **Save**
