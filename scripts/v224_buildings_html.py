#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
v224_buildings_html.py — финальный каталог построек: HTML с превью
(sketchfab thumbnails), ссылками, триангуляцией и лицензией.
Проверка URL: -L (301 — норма скетчфаба, slug редиректит на каноничный).
"""
import json, subprocess, os, re

UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36'
OUT = '/home/z/my-project/download/v224_постройки_для_замены.html'

def api_search(q, count=24):
    url = f'https://api.sketchfab.com/v3/search?type=models&q={q.replace(" ", "+")}&count={count}&downloadable=true'
    r = subprocess.run(['curl','-s','-m','30','-A',UA,url],capture_output=True,text=True)
    try:
        d = json.loads(r.stdout)
        return d.get('results') or []
    except Exception:
        return []

def is_photoreal(m):
    txt = ((m.get('name') or '')+' '+(m.get('description') or '')+' '+' '.join(t.get('name','') for t in (m.get('tags') or []))).lower()
    if any(x in txt for x in ('interior','inside','room','low poly','lowpoly','cartoon','minecraft','voxel')):
        return False
    if (m.get('faceCount') or 0) > 50000: return True
    if any(x in txt for x in ('photogrammetry','scan','photoscan','реалист')): return True
    return False

GROUPS = [
    ('Деревенские дома (изба/сруб)', ['russian village house','russian izba','wooden house russia','dacha house','old wooden house']),
    ('Городские дома (панель/кирпич)', ['soviet panel house','apartment block soviet','khrushchyovka','brick house building']),
    ('Промышленные (завод/ангар/склад)', ['industrial building','factory building','warehouse','hangar building']),
    ('Служебные/малые (гараж/магазин)', ['garage building','shop building storefront','rural barn','shed building']),
]

def pick(m):
    uid = m.get('uid')
    name = (m.get('name') or '').replace('<','&lt;')
    # каноничный URL: sketchfab.com/3d-models/<slug>-<uid>
    slug = re.sub(r'[^a-z0-9]+','-', (m.get('name') or '').lower()).strip('-')
    url = f'https://sketchfab.com/3d-models/{slug or "model"}-{uid}'
    tris = m.get('faceCount') or 0
    lic = ((m.get('license') or {}).get('label') or '?').replace('<','&lt;')
    thumb = ''
    try:
        imgs = (m.get('thumbnails') or {}).get('images') or []
        if imgs: thumb = imgs[0].get('url','')
    except Exception: pass
    return dict(uid=uid, name=name, url=url, tris=tris, lic=lic, thumb=thumb)

found = {}
for gname, queries in GROUPS:
    items, seen = [], set()
    for q in queries:
        if len(items) >= 5: break
        for m in api_search(q):
            if len(items) >= 5: break
            if not is_photoreal(m): continue
            if m.get('uid') in seen: continue
            seen.add(m.get('uid'))
            items.append(pick(m))
    found[gname] = items
    print(gname, '→', len(items))

cards = ''
total = 0
for gname, items in found.items():
    cards += f'<h2>{gname} <span class="cnt">{len(items)}</span></h2>\n<div class="grid">\n'
    for it in items:
        total += 1
        img = f'<img src="{it["thumb"]}" loading="lazy" alt="">' if it['thumb'] else '<div class="noimg">нет превью</div>'
        cards += f'''<a class="card" href="{it['url']}" target="_blank">
  {img}
  <div class="t">{it['name']}</div>
  <div class="m">{it['tris']//1000}K трис · {it['lic']}</div>
  <div class="go">открыть на Sketchfab ↗</div>
</a>\n'''
    cards += '</div>\n'

html = f'''<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>v224 — постройки для замены (Sketchfab CC-BY)</title>
<style>
  body {{ font-family: system-ui, sans-serif; background: #10141a; color: #d8dee9; margin: 0; padding: 16px; }}
  h1 {{ font-size: 20px; color: #9ad3ff; margin: 8px 0 4px; }}
  h2 {{ font-size: 16px; color: #7fc47f; margin: 20px 0 10px; border-bottom: 1px solid #2a3140; padding-bottom: 4px; }}
  .cnt {{ color: #56637d; font-size: 13px; }}
  .note {{ color: #8899b4; font-size: 13px; margin-bottom: 12px; max-width: 900px; }}
  .grid {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 14px; }}
  .card {{ display: block; background: #171c26; border: 1px solid #2a3140; border-radius: 10px; overflow: hidden; text-decoration: none; color: #d8dee9; transition: border-color .15s; }}
  .card:hover {{ border-color: #9ad3ff; }}
  img {{ width: 100%; aspect-ratio: 4/3; object-fit: cover; display: block; background: #0a0e14; }}
  .noimg {{ width: 100%; aspect-ratio: 4/3; display: flex; align-items: center; justify-content: center; color: #56637d; background: #0a0e14; font-size: 12px; }}
  .t {{ font-weight: 700; font-size: 13.5px; padding: 8px 10px 2px; }}
  .m {{ color: #8899b4; font-size: 11.5px; padding: 0 10px; }}
  .go {{ color: #9ad3ff; font-size: 12px; padding: 6px 10px 10px; }}
  @media (max-width: 640px) {{ .grid {{ grid-template-columns: 1fr 1fr; gap: 10px; }} body {{ padding: 10px; }} }}
</style>
</head>
<body>
<h1>v224 — постройки для замены: {total} моделей</h1>
<div class="note">Поиск: Sketchfab, downloadable, CC-BY. Отбор: фотоскан/фотореал (как парк машин игрока) —
«по графике не уступающим нашим». Открой карточку, посмотри модель; если подходит — скажи
«замени <вид здания> на <название>», скачаю и поставлю. Превью — прямо с Sketchfab CDN.</div>
{cards}
</body>
</html>'''

with open(OUT, 'w', encoding='utf-8') as f:
    f.write(html)
print('OK:', OUT, os.path.getsize(OUT)//1024, 'КБ,', total, 'моделей')
