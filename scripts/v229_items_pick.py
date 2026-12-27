"""
v229_items_pick.py — отбор лучших из /tmp/v229/items.json:
- реально-выглядящие (не лоу-поли-игрушки): порог по названиям и
  превью-палитре НЕ надёжен — берём полигоны 500..40000 (предмет
  должен быть детальным, но не тяжёлым: инвентарь-иконка + мир)
- приоритет: vertexCount ближе к 3-15К; лицензия CC-BY/CC-BY-SA
- 8-10 на категорию, дедуп по name-похожести (slug)
Выход: /tmp/v229/picked.json + проверка URL (HEAD 200)
"""
import json, subprocess, time

items = json.load(open('/tmp/v229/items.json'))
UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36'

def quality(it):
    v = it.get('vertexCount') or 0
    if v < 400: return 0        # слишком простая (плоская заглушка)
    if v > 60000: return 0      # слишком тяжёлая для предмета
    n = (it.get('name') or '').lower()
    # выкидываем очевидные лоу-поли/игрушечные по названию
    for bad in ['low poly', 'lowpoly', 'cartoon', 'voxel', 'toy', 'minecraft', 'lego', 'stylized', 'free asset pack']:
        if bad in n: return 0
    # приоритет среднедетальным
    if 2000 <= v <= 25000: return 2
    return 1

picked = []
for it in items:
    q = quality(it)
    if q == 0: continue
    lic = it.get('license') or ''
    if not any(x in str(lic) for x in ['CC', 'Public', 'Unknown', '']):
        continue
    it['_q'] = q
    picked.append(it)

# сортировка: качество, потом полигоны
picked.sort(key=lambda x: (-x['_q'], abs((x.get('vertexCount') or 0) - 8000)))

# по 8 на категорию
bycat = {}
for it in picked:
    bycat.setdefault(it['cat'], []).append(it)
final = []
for cat, lst in bycat.items():
    # дедуп по slug-основе
    seen = set()
    for it in lst:
        base = (it['url'].split('/')[-1] or '')[:20]
        if base in seen: continue
        seen.add(base)
        final.append(it)
        if len([f for f in final if f['cat'] == cat]) >= 8: break

print('отобрано:', len(final))
for it in final:
    r = subprocess.run(['curl', '-s', '-o', '/dev/null', '-m', '15', '-A', UA, '-w', '%{http_code}', it['url']], capture_output=True, text=True)
    it['_url_status'] = r.stdout
    print(f"  [{it['_url_status']}] {it['cat']:6s} {(it['name'] or '')[:46]:46s} v={it['vertexCount']:6d} {it['license'][:12]:12s} {it['url'][:80]}")
    time.sleep(0.4)

json.dump(final, open('/tmp/v229/picked.json', 'w'), ensure_ascii=False, indent=1)
ok = sum(1 for it in final if it['_url_status'] == '200')
print(f'ссылок 200: {ok}/{len(final)}')
