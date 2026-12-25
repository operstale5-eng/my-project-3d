#!/usr/bin/env python3
"""Final targeted queries for weakest categories."""
import json
import subprocess
import time
import urllib.parse
import sys

API = "https://api.sketchfab.com/v3/search?type=models&downloadable=true&sort_by=-likeCount&count=10&q="

FINAL = [
    (10, ["flare tower", "industrial flare", "refinery flare"]),
    (13, ["container crane", "port crane", "dockside crane"]),
    (24, ["paramotor", "powered hang glider", "ultralight trike"]),
    (44, ["indoor climbing wall", "bouldering wall", "rope park"]),
    (37, ["windmill wooden", "dutch windmill"]),
    (42, ["military crate wooden", "ammo crate wooden"]),
]


def fetch(query):
    url = API + urllib.parse.quote(query)
    for attempt in range(3):
        try:
            out = subprocess.run(
                ["curl", "-s", "--max-time", "30", url],
                capture_output=True, text=True, timeout=40
            ).stdout
            if not out.strip():
                time.sleep(2)
                continue
            data = json.loads(out)
            if "results" in data:
                return data["results"]
        except (json.JSONDecodeError, subprocess.TimeoutExpired):
            time.sleep(2)
    return []


def main():
    with open("/home/z/my-project/scripts/sketchfab_raw.json", encoding="utf-8") as f:
        raw = json.load(f)

    for num, queries in FINAL:
        for q in queries:
            res = fetch(q)
            slim = [
                {
                    "uid": r.get("uid"),
                    "name": r.get("name"),
                    "viewerUrl": r.get("viewerUrl"),
                    "likeCount": r.get("likeCount", 0),
                    "vertexCount": r.get("vertexCount", 0),
                    "faceCount": r.get("faceCount", 0),
                    "animationCount": r.get("animationCount", 0),
                    "license": (r.get("license") or {}).get("label", "unknown"),
                    "glbSize": ((r.get("archives") or {}).get("glb") or {}).get("size"),
                }
                for r in res
            ]
            raw[str(num)]["queries"][q] = slim
            print(f"[{num}] {q}: {len(slim)}", file=sys.stderr)
            for r in slim[:5]:
                mb = (r["glbSize"] or 0) / 1048576
                print(f"    {r['name'][:44]:44} | L{r['likeCount']:5} | V{r['vertexCount']:8,} | {mb:6.1f}MB | {r['license'][:22]}", file=sys.stderr)
            time.sleep(0.35)

    with open("/home/z/my-project/scripts/sketchfab_raw.json", "w", encoding="utf-8") as f:
        json.dump(raw, f, ensure_ascii=False, indent=1)
    print("updated", file=sys.stderr)


if __name__ == "__main__":
    main()
