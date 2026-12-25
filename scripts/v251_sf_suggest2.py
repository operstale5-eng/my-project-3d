#!/usr/bin/env python3
"""v251_sf_suggest2.py — повторный поиск по категориям без результатов
(упрощённые запросы). python3 -I scripts/v251_sf_suggest2.py"""
import json
import time
import urllib.parse
import urllib.request

TOKEN = open('/home/z/my-project/.sftokenc').read().strip()
HDR = {'Authorization': f'Token {TOKEN}'}

WANTS = [
    ('ферма Заречье', 'soviet farm barn', 4),
    ('водонапорная башня', 'water tower', 4),
    ('столовая/интерьер советский', 'soviet interior room', 4),
    ('порт (общее)', 'port harbor crane', 3),
    ('электростанция/ТЭЦ', 'power plant industrial', 3),
]


def search(q, n):
    url = ('https://api.sketchfab.com/v3/search?type=models'
           f'&downloadable=true&q={urllib.parse.quote(q)}'
           '&sort_by=-likeCount&count={n}')
    req = urllib.request.Request(url, headers=HDR)
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except Exception as e:
            if attempt == 2:
                return {'error': str(e)}
            time.sleep(2)


out = json.load(open('/home/z/my-project/download/v251_варианты_замен.json', encoding='utf-8'))
# заменить провалившиеся категории
for i, cat in enumerate(out):
    if 'err' not in cat:
        continue
    for what, q, n in WANTS:
        if cat['for'].startswith(what.split()[0]):
            d = search(q, n)
            if d.get('results'):
                out[i] = {'for': cat['for'], 'q': q, 'items': [
                    {'name': m.get('name', '?')[:60], 'uid': m.get('uid'),
                     'likes': m.get('likeCount'), 'tris': m.get('faceCount'),
                     'license': (m.get('license') or {}).get('label', '?'),
                     'url': m.get('viewerUrl')} for m in d['results'][:n]]}
                print(f'[ok] {cat["for"]}: {len(out[i]["items"])}')
            time.sleep(1)
            break

with open('/home/z/my-project/download/v251_варианты_замен.json', 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, indent=1)
print('обновлено')
