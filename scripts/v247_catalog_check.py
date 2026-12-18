#!/usr/bin/env python3
"""v247_catalog_check.py — проверка каталога HQ-моделей v247 (ссылки могут
лежать в гиперссылках ячеек, а не в тексте): пересчёт строк, проверка каждой
ссылки через публичный API Sketchfab, проверенный список в
download/v247_catalog_checked.md и сгруппированный список для чата.
python -I scripts/v247_catalog_check.py"""
import concurrent.futures as cf
import json
import re
import urllib.error
import urllib.request
from collections import Counter

from openpyxl import load_workbook

XLSX = '/home/z/my-project/download/v247_catalog_HQ_models.xlsx'
OUT = '/home/z/my-project/download/v247_catalog_checked.md'
UID = re.compile(r'([0-9a-f]{32})')


def cell_str(v):
    return '' if v is None else str(v).strip()


wb = load_workbook(XLSX, data_only=True)
rows = []
for ws in wb.worksheets:
    header, name_i, cat_i = None, None, None
    for row in ws.iter_rows():
        texts = [cell_str(c.value) for c in row]
        links = [(c.hyperlink.target if c.hyperlink else '') or '' for c in row]
        if not any(texts) and not any(links):
            continue
        if header is None and not any('sketchfab.com' in l and len(UID.search(l or '').group(1) if UID.search(l or '') else '') for l in links + texts):
            header = texts
            name_i = next((i for i, h in enumerate(texts) if 'назван' in h.lower() or 'модел' in h.lower()), None)
            cat_i = next((i for i, h in enumerate(texts) if 'категор' in h.lower()), None)
            continue
        url = next((l for l in links + texts if 'sketchfab.com' in l and UID.search(l)), '')
        if not url:
            continue
        m = UID.search(url)
        url = 'https://sketchfab.com/3d-models/' + m.group(1) if '/3d-models/' not in url else url
        name = texts[name_i] if name_i is not None and name_i < len(texts) and texts[name_i] else ''
        if not name:
            name = next((t for t in texts if t and not t.startswith('http') and not t.isdigit() and len(t) > 2), '')
        cat = texts[cat_i] if cat_i is not None and cat_i < len(texts) and texts[cat_i] else ''
        rows.append((ws.title, cat or ws.title, name or url.rsplit('/', 1)[-1], url))
wb.close()
print('строк со ссылкой: %d, уникальных uid: %d, категорий: %d' % (len(rows), len({r[3] for r in rows}), len({r[1] for r in rows})))
print('по листам:', dict(Counter(r[0] for r in rows)))


def check(url):
    uid = UID.search(url).group(1)
    req = urllib.request.Request('https://api.sketchfab.com/v3/models/' + uid, headers={'User-Agent': 'Mozilla/5.0 catalog-check'})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            d = json.loads(r.read().decode('utf-8', 'replace'))
            return url, r.status, (d.get('license') or {}).get('label') or '', d.get('faceCount') or 0
    except urllib.error.HTTPError as e:
        return url, e.code, '', 0
    except Exception as e:  # noqa: BLE001 — сеть
        return url, -1, type(e).__name__, 0


res = {}
with cf.ThreadPoolExecutor(max_workers=8) as ex:
    for r in ex.map(check, sorted({r[3] for r in rows})):
        res[r[0]] = r
print('статусы API:', dict(Counter(v[1] for v in res.values())))
print('лицензии:', dict(Counter(v[2] for v in res.values() if v[1] == 200)))
for u, v in res.items():
    if v[1] != 200:
        print('НЕДОСТУПНА:', v[1], u)

cats = {}
for sheet, cat, name, url in rows:
    cats.setdefault(cat, []).append((name, url, res[url][1]))
with open(OUT, 'w', encoding='utf-8') as f:
    f.write('# Каталог замены: процедурные объекты игры и HQ-модели на Sketchfab (v247)\n\n')
    f.write('Проверено через публичный API Sketchfab: %d из %d ссылок отвечают.\n\n' % (sum(1 for v in res.values() if v[1] == 200), len(res)))
    for cat in cats:
        f.write('## %s (%d)\n\n' % (cat, len(cats[cat])))
        for name, url, st in cats[cat]:
            f.write('- %s — %s%s\n' % (name, url, '' if st == 200 else ' — НЕДОСТУПНА (API %s)' % st))
        f.write('\n')
print('===== СПИСОК ДЛЯ ЧАТА =====')
for cat in cats:
    print('## %s (%d)' % (cat, len(cats[cat])))
    for name, url, st in cats[cat]:
        print('- %s | %s%s' % (name, url, '' if st == 200 else ' | НЕДОСТУПНА %s' % st))
