#!/usr/bin/env python3
"""
Lädt die offiziellen, kostenlosen IMDb-Datensätze (title.episode.tsv.gz + title.ratings.tsv.gz)
und speichert kompakte Episoden-Ratings in data/<show>/ratings.json.

Wiederverwendbare IMDb-IDs:
  Friends:               tt0108778
  Brooklyn Nine-Nine:    tt2467372
  How I Met Your Mother: tt0460649
"""

from __future__ import annotations

import argparse
import gzip
import io
import json
import urllib.request
from datetime import datetime, timezone
from pathlib import Path


def stream_tsv_gz(url: str):
    with urllib.request.urlopen(url, timeout=60) as resp:
        with gzip.GzipFile(fileobj=resp) as gz:
            reader = io.TextIOWrapper(gz, encoding="utf-8")
            next(reader, None)  # skip header
            for line in reader:
                yield line.rstrip("\n").split("\t")


def main() -> None:
    repo_root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser()
    parser.add_argument("--imdb-id", default="tt0108778")
    parser.add_argument("--output", type=Path, default=repo_root / "data" / "friends" / "ratings.json")
    args = parser.parse_args()

    print(f"Lade title.episode.tsv.gz für {args.imdb_id} ...")
    ep_map: dict[str, tuple[int, int]] = {}
    for parts in stream_tsv_gz("https://datasets.imdbws.com/title.episode.tsv.gz"):
        if len(parts) >= 4 and parts[1] == args.imdb_id and parts[2] != r"\N" and parts[3] != r"\N":
            ep_map[parts[0]] = (int(parts[2]), int(parts[3]))
    print(f"Gefundene Episoden: {len(ep_map)}")

    print("Lade title.ratings.tsv.gz ...")
    rows: list[tuple[int, int, float, int]] = []
    for parts in stream_tsv_gz("https://datasets.imdbws.com/title.ratings.tsv.gz"):
        if len(parts) >= 3 and parts[0] in ep_map:
            season, episode = ep_map[parts[0]]
            rows.append((season, episode, round(float(parts[1]), 1), int(parts[2])))

    rows.sort()
    ratings_dict = {f"{s}-{e}": {"rating": r, "votes": v} for s, e, r, v in rows}
    payload = {
        "source": "imdb",
        "imdbId": args.imdb_id,
        "updatedAt": datetime.now(timezone.utc).isoformat(),
        "count": len(rows),
        "ratings": ratings_dict,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Fertig! {len(rows)} IMDb-Ratings gespeichert in: {args.output}")


if __name__ == "__main__":
    main()
