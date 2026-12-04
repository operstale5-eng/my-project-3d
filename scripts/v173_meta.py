#!/usr/bin/env python3
"""v173: скачать метаданные Objaverse (шарды), найти uid юзера
(Node_Art tree-animate / tree-wind-system) и собрать пул
анимированных CC-деревьев/травы/кустов со Sketchfab."""
import gzip, json, subprocess, sys, time, os, re

UA = "Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36"
OUT = "/tmp/oa2"
os.makedirs(OUT, exist_ok=True)

TARGETS = {
    "f0f9eb5e6c104bbb8e1f41c97019e6f2": "tree_animate",
    "87a2022bd8ad4c85b4d11825143e4e77": "tree_wind_system",
}

def curl(url, path, tries=3):
    for a in range(tries):
        r = subprocess.run(["curl", "-s", "-L", "--max-time", "60", "-A", UA,
                            url, "-o", path], capture_output=True)
        if os.path.exists(path) and os.path.getsize(path) > 1000:
            return True
        time.sleep(2)
    return False

# --- 1) скачать все 160 шард метаданных ---
shards = []
listing = subprocess.run(["curl", "-s", "-m", "40", "-A", UA,
    "https://huggingface.co/api/datasets/allenai/objaverse/tree/main/metadata"],
    capture_output=True, text=True).stdout
for x in json.loads(listing):
    if x["path"].endswith(".json.gz"):
        shards.append((x["path"], x["size"]))
print(f"шардов: {len(shards)}, всего {sum(s for _, s in shards)/1e6:.0f} МБ", flush=True)

found = {}          # uid -> метаданные
nodeart = []        # все модели Node_λrt в датасете
animated_pool = []  # анимированные деревья/трава/кусты CC
NAT = re.compile(r"tree|bush|grass|fern|shrub|plant|oak|pine|birch|spruce|palm|reed|flower", re.I)

for i, (path, size) in enumerate(shards):
    local = f"{OUT}/{os.path.basename(path)}"
    if not os.path.exists(local) or os.path.getsize(local) < 1000:
        url = f"https://huggingface.co/datasets/allenai/objaverse/resolve/main/{path}"
        if not curl(url, local):
            print(f"  fail {path}", flush=True)
            continue
    try:
        with gzip.open(local, "rt") as f:
            data = json.load(f)
    except Exception as e:
        print(f"  parse fail {path}: {e}", flush=True)
        continue
    for uid, rec in data.items():
        url = rec.get("sketchfabUrl", "") or ""
        if uid in TARGETS:
            found[uid] = {**rec, "role": TARGETS[uid]}
        name = rec.get("name", "") or ""
        author = rec.get("author", "") or (rec.get("user", {}) or {}).get("displayName", "")
        # Node_λrt — автор юзерских скринов
        if "node" in str(author).lower() and "art" in str(author).lower().replace("λ", "a"):
            nodeart.append({"uid": uid, "name": name, "author": author, "size": rec.get("fileSize")})
    if i % 20 == 0:
        print(f"  {i+1}/{len(shards)} processed, found={len(found)}, nodeart={len(nodeart)}", flush=True)

json.dump(found, open(f"{OUT}/targets_found.json", "w"), indent=1)
json.dump(nodeart, open(f"{OUT}/nodeart_all.json", "w"), indent=1)
print("\n=== ЦЕЛЕВЫЕ (скрины юзера):")
for uid, rec in found.items():
    print(f"  {uid[:8]} {rec.get('name')} | автор: {rec.get('author')} | путь-шард найден: {uid in found}")
print(f"\n=== Node_λrt всего моделей в датасете: {len(nodeart)}")
for x in nodeart[:20]:
    print(f"  {x['uid'][:8]} {x['name']} ({x['size']})")
