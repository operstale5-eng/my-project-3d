#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build final curated list: pick best candidates from raw API data by (name, uid)."""
import json, re, unicodedata

raw = json.load(open("/home/z/my-project/scripts/sf2_raw.json", encoding="utf-8"))
extra = json.load(open("/home/z/my-project/scripts/sf2_extra.json", encoding="utf-8"))
old = json.load(open("/home/z/my-project/scripts/sketchfab_raw.json", encoding="utf-8"))

# unified pool: uid -> record (+ which query)
POOL = {}
def add(rec, src):
    uid = rec["uid"]
    if uid not in POOL:
        r = dict(rec); r["src"] = src
        POOL[uid] = r

for cid, cat in raw.items():
    for q, res in cat["queries"].items():
        for r in res: add(r, f"{cid}:{q}")
for cid, qs in extra.items():
    for q, res in qs.items():
        for r in res: add(r, f"{cid}:{q}")
for num, cat in old.items():
    for q, res in cat["queries"].items():
        for r in res: add(r, f"old{num}:{q}")

def slugify(name):
    s = unicodedata.normalize("NFKD", name or "none").encode("ascii", "ignore").decode()
    s = re.sub(r"[^a-zA-Z0-9]+", "-", s).strip("-").lower()
    return s or "none"

def find(name_sub, min_likes=0):
    """find best match by name substring; returns list of (uid, rec)"""
    out = []
    for uid, r in POOL.items():
        if name_sub.lower() in r["name"].lower() and r["likeCount"] >= min_likes:
            out.append((uid, r))
    return out

def line(uid, note=""):
    r = POOL[uid]
    mb = (r["glbSize"] or 0) / 1048576
    anim = f", анимаций {r['animationCount']}" if r["animationCount"] else ""
    lic = r["license"]
    lic = "CC0" if "Public Domain" in lic or lic == "CC0" else ("CC-BY-SA" if "ShareAlike" in lic else ("CC-BY" if lic == "CC Attribution" else lic))
    url = f"sketchfab.com/3d-models/{slugify(r['name'])}-{uid}"
    extra_note = f" — {note}" if note else ""
    return f"{url} | {r['name']} | лайков {r['likeCount']} | вершин {r['vertexCount']} | ~{mb:.1f} МБ | {lic}{anim}{extra_note}"

# ============ SELECTION (by name substring -> verify uid manually) ============
# helper to print uid candidates for a name
def show(name_sub):
    for uid, r in sorted(find(name_sub), key=lambda x: -x[1]["likeCount"])[:6]:
        print(f"  {uid} | {r['likeCount']}lk {r['vertexCount']}v {round((r['glbSize'] or 0)/1048576,1)}MB {r['license'][:18]} | {r['name'][:55]}")

if __name__ == "__main__":
    import sys
    for arg in sys.argv[1:]:
        print(f"== {arg}")
        show(arg)
