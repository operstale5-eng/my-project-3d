#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Filter sf2_raw.json: vertexCount 3K-2M, license CC0/CC-BY, print candidates per category for curation."""
import json, re, unicodedata

raw = json.load(open("/home/z/my-project/scripts/sf2_raw.json", encoding="utf-8"))

def slugify(name):
    s = unicodedata.normalize("NFKD", name or "none")
    s = s.encode("ascii", "ignore").decode()
    s = re.sub(r"[^a-zA-Z0-9]+", "-", s).strip("-").lower()
    return s or "none"

def mb(size):
    if not size: return "?"
    return f"{size/1048576:.1f}"

GOOD_LIC = {"CC0", "CC Attribution"}
SA_LIC = {"CC Attribution-ShareAlike"}

def relevant(name, tokens):
    n = (name or "").lower()
    if not tokens: return True
    for t in tokens:
        # word-boundary match so 'crow' != 'crown'
        if re.search(r"(?<![a-z0-9])" + re.escape(t) + r"(?![a-z0-9])", n):
            return True
    return False

STOPWORDS = ("small", "scan", "realistic", "bird", "brass")

def toks_of(cat):
    toks = set()
    for q in cat["queries"]:
        for w in q.lower().split():
            if w not in STOPWORDS:
                toks.add(w)
    return toks

out = {}
for cid, cat in raw.items():
    seen = {}
    for q, results in cat["queries"].items():
        for r in results:
            uid = r["uid"]
            if uid in seen:
                seen[uid]["qs"].add(q)
                continue
            r2 = dict(r); r2["qs"] = {q}
            seen[uid] = r2
    cands = []
    for r in seen.values():
        v, lic = r["vertexCount"], r["license"]
        if not (3000 <= v <= 2_000_000): continue
        if lic not in GOOD_LIC and lic not in SA_LIC: continue
        rel = relevant(r["name"], toks_of(cat))
        cands.append({
            "name": r["name"], "uid": r["uid"], "likes": r["likeCount"],
            "v": v, "f": r["faceCount"], "mb": mb(r["glbSize"]),
            "lic": lic, "anim": r["animationCount"],
            "url": f"sketchfab.com/3d-models/{slugify(r['name'])}-{r['uid']}",
            "rel": rel, "viewerUrl": r["viewerUrl"], "qs": ",".join(sorted(r["qs"])),
        })
    # sort: relevant first, then likes
    cands.sort(key=lambda c: (not c["rel"], -c["likes"]))
    out[cid] = {"name": cat["name"], "cands": cands}
    reln = sum(1 for c in cands if c["rel"])
    san = sum(1 for c in cands if c["lic"] in SA_LIC)
    print(f"== [{cid}] {cat['name']}: {len(cands)} pass-filter ({reln} relevant, {san} SA)")

# dump for curation
with open("/home/z/my-project/scripts/sf2_cands.json", "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=1)
print("saved sf2_cands.json")

# print top-10 per category (compact) for manual curation
for cid, cat in out.items():
    print(f"\n### [{cid}] {cat['name']}")
    for c in cat["cands"][:10]:
        mark = "*" if c["rel"] else " "
        sa = " SA!" if c["lic"] in SA_LIC else ""
        anim = f" anim{c['anim']}" if c["anim"] else ""
        print(f"{mark} {c['likes']:>5}lk {c['v']:>8}v {c['mb']:>7}MB {c['lic'][:22]:<22}{anim} | {c['name'][:60]} | q={c['qs'][:40]}")
