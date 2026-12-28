#!/usr/bin/env python3
"""gh_release_v296.py — релиз v296. python3 -I scripts/gh_release_v296.py"""
import json
import os
import sys
import time
import urllib.request

OWNER, REPO = 'operstale5-eng', 'my-project-3d'
API = f'https://api.github.com/repos/{OWNER}/{REPO}'
UP = f'https://uploads.github.com/repos/{OWNER}/{REPO}/releases'
ZIP = '/home/z/my-project/download/StalnoyRevers-win_x64_v296.zip'
NOTES = '/home/z/my-project/scripts/release_notes_v296.md'
TOKEN = open('/home/z/my-project/.ghtokenc').read().strip()

# вылет по таймауту загрузки 806 МБ — ретраи
def call(method, url, data=None, hdrs=None, tries=4):
    h = {'Authorization': f'Bearer {TOKEN}', 'Accept': 'application/vnd.github+json'}
    if hdrs:
        h.update(hdrs)
    for attempt in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers=h, method=method)
            return urllib.request.urlopen(req, timeout=600).read()
        except Exception as e:
            if attempt == tries - 1:
                raise
            print(f'[retry {attempt + 1}] {e} — жду 15 с')
            time.sleep(15)

rels = json.loads(call('GET', f'{API}/releases?per_page=100'))
rel = next((r for r in rels if r['tag_name'] == 'v296'), None)
if not rel:
    body = open(NOTES, encoding='utf-8').read()
    rel = json.loads(call('POST', f'{API}/releases', data=json.dumps({
        'tag_name': 'v296', 'target_commitish': 'main',
        'name': 'v296 «ТОЧНЕЕ ОТСЕЧЕНИЕ» — минус половина тяжёлого кадра',
        'body': body, 'prerelease': False,
    }).encode()))
    print(f'релиз создан id={rel["id"]}')
else:
    print(f'релиз есть id={rel["id"]}')

have = {a['name']: a['size'] for a in rel.get('assets', [])}
if 'StalnoyRevers-win_x64_v296.zip' in have:
    call('DELETE', f"{API}/releases/assets/{next(a['id'] for a in rel['assets'] if a['name'] == 'StalnoyRevers-win_x64_v296.zip')}")
    print('[del] старый zip')
data = open(ZIP, 'rb').read()
call('POST', f"{UP}/{rel['id']}/assets?name=StalnoyRevers-win_x64_v296.zip", data=data,
     hdrs={'Content-Type': 'application/zip'})
print(f'[up] zip {os.path.getsize(ZIP) / 1e6:.0f} МБ')
if 'v296_otchet.md' not in have:
    call('POST', f"{UP}/{rel['id']}/assets?name=v296_otchet.md",
         data=open(NOTES, 'rb').read(), hdrs={'Content-Type': 'text/markdown'})
    print('[up] отчёт')
print('ГОТОВО:', f"https://github.com/{OWNER}/{REPO}/releases/download/v296/StalnoyRevers-win_x64_v296.zip")
