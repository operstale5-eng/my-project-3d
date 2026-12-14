#!/usr/bin/env python3
# v233_fix_releases.py — починить релизы GitHub:
#  1) v231: удалить битый зип-asset (без exe), залить правильный
#     (StalnoyRevers-win_x64.exe + resources.neu + README)
#  2) опубликовать черновики v227 / v228 / v230
import json
import urllib.request

T = open('/home/z/my-project/.ghtokenc').read().strip()
API = 'https://api.github.com/repos/operstale5-eng/my-project-3d'


def api(url, data=None, method=None, ctype='application/json'):
    body = None
    if isinstance(data, dict):
        body = json.dumps(data).encode()
    elif isinstance(data, bytes):
        body = data
    req = urllib.request.Request(url, data=body, method=method)
    req.add_header('Authorization', 'Bearer ' + T)
    req.add_header('User-Agent', 'x/1.0')
    req.add_header('Accept', 'application/vnd.github+json')
    if ctype:
        req.add_header('Content-Type', ctype)
    with urllib.request.urlopen(req, timeout=300) as r:
        raw = r.read()
        return json.loads(raw) if raw else None


# 1. v231: заменить битый зип
rel = api(f'{API}/releases/tags/v231')
for a in rel['assets']:
    if a['name'] == 'StalnoyRevers-win_x64_v231.zip':
        api(f"{API}/releases/assets/{a['id']}", method='DELETE', ctype=None)
        print('старый битый asset удалён')
data = open('/home/z/my-project/download/StalnoyRevers-win_x64_v231.zip', 'rb').read()
r = api(f"{API}/releases/{rel['id']}/assets?name=StalnoyRevers-win_x64_v231.zip",
        data=data, method='POST', ctype='application/zip')
print('новый зип v231 (exe внутри):', r['browser_download_url'], r['size'] // 1048576, 'МБ')

# 2. опубликовать черновики
for tag in ('v227', 'v228', 'v230'):
    rr = api(f'{API}/releases/tags/{tag}')
    if rr.get('draft'):
        api(f"{API}/releases/{rr['id']}", data={'draft': False}, method='PATCH')
        print(f'{tag}: черновик ОПУБЛИКОВАН')
    else:
        print(f'{tag}: уже опубликован')
