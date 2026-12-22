#!/usr/bin/env python3
"""
Erzeugt data/friends/subplots.json aus echten Episoden-Beschreibungen (TVMaze + optional TMDB
über lokale .env). Zerlegt Multi-Plot-Beschreibungen sauber in eigenständige Plot-A- und
Plot-B-Stränge für das Minispiel 'Parallel-Plot'.
"""

from __future__ import annotations

import html
import json
import os
import re
import urllib.request
from pathlib import Path

CHAR_NAMES = ("rachel", "monica", "phoebe", "joey", "chandler", "ross")
DANGLING_RE = re.compile(
    r"^(He|She|They|It|This|That|These|Those|His|Her|Their|Him|Them|Because|However|So|Then|When she|When he|When they)\b"
)
SKIP_RE = re.compile(r"\b(the two|part one|part two|to be continued|clip show)\b", re.IGNORECASE)
PREFIX_RE = re.compile(
    r"^(meanwhile|in the meantime|elsewhere|also|plus|and meanwhile|later|back at the apartment|at the same time)[,\s]+",
    re.IGNORECASE,
)


def strip_html(text: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", text or ""))).strip()


def clean_clause(text: str) -> str:
    t = PREFIX_RE.sub("", text.strip())
    t = re.sub(r"^(and|while|whereas|as)\s+", "", t, flags=re.IGNORECASE).strip(" \t\r\n;,")
    if not t:
        return ""
    t = t[0].upper() + t[1:]
    if t[-1] not in ".!?":
        t += "."
    return t


def mentioned_chars(text: str) -> set[str]:
    low = text.lower()
    return {c for c in CHAR_NAMES if re.search(rf"\b{c}\b", low)}


def try_split_summary(summary: str) -> tuple[int, str, str] | None:
    clean = strip_html(summary)
    if len(clean) < 60:
        return None
    protected = re.sub(r"\b(Mr|Mrs|Ms|Dr|Jr|Sr|St)\.\s+", r"\1<DOT> ", clean)
    sentences = [s.replace("<DOT>", ".") for s in re.split(r"(?<=[.!?])\s+(?=[A-Z])", protected) if len(s.strip()) >= 20]
    clauses: list[str] = []
    if len(sentences) >= 2:
        for s in sentences:
            if re.search(r";\s+[A-Z]", s):
                clauses.extend(re.split(r";\s+", s))
            elif re.search(r",\s+(?:while|meanwhile)\s+", s):
                clauses.extend(re.split(r",\s+(?:while|meanwhile)\s+", s))
            else:
                clauses.append(s)
    elif "; " in clean:
        clauses = re.split(r";\s+", clean)
    elif re.search(r",\s+(?:while|meanwhile)\s+", clean):
        clauses = re.split(r",\s+(?:while|meanwhile)\s+", clean)

    cleaned = []
    for cl in clauses:
        c = clean_clause(cl)
        if not (26 <= len(c) <= 200) or len(c.split()) < 5:
            continue
        if DANGLING_RE.search(c) or SKIP_RE.search(c):
            continue
        cleaned.append(c)

    if len(cleaned) < 2:
        return None

    best = None
    for i in range(len(cleaned)):
        for j in range(i + 1, len(cleaned)):
            a, b = cleaned[i], cleaned[j]
            if a.lower() == b.lower():
                continue
            ca, cb = mentioned_chars(a), mentioned_chars(b)
            overlap = ca & cb
            score = 0
            if ca and cb:
                score += 4
            if ca and cb and not overlap:
                score += 8
            elif (ca - cb) and (cb - ca):
                score += 4
            if len(overlap) > 1:
                score -= 3
            if 42 <= len(a) <= 155:
                score += 2
            if 42 <= len(b) <= 155:
                score += 2
            if best is None or score > best[0]:
                best = (score, a, b)
    return best


def load_dotenv(path: Path) -> None:
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        v = v.strip().strip('"').strip("'")
        if v and not os.environ.get(k.strip()):
            os.environ[k.strip()] = v


def main() -> None:
    repo_root = Path(__file__).resolve().parent.parent
    load_dotenv(repo_root / ".env")
    with urllib.request.urlopen("https://api.tvmaze.com/shows/431?embed[]=episodes", timeout=30) as resp:
        data = json.loads(resp.read().decode("utf-8"))

    results = []
    for ep in data.get("_embedded", {}).get("episodes", []):
        split = try_split_summary(ep.get("summary", ""))
        if split:
            score, plot_a, plot_b = split
            results.append((score, int(ep["season"]), int(ep["number"]), ep["name"], plot_a, plot_b))

    results.sort(key=lambda x: (x[1], x[2]))
    out = [
        {"id": f"sp-{s}-{e}", "season": s, "episode": e, "title": t, "plotA": a, "plotB": b}
        for _, s, e, t, a, b in results
    ]
    out_path = repo_root / "data" / "friends" / "subplots.json"
    out_path.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Fertig! {len(out)} A/B-Plot-Episoden gespeichert in: {out_path}")


if __name__ == "__main__":
    main()
