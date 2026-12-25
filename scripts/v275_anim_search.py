#!/usr/bin/env python3
"""v275_anim_search.py — прицельный поиск анимаций ПЕРСОНАЖА на Sketchfab
с ПОЛНЫМИ UID (32 симв) и признаком isDownloadable.
Категории: плавание / открывание двери / надевание шлема-брони / паки клипов.
Выход: JSON /tmp/anim_candidates.json + печатная таблица."""
import json, urllib.parse, urllib.request

TOK = open('/home/z/my-project/.sketchfabtokenc').read().strip()
API = 'https://api.sketchfab.com/v3/search'


def search(q, count=12, animated=None, downloadable=None):
    params = {'type': 'models', 'q': q, 'count': count}
    if animated is not None: params['animated'] = 'true' if animated else 'false'
    if downloadable is not None: params['downloadable'] = 'true' if downloadable else 'false'
    url = API + '?' + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={'Authorization': f'Token {TOK}'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())


def row(r):
    lic = (r.get('license') or {}).get('label', '?') if isinstance(r.get('license'), dict) else '?'
    return {
        'name': r.get('name', '?')[:60],
        'uid': r.get('uid', ''),            # ПОЛНЫЙ 32-симв
        'url': 'https://sketchfab.com/3d-models/' + (r.get('slug') or 'x') + '-' + r.get('uid', ''),
        'anims': r.get('animationCount', 0),
        'verts': r.get('vertexCount', 0),
        'license': lic,
        'downloadable': r.get('isDownloadable', False),
        'author': (r.get('user') or {}).get('username', '?'),
    }


QUERIES = [
    # (категория, запрос, animated, downloadable)
    ('плавание', 'swimming character animation', True, None),
    ('плавание', 'swim animation', True, None),
    ('плавание', 'scuba diver animation', True, None),
    ('двери', 'open door animation character', True, None),
    ('двери', 'door opening rigged', True, None),
    ('надевание', 'equip helmet animation', True, None),
    ('надевание', 'put on vest animation', True, None),
    ('надевание', 'dressing animation', True, None),
    ('паки-клипов', 'mixamo animation pack', True, None),
    ('паки-клипов', 'character animation pack', True, None),
    ('паки-клипов', 'fps animation pack', True, None),
    ('паки-клипов', 'animation bundle character rigged', True, None),
]

out = {}
for cat, q, anim, dl in QUERIES:
    try:
        d = search(q, 10, anim, dl)
    except Exception as e:
        print(f'FAIL {q}: {e}'); continue
    lst = []
    for r in d.get('results', []):
        lst.append(row(r))
    out.setdefault(cat, []).extend(lst)
    print(f'== {cat} | {q} → {len(lst)}')

json.dump(out, open('/tmp/anim_candidates.json', 'w'), ensure_ascii=False, indent=1)
# печатная таблица: только с анимациями >0
print('\n===== КАНДИДАТЫ (anims>0) =====')
for cat, lst in out.items():
    print(f'\n-- {cat} --')
    for r in lst:
        if r['anims'] > 0:
            print(f"  {r['name'][:46]:46} | dl={int(r['downloadable'])} | {r['anims']:3}a | {r['verts']:6}v | {r['license'][:18]:18} | {r['uid']}")
