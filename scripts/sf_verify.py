#!/usr/bin/env python3
"""Build the final shortlist with full uids, verify via /v3/models/<uid>."""
import json
import os
import time
import urllib.request

ROWS = {r["uid"]: r for r in (json.loads(l) for l in open("/home/z/my-project/scripts/sf_good.jsonl"))}

# final shortlist: (uid_prefix, category, subtheme, note)
SHORTLIST = [
    # --- 1. Soviet rural / abandoned ---
    ("fe4d1324", "1", "bus stop"),
    ("977fe8fc", "1", "bus stop"),
    ("cc312571", "1", "bus stop"),
    ("1cc322c7", "1", "bus stop"),
    ("a04e69a8", "1", "kiosk"),
    ("882bfc1b", "1", "kiosk"),
    ("9f2dd0fb", "1", "kiosk"),
    ("5dbd7fd0", "1", "payphone"),
    ("ad06f3ec", "1", "payphone"),
    ("33d684b4", "1", "payphone"),
    ("ed352ad8", "1", "playground"),
    ("57f6c19b", "1", "playground"),
    ("2769bba3", "1", "playground"),
    ("8712f53d", "1", "playground"),
    ("ccbdc143", "1", "mailbox"),
    ("549e5784", "1", "mailbox"),
    ("47c0012d", "1", "mailbox"),
    # --- 2. Industrial ---
    ("79f64d09", "2", "pipes"),
    ("a10a6011", "2", "pipes"),
    ("647a6eb8", "2", "pipes"),
    ("94889355", "2", "pipes"),
    ("1bee99ed", "2", "pipes"),
    ("ffaf6bfb", "2", "smokestacks"),
    ("04ec66aa", "2", "chimney"),
    ("72c3a44c", "2", "chimney"),
    ("6dfa32e7", "2", "roof vents"),
    ("b287991d", "2", "roof vents"),
    ("dc2468a4", "2", "roof vents"),
    ("cfe42bf1", "2", "roof vents"),
    ("49851dc7", "2", "crane"),
    ("5d20917b", "2", "crane"),
    ("21954619", "2", "crane"),
    ("76119b46", "2", "crane"),
    ("0819b51c", "2", "conveyor"),
    ("981b9b8f", "2", "conveyor"),
    ("8758fecf", "2", "conveyor"),
    ("7281c5a8", "2", "conveyor"),
    # --- 3. Nature ---
    ("7a0f2d41", "3", "stump"),
    ("b968b5dc", "3", "stump"),
    ("d2e2aa80", "3", "stump"),
    ("e5317637", "3", "stump"),
    ("c65a00ca", "3", "log"),
    ("975cf39d", "3", "fallen tree"),
    ("ae1ef76a", "3", "log/stump"),
    ("d1f2ce6f", "3", "boulders"),
    ("26d9808f", "3", "boulder"),
    ("bd4ed8d9", "3", "rock set"),
    ("6823a52d", "3", "rocks"),
    ("8e8fd14f", "3", "bush"),
    ("4b47abf0", "3", "bushes"),
    ("f2d9ffd3", "3", "bushes"),
    ("aa0a1be1", "3", "burdocks"),
    ("7e2b98aa", "3", "weeds"),
    ("c98b4c1a", "3", "undergrowth"),
    ("c865fb84", "3", "mushrooms"),
    ("d6c3876f", "3", "fly agaric"),
    ("8b804eac", "3", "amanita"),
    ("9e49c850", "3", "mushrooms scan"),
    ("00cf5598", "3", "cattail"),
    ("c5063005", "3", "cattail"),
    ("ae35b4f7", "3", "ground cover"),
    # --- 4. Boats / sea ---
    ("3e9093b6", "4", "rowboat"),
    ("385b039e", "4", "fisher boat"),
    ("f4b38ccf", "4", "fishing boat"),
    ("53af885e", "4", "docked boat"),
    ("c62fa438", "4", "old wooden boat"),
    ("8742c7af", "4", "fishing supplies"),
    ("0f7adae5", "4", "fishing set"),
    ("cbb4bfc4", "4", "fishing net"),
    ("b5579a86", "4", "square net"),
    ("62f7c151", "4", "buoy"),
    ("e5ab93af", "4", "fishnet buoy"),
    ("cdd19881", "4", "buoy"),
    ("a8c806b7", "4", "life preserver"),
    ("3f2c6412", "4", "lifebuoy"),
    ("126e306a", "4", "lifebuoy"),
    ("3f95a981", "4", "anchor"),
    ("709824b6", "4", "anchor"),
    ("be988f2c", "4", "anchor+chain"),
    ("f9269e4e", "4", "anchor CC0"),
    # --- 5. Military ---
    ("ab5417c6", "5", "hedgehog+wire"),
    ("483a5b96", "5", "tank trap"),
    ("cfa712e8", "5", "czech hedgehog"),
    ("ba7c5280", "5", "concrete hedgehog"),
    ("4235fb23", "5", "hedgehog scan"),
    ("59cc9460", "5", "wire spool"),
    ("f3bf62b0", "5", "barbed fence"),
    ("c225c5e9", "5", "barbed wire"),
    ("b68739f2", "5", "barbed wire"),
    ("e06d68ea", "5", "military tent"),
    ("016f79c8", "5", "military tent"),
    ("bd3d3d8a", "5", "large tent"),
    ("cda6635a", "5", "A7B radio"),
    ("c932a023", "5", "RBM radio"),
    ("ea54e556", "5", "RBM-1 radio"),
    ("01ab414d", "5", "R-354 radio"),
    ("4c944f9a", "5", "R-159 radio"),
    ("010dc4f0", "5", "outpost kit CC0"),
    ("2abd39ba", "5", "trench pack"),
    # --- 6. Roads / urban ---
    ("5d6e2672", "6", "road signs"),
    ("20215814", "6", "road sign decals"),
    ("bc83452e", "6", "soviet road signs"),
    ("3212fcb9", "6", "soviet environment"),
    ("693dee3d", "6", "guardrail"),
    ("438c36d4", "6", "steel barrier"),
    ("18929324", "6", "concrete barrier"),
    ("209e7dc0", "6", "barricade set"),
    ("123c732b", "6", "checkpoint gate"),
    ("c92380c9", "6", "roadblock scan"),
    ("ed507e88", "6", "roadblock"),
    ("61ca4fae", "6", "tram rails"),
    ("5c6fd4b6", "6", "tram rails"),
    ("69295a3d", "6", "kebab cart"),
    ("bc42cbf5", "6", "doner grill"),
    ("1286e956", "6", "doner grill"),
    ("2f52ea53", "6", "city props incl clock"),
    ("209fb45b", "6", "soviet streetlights"),
    ("eff51e05", "6", "soviet streetlights 2"),
    ("6d3f3786", "6", "CSSR streetlamp"),
]


