#!/usr/bin/env python3
"""Analyze cached Sketchfab results: dedupe, filter, group by sub-theme."""
import glob
import json
import os
import re
import unicodedata

CACHE_DIR = "/home/z/my-project/scripts/sf_cache"

ALLOWED_LICENSES = {
    "CC Attribution": "CC-BY",
    "CC Attribution-ShareAlike": "CC-BY-SA",
    "CC Attribution-NonCommercial": None,  # excluded
    "CC Attribution-NonCommercial-ShareAlike": None,
    "CC0": "CC0",
    "Public Domain": "CC0",
    "NoCopyright": "CC0",
}

EMOJI_RE = re.compile(
    "[\U0001F000-\U0001FAFF\U00002600-\U000027BF\U0001F1E6-\U0001F1FF\u2b50\u2b55\ufe0f]"
)


def load_all():
    models = {}
    for path in glob.glob(os.path.join(CACHE_DIR, "q_*.json")):
        qname = os.path.basename(path)[2:-5].replace("_", " ")
        data = json.load(open(path))
        for m in data.get("results", []):
            uid = m["uid"]
            if uid not in models:
                m["_queries"] = set()
                models[uid] = m
            models[uid]["_queries"].add(qname)
    return models


def human_size(n):
    if not n:
        return "?"
    mb = n / 1e6
    if mb >= 1024:
        return f"{mb/1024:.1f}GB"
    return f"{mb:.1f}MB"


def fmt_faces(n):
    if not n:
        return "?"
    return f"{n/1000:.0f}K"


def main():
    models = load_all()
    print(f"Unique models: {len(models)}")

    # what licenses exist
    lic_count = {}
    for m in models.values():
        lbl = (m.get("license") or {}).get("label") or "NONE"
        lic_count[lbl] = lic_count.get(lbl, 0) + 1
    print("License distribution:", json.dumps(lic_count, indent=1))

    def ok(m):
        lic_lbl = (m.get("license") or {}).get("label")
        if lic_lbl not in ALLOWED_LICENSES or ALLOWED_LICENSES[lic_lbl] is None:
            return False
        name = m.get("name") or ""
        if EMOJI_RE.search(name):
            return False
        if not m.get("isDownloadable", True):
            return False
        return True

    good = [m for m in models.values() if ok(m)]
    print(f"After license+emoji filter: {len(good)}")

    # dump all good ones to a jsonl for inspection
    out = []
    for m in sorted(good, key=lambda x: -(x.get("likeCount") or 0)):
        lic_lbl = (m.get("license") or {}).get("label")
        arcs = m.get("archives") or {}
        gltf_size = (arcs.get("gltf") or {}).get("size") or (arcs.get("glb") or {}).get("size")
        tex = (arcs.get("gltf") or {}).get("textureCount")
        out.append(
            {
                "uid": m["uid"],
                "name": m.get("name"),
                "author": m["user"]["displayName"] if isinstance(m.get("user"), dict) else m.get("user"),
                "license": ALLOWED_LICENSES[lic_lbl],
                "license_label": lic_lbl,
                "faces": m.get("faceCount"),
                "verts": m.get("vertexCount"),
                "likes": m.get("likeCount"),
                "gltf_size": gltf_size,
                "gltf_size_h": human_size(gltf_size),
                "textures": tex,
                "queries": sorted(m["_queries"]),
                "staffpick": bool(m.get("staffpickedAt")),
                "viewer": m.get("viewerUrl"),
            }
        )
    with open("/home/z/my-project/scripts/sf_good.jsonl", "w") as f:
        for r in out:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    print("Wrote sf_good.jsonl")

    # quick look: top by likes overall
    for r in out[:40]:
        print(
            f"{r['likes']:>5}L | {fmt_faces(r['faces']):>6}f | {r['gltf_size_h']:>8} | "
            f"{r['license']:<7} | {r['name'][:58]:<58} | {r['author']} | q={r['queries'][:2]}"
        )


if __name__ == "__main__":
    main()
