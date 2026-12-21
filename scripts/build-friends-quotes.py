#!/usr/bin/env python3
"""
Lädt echte Friends-Transkripte (emorynlp/character-mining auf GitHub) herunter,
filtert anspruchsvolle, spoilerfreie Zitate über alle 6 Hauptfiguren und 10 Staffeln
und ergänzt data/friends/quotes.json (kuratierte Klassiker bleiben erhalten).

Aufruf:
  python scripts/build-friends-quotes.py
  python scripts/build-friends-quotes.py --target-per-character 70
"""

from __future__ import annotations

import argparse
import json
import random
import re
import urllib.request
from pathlib import Path

SPEAKER_MAP = {
    "Rachel Green": "rachel",
    "Monica Geller": "monica",
    "Phoebe Buffay": "phoebe",
    "Joey Tribbiani": "joey",
    "Chandler Bing": "chandler",
    "Ross Geller": "ross",
}

SPOILER_RE = re.compile(
    r"\b(rachel|monica|phoebe|joey|chandler|ross|rach|mon|pheebs|chan|gunther|janice|ben|emma|geller|tribbiani|buffay|bing|green)\b",
    re.IGNORECASE,
)
ARTIFACT_RE = re.compile(r"[\[\]\(\)\{\}\*_<>]|https?://|www\.")
WEAK_OPENER_RE = re.compile(
    r"^(Yeah|Yes|No|Oh|Hey|Hi|Okay|Ok|Well|Um|Uh|Wait|Look|Listen|Sorry|Thanks|Thank you|Please|What|Who|Where|Why|Come on|All right|Alright|So|And|But|Uh-huh|Mm-hmm)\b[,\.\!\?]?\s"
)
PUNCH_WORD_RE = re.compile(
    r"\b(never|always|every|totally|really|actually|weird|crazy|love|hate|secret|married|job|food|coffee|apartment|dating|wedding|baby|sandwich|sofa|shoes)\b"
)
SELF_PRONOUN_RE = re.compile(r"\b(I'm|I |my |you're|don't|can't|didn't)\b")
EPISODE_NUM_RE = re.compile(r"_e(\d+)")


