#!/usr/bin/env python3
"""gh_release_v251.py — релиз v251 на GitHub. python3 -I scripts/gh_release_v251.py"""
import json
import os
import sys
import time
import urllib.request

OWNER, REPO = 'operstale5-eng', 'my-project-3d'
API = f'https://api.github.com/repos/{OWNER}/{REPO}'
UP = f'https://uploads.github.com/repos/{OWNER}/{REPO}/releases'
ZIP = '/home/z/my-project/desktop-app/StalnoyRevers-win_x64_v251.zip'
NOTES = '/home/z/my-project/scripts/release_notes_v251.md'
TOKEN = open('/home/z/my-project/.ghtokenc').read().strip()


def call(method, url, data=None, ctype='application/json', hdrs=None):
    h = {'Authorization': f'Bearer {TOKEN}', 'Accept': 'application/vnd.github+json'}
    if ctype:
        h['Content-Type'] = ctype
    if hdrs:
        h.update(hdrs)
    req = urllib.request.Request(url, data=data, headers=h, method=method)
    return urllib.request.urlopen(req, timeout=300).read()


rels = json.loads(call('GET', f'{API}/releases?per_page=100'))
rel = next((r for r in rels if r['tag_name'] == 'v251'), None)
if rel:
    print(f'релиз v251 уже есть (id={rel["id"]}) — переиспользую')
else:
    body = open(NOTES, encoding='utf-8').read()
    rel = json.loads(call('POST', f'{API}/releases', data=json.dumps({
        'tag_name': 'v251',
        'target_commitish': 'main',
        'name': 'v251 «ЧИСТКА ПО СКРИНАМ + TIME SLICING»',
        'body': body,
        'prerelease': False,
    }).encode()))
    print(f'релиз создан id={rel["id"]}')

have = {a['name']: a['size'] for a in rel.get('assets', [])}
print('уже на релизе:', have)

for path, name in [(ZIP, 'StalnoyRevers-win_x64_v251.zip')]:
    if name in have and have[name] == os.path.getsize(path):
        print(f'[skip] {name}')
        continue
    if name in have:
        call('DELETE', f"{API}/releases/assets/{next(a['id'] for a in rel['assets'] if a['name'] == name)}")
        print(f'[del] старый {name}')
    t0 = time.time()
    for attempt in (1, 2, 3):
        try:
            data = open(path, 'rb').read()
            call('POST', f"{UP}/{rel['id']}/assets?name={name}", data=data,
                 ctype='application/zip', hdrs={'Content-Type': 'application/octet-stream'})
            print(f'[up] {name}: {os.path.getsize(path)/1e6:.0f} МБ за {time.time()-t0:.0f} с')
            break
        except Exception as e:
            print(f'[retry {attempt}] {e}')
            time.sleep(5)
    else:
        sys.exit(1)

# отчёт как ассет (ascii-имя)
for path, name in [('/home/z/my-project/download/v251_отчёт.md', 'v251_otchet_optimizacia.md')]:
    if name in have:
        continue
    data = open(path, 'rb').read()
    call('POST', f"{UP}/{rel['id']}/assets?name={name}", data=data,
         ctype='text/markdown', hdrs={'Content-Type': 'text/markdown'})
    print(f'[up] {name}')

print('ГОТОВО:', f"https://github.com/{OWNER}/{REPO}/releases/download/v251/StalnoyRevers-win_x64_v251.zip")
