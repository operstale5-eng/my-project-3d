#!/usr/bin/env python3
"""Fetch canonical viewerUrl (with proper slug) for shortlist uids and patch sf_shortlist.json."""
import json
import time
import urllib.request

S = json.load(open("/home/z/my-project/scripts/sf_shortlist.json"))

for m in S:
    uid = m["uid"]
    try:
        req = urllib.request.Request(
            f"https://api.sketchfab.com/v3/models/{uid}",
            headers={"User-Agent": "sf-research/1.0"},
        )
        with urllib.request.urlopen(req, timeout=30) as r:
            d = json.loads(r.read().decode())
        m["viewer"] = d.get("viewerUrl") or f"https://sketchfab.com/3d-models/{uid}"
    except Exception as e:  # noqa: BLE001
        print("FAIL", uid, e)
        m["viewer"] = f"https://sketchfab.com/3d-models/{uid}"
    time.sleep(0.25)

with open("/home/z/my-project/scripts/sf_shortlist.json", "w") as f:
    json.dump(S, f, ensure_ascii=False, indent=1)
bad = [m["name"] for m in S if "/none-" in m["viewer"]]
print(f"Updated {len(S)}; links with 'none' slug remaining: {len(bad)}")
