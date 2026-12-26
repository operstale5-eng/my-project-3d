#!/usr/bin/env python3
# v222 «БИТЫЕ МАШИНЫ» (быстрый путь): поиск развалин на Sketchfab API
# → uid → путь в Objaverse-HF из object-paths.json (без 256 HEAD).
# Отбор: фото-сканы как парк игрока по графике, но ДРУГИЕ машины —
# НЕ клоны jeep/pickup. Типажи: седан/хэтч/фургон/старьё, ржавые,
# смятые, сгоревшие — «битые непригодные для использования».
import json, subprocess, os, sys, time

OUT_DIR = '/home/z/my-project/public/models/wrecks'
TMP = '/tmp/v222_wrecks'
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TMP, exist_ok=True)
UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36'

# ---------- ШАГ 1: поиск на Sketchfab ----------
QUERIES = [
    'destroyed car',
    'wrecked car',
    'abandoned car',
    'rusty car',
    'burnt car',
    'junkyard car',
    'car crash',
]

def api_search(q, count=24):
    url = f'https://api.sketchfab.com/v3/search?type=models&q={q.replace(" ", "+")}&count={count}&downloadable=true'
    r = subprocess.run(['curl', '-s', '-m', '30', '-A', UA, url], capture_output=True, text=True)
    try:
        return json.loads(r.stdout)
    except Exception:
        return {}

seen = {}
for q in QUERIES:
    d = api_search(q)
    items = d.get('results') or []
    print(f'[{q}] результатов: {len(items)}', flush=True)
    for it in items:
        uid = it.get('uid')
        if not uid or uid in seen: continue
        seen[uid] = {
            'uid': uid,
            'name': (it.get('name') or '').strip(),
            'viewerUrl': it.get('viewerUrl'),
            'likeCount': it.get('likeCount') or 0,
            'viewCount': it.get('viewCount') or 0,
            'vertexCount': it.get('vertexCount') or 0,
            'faceCount': it.get('faceCount') or 0,
            'license': ((it.get('license') or {}).get('label') if isinstance(it.get('license'), dict) else it.get('license')) or '',
            'q': q,
        }
    time.sleep(0.6)

print(f'итого уникальных кандидатов: {len(seen)}', flush=True)
json.dump(seen, open(f'{TMP}/candidates.json', 'w'), ensure_ascii=False, indent=1)

# ---------- ШАГ 2: uid → HF-путь (object-paths.json) ----------
IDX = '/home/z/my-project/cache/object-paths.json'
need = set(seen)
hfPath = {}
import re
pattern = re.compile(rb'"([0-9a-f]{32})"\s*:\s*"([^"]+)"')
with open(IDX, 'rb') as fh:
    prev = b''
    while True:
        buf = fh.read(8 * 1024 * 1024)
        if not buf: break
        data = prev + buf
        for m in pattern.finditer(data):
            h = m.group(1).decode()
            if h in need and h not in hfPath:
                hfPath[h] = m.group(2).decode()
        prev = data[-200:]
        if len(hfPath) == len(need): break

# у кого нет пути — не в Objaverse
avail = {u: p for u, p in hfPath.items()}
print(f'из них на HF-Objaverse: {len(avail)}', flush=True)

# ---------- ШАГ 3: отбор 5-7 финалистов ----------
# критерии: имя с «scan/wreck/destroyed/rusty/burnt/abandoned/crashed/
# junk»; приоритет scan-авторов (графика «как наши»); лайк-рейтинг
def score(c):
    nm = c['name'].lower()
    s = 0
    for w, pts in [('scan', 6), ('photogram', 4), ('destroyed', 3), ('wreck', 3),
                   ('rusty', 2), ('burnt', 3), ('abandoned', 2), ('crash', 2), ('junk', 2)]:
        if w in nm: s += pts
    s += min(8, c['likeCount'] / 100)
    # скан-качество: сырая геометрия толстая — берём умеренные
    if 50_000 <= c['faceCount'] <= 900_000: s += 4
    if c['faceCount'] < 20_000: s -= 4       # «картонка» game-ready
    return s

cands = [dict(seen[u], hf=avail[u]) for u in avail]
cands.sort(key=score, reverse=True)
picks = cands[:10]
for c in picks:
    print(f"  cand {c['name'][:48]!r} likes={c['likeCount']} faces={c['faceCount']} → {c['hf']}", flush=True)
json.dump(picks, open(f'{TMP}/picks.json', 'w'), ensure_ascii=False, indent=1)

# ---------- ШАГ 4: скачиваем 6 штук (первые ОК по валидации) ----------
HF_BASE = 'https://huggingface.co/datasets/allenai/objaverse/resolve/main/'
def dl(c):
    url = HF_BASE + c['hf']
    dest = f"{TMP}/{c['uid']}.glb"
    subprocess.run(['curl', '-s', '-L', '-m', '400', '-A', UA, url, '-o', dest], capture_output=True)
    if not os.path.exists(dest) or os.path.getsize(dest) < 50_000: return None
    with open(dest, 'rb') as f:
        if f.read(4) != b'glTF': return None
    return dest

got = []
for c in picks:
    if len(got) >= 6: break
    d = dl(c)
    if d:
        got.append({**c, 'local': d, 'size': os.path.getsize(d)})
        print(f"  OK {c['name'][:48]!r} {os.path.getsize(d)//1024}КБ", flush=True)
    else:
        print(f"  FAIL {c['name'][:48]!r}", flush=True)
json.dump(got, open(f'{TMP}/got.json', 'w'), ensure_ascii=False, indent=1)
print(f'скачано: {len(got)}')
