#!/usr/bin/env python3
"""gh_put_report_v254.py — докладывает отчёт и список ссылок в релиз v254.
python3 -I scripts/gh_put_report_v254.py"""
import json
import urllib.request

OWNER, REPO = 'operstale5-eng', 'my-project-3d'
API = f'https://api.github.com/repos/{OWNER}/{REPO}'
UP = f'https://uploads.github.com/repos/{OWNER}/{REPO}/releases'
TOKEN = open('/home/z/my-project/.ghtokenc').read().strip()
FILES = [
    ('/home/z/my-project/download/v254_отчёт.md', 'v254_otchet.md'),
    ('/home/z/my-project/download/v254_ссылки_на_новые_модели.md', 'v254_links.md'),
]


def call(method, url, data=None, hdrs=None):
    h = {'Authorization': f'Bearer {TOKEN}', 'Accept': 'application/vnd.github+json'}
    if hdrs:
        h.update(hdrs)
    req = urllib.request.Request(url, data=data, headers=h, method=method)
    return urllib.request.urlopen(req, timeout=120).read()


rel = json.loads(call('GET', f'{API}/releases/tags/v254'))
for path, name in FILES:
    for a in rel.get('assets', []):
        if a['name'] == name:
            call('DELETE', f"{API}/releases/assets/{a['id']}")
            print('[del] старый', name)
    call('POST', f"{UP}/{rel['id']}/assets?name={name}", data=open(path, 'rb').read(),
         hdrs={'Content-Type': 'text/plain'})
    print('[up]', name)
rel = json.loads(call('GET', f'{API}/releases/tags/v254'))
print('ассеты релиза v254:', [(a['name'], a['size']) for a in rel['assets']])
