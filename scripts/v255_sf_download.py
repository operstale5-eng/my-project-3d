#!/usr/bin/env python3
# v255_sf_download.py — скачивание 6 моделей с Sketchfab по прямым
# ссылкам пользователя (лицензии CC-BY, авторы указаны — атрибуция
# обязательна). Ссылки на скачивание одноразовые (~60 сек), поэтому
# POST /download и curl идут подряд. Архивы — в /tmp/sf_dl/<uid>/.
# python3 -I scripts/v255_sf_download.py
import json, os, subprocess, sys, time, urllib.request

TOKEN = open('/home/z/my-project/.sftokenc').read().strip()
MODELS = [
    # (uid, ключ, файл-имя, автор)
    ('152055979ddd48669529f5d4f5f3543c', 'lamp',      'street_lamp',      'Yni Viar'),
    ('6b775049e57e4d9da87977905493ebfb', 'hay1',      'hay_bales_a',      'FrodoUndead'),
    ('d6e087f9a2a9416c94918f0503943c17', 'hay2',      'hay_bales_b',      'Zbrojmistrz'),
    ('5bc9e49be13b4803aed3c25e87bb4486', 'pylon',     'pylon',            'rhcreations'),
    ('bd3ac97071104b64bc388a155b64f79e', 'tanks',     'storage_tanks',    "Duane's Mind"),
    ('ad450ca49c0c4ef3831059039191509a', 'lighthouse', 'lighthouse_assets', 'aresdavide94'),
]

def api(url):
    req = urllib.request.Request(url, headers={'Authorization': f'Token {TOKEN}'})
    return json.loads(urllib.request.urlopen(req, timeout=60).read())

os.makedirs('/tmp/sf_dl', exist_ok=True)
manifest = []
for uid, key, fname, author in MODELS:
    d = f'/tmp/sf_dl/{key}'
    os.makedirs(d, exist_ok=True)
    try:
        dl = api(f'https://api.sketchfab.com/v3/models/{uid}/download')
    except Exception as e:
        print(f'[{key}] POST download FAIL: {str(e)[:90]}'); continue
    # приоритет: glTF (лучший для three.js), затем glb, usdz — только если ничего больше
    for fmt in ('gltf', 'glb'):
        if fmt in dl:
            src = dl[fmt]
            break
    else:
        print(f'[{key}] НЕТ glTF/GLB — доступно: {sorted(dl.keys())}')
        continue
    url = src['url']
    ext = '.zip' if fmt == 'gltf' else '.glb'
    dst = f'{d}/src{ext}'
    r = subprocess.run(['curl', '-sL', '--max-time', '240', '-o', dst, url], capture_output=True)
    ok = r.returncode == 0 and os.path.exists(dst) and os.path.getsize(dst) > 1000
    sz = os.path.getsize(dst) / 1048576 if ok else 0
    print(f'[{key:9}] {src.get("size", "?"):>9} байт заявлено → скачано {sz:6.1f} МБ {"OK" if ok else "FAIL"}')
    manifest.append({'key': key, 'uid': uid, 'author': author, 'file': dst, 'ok': ok})

if len(manifest) == len(MODELS) and all(m['ok'] for m in manifest):
    for m in manifest:
        d = f"/tmp/sf_dl/{m['key']}"
        z = m['file']
        if z.endswith('.zip'):
            subprocess.run(['unzip', '-oq', z, '-d', d], capture_output=True)
    json.dump(manifest, open('/tmp/sf_dl/manifest.json', 'w'), ensure_ascii=False, indent=1)
    print('все 6 скачаны, zip-архивы распакованы')
else:
    sys.exit(1)
