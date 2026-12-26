#!/usr/bin/env python3
"""v251_sf_suggest.py — подбор НОВЫХ моделей Sketchfab на замену
старым (категории, где сейчас слабые/снятые модели). Поиск через API
по токену .sftokenc: downloadable=true, CC-BY/CC0, топ по лайкам.
python3 -I scripts/v251_sf_suggest.py"""
import json
import time
import urllib.parse
import urllib.request

TOKEN = open('/home/z/my-project/.sftokenc').read().strip()
HDR = {'Authorization': f'Token {TOKEN}'}

# (что заменяем, поисковый запрос, сколько вариантов)
WANTS = [
    ('промзона у Железногорска (вместо снятого industrial_set)', 'abandoned factory building soviet', 3),
    ('ферма Заречье (вместо снятого low-poly farm_set)', 'soviet farm kolkhoz barn', 3),
    ('снегоход-декорация (доп. рядом с трассой)', 'snowmobile winter', 2),
    ('маяк (более детальный)', 'lighthouse detailed', 2),
    ('водонапорная башня (более детальная)', 'water tower soviet brick', 3),
    ('поезд/вагоны на узкоколейке', 'narrow gauge railway train', 2),
    ('вертолёт (новая техника)', 'mil mi-8 helicopter', 2),
    ('бронетранспортёр (военная техника)', 'soviet apc btr', 2),
    ('лодка/катер (замена вельбота)', 'fishing boat soviet', 2),
    ('трактор (ферма)', 'soviet tractor', 2),
    ('кафе/столовая интерьер', 'soviet canteen interior', 2),
    ('АЗС (более детальная)', 'gas station soviet retro', 2),
    ('кран港口 port crane', 'harbor crane detailed', 1),
    ('мост (конструкции)', 'railway bridge steel truss', 1),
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


out = []
for what, q, n in WANTS:
    d = search(q, n)
    if 'error' in d or not d.get('results'):
        out.append({'for': what, 'q': q, 'err': d.get('error', 'нет результатов')[:80]})
        continue
    items = []
    for m in d['results'][:n]:
        lic = (m.get('license') or {}).get('label', '?')
        items.append({
            'name': m.get('name', '?')[:60],
            'uid': m.get('uid'),
            'likes': m.get('likeCount'),
            'tris': m.get('faceCount'),
            'license': lic,
            'url': m.get('viewerUrl'),
        })
    out.append({'for': what, 'q': q, 'items': items})
    print(f'[ok] {what}: {len(items)} шт')
    time.sleep(1)

with open('/home/z/my-project/download/v251_варианты_замен.json', 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, indent=1)
print('готово: download/v251_варианты_замен.json')
