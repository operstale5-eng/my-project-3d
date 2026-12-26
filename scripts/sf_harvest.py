#!/usr/bin/env python3
"""Harvest Sketchfab Data API v3 search results for 'Стальной Реверс' update.
Saves raw JSON per query into /home/z/my-project/scripts/sf_cache/
"""
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

CACHE_DIR = "/home/z/my-project/scripts/sf_cache"
os.makedirs(CACHE_DIR, exist_ok=True)

API = "https://api.sketchfab.com/v3/search"

# query plan per category (many synonyms to cover each sub-theme)
QUERIES = {
    "1_soviet_rural": [
        "soviet bus stop",
        "bus stop ussr",
        "soviet kiosk",
        "street kiosk",
        "soviet phone booth",
        "telephone booth soviet",
        "soviet playground",
        "soviet carousel",
        "soviet playground swings",
        "russian mailbox",
        "soviet postbox",
        "water tower",
        "abandoned water tower",
    ],
    "2_industrial": [
        "industrial pipes",
        "factory pipes",
        "chimney industrial",
        "smokestack factory striped",
        "roof ventilator",
        "roof vents hvac",
        "industrial crane",
        "gantry crane",
        "conveyor industrial",
        "factory conveyor belt",
        "abandoned factory machine",
        "industrial tank pipes",
        "power pole concrete",
    ],
    "3_nature": [
        "tree stump",
        "fallen tree log",
        "driftwood log",
        "boulder rock",
        "rocks stones moss",
        "bush blackberry",
        "bushes shrub",
        "amanita mushroom",
        "mushrooms forest",
        "reeds cattails",
        "burdock plants",
        "weeds plants",
        "dead tree",
    ],
    "4_boats_sea": [
        "rowboat wooden",
        "fishing boat",
        "moored boats",
        "fishing net",
        "buoy sea",
        "anchor",
        "life ring",
        "old boat abandoned",
    ],
    "5_military": [
        "tank traps",
        "czech hedgehog",
        "barbed wire",
        "razor wire coil",
        "army tent",
        "military tent",
        "field radio",
        "military radio station",
        "sandbag bunker",
        "field fortification",
        "trench warfare prop",
        "machine gun nest",
    ],
    "6_roads_urban": [
        "soviet road signs",
        "ussr road sign",
        "russian traffic signs",
        "road guardrail",
        "highway barrier",
        "police checkpoint",
        "tram rails",
        "tram tracks",
        "shawarma stand",
        "grill barbecue stand",
        "street food kiosk grill",
        "bus stop clock",
        "soviet street lamp",
        "lamp post street",
        "police post booth",
        "roadblock",
        "border checkpoint",
        "doner kebab",
        "street food cart",
        "hot dog stand",
    ],
    "7_extra": [
        "cattail",
        "bulrush",
        "water reeds plants",
        "lake shore plants",
        "payphone",
        "phone booth",
        "ship anchor",
        "boat anchor old",
        "lifebuoy",
        "life preserver",
        "roof vent",
        "air conditioner rooftop unit",
        "exhaust fan industrial",
        "bramble bush",
        "berry bush",
        "barbed wire coil",
        "wire spool",
        "striped chimney",
        "brick chimney factory",
        "playground swing set",
        "playground slide metal",
        "soviet water tower",
        "concrete power pole",
    ],
}


def fetch(url, retries=4):
    last = None
    for i in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "sf-research/1.0"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(1.5 * (i + 1))
    raise last


def cache_path(q):
    key = re.sub(r"[^a-z0-9]+", "_", q.lower()).strip("_")
    return os.path.join(CACHE_DIR, f"q_{key}.json")


def search(q):
    path = cache_path(q)
    if os.path.exists(path) and os.path.getsize(path) > 100:
        return json.load(open(path))
    params = urllib.parse.urlencode(
        {"type": "models", "q": q, "downloadable": "true", "sort_by": "-likeCount", "count": 24}
    )
    data = fetch(f"{API}?{params}")
    json.dump(data, open(path, "w"), ensure_ascii=False)
    time.sleep(0.4)
    return data


def main():
    only = sys.argv[1:] if len(sys.argv) > 1 else None
    total = 0
    for cat, qs in QUERIES.items():
        if only and cat not in only and not any(q in only for q in qs):
            continue
        for q in qs:
            try:
                data = search(q)
                n = len(data.get("results", []))
                total += n
                print(f"[{cat}] {q!r}: {n} results")
            except Exception as e:  # noqa: BLE001
                print(f"[{cat}] {q!r}: FAILED {e}")
    print(f"\nTotal cached models (with dups): {total}")


if __name__ == "__main__":
    main()
