#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Supplementary queries for weak categories."""
import json, subprocess, time, urllib.parse, sys

API = "https://api.sketchfab.com/v3/search?type=models&downloadable=true&sort_by=-likeCount&count=24&q="

EXTRA = {
 "B21_остановка": ["soviet bus stop", "bus stop pavilion", "bus shelter"],
 "C39_фонарик": ["flashlight", "torch flashlight"],
 "D55_валежник": ["dead branch", "fallen branches", "driftwood"],
 "D58_трава": ["dry grass", "dead bush", "winter bush"],
 "B15_магазин": ["soviet shop", "shop kiosk building"],
 "A5_лиса": ["red fox"],
 "C48_гирлянда": ["string lights", "fairy lights"],
 "C51_сосульки": ["icicle"],
 "B20_фонарь": ["lamp post", "street lighting pole"],
 "C30_бинт": ["bandage roll", "gauze bandage"],
 "A2_ворона": ["crow bird"],
 "B14_изба": ["russian wooden house", "log house"],
 "C27_ящик": ["wooden crate"],
 "A7_рыба": ["pike"],
 "E59_облака": ["cloud low poly"],
}

def fetch(query):
    url = API + urllib.parse.quote(query)
    for attempt in range(3):
        try:
            out = subprocess.run(["curl", "-s", "--max-time", "30", url],
                                 capture_output=True, text=True, timeout=40).stdout
            if not out.strip():
                time.sleep(2); continue
            data = json.loads(out)
            if "results" in data:
                return data["results"]
        except (json.JSONDecodeError, subprocess.TimeoutExpired):
            time.sleep(2)
    return []

def main():
    raw = {}
    for cid, queries in EXTRA.items():
        raw[cid] = {}
        for q in queries:
            res = fetch(q)
            raw[cid][q] = [
                {"uid": r.get("uid"), "name": r.get("name"), "viewerUrl": r.get("viewerUrl"),
                 "likeCount": r.get("likeCount", 0), "vertexCount": r.get("vertexCount", 0),
                 "faceCount": r.get("faceCount", 0), "animationCount": r.get("animationCount", 0),
                 "license": (r.get("license") or {}).get("label", "unknown"),
                 "glbSize": ((r.get("archives") or {}).get("glb") or {}).get("size")}
                for r in res
            ]
            time.sleep(0.3)
        print(f"[{cid}] " + ", ".join(f"{q}={len(v)}" for q, v in raw[cid].items()), flush=True)
    with open("/home/z/my-project/scripts/sf2_extra.json", "w", encoding="utf-8") as f:
        json.dump(raw, f, ensure_ascii=False, indent=1)
    print("SAVED sf2_extra.json")

if __name__ == "__main__":
    main()
