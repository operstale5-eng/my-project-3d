#!/usr/bin/env python3
# v254_curate_links.py — отбирает из выдачи поиска Sketchfab
# (download/v254_sketchfab_кандидаты.json) подходящие модели и пишет
# download/v254_ссылки_на_новые_модели.md. Запуск: python3 -I <script>
import json

D = '/home/z/my-project/download/'
d = json.load(open(D + 'v254_sketchfab_кандидаты.json', encoding='utf-8'))
allres = [r for v in d.values() for r in v['results']]
PICKS = [
    ('Фонари для улиц', ['Soviet Streetlight Pack', 'Soviet Streetlight Pack (Remake', 'GDR Park lamp', 'Street Lamp']),
    ('Детская площадка', ['Rusty Soviet Slide', 'Soviet Rocket Play Scape']),
    ('Сено для фермы', ['Hay Bales', 'Hay bales', 'Free Pack - Stylized Hay Bale']),
    ('Опора ЛЭП', ['Pylon']),
    ('Резервуары нефтебазы', ['Large Industrial Storage Tanks', 'Gas / Oil Tank']),
    ('Лодка у причала', ['Fishing boat']),
    ('Дорожные знаки', ['Modular Russian Road Signs Pack', 'Soviet Road Signs (Single', 'Soviet Environment Assets Pack']),
    ('Бетонные ограждения для блокпостов', ['Concrete Barrier / Drum Barrel', 'Barrier & Traffic Cone Pack', 'Concrete Barriers', 'Small self-stand fence OKP']),
    ('Ларёк / киоск', ['Rusty Kiosk 01', 'Post-Soviet Kiosk (psx style)']),
    ('Маяк', ['FREE Old Style Lighthouse Assets']),
]
lines = [
    '# v254 — ссылки на новые модели вместо старых\n',
    'Поиск шёл через официальный API Sketchfab (только модели с разрешённым скачиванием, сортировка по лайкам). '
    'Это результаты поиска, а не проверка каждой страницы: перед заменой модель нужно скачать, посмотреть и сжать. '
    'Полная выдача по 12 запросам — в файле `v254_sketchfab_кандидаты.json`.\n',
    'Лицензия CC Attribution разрешает использовать модель в игре при условии, что указан автор. '
    'Список авторов ниже — это и есть готовая атрибуция, её нужно перенести в титры игры.\n',
]
nc = []
for title, names in PICKS:
    rows = []
    for r in allres:
        if not any(r['name'].startswith(n) for n in names):
            continue
        if 'NonCommercial' in r['license']:
            nc.append(r)
            continue
        if r not in rows:
            rows.append(r)
    if not rows:
        continue
    lines.append(f'\n## {title}\n')
    lines.append('| Модель | Автор | Лицензия | Полигонов | Ссылка |')
    lines.append('|---|---|---|---|---|')
    for r in rows:
        lines.append(f"| {r['name']} | {r['author']} | {r['license']} | {r['faces']} | {r['url']} |")
if nc:
    lines.append('\n## Не брать: лицензия только для некоммерческого использования\n')
    lines.append('| Модель | Автор | Лицензия | Ссылка |')
    lines.append('|---|---|---|---|')
    for r in nc:
        lines.append(f"| {r['name']} | {r['author']} | {r['license']} | {r['url']} |")
open(D + 'v254_ссылки_на_новые_модели.md', 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
print('\n'.join(lines))
