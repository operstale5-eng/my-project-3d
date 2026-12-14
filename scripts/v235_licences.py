#!/usr/bin/env python3
# v235_licences.py — лицензии и авторы GLB-моделей Sketchfab, используемых
# в игре (картинка «ключ -> uid -> файл» берётся из scripts/v231_sf_dl.py).
# Источник: публичный API Sketchfab v3 GET /models/{uid} (без авторизации).
# Выход: download/v235_модели_лицензии.txt (+ .json) — для README релиза.
import json, re, sys, urllib.request, urllib.error, time, os

ROOT = '/home/z/my-project'
SRC = os.path.join(ROOT, 'scripts', 'v231_sf_dl.py')
OUT_TXT = os.path.join(ROOT, 'download', 'v235_модели_лицензии.txt')
OUT_JSON = os.path.join(ROOT, 'download', 'v235_модели_лицензии.json')

text = open(SRC, encoding='utf-8').read()
pairs = re.findall(r"'([A-Za-z0-9_]+)'\s*:\s*\(\s*'([0-9a-f]{32})'\s*,\s*'([^']+\.glb)'\s*\)", text)
if not pairs:
    sys.exit('карта моделей не найдена в v231_sf_dl.py')

rows = []
for key, uid, fname in pairs:
    used = os.path.exists(os.path.join(ROOT, 'public', 'models', 'items', fname))
    row = {'key': key, 'uid': uid, 'file': fname, 'in_game': used}
    try:
        req = urllib.request.Request(f'https://api.sketchfab.com/v3/models/{uid}',
                                     headers={'User-Agent': 'Mozilla/5.0'})
        d = json.load(urllib.request.urlopen(req, timeout=30))
        lic = d.get('license') or {}
        row.update(name=d.get('name'), author=(d.get('user') or {}).get('displayName'),
                   license=lic.get('label'), requirements=lic.get('requirements'),
                   license_url=lic.get('url'), page=d.get('viewerUrl'))
    except urllib.error.HTTPError as e:
        row.update(error=f'HTTP {e.code}')
    except Exception as e:  # сеть/парсинг
        row.update(error=str(e)[:80])
    rows.append(row)
    print(f"{key:14s} {row.get('license') or row.get('error'):22s} "
          f"{row.get('author') or '-':22s} {fname}", flush=True)
    time.sleep(0.4)

os.makedirs(os.path.dirname(OUT_TXT), exist_ok=True)
json.dump(rows, open(OUT_JSON, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
with open(OUT_TXT, 'w', encoding='utf-8') as f:
    f.write('ЛИЦЕНЗИИ 3D-МОДЕЛЕЙ SKETCHFAB В ИГРЕ «СТАЛЬНОЙ РЕВЕРС» (v235)\n')
    f.write('Источник: api.sketchfab.com/v3/models/{uid}, проверено скриптом scripts/v235_licences.py\n\n')
    for r in rows:
        if not r['in_game']:
            continue
        f.write(f"{r['file']:26s} {r.get('name') or '?'}\n")
        f.write(f"    автор: {r.get('author') or '?'} | лицензия: {r.get('license') or r.get('error') or '?'}"
                f" | {r.get('requirements') or ''}\n")
        if r.get('page'):
            f.write(f"    {r['page']}\n")
    # Summer Engine: данные со страниц ассетов (открыты и сверены 14.12.2026)
    f.write('\nМОДЕЛИ SUMMER ENGINE (жилет и шлем — новые в v235):\n')
    f.write('vest.glb        Low Poly Tactical Vest\n'
            '    автор: Cody Stanton | лицензия на странице: Free\n'
            '    https://www.summerengine.com/asset-store/low-poly-tactical-vest-09fb1741\n')
    f.write('helmet.glb      Olive Green Combat Helmet\n'
            '    автор: mmjj1 | лицензия на странице: Free\n'
            '    https://www.summerengine.com/asset-store/olive-green-combat-helmet-45415309\n')
    f.write('\nВНИМАНИЕ: переносная рация и старинный компас — CC BY-NC (только некоммерческое\n'
            'использование, обязателна атрибуция). Остальные модели Sketchfab — CC BY либо\n'
            'Free Standard (атрибуция авторов обязательна).\n')
ok = [r for r in rows if r['in_game'] and not r.get('error')]
print(f'\nв игре {sum(1 for r in rows if r["in_game"])} моделей, лицензии получены для {len(ok)}')
print('сводка по лицензиям:', {l: sum(1 for r in ok if r.get('license') == l) for l in sorted({r.get('license') for r in ok})})
