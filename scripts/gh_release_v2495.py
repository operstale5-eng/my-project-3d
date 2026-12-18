#!/usr/bin/env python3
"""gh_release_v2495.py — релиз v249.5 на GitHub: создание + загрузка
ZIP (335МБ) и отчёта-сверки как assets. Токен — из /tmp/gh.tok (не печатается).
python -I scripts/gh_release_v2495.py"""
import json
import os
import sys
import time
import urllib.request

OWNER, REPO = 'operstale5-eng', 'my-project-3d'
API = f'https://api.github.com/repos/{OWNER}/{REPO}'
UP = f'https://uploads.github.com/repos/{OWNER}/{REPO}/releases'
ZIP = '/home/z/my-project/download/StalnoyRevers-win_x64_v249.5.zip'
REPORT = '/home/z/my-project/download/v249_сверка_по_числам.md'
NOTES = '/home/z/my-project/scripts/release_notes_v2495.md'
TOKEN = open('/tmp/gh.tok').read().strip()


def call(method, url, data=None, ctype='application/json', hdrs=None):
    h = {'Authorization': f'Bearer {TOKEN}', 'Accept': 'application/vnd.github+json'}
    if ctype:
        h['Content-Type'] = ctype
    if hdrs:
        h.update(hdrs)
    req = urllib.request.Request(url, data=data, headers=h, method=method)
    return urllib.request.urlopen(req, timeout=120).read()


# 0) если релиз v249.5 уже есть — переиспользуем
rels = json.loads(call('GET', f'{API}/releases?per_page=100'))
rel = next((r for r in rels if r['tag_name'] == 'v249.5'), None)
if rel:
    print(f'релиз v249.5 уже есть (id={rel["id"]}) — переиспользую')
else:
    body = open(NOTES, encoding='utf-8').read()
    rel = json.loads(call('POST', f'{API}/releases', data=json.dumps({
        'tag_name': 'v249.5',
        'target_commitish': 'main',
        'name': 'v249.5 «ЛОСЬ — ОТДЕЛЬНЫЙ ВИД» + модели v249.2-4 + сверка выбора игрока',
        'body': body,
        'prerelease': False,
    }).encode()))
    print(f'релиз создан id={rel["id"]}')

have = {a['name']: a['size'] for a in rel.get('assets', [])}
print('уже на релизе:', have)

for path, name in [(ZIP, os.path.basename(ZIP)), (REPORT, 'v249_сверка_по_числам.md')]:
    if name in have and have[name] == os.path.getsize(path):
        print(f'[skip] {name} — уже загружен, размер совпал')
        continue
    if name in have:
        call('DELETE', f"{API}/releases/assets/{next(a['id'] for a in rel['assets'] if a['name'] == name)}")
        print(f'[del] старый {name} удалён')
    size = os.path.getsize(path)
    t0 = time.time()
    # GitHub rejects chunked bodies → always send full bytes (Content-Length set)
    for attempt in (1, 2, 3):
        try:
            import urllib.parse
            req = urllib.request.Request(
                f'{UP}/{rel["id"]}/assets?name={urllib.parse.quote(name)}',
                data=open(path, 'rb').read(),
                headers={'Authorization': f'Bearer {TOKEN}', 'Content-Type': 'application/octet-stream'},
                method='POST')
            res = json.loads(urllib.request.urlopen(req, timeout=3600).read())
            print(f'[ok] {name}: {res["size"]}/{size} байт за {time.time()-t0:.0f} с → {res["browser_download_url"]}')
            break
        except Exception as e:  # noqa: BLE001
            print(f'[retry {attempt}] {name}: {type(e).__name__} {str(e)[:120]}', flush=True)
            time.sleep(5)
    else:
        sys.exit(f'не удалось загрузить {name}')
print('ГОТОВО')
