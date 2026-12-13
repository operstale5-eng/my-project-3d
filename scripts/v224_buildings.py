#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
v224_buildings.py — поиск ПОСТРОЕК для замены (репорт юзера: «дай мне
ссылки для замены построек по графике не уступающим нашим, возможно
придётся заменить некоторые виды зданий и домов»). Паттерн v222:
Sketchfab API → downloadable CC-BY. Отбор: фотореал/фотоскан
(как парк игрока), НЕ interior, НЕ low-poly-toy.
Группы: русская изба/деревенский дом, панельный/городской дом,
промышленные (завод/ангар/склад), городские службы (магаз/гараж).
Выход: download/v224_ссылки_на_постройки.md + HTML-каталог с превью.
"""
import json, subprocess, os, sys, time

UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36'
OUT_MD = '/home/z/my-project/download/v224_ссылки_на_постройки.md'
TMP = '/tmp/v224b'
os.makedirs(TMP, exist_ok=True)

def api_search(q, count=24, tries=3):
    url = f'https://api.sketchfab.com/v3/search?type=models&q={q.replace(" ", "+")}&count={count}&downloadable=true'
    for i in range(tries):
        r = subprocess.run(['curl', '-s', '-m', '30', '-A', UA, url], capture_output=True, text=True)
        try:
            d = json.loads(r.stdout)
            if d.get('results') is not None:
                return d['results']
        except Exception:
            pass
        time.sleep(3)
    return []

def is_photoreal(m):
    """фотоскан/фотореал: вершин много ИЛИ архив-скан в тегах/описании"""
    txt = ((m.get('name') or '') + ' ' + (m.get('description') or '') + ' ' + ' '.join(t.get('name','') for t in (m.get('tags') or []))).lower()
    if any(x in txt for x in ('interior', 'inside', 'room', 'низкополи', 'low poly', 'lowpoly', 'cartoon', 'minecraft', 'voxel')):
        return False
    vtx = m.get('vertexCount') or 0
    tris = m.get('faceCount') or 0
    if tris > 50000:   # фотосканы тяжёлые
        return True
    if any(x in txt for x in ('photogrammetry', 'scan', 'photoscan', 'реалист')):
        return True
    return False

GROUPS = [
    ('Деревенские дома (изба)', ['russian village house', 'russian izba', 'wooden house russia', 'dacha house', 'old wooden house']),
    ('Городские дома (панель/кирпич)', ['soviet panel house', 'apartment block soviet', 'khrushchyovka', 'brick house building', 'city building']),
    ('Промышленные', ['industrial building', 'factory building', 'warehouse', 'hangar building', 'power plant building']),
    ('Служебные/малые', ['garage building', 'shop building storefront', 'bus stop', 'rural barn', 'shed building']),
]

found = {}
for gname, queries in GROUPS:
    print(f'=== {gname} ===')
    items = []
    for q in queries:
        if len(items) >= 6: break
        res = api_search(q)
        print(f'  [{q}] → {len(res)}')
        for m in res:
            if len(items) >= 6: break
            if not is_photoreal(m): continue
            uid = m.get('uid')
            name = (m.get('name') or '')[:60]
            url = m.get('viewerUrl') or f'https://sketchfab.com/3d-models/x-{uid}'
            tris = m.get('faceCount') or 0
            lic = (m.get('license') or {}).get('label') or '?'
            thumb = ''
            try: thumb = (m.get('thumbnails') or {}).get('images', [{}])[0].get('url', '')
            except Exception: pass
            # дедуп по uid
            if any(x['uid'] == uid for x in items): continue
            items.append({'uid': uid, 'name': name, 'url': url, 'tris': tris, 'lic': lic, 'thumb': thumb, 'q': q})
    found[gname] = items
    for it in items:
        print(f'    {it["name"][:50]:52} | {it["tris"]//1000}K tris | {it["lic"][:12]}')

# ---------- Markdown ----------
lines = ['# v224 — ССЫЛКИ НА ПОСТРОЙКИ ДЛЯ ЗАМЕНЫ', '',
         'Поиск: Sketchfab API, downloadable, CC-BY/CC0. Отбор: фотоскан/фотореал',
         '(как парк машин игрока) — по графике не уступает текущим зданиям.',
         'Открой каждую ссылку, посмотри превью, и скажи, какие виды заменить.', '']
for gname, items in found.items():
    lines.append(f'## {gname}')
    lines.append('')
    if not items:
        lines.append('_ничего не найдено_')
    for it in items:
        lines.append(f"- **{it['name']}** — {it['url']}")
        lines.append(f"  - {it['tris']//1000}K трис, лицензия {it['lic']}, найдено по «{it['q']}»")
    lines.append('')
lines += ['## Как заменить', '',
          '1. Открой ссылку, оцени превью (фотоскан = реалистичная поверхность).',
          '2. Скажи: «замени дом города на <название> из списка» — модель будет',
          '   скачана (Sketchfab → Objaverse-HF, как развалины v222), нормализована',
          '   по высоте и поставлена вместо текущей процедурной постройки этого вида.',
          '']
with open(OUT_MD, 'w', encoding='utf-8') as f:
    f.write('\n'.join(lines))
print()
print('MD:', OUT_MD, len(open(OUT_MD).read()), 'байт')
print('UIDs:', sum(len(v) for v in found.values()))
