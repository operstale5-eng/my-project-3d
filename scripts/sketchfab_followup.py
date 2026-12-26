#!/usr/bin/env python3
"""Follow-up queries for weak categories."""
import json
import subprocess
import time
import urllib.parse
import sys

API = "https://api.sketchfab.com/v3/search?type=models&downloadable=true&sort_by=-likeCount&count=10&q="

FOLLOWUP = [
    (10, ["flare stack", "gas flare", "oil refinery flare"]),
    (18, ["weather radar station", "meteorological station"]),
    (20, ["an-2", "antonov biplane", "an-2 colt"]),
    (21, ["handcar", "mine cart", "ore cart", "rail cart"]),
    (23, ["water crane railway", "water column railway"]),
    (24, ["hang glider", "trike aircraft", "microlight"]),
    (25, ["ski lift gondola", "cable car", "aerial tramway"]),
    (27, ["beach umbrella", "sun lounger"]),
    (30, ["topiary", "hedge sculpture", "garden bush"]),
    (33, ["kiosk newsstand", "street kiosk"]),
    (38, ["pier pilings", "wooden dock", "dock posts"]),
    (42, ["ammo box", "military box", "wooden crate"]),
    (44, ["zip line", "rope course", "climbing wall"]),
    (49, ["ural motorcycle", "soviet motorcycle", "motorbike"]),
    (22, ["ku railways locomotive", "tu2 locomotive"]),
    (26, ["toboggan", "snow sled"]),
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

    for num, queries in FOLLOWUP:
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
            print(f"[{num}] {q}: {len(slim)} results", file=sys.stderr)
            time.sleep(0.35)

    with open("/home/z/my-project/scripts/sketchfab_raw.json", "w", encoding="utf-8") as f:
        json.dump(raw, f, ensure_ascii=False, indent=1)
    print("updated", file=sys.stderr)


if __name__ == "__main__":
    main()
