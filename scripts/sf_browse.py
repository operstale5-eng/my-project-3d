#!/usr/bin/env python3
"""Browse good models filtered by theme keywords, for manual shortlisting."""
import json
import re
import sys

ROWS = [json.loads(l) for l in open("/home/z/my-project/scripts/sf_good.jsonl")]


def fmt(r):
    return (
        f"{r['likes']:>5}L | {(r['faces'] or 0)/1000:>7.0f}f | {r['gltf_size_h']:>8} | "
        f"{r['license']:<7} | {r['name'][:60]:<60} | {r['author'][:20]:<20} | {r['uid'][:8]} "
        f"| tex={r['textures']}"
    )


def browse(label, include, exclude=(), max_n=30, min_likes=0):
    inc = [i.lower() for i in include]
    exc = [e.lower() for e in exclude]
    out = []
    seen = set()
    for r in sorted(ROWS, key=lambda x: -(x["likes"] or 0)):
        if r["uid"] in seen:
            continue
        blob = (r["name"] or "").lower() + " " + " ".join(r["queries"])
        if any(i in blob for i in inc) and not any(e in blob for e in exc):
            if (r["likes"] or 0) >= min_likes:
                out.append(r)
                seen.add(r["uid"])
    print(f"\n===== {label} ({len(out)}) =====")
    for r in out[:max_n]:
        print(fmt(r))


if __name__ == "__main__":
    which = sys.argv[1] if len(sys.argv) > 1 else "all"

    if which in ("all", "bus"):
        browse("BUS STOP SOVIET", ["soviet bus stop", "bus stop ussr", "stop bus ussr"], ["water tower"], 15)
        browse("BUS STOP generic", ["bus stop"], ["soviet", "ussr", "water tower"], 15)

    if which in ("all", "kiosk"):
        browse("KIOSK", ["kiosk"], [], 20)
        browse("PHONE BOOTH", ["phone booth", "telephone booth", "telephone"], [], 15)

    if which in ("all", "playground"):
        browse("PLAYGROUND", ["playground", "swing", "carousel", "slide"], [], 20)

    if which in ("all", "mailbox"):
        browse("MAILBOX", ["mailbox", "postbox", "mail box", "post box"], [], 15)

    if which in ("all", "pipes"):
        browse("PIPES industrial", ["pipe"], ["sci-fi", "scifi"], 25)

    if which in ("all", "vent"):
        browse("ROOF VENT", ["vent", "ventilator", "hvac", "fan"], [], 20)

    if which in ("all", "crane"):
        browse("CRANE", ["crane"], [], 20)

    if which in ("all", "chimney"):
        browse("CHIMNEY", ["chimney", "smokestack", "smoke stack"], [], 20)
        browse("STACK/pipe tower", ["stack"], [], 10)

    if which in ("all", "conveyor"):
        browse("CONVEYOR", ["conveyor"], [], 20)

    if which in ("all", "stump"):
        browse("STUMP", ["stump"], [], 20)

    if which in ("all", "log"):
        browse("FALLEN TREE / LOG", ["fallen", "log", "driftwood"], ["cartoon"], 20)

    if which in ("all", "rock"):
        browse("ROCKS", ["boulder", "rock", "stone"], [], 25)

    if which in ("all", "bush"):
        browse("BUSH", ["bush", "shrub", "blackberry"], [], 20)
        browse("BURDOCK/WEEDS", ["burdock", "weed"], [], 15)

    if which in ("all", "mushroom"):
        browse("MUSHROOM", ["mushroom", "amanita", "fungi"], [], 20)

    if which in ("all", "reeds"):
        browse("REEDS", ["reed", "cattail", "grass"], [], 20)

    if which in ("all", "boat"):
        browse("BOAT", ["boat"], ["viking", "ship in clouds"], 25)

    if which in ("all", "net"):
        browse("NET", ["net"], ["network", "fishing net machine"], 15)

    if which in ("all", "buoy"):
        browse("BUOY", ["buoy"], [], 15)
        browse("ANCHOR", ["anchor"], [], 15)
        browse("LIFE RING", ["life ring", "lifering", "lifebuoy", "life buoy"], [], 15)

    if which in ("all", "hedgehog"):
        browse("TANK TRAP/HEDGEHOG", ["hedgehog", "tank trap", "czech"], [], 15)

    if which in ("all", "wire"):
        browse("BARBED WIRE", ["barbed", "razor", "wire"], ["chain link", "fence pack"], 20)
        browse("CHAIN LINK", ["chain link", "fence"], [], 15)

    if which in ("all", "tent"):
        browse("ARMY TENT", ["tent"], [], 20)

    if which in ("all", "radio"):
        browse("FIELD RADIO", ["radio"], ["station", "sci-fi"], 20)
        browse("RADIO STATION", ["radio station"], [], 10)

    if which in ("all", "fort"):
        browse("FORTIFICATION/BUNKER", ["bunker", "fortification", "sandbag", "trench", "gun nest", "pillbox"], [], 20)

    if which in ("all", "signs"):
        browse("ROAD SIGNS SOVIET", ["road sign", "roadsign", "traffic sign", "sign ussr", "sign soviet"], [], 20)

    if which in ("all", "guardrail"):
        browse("GUARDRAIL", ["guardrail", "guard rail", "barrier"], ["noise", "safety"], 20)

    if which in ("all", "checkpoint"):
        browse("CHECKPOINT/POLICE POST", ["checkpoint", "police post", "traffic police", "gai"], [], 15)

    if which in ("all", "tram"):
        browse("TRAM RAILS", ["tram"], [], 20)

    if which in ("all", "shawarma"):
        browse("SHAWARMA/GRILL", ["shawarma", "grill", "bbq", "barbecue", "kebab"], [], 20)

    if which in ("all", "clock"):
        browse("CLOCK", ["clock"], [], 15)

    if which in ("all", "lamp"):
        browse("STREET LAMP", ["lamp", "light post", "lamppost", "street light"], [], 15)
