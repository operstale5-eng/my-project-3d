#!/usr/bin/env python3
"""v250_sf_download.py — скачать 3 модели юзера (репорт 250):
- c17 Globemaster (аним) — новый самолёт для прыжков, старый остаётся на земле
- hm_airplane — замена «ИКАРА»
- polaris_850 — снегоход для катания (старый снегоход удалить)
Через download-API Sketchfab; glTF-архив → .glb (как v249).
Результат: sf_raw/v250/<key>.glb
python -I scripts/v250_sf_download.py"""
import io
import json
import os
import time
import urllib.request
import zipfile

TOK = open('/home/z/my-project/.sftokenc').read().strip()
RAW = '/home/z/my-project/sf_raw/v250'
os.makedirs(RAW, exist_ok=True)

MODELS = [
    ('c17', '809e3e068f324db6b9cfe57611a69726', True),   # C-17 Globemaster with animation
    ('hm_airplane', 'c0b62bee838c439db48bf4b4d4884ef1', False),  # HM Airplane
    ('polaris_850', '0fc091f4aad24f35936b8a07c461e00a', False),  # 2019 Polaris 850 Rush Pro-S
]


def api(url):
    req = urllib.request.Request(url, headers={'Authorization': f'Token {TOK}'})
    return json.loads(urllib.request.urlopen(req, timeout=60).read())


def pack_gltf_local(gltf_path, out_path):
    js = json.load(open(gltf_path, encoding='utf-8'))
    base = os.path.dirname(gltf_path)

    def read_uri(uri):
        if uri.startswith('data:'):
            import base64
            return base64.b64decode(uri.split(',', 1)[1])
        return open(os.path.join(base, uri), 'rb').read()

    bins = []
    for b in js.get('buffers', []):
        if 'uri' in b:
            bins.append(read_uri(b['uri']))
            b.pop('uri', None)
        else:
            bins.append(b'')
    blob = bytearray(bins[0] if bins else b'')
    new_views = []
    for img in js.get('images', []):
        uri = img.get('uri', '')
        raw = read_uri(uri) if uri else None
        if raw is None:
            continue
        is_png = raw[:8] == b'\x89PNG\r\n\x1a\n'
        js.setdefault('bufferViews', []).append({'buffer': 0, 'byteOffset': 0, 'byteLength': len(raw)})
        img.pop('uri', None)
        img['bufferView'] = len(js['bufferViews']) - 1
        img['mimeType'] = 'image/png' if is_png else 'image/jpeg'
        new_views.append((len(js['bufferViews']) - 1, raw))
    for view_idx, raw in new_views:
        while len(blob) % 4:
            blob += b'\x00'
        js['bufferViews'][view_idx]['byteOffset'] = len(blob)
        js['bufferViews'][view_idx]['byteLength'] = len(raw)
        blob += raw
    if not js.get('buffers'):
        js['buffers'] = [{}]
    js['buffers'][0]['byteLength'] = len(blob)
    js_bytes = json.dumps(js, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    while len(js_bytes) % 4:
        js_bytes += b' '
    total = 12 + 8 + len(js_bytes) + 8 + len(blob)
    with open(out_path, 'wb') as f:
        # v250-фикс: ПОРЯДОК полей заголовка GLB — magic, version=2,
        # total, jsonLen, 'JSON' (раньше total и version стояли
        # наоборот: three.js прощал, gltf-transform валил «не JSON»)
        f.write(b'glTF' + (2).to_bytes(4, 'little') + (total).to_bytes(4, 'little'))
        f.write(len(js_bytes).to_bytes(4, 'little') + b'JSON' + js_bytes)
        f.write(len(blob).to_bytes(4, 'little') + b'BIN\x00' + blob)


for key, uid, anim in MODELS:
    out = f'{RAW}/{key}.glb'
    if os.path.exists(out) and os.path.getsize(out) > 10000:
        print(f'[skip] {key}: уже есть {os.path.getsize(out)} байт')
        continue
    info = api(f'https://api.sketchfab.com/v3/models/{uid}')
    name = info.get('name', '?')
    lic = (info.get('license') or {}).get('label', '?')
    author = (info.get('user') or {}).get('username', '?')
    faces = info.get('faceCount', 0)
    print(f'[dl] {key}: «{name}» автор {author}, лицензия {lic}, {faces} трис, аним={anim}')
    src = (info.get('archives') or {}).get('gltf')
    if not src:
        print(f'  !! glTF-архив недоступен для {key} (попробую glb)')
        src = (info.get('archives') or {}).get('glb')
    dl = api(f'https://api.sketchfab.com/v3/models/{uid}/download')
    url = (dl.get('gltf') or {}).get('url') or (dl.get('glb') or {}).get('url')
    if not url:
        print(f'  !! НЕТ download-доступа к {key}: {json.dumps(dl)[:200]}')
        continue
    req = urllib.request.Request(url)
    data = urllib.request.urlopen(req, timeout=600).read()
    print(f'  скачано {len(data)} байт')
    tmp = f'{RAW}/{key}_tmp'
    os.makedirs(tmp, exist_ok=True)
    if url.lower().endswith('.glb') or data[:4] == b'glTF':
        open(out, 'wb').write(data)
        print(f'  [ok] {out}: {len(data)} байт (готовый GLB)')
    else:
        zf = zipfile.ZipFile(io.BytesIO(data))
        zf.extractall(tmp)
        gltf = [f for f in os.listdir(tmp) if f.endswith('.gltf')]
        if gltf:
            pack_gltf_local(f'{tmp}/{gltf[0]}', out)
            print(f'  [ok] {out}: {os.path.getsize(out)} байт (упакован из gltf)')
    # метаданные (source-url + лицензия в extras — как v178/v249)
    meta = {'uid': uid, 'name': name, 'author': author, 'license': lic,
            'source': f'https://sketchfab.com/3d-models/{uid}', 'animated': anim}
    json.dump(meta, open(f'{RAW}/{key}.meta.json', 'w'), ensure_ascii=False, indent=1)
    time.sleep(2)
print('ГОТОВО')
