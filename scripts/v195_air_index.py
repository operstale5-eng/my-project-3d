#!/usr/bin/env python3
"""v195: фоновый индекс авиамоделей Objaverse (без токена Sketchfab).
Скачивает шарды метаданных, ищет трик/мотодельтаплан/Ан-2/бипланы,
сохраняет индекс uid→(имя,лицензия,полигоны,шард) для загрузки GLB."""
import gzip, json, subprocess, urllib.request, os, re, sys, time

UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0'}
OUT = '/tmp/oa3'
os.makedirs(OUT, exist_ok=True)

# 1) список шардов метаданных
listing = json.load(urllib.request.urlopen(urllib.request.Request(
    'https://huggingface.co/api/datasets/allenai/objaverse/tree/main/metadata', headers=UA)))
shards = [(x['path'], x['size']) for x in listing if x['path'].endswith('.json.gz')]
total = sum(s for _, s in shards)
print(f"шардов: {len(shards)}, всего {total/1e6:.0f} МБ", flush=True)

PAT = re.compile(r'trike|ultralight|microlight|motodeltaplan|deltaplan|hang ?glider|'
                 r'\ban[-_ ]?2\b|antonov|biplane|crop ?duster|airtrike|weight ?shift', re.I)
index = {}
t0 = time.time()
done = 0
for path, size in shards:
    name = os.path.basename(path)
    local = f"{OUT}/{name}"
    # докачка пропущенных
    for attempt in range(3):
        if os.path.exists(local) and os.path.getsize(local) > 100:
            break
        subprocess.run(['curl', '-s', '-L', '--max-time', '120', '-A', UA['User-Agent'],
                        f'https://huggingface.co/datasets/allenai/objaverse/resolve/main/{path}',
                        '-o', local], capture_output=True)
    if not os.path.exists(local) or os.path.getsize(local) < 100:
        continue
    try:
        with gzip.open(local, 'rt') as f:
            data = json.load(f)
    except Exception:
        os.remove(local); continue
    for uid, rec in data.items():
        nm = rec.get('name', '') or ''
        if PAT.search(nm):
            index[uid] = {
                'name': nm[:60],
                'shard': name.replace('.json.gz', ''),
                'faces': rec.get('faceCount', 0),
                'verts': rec.get('vertexCount', 0),
                'license': (rec.get('license') or '')[:20],
                'anim': rec.get('animationCount', 0),
                'size': rec.get('fileSize', 0),
            }
    os.remove(local)  # экономим диск
    done += 1
    if done % 50 == 0:
        el = time.time() - t0
        print(f"{done}/{len(shards)} шард., {el:.0f}с, найдено {len(index)}", flush=True)
        json.dump(index, open(f'{OUT}/air_index.json', 'w'))

json.dump(index, open(f'{OUT}/air_index.json', 'w'))
# топ по полигонам (HQ)
top = sorted(index.items(), key=lambda kv: -(kv[1]['faces'] or 0))[:40]
print("=== ТОП-40 ПО ПОЛИГОНАМ ===", flush=True)
for uid, m in top:
    print(f"{uid} | {m['name']:58} | {m['faces'] or 0:>7}f | {m['anim']}anim | {m['license'][:12]}", flush=True)
print(f"DONE за {time.time()-t0:.0f}с, всего {len(index)} моделей", flush=True)
