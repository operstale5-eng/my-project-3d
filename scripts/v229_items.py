"""
v229_items.py — поиск НОВЫХ ПРЕДМЕТОВ для игры (репорт юзера: «скачать
новые предметы и боеприпасы и медикаменты и т е буквально все предметы
дай ссылки я посмотрю и скажу какие взять»). Паттерн v224_buildings:
Sketchfab API → downloadable, отбор по типажу предмета.
Категории (в игре НЕТ — это кандидаты на добавление):
  1. боеприпасы (ящики/цинки/подсумки — самих патронов-снарядов в 3D
     обычно нет, ищем упаковки и боксы)
  2. медикаменты (аптечки, пузырьки, таблетки)
  3. еда/напитки (консервы, бутылки)
  4. инструменты (лопата, топор, нож, канистры)
  5. снаряжение (рюкзаки, фонари, очки, рации)
  6. оружие-аксессуары (гранаты, прицелы)
  7. разное (спички, карты, зиппо, монеты)
Выход: JSON /tmp/v229_items.json (сырые результаты) — каталог соберёт
отдельный скрипт.
"""
import json, subprocess, os, time

UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36'
TMP = '/tmp/v229'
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
        time.sleep(2)
    return []

# запросы по категориям: (категория, RU-название для каталога, EN-запрос)
QUERIES = [
    ('ammo',    'Боеприпасы: ящики и цинки',        'ammo box'),
    ('ammo',    'Боеприпасы: армейский цинк',        'ammunition crate military'),
    ('meds',    'Медикаменты: аптечка',              'first aid kit'),
    ('meds',    'Медикаменты: таблетки/аптечка',     'medicine bottle pills'),
    ('food',    'Еда: консервы',                     'canned food'),
    ('food',    'Еда: бутылки/напитки',              'soda can drink'),
    ('tools',   'Инструменты: лопата',               'shovel'),
    ('tools',   'Инструменты: топор',                'axe'),
    ('tools',   'Инструменты: нож',                  'hunting knife'),
    ('tools',   'Инструменты: канистра',             'jerry can fuel'),
    ('gear',    'Снаряжение: рюкзак',                'backpack'),
    ('gear',    'Снаряжение: фонарь',                'flashlight'),
    ('gear',    'Снаряжение: рация',                 'walkie talkie radio'),
    ('gear',    'Снаряжение: бинокль',               'binoculars'),
    ('weapon',  'Гранаты и аксессуары',              'grenade prop'),
    ('misc',    'Разное: зажигалка',                 'zippo lighter'),
    ('misc',    'Разное: компас',                    'compass'),
]

out = []
seen_uid = set()
for cat, label, q in QUERIES:
    res = api_search(q, count=24)
    n = 0
    for r in res:
        uid = r.get('uid', '')
        if not uid or uid in seen_uid: continue
        # отбор: downloadable уже в API; берем все, каталог отсортирует
        seen_uid.add(uid)
        out.append({
            'cat': cat, 'label': label, 'q': q,
            'uid': uid,
            'name': r.get('name', ''),
            'url': 'https://sketchfab.com/3d-models/' + r.get('slug', '') + '-' + uid if r.get('slug') else f'https://sketchfab.com/3d-models/{uid}',
            'preview': (r.get('thumbnails') or {}).get('url', ''),
            'vertexCount': r.get('vertexCount', 0),
            'faceCount': r.get('faceCount', 0),
            'license': ((r.get('license') or {}).get('label') if isinstance(r.get('license'), dict) else r.get('licenseLabel', '')) or '',
            'archives': r.get('archives', {}),
        })
        n += 1
    print(f'{cat:6s} {q:30s} → {n}')
    time.sleep(1)

json.dump(out, open('/tmp/v229/items.json', 'w'), ensure_ascii=False, indent=1)
print('итого моделей:', len(out))