def full_uid(prefix):
    for uid in ROWS:
        if uid.startswith(prefix):
            return uid
    raise KeyError(prefix)


def main():
    out = []
    for prefix, cat, theme in SHORTLIST:
        uid = full_uid(prefix)
        r = ROWS[uid]
        url = f"https://api.sketchfab.com/v3/models/{uid}"
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "sf-research/1.0"})
            with urllib.request.urlopen(req, timeout=30) as resp:
                d = json.loads(resp.read().decode())
            lic = d["license"]["label"]
            dl = d.get("isDownloadable")
            arcs = d.get("archives") or {}
            gltf = (arcs.get("gltf") or {}).get("size")
            glb = (arcs.get("glb") or {}).get("size")
            tex = (arcs.get("gltf") or {}).get("textureCount")
            verified = True
        except Exception as e:  # noqa: BLE001
            print(f"  verify FAILED {prefix}: {e}")
            lic = r["license_label"]
            dl = None
            gltf = None
            glb = None
            tex = r["textures"]
            verified = False
            time.sleep(1)
        out.append(
            {
                "uid": uid,
                "cat": cat,
                "theme": theme,
                "name": r["name"],
                "author": r["author"],
                "license": lic,
                "downloadable": dl,
                "faces": r["faces"],
                "likes": r["likes"],
                "gltf_size": gltf or r.get("gltf_size"),
                "glb_size": glb,
                "textures": tex,
                "verified": verified,
            }
        )
        time.sleep(0.25)
    with open("/home/z/my-project/scripts/sf_shortlist.json", "w") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print(f"\nShortlist: {len(out)} models, verified failures: {sum(1 for o in out if not o['verified'])}")
    # license mismatches vs allowed
    bad = [o for o in out if o["license"] not in ("CC Attribution", "CC Attribution-ShareAlike", "CC0 Public Domain")]
    print("Non-allowed licenses:", [(o['name'], o['license']) for o in bad])


if __name__ == "__main__":
    main()
