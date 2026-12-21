#!/usr/bin/env python3
"""
Sammelt einmalig offizielle Episoden-Stills (Szenenbilder) von TMDB für Friends (TV-ID 1668)
und speichert NUR die öffentlichen Bild-URLs in data/friends/stills.json.
Dein TMDB API-Key bleibt lokal und landet NIEMALS im Git-Repository oder Frontend!

Aufruf (Windows PowerShell):
  $env:TMDB_API_KEY="DEIN_KOSTENLOSER_KEY"
  python scripts/fetch-tmdb-stills.py

Aufruf (macOS / Linux):
  TMDB_API_KEY="DEIN_KOSTENLOSER_KEY" python3 scripts/fetch-tmdb-stills.py
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path


def fetch_json(url: str) -> dict:
    with urllib.request.urlopen(url, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--show-id", type=int, default=1668)
    parser.add_argument("--max-per-episode", type=int, default=8)
    parser.add_argument(
        "--output",
        type=Path,
        default=Path(__file__).resolve().parent.parent / "data" / "friends" / "stills.json",
    )
    args = parser.parse_args()

    api_key = os.environ.get("TMDB_API_KEY", "").strip()
    if not api_key:
        print(
            "Fehlender TMDB API-Key!\n\n"
            "So holst du dir in 2 Minuten einen kostenlosen Key:\n"
            "  1. Konto anlegen auf https://www.themoviedb.org/signup\n"
            "  2. Einstellungen -> API -> 'API-Schlüssel (v3 auth)' erstellen (Option: Developer, nicht-kommerziell)\n"
            "  3. Umgebungsvariable TMDB_API_KEY setzen und dieses Skript erneut ausführen.\n",
            file=sys.stderr,
        )
        sys.exit(1)

    all_stills: list[dict] = []
    seen_paths: set[str] = set()

    for season in range(1, 11):
        print(f"Frage Staffel {season:02d} ab ...")
        season_info = fetch_json(
            f"https://api.themoviedb.org/3/tv/{args.show_id}/season/{season}?api_key={api_key}"
        )
        for ep in season_info.get("episodes", []):
            ep_num = int(ep["episode_number"])
            try:
                img_data = fetch_json(
                    f"https://api.themoviedb.org/3/tv/{args.show_id}/season/{season}/episode/{ep_num}/images?api_key={api_key}"
                )
                ranked = sorted(
                    img_data.get("stills", []),
                    key=lambda s: (s.get("vote_average", 0), s.get("vote_count", 0), s.get("width", 0)),
                    reverse=True,
                )[: args.max_per_episode]

                for still in ranked:
                    file_path = still.get("file_path") or ""
                    if not file_path or file_path in seen_paths:
                        continue
                    seen_paths.add(file_path)
                    all_stills.append(
                        {
                            "season": season,
                            "episode": ep_num,
                            "thumbUrl": f"https://image.tmdb.org/t/p/w300{file_path}",
                            "fullUrl": f"https://image.tmdb.org/t/p/w780{file_path}",
                        }
                    )
            except Exception as exc:
                print(f"  Übersprungen: S{season} E{ep_num} ({exc})")
            time.sleep(0.12)

    payload = {
        "updatedAt": datetime.now(timezone.utc).isoformat(),
        "source": "tmdb",
        "stills": all_stills,
    }
    args.output.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"\nFertig! {len(all_stills)} TMDB-Stills gespeichert in: {args.output}")


if __name__ == "__main__":
    main()