def normalize_quote(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", text.lower()).strip()


def clean_transcript(text: str) -> str:
    t = re.sub(r"\s+", " ", text or "")
    t = re.sub(r"\s+([,\.\!\?\;\:])", r"\1", t)
    t = re.sub(r"\s+('s|'t|'re|'ve|'ll|'d|'m)\b", r"\1", t)
    return t.strip()


def parse_episode_number(episode_id: str) -> int:
    match = EPISODE_NUM_RE.search(episode_id or "")
    return int(match.group(1)) if match else 0


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--target-per-character", type=int, default=55)
    parser.add_argument(
        "--output",
        type=Path,
        default=Path(__file__).resolve().parent.parent / "data" / "friends" / "quotes.json",
    )
    args = parser.parse_args()

    curated_quotes: list[dict] = []
    seen_norm: set[str] = set()

    if args.output.exists():
        existing = json.loads(args.output.read_text(encoding="utf-8"))
        for q in existing:
            is_transcript = q.get("source") == "transcript" or re.search(r"-t\d+$", str(q.get("id", "")))
            if not is_transcript:
                norm = normalize_quote(q.get("quote", ""))
                if norm:
                    seen_norm.add(norm)
                entry = {
                    "id": q["id"],
                    "quote": q["quote"],
                    "speaker": q["speaker"],
                    "season": int(q["season"]),
                    "difficulty": q["difficulty"],
                    "context": q["context"],
                    "curated": True,
                }
                if q.get("episode"):
                    entry["episode"] = int(q["episode"])
                curated_quotes.append(entry)

    print(f"Kuratierte Zitate erhalten: {len(curated_quotes)}")
    candidates: dict[str, list[dict]] = {cid: [] for cid in SPEAKER_MAP.values()}

    for season in range(1, 11):
        url = (
            "https://raw.githubusercontent.com/emorynlp/character-mining/master/json/"
            f"friends_season_{season:02d}.json"
        )
        print(f"Lade Staffel {season:02d} ...")
        with urllib.request.urlopen(url, timeout=45) as resp:
            season_data = json.loads(resp.read().decode("utf-8"))

        for ep in season_data.get("episodes", []):
            ep_num = parse_episode_number(ep.get("episode_id", ""))
            for scene in ep.get("scenes", []):
                for utt in scene.get("utterances", []):
                    speakers = utt.get("speakers") or []
                    if len(speakers) != 1 or speakers[0] not in SPEAKER_MAP:
                        continue
                    char_id = SPEAKER_MAP[speakers[0]]
                    text = clean_transcript(utt.get("transcript", ""))
                    if not (52 <= len(text) <= 155) or len(text.split()) < 9:
                        continue
                    if not text[0].isupper() or text[-1] not in ".!?":
                        continue
                    if (
                        ARTIFACT_RE.search(text)
                        or re.search(r"\.\.\.|--|\.{4,}", text)
                        or re.search(r"([a-z])\1{2,}", text, re.IGNORECASE)
                        or re.search(r"[\.\!\?][A-Za-z]", text)
                        or re.search(r"\b(um|uh|ah|er|hmm|ooh|ew|a-ha)\b", text, re.IGNORECASE)
                    ):
                        continue
                    if SPOILER_RE.search(text) or WEAK_OPENER_RE.search(text):
                        continue
                    if text.count('"') > 2:
                        continue

                    norm = normalize_quote(text)
                    if not norm or norm in seen_norm:
                        continue

                    score = 0
                    if 65 <= len(text) <= 130:
                        score += 3
                    if text[-1] in "!?":
                        score += 2
                    if PUNCH_WORD_RE.search(text):
                        score += 2
                    if "," in text:
                        score += 1
                    if SELF_PRONOUN_RE.search(text):
                        score += 1

                    candidates[char_id].append(
                        {
                            "quote": text,
                            "norm": norm,
                            "speaker": char_id,
                            "season": season,
                            "episode": ep_num,
                            "score": score,
                        }
                    )

    rng = random.Random(42)
    selected_transcript: list[dict] = []

    for char_id in ["rachel", "monica", "phoebe", "joey", "chandler", "ross"]:
        unique: dict[str, dict] = {}
        for item in candidates[char_id]:
            if item["norm"] not in unique and item["norm"] not in seen_norm:
                unique[item["norm"]] = item

        by_season: dict[int, list[dict]] = {s: [] for s in range(1, 11)}
        for item in unique.values():
            by_season[item["season"]].append(item)

        for s in range(1, 11):
            ranked = sorted(by_season[s], key=lambda x: (x["score"], rng.random()), reverse=True)[:30]
            rng.shuffle(ranked)
            by_season[s] = ranked

        picked: list[dict] = []
        round_idx = 0
        while len(picked) < args.target_per_character and round_idx < 30:
            for s in range(1, 11):
                if len(picked) >= args.target_per_character:
                    break
                bucket = by_season[s]
                if round_idx < len(bucket):
                    cand = bucket[round_idx]
                    if cand["norm"] not in seen_norm:
                        seen_norm.add(cand["norm"])
                        picked.append(cand)
            round_idx += 1

        medium_target = int(len(picked) * 0.29)
        by_len = sorted(picked, key=lambda x: (len(x["quote"]), -x["score"]))
        medium_norms = {item["norm"] for item in by_len[:medium_target]}

        for idx, item in enumerate(picked, start=1):
            diff = "medium" if item["norm"] in medium_norms else "hard"
            context = (
                f"Aus Staffel {item['season']}, Folge {item['episode']} (Original-Transkript)."
                if item["episode"] > 0
                else f"Aus Staffel {item['season']} (Original-Transkript)."
            )
            selected_transcript.append(
                {
                    "id": f"{char_id}-t{idx:03d}",
                    "quote": item["quote"],
                    "speaker": char_id,
                    "season": item["season"],
                    "episode": item["episode"],
                    "difficulty": diff,
                    "context": context,
                    "source": "transcript",
                }
            )

        print(f"  {char_id}: {len(picked)} neue Zitate (aus {len(unique)} Kandidaten)")

    all_quotes = curated_quotes + selected_transcript
    args.output.write_text(json.dumps(all_quotes, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"\nFertig! {len(all_quotes)} Zitate gespeichert in: {args.output}")


if __name__ == "__main__":
    main()
