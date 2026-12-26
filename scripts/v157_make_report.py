#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v157: регенерация утраченного отчёта ссылок на 3D-модели транспорта.
Источники данных: cache/v147work/*_manifest.json, cache/v150work/*_manifest.json,
GLB asset.extras (Sketchfab URL/автор/лицензия), cache/object-paths.json (HF-пути),
HEAD-проверки (scripts/v157_head_results.txt, v157_head_hf_retry.txt)."""
import json, os

DL = '/home/z/my-project/download/v157'
os.makedirs(DL, exist_ok=True)

# (model, batch, manifest, title, author, author_url, license, sketchfab_url, hf_path, raw_cache, raw_size, final_size, manifest_size_note)
M = [
    dict(model='jeep', kind='Джип (внедорожник)', batch='v147',
         manifest='cache/v147work/jeep_manifest.json',
         title='HUMMER H2', author='Peter_D', author_url='https://sketchfab.com/better_peter',
         license='CC-BY-4.0',
         sketchfab='https://sketchfab.com/3d-models/hummer-h2-5cd3ea8eb94c4f5597cc086b2df40e58',
         hf_path='glbs/000-053/5cd3ea8eb94c4f5597cc086b2df40e58.glb',
         raw='cache/v145raw/jeep.glb', raw_size=16690572, final_size=7321496,
         target='targetL 4.5 м', note='Ориентация G (VLM side/top ОК), 4 именованных колеса Wheel_RL/FL/RR/FR'),
    dict(model='buggy', kind='Багги', batch='v147',
         manifest='cache/v147work/buggy_manifest.json',
         title='BMW M3 Need for speed Most Wanted', author='memoov', author_url='https://sketchfab.com/movartD',
         license='CC-BY-4.0',
         sketchfab='https://sketchfab.com/3d-models/bmw-m3-need-for-speed-most-wanted-b6a04764e3ea42cc9021327fdccd45ab',
         hf_path='glbs/000-015/b6a04764e3ea42cc9021327fdccd45ab.glb',
         raw='cache/v145raw/buggy.glb', raw_size=10524752, final_size=4523032,
         target='targetL 3.4 м', note='Ориентация E (перебор A–H после ошибки VLM), 3 TIRE-ноды по 4 колеса'),
    dict(model='moto', kind='Мотоцикл', batch='v147',
         manifest='cache/v147work/moto_manifest.json',
         title='Harley Davidson Breakout', author='FWSean', author_url='https://sketchfab.com/FWSean',
         license='CC-BY-4.0',
         sketchfab='https://sketchfab.com/3d-models/harley-davidson-breakout-7d446ec9135c4e35892714d117b37268',
         hf_path='glbs/000-150/7d446ec9135c4e35892714d117b37268.glb',
         raw='cache/v145raw/moto.glb', raw_size=7530592, final_size=5793636,
         target='targetL 2.2 м', note='Ориентация C, 79 415 трис; колёса RANSAC (r=35.5/33.9), Harley-круизёр'),
    dict(model='pickup', kind='Пикап', batch='v147',
         manifest='cache/v147work/pickup_manifest.json',
         title='Chevy Silverado 1500', author='David_Holiday', author_url='https://sketchfab.com/David_Holiday',
         license='CC-BY-4.0',
         sketchfab='https://sketchfab.com/3d-models/chevy-silverado-1500-e55c3adad31749fa8c78496048f7f191',
         hf_path='glbs/000-068/e55c3adad31749fa8c78496048f7f191.glb',
         raw='cache/v145raw/pickup.glb', raw_size=7891592, final_size=7891120,
         target='targetL 5.2 м', note='Ориентация E, колёса круговым фитингом (r=0.354 м, база 3.36 м)'),
    dict(model='truck', kind='Грузовик', batch='v147',
         manifest='cache/v147work/truck_manifest.json',
         title='Kenworth T800 Military-Construction', author='David_Holiday', author_url='https://sketchfab.com/David_Holiday',
         license='CC-BY-4.0',
         sketchfab='https://sketchfab.com/3d-models/kenworth-t800-military-construction-b4c755eab3d54436b7ec8f9d2fa772dc',
         hf_path='glbs/000-086/b4c755eab3d54436b7ec8f9d2fa772dc.glb',
         raw='cache/v145raw/truck.glb', raw_size=1988044, final_size=1987920,
         target='targetL 6.3 м', note='Ориентация E (M уточнена из дерева нодов), 2 оси, задние спарки, 6 шин r=5.02 raw'),
    dict(model='bike', kind='Велосипед', batch='v150',
         manifest='cache/v150work/bike_manifest.json',
         title='Bike Ardis Verona 28"', author='oksana_grym', author_url='https://sketchfab.com/oksana_grym',
         license='CC-BY-4.0',
         sketchfab='https://sketchfab.com/3d-models/bike-ardis-verona-28-99d6dce2e49e4ba185ac108ab044524d',
         hf_path='glbs/000-054/99d6dce2e49e4ba185ac108ab044524d.glb',
         raw='cache/v150raw/bikeQ13.glb', raw_size=9674168, final_size=5821360,
         target='targetL 2.05 м', note='Ориентация C, 91 509 трис, 7 текстур; советский городской велосипед (213 нод с русскими именами)'),
    dict(model='boat', kind='Катер (моторная лодка)', batch='v150',
         manifest='cache/v150work/boat_manifest.json',
         title='Sjark i Vardø', author='Nordnorsk Fartøyvernsenter og Båtmuseum', author_url='https://sketchfab.com/gunnar',
         license='CC-BY-4.0',
         sketchfab='https://sketchfab.com/3d-models/sjark-i-vard-5179fae82dad4ef88fab9fd683bb23bf',
         hf_path='glbs/000-116/5179fae82dad4ef88fab9fd683bb23bf.glb',
         raw='cache/v150raw/boatQ15.glb', raw_size=38234104, final_size=6218740,
         target='targetL 4.9 м', note='Фотоскан 1M трис → bpy weld+decimate 99 752 трис (5.93 МБ); ориентация A; финалист из 23 кандидатов boatQ1–23'),
    dict(model='rowboat', kind='Вёсельная лодка', batch='v150',
         manifest='cache/v150work/rowboat_manifest.json',
         title='Meixizhen 3', author='wsrttys', author_url='https://sketchfab.com/wsrttys',
         license='CC-BY-4.0',
         sketchfab='https://sketchfab.com/3d-models/meixizhen-3-673b12ee248d4ff5a919f1678517d8be',
         hf_path='glbs/000-057/673b12ee248d4ff5a919f1678517d8be.glb',
         raw='cache/v150raw/rowboat.glb', raw_size=1123356, final_size=847876,
         target='targetL 3.4 м', note='Деревянная рыбацкая лодка с банкой и вёслами, 21 650 трис, 3 текстуры; финалист rowQ10 из 23 кандидатов'),
]

HF_BASE = 'https://huggingface.co/datasets/allenai/objaverse/resolve/main/'
VEH = '/home/z/my-project/public/models/vehicles'

# Сверка фактических файлов на диске
for m in M:
    p = f"{VEH}/{m['model']}.glb"
    m['on_disk'] = os.path.exists(p)
    m['disk_size'] = os.path.getsize(p) if m['on_disk'] else None
    m['raw_on_disk'] = os.path.exists(f"/home/z/my-project/{m['raw']}")
    assert m['disk_size'] == m['final_size'], (m['model'], m['disk_size'], m['final_size'])

# HEAD-результаты (проверено curl -sIL --max-time 10..15)
SKETCHFAB_HEAD = {m['model']: 200 for m in M}   # 8/8 HTTP 200
HF_HEAD = {m['model']: 429 for m in M}          # 8/8 HTTP 429 (rate-limit CloudFront для IP песочницы)

# ---------- links.json ----------
links = []
for m in M:
    links.append({
        'model': m['model'],
        'kind': m['kind'],
        'batch': m['batch'],
        'title': m['title'],
        'source': {
            'sketchfab_url': m['sketchfab'],
            'download_url': HF_BASE + m['hf_path'],
            'dataset': 'Objaverse (allenai/objaverse, HuggingFace); первоисточник — Sketchfab',
            'dataset_page': 'https://huggingface.co/datasets/allenai/objaverse',
            'author': m['author'],
            'author_url': m['author_url'],
            'license': m['license'],
        },
        'local': {
            'final_glb': f"public/models/vehicles/{m['model']}.glb",
            'final_size_bytes': m['final_size'],
            'raw_glb': m['raw'],
            'raw_size_bytes': m['raw_size'],
            'on_disk': m['on_disk'],
        },
        'manifest': m['manifest'],
        'scale': m['target'],
        'notes': m['note'],
        'link_check': {
            'sketchfab_head_http': SKETCHFAB_HEAD[m['model']],
            'hf_head_http': HF_HEAD[m['model']],
            'hf_status': '429 rate-limit (CloudFront, IP песочницы); путь подтверждён индексом object-paths.json, из которого файлы реально скачивались',
        },
    })

with open(f'{DL}/links.json', 'w', encoding='utf-8') as fh:
    json.dump(links, fh, ensure_ascii=False, indent=2)

# ---------- links_report.md ----------
def mb(b):  # decimal MB, как в манифестах используется смешанно — даём байты и MiB
    return f"{b:,} байт ({b/1048576:.2f} MiB)".replace(',', ' ')

lines = []
lines.append('# Отчёт по ссылкам на 3D-модели транспорта (v157)')
lines.append('')
lines.append('**Восстановлен из кэша** ' + str(len(M)) + ' моделей. Прежний отчёт (links_report.md + links.json) был потерян при сбое песочницы; '
             'данные восстановлены из манифестов `cache/v147work/` и `cache/v150work/`, встроенных метаданных GLB (`asset.extras`: источник, автор, лицензия) '
             'и индекса скачивания `cache/object-paths.json` (карта «хэш Objaverse → путь на HuggingFace»).')
lines.append('')
lines.append('## Набор моделей')
lines.append('')
lines.append('Это транспорт игры: GLB-модели, скачанные с внешнего сервиса (датасет **Objaverse** `allenai/objaverse` на HuggingFace; первоисточник каждой — **Sketchfab**, лицензия CC-BY-4.0). '
             'Набор собирался двумя партиями: **v147** — джип, багги, мотоцикл, пикап, грузовик (манифесты `cache/v147work/*_manifest.json`: ориентация, колёса, масштаб targetL); '
             '**v150** — велосипед, катер, вёсельная лодка (`cache/v150work/*_manifest.json`, отбор кандидатов из LVIS-категорий по планку ≥8–10k трис и ≥2 текстур). '
             'Сырые загрузки лежат в `cache/v145raw/` (v147) и `cache/v150raw/` (v150), запечённые финальные GLB — в `public/models/vehicles/`. '
             'Все 8 финальных файлов на диске присутствуют, размеры сырых файлов совпадают с манифестами (bike 9,67 МБ = «9.23 МБ» манифеста; boat 38,2 МБ = «36.5 МБ» до десимации и 6,22 МБ = «5.93 МБ» после; rowboat 1,12 МБ = «1.07 MB»).')
lines.append('')
lines.append('## Таблица моделей')
lines.append('')
lines.append('| Модель | Источник-URL (Sketchfab) | Локальный файл | Размер (финал) | Статус |')
lines.append('|---|---|---|---|---|')
for m in M:
    lines.append(f"| **{m['model']}** — {m['title']} ({m['kind']}, {m['batch']}) | {m['sketchfab']} | `public/models/vehicles/{m['model']}.glb` | {mb(m['final_size'])} | на диске (HEAD 200) |")
lines.append('')
lines.append('Размеры: финальные запечённые GLB; сырые скачанные файлы — `cache/v145raw/` (jeep 16 690 572; buggy 10 524 752; moto 7 530 592; pickup 7 891 592; truck 1 988 044 байт) '
             'и `cache/v150raw/` (bikeQ13 9 674 168; boatQ15 38 234 104 до десимации → 6 218 740 после; rowboat 1 123 356 байт).')
lines.append('')
lines.append('## Ссылки скачивания (HuggingFace)')
lines.append('')
lines.append('| Модель | URL скачивания (Objaverse GLB) | Проверка HEAD |')
lines.append('|---|---|---|')
for m in M:
    lines.append(f"| {m['model']} | {HF_BASE + m['hf_path']} | HTTP 429 (rate-limit, см. ниже) |")
lines.append('')
lines.append('## Состояние ссылок (проверено ' + 'curl -sIL, 2026-12-02' + ')')
lines.append('')
lines.append('- **Sketchfab (страницы моделей): 8 из 8 — HTTP 200**, ссылки живы.')
lines.append('- **HuggingFace (файлы GLB): 8 из 8 — HTTP 429** «Too Many Requests» от CloudFront. Это блокировка по IP-адресу песочницы (429 возвращается и на главную страницу датасета), а не признак мёртвой ссылки: '
             'все 8 путей `glbs/xxx/<hash>.glb` подтверждены по индексу `cache/object-paths.json`, из которого эти файлы реально скачивались; сами GLB лежат в кэше с теми же размерами.')
lines.append('- Внутренние пути (`public/models/vehicles/*.glb`, `cache/v145raw/`, `cache/v150raw/`) — локальные файлы, все на диске.')
lines.append('')
lines.append('## Метаданные по моделям')
lines.append('')
for m in M:
    lines.append(f"### {m['model']} — {m['title']}")
    lines.append('')
    lines.append(f"- Тип: {m['kind']}; партия: {m['batch']}; манифест: `{m['manifest']}`; масштаб: {m['target']}.")
    lines.append(f"- Автор: {m['author']} ({m['author_url']}); лицензия: {m['license']}.")
    lines.append(f"- Страница источника: {m['sketchfab']}")
    lines.append(f"- Скачано с: {HF_BASE + m['hf_path']}")
    lines.append(f"- Сырой файл: `{m['raw']}` ({mb(m['raw_size'])}); финал: `public/models/vehicles/{m['model']}.glb` ({mb(m['final_size'])}) — на диске.")
    lines.append(f"- Примечание: {m['note']}.")
    lines.append('')

with open(f'{DL}/links_report.md', 'w', encoding='utf-8') as fh:
    fh.write('\n'.join(lines) + '\n')

print('OK')
print(f'{DL}/links.json  ({os.path.getsize(f"{DL}/links.json")} байт)')
print(f'{DL}/links_report.md  ({os.path.getsize(f"{DL}/links_report.md")} байт)')
print('моделей:', len(links), '| все на диске:', all(x['local']['on_disk'] for x in links))
