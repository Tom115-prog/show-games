#!/usr/bin/env python3
"""
Sammelt einmalig offizielle Episoden-Stills (Szenenbilder) von TMDB für Friends (TV-ID 1668)
und speichert NUR die öffentlichen Bild-URLs in data/friends/stills.json.
Liest automatisch eine lokale ".env"-Datei im Projektordner und unterstützt wahlweise
TMDB_READ_TOKEN (v4 Bearer-Token, empfohlen) oder TMDB_API_KEY (v3 API-Schlüssel).

Aufruf:
  python scripts/fetch-tmdb-stills.py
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


def load_dotenv(env_path: Path) -> None:
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        name, value = line.split("=", 1)
        name = name.strip()
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
            value = value[1:-1]
        if value and not os.environ.get(name):
            os.environ[name] = value


def resolve_auth() -> tuple[bool, str]:
    read_token = os.environ.get("TMDB_READ_TOKEN", "").strip()
    api_key = os.environ.get("TMDB_API_KEY", "").strip()
    if read_token:
        return True, read_token
    if api_key:
        if api_key.startswith("eyJ") or len(api_key) > 60:
            print("Hinweis: Langer v4-Token in TMDB_API_KEY erkannt — nutze Bearer-Authentifizierung.")
            return True, api_key
        return False, api_key
    return False, ""


def fetch_json(path: str, use_bearer: bool, token: str) -> dict:
    url = f"https://api.themoviedb.org/3{path}"
    headers = {"Accept": "application/json"}
    if use_bearer:
        headers["Authorization"] = f"Bearer {token}"
    else:
        sep = "&" if "?" in url else "?"
        url = f"{url}{sep}api_key={token}"
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main() -> None:
    repo_root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser()
    parser.add_argument("--show-id", type=int, default=1668)
    parser.add_argument("--seasons", type=int, default=0)
    parser.add_argument("--max-per-episode", type=int, default=8)
    parser.add_argument("--env-file", type=Path, default=repo_root / ".env")
    parser.add_argument("--output", type=Path, default=repo_root / "data" / "friends" / "stills.json")
    args = parser.parse_args()

    load_dotenv(args.env_file)
    use_bearer, token = resolve_auth()
    if not token:
        print(
            "Kein TMDB-Zugang gefunden!\n\n"
            "  1. Kostenloses Konto auf https://www.themoviedb.org/signup anlegen\n"
            "  2. Einstellungen -> API -> 'Developer' (nicht-kommerziell)\n"
            "  3. '.env.example' als '.env' im Hauptordner speichern\n"
            "  4. TMDB_READ_TOKEN (empfohlen) oder TMDB_API_KEY eintragen\n"
            "  5. Skript erneut starten: python scripts/fetch-tmdb-stills.py\n",
            file=sys.stderr,
        )
        sys.exit(1)

    auth_label = "TMDB_READ_TOKEN (v4 Bearer)" if use_bearer else "TMDB_API_KEY (v3)"
    print(f"Authentifizierung aktiv: {auth_label}")

    season_count = args.seasons
    if season_count <= 0:
        show_info = fetch_json(f"/tv/{args.show_id}", use_bearer, token)
        season_count = int(show_info.get("number_of_seasons") or 10)
        print(f"Erkannte Staffeln für TMDB-ID {args.show_id}: {season_count}")

    all_stills: list[dict] = []
    seen_paths: set[str] = set()

    for season in range(1, season_count + 1):
        print(f"Frage Staffel {season:02d} ab ...")
        season_info = fetch_json(f"/tv/{args.show_id}/season/{season}", use_bearer, token)
        for ep in season_info.get("episodes", []):
            ep_num = int(ep["episode_number"])
            try:
                img_data = fetch_json(
                    f"/tv/{args.show_id}/season/{season}/episode/{ep_num}/images",
                    use_bearer,
                    token,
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
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"\nFertig! {len(all_stills)} TMDB-Stills gespeichert in: {args.output}")


if __name__ == "__main__":
    main()
