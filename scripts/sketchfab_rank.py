#!/usr/bin/env python3
"""Analyze raw Sketchfab results, rank and print top candidates per category."""
import json
import math
import re

RAW = "/home/z/my-project/scripts/sketchfab_raw.json"

LICENSE_W = {
    "CC0": 4.0,
    "CC Attribution": 3.0,
    "CC Attribution-ShareAlike": 2.5,
    "CC Attribution-NonCommercial": 1.0,
    "CC Attribution-NonCommercial-ShareAlike": 1.0,
    "CC Attribution-NoDerivs": 0.5,
    "CC Attribution-NonCommercial-NoDerivs": 0.3,
}


def slugify(name):
    s = name.lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s[:60].strip("-") or "model"


def vertex_score(v):
    if 5000 <= v <= 2_000_000:
        return 3.0
    if 2000 <= v < 5000:
        return 2.0
    if 500 <= v < 2000:
        return 1.2
    if v < 500:
        return 0.5
    return 1.0  # > 2M too heavy


def word_match(name, query):
    n = name.lower()
    for w in re.findall(r"[a-z]{4,}", query.lower()):
        if w in n:
            return True
    return False


def main():
    with open(RAW, encoding="utf-8") as f:
        raw = json.load(f)

    for num in sorted(raw, key=int):
        cat = raw[num]
        # merge, dedup by uid, remember which queries matched + best relevance
        merged = {}
        empty_queries = []
        for q, items in cat["queries"].items():
            if not items:
                empty_queries.append(q)
            for r in items:
                uid = r["uid"]
                if uid in merged:
                    merged[uid]["queries"].add(q)
                    continue
                r2 = dict(r)
                r2["queries"] = {q}
                merged[uid] = r2

        scored = []
        for r in merged.values():
            lic = r["license"] or "unknown"
            lic_w = LICENSE_W.get(lic, 0.5 if lic in ("unknown", "standard") else 0.8)
            likes = r["likeCount"] or 0
            verts = r["vertexCount"] or 0
            rel = any(word_match(r["name"] or "", q) for q in r["queries"])
            score = (lic_w * 10
                     + min(3.0, math.log10(1 + likes))
                     + vertex_score(verts)
                     + (1.5 if rel else 0))
            mb = (r["glbSize"] or 0) / 1_048_576
            scored.append((score, r, mb, rel))

        scored.sort(key=lambda x: -x[0])
        print(f"\n=== {num}. {cat['name']} ===")
        if empty_queries:
            print(f"  (пустые запросы: {', '.join(empty_queries)})")
        if not scored:
            print("  НЕ НАШЛОСЬ")
            continue
        for score, r, mb, rel in scored[:6]:
            anim = " [ANIM]" if (r["animationCount"] or 0) > 0 else ""
            slug = slugify(r["name"] or "model")
            print(f"  {score:5.1f} | {slug}-{r['uid']}")
            print(f"        {r['name']!r} | лайков {r['likeCount']} | вершин {r['vertexCount']:,} | "
                  f"~{mb:.1f}МБ | {r['license']}{anim} | rel={'Y' if rel else 'n'}")


if __name__ == "__main__":
    main()
