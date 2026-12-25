#!/usr/bin/env python3
# v254_sketchfab_search.py — кандидаты на замену старых «пиксельных»
# моделей: официальный поиск Sketchfab API v3 (только downloadable).
# Токен читается из .sftokenc и НИКУДА не печатается.
# Запуск: python3 -I scripts/v254_sketchfab_search.py
import json, urllib.parse, urllib.request

TOKEN = open('/home/z/my-project/.sftokenc').read().strip()
QUERIES = [
    ('Маяк', 'lighthouse low poly'),
    ('ЛЭП: опора/портал', 'electricity pylon'),
    ('Резервуар/цистерна (нефтебаза)', 'oil storage tank'),
    ('Детская площадка', 'playground slide soviet'),
    ('Уличный фонарь', 'street lamp post soviet'),
    ('Трактор (ферма)', 'old tractor'),
    ('Сеном/стог', 'hay bale'),
    ('Причал/лодка', 'fishing boat wooden'),
    ('Дорожный знак', 'road sign soviet'),
    ('Бетонный блок/отбойник', 'concrete barrier'),
    ('Радиовышка', 'radio tower lattice'),
    ('Киоск/ларёк', 'kiosk street'),
]
out = {}
rows = []
for title, q in QUERIES:
    url = ('https://api.sketchfab.com/v3/search?type=models&downloadable=true&sort_by=-likeCount&count=6&q='
           + urllib.parse.quote(q))
    req = urllib.request.Request(url, headers={'Authorization': f'Token {TOKEN}'})
    try:
        data = json.loads(urllib.request.urlopen(req, timeout=40).read())
    except Exception as e:
        rows.append((title, q, 'ОШИБКА', str(e)[:80], '', '', ''))
        continue
    res = []
    for m in data.get('results', []):
        lic = (m.get('license') or {}).get('label') or (m.get('license') or {}).get('slug') or '?'
        rec = {
            'name': m.get('name'), 'uid': m.get('uid'), 'url': m.get('viewerUrl'),
            'author': (m.get('user') or {}).get('displayName'), 'license': lic,
            'faces': m.get('faceCount'), 'likes': m.get('likeCount'),
            'thumb': ((m.get('thumbnails') or {}).get('images') or [{}])[0].get('url', ''),
        }
        res.append(rec)
        rows.append((title, q, rec['name'], rec['author'], lic, rec['faces'], rec['url']))
    out[title] = {'query': q, 'results': res}
    print(f'## {title} — «{q}»')
    for r in res:
        print(f"- {r['name']} — {r['author']} — {r['license']} — {r['faces']} полигонов — {r['url']}")
json.dump(out, open('/home/z/my-project/download/v254_sketchfab_кандидаты.json', 'w', encoding='utf-8'),
          ensure_ascii=False, indent=1)
with open('/home/z/my-project/download/v254_ссылки_на_новые_модели.md', 'w', encoding='utf-8') as f:
    f.write('# v254 — кандидаты Sketchfab на замену старых моделей\n\n')
    f.write('Поиск через официальный API Sketchfab (фильтр «доступно для скачивания», сортировка по лайкам). '
            'Это выдача поиска, а не мои личные проверки каждой страницы: перед заменой модель нужно '
            'скачать, посмотреть и сжать, как остальные. Скачивание по токену делаю по запросу — назовите '
            'название или ссылку.\n\n')
    last = None
    for title, q, name, author, lic, faces, url in rows:
        if title != last:
            f.write(f'\n## {title} — запрос «{q}»\n\n| Модель | Автор | Лицензия | Полигонов | Ссылка |\n|---|---|---|---|---|\n')
            last = title
        f.write(f'| {name} | {author} | {lic} | {faces if faces != "" else "—"} | {url} |\n')
print('записано: download/v254_ссылки_на_новые_модели.md, download/v254_sketchfab_кандидаты.json')
