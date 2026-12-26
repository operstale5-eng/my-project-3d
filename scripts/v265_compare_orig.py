#!/usr/bin/env python3
# v265_compare_orig.py — сравнение сжатых GLB с ОРИГИНАЛАМИ Sketchfab API.
# Для каждого UID: faceCount/textureCount оригинала vs наш файл (трисы/МБ).
# Вывод: кто потерял больше всего (кандидаты на перекачку в hi-качестве).
import json, urllib.request, time

TOK = open('/home/z/my-project/.sketchfabtokenc').read().strip()
rows = json.load(open('/home/z/my-project/scripts/v265_sources.json'))

def api(url):
    req = urllib.request.Request(url, headers={'Authorization': f'Token {TOK}'})
    return json.loads(urllib.request.urlopen(req, timeout=30).read())

# уникальные UID → данные API (с кэшем, чтобы не дёргать повторно)
cache_path = '/home/z/my-project/scripts/v265_sf_cache.json'
cache = {}
try:
    cache = json.load(open(cache_path))
except Exception:
    pass

uids = sorted({r['uid'] for r in rows if r['uid']})
print(f'уникальных UID: {len(uids)}')
fails = 0
for i, uid in enumerate(uids):
    if uid in cache:
        continue
    try:
        m = api(f'https://api.sketchfab.com/v3/models/{uid}')
        cache[uid] = {
            'name': m.get('name'),
            'faceCount': m.get('faceCount'),
            'vertexCount': m.get('vertexCount'),
            'textureCount': m.get('textureCount'),
            'archives': {a['gltf']: a['size'] for a in (m.get('archives') or {}).get('gltf', []) if isinstance(a, dict) and 'gltf' in a},
        }
    except Exception as e:
        cache[uid] = {'error': str(e)[:60]}
        fails += 1
    if (i + 1) % 40 == 0:
        print(f'  ...{i + 1}/{len(uids)} (ошибок {fails})')
        json.dump(cache, open(cache_path, 'w'))
    time.sleep(0.15)   # rate-limit вежливость
json.dump(cache, open(cache_path, 'w'), ensure_ascii=False, indent=1)
print(f'готово: {len(cache)} UID в кэше, ошибок {fails}')
