#!/usr/bin/env python3
"""v249_6_ph_download.py — скачать 6 моделей PolyHaven (CC0) через API
/files/<id>: gltf-пак (zip с .gltf+bin+текстуры) → склейка в GLB.
Результат: sf_raw/v249_6/<key>.glb + manifest.json.
python -I scripts/v249_6_ph_download.py"""
import glob
import io
import json
import os
import shutil
import time
import urllib.request
import zipfile

RAW = '/home/z/my-project/sf_raw/v249_6'
os.makedirs(RAW, exist_ok=True)

MODELS = [
    ('fir_tree_01', 'nature'),          # 1.4 — ель (заменяет выбор «пихта .4»)
    ('fire_hydrant', 'props'),          # 33.9
    ('concrete_road_barrier', 'props'), # 33.10
    ('security_camera_01', 'props'),    # 33.11
    ('old_military_crate', 'items'),    # 61.3
    ('long_life_food', 'items'),        # 66.3
]


def pack_gltf_local(gltf_path, out_path):
    """склеить рассыпной glTF в GLB (как в v249_4)"""
    import base64
    import struct
    js = json.load(open(gltf_path, encoding='utf-8'))
    base = os.path.dirname(gltf_path)

    def read_uri(uri):
        if uri.startswith('data:'):
            return base64.b64decode(uri.split(',', 1)[1])
        p = os.path.join(base, urllib.request.url2pathname(uri))
        return open(p, 'rb').read()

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
        if not uri:
            continue
        raw = read_uri(uri)
        while len(blob) % 4:
            blob.append(0)
        off = len(blob)
        blob.extend(raw)
        new_views.append({'buffer': 0, 'byteOffset': off, 'byteLength': len(raw)})
        img.pop('uri', None)
        img['bufferView'] = len(js.get('bufferViews', [])) + len(new_views) - 1
        ext = raw[:4]
        img['mimeType'] = 'image/png' if ext == b'\x89PNG' else (
            'image/jpeg' if ext[:2] == b'\xff\xd8' else 'image/webp')
    js.setdefault('bufferViews', []).extend(new_views)
    if js.get('buffers'):
        js['buffers'][0]['byteLength'] = len(blob)
    # пометить источник (лицензия CC0, как SF-модели)
    js.setdefault('asset', {}).setdefault('extras', {})[
        'source'] = f'polyhaven.com/a/{os.path.basename(gltf_path).split(".")[0]}'
    js_data = json.dumps(js, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
    while len(js_data) % 4:
        js_data += b' '
    while len(blob) % 4:
        blob.append(0)
    total = 12 + 8 + len(js_data) + (8 + len(blob) if blob else 0)
    out = bytearray()
    out += b'glTF' + struct.pack('<II', 2, total)
    out += struct.pack('<I', len(js_data)) + b'JSON' + js_data
    if blob:
        out += struct.pack('<I', len(blob)) + b'BIN\x00' + blob
    open(out_path, 'wb').write(out)
    return len(blob) > 0


def dl(key, cat):
    out = f'{RAW}/{key}.glb'
    if os.path.exists(out) and os.path.getsize(out) > 10000:
        return {'key': key, 'status': 'cached', 'mb': round(os.path.getsize(out) / 1048576, 1)}
    try:
        # API отдаёт точную карту внешних файлов в include: имя → реальный URL
        hdr = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) StalnoyRevers/249.6'}
        req = urllib.request.Request(
            f'https://api.polyhaven.com/files/{key}', headers=hdr)
        info = json.load(urllib.request.urlopen(req, timeout=60))
        g = info.get('gltf', {}).get('1k', {}).get('gltf', {})
        url = g.get('url')
        if not url:
            return {'key': key, 'status': 'no-gltf'}
        include = g.get('include', {})
        src = f'{RAW}/{key}_x'
        if os.path.exists(src):
            shutil.rmtree(src)
        os.makedirs(src)
        req = urllib.request.Request(url, headers=hdr)
        open(f'{src}/{key}.gltf', 'wb').write(
            urllib.request.urlopen(req, timeout=300).read())
        js = json.load(open(f'{src}/{key}.gltf', encoding='utf-8'))
        # скачать все внешние uri по карте include (bin может лежать в 8k-папке,
        # текстуры — в Models/jpg/1k/<id>/)
        uris = set()
        for b in js.get('buffers', []):
            if 'uri' in b:
                uris.add(b['uri'])
        for im in js.get('images', []):
            if 'uri' in im:
                uris.add(im['uri'])
        for u in sorted(uris):
            p = os.path.join(src, urllib.request.url2pathname(u))
            os.makedirs(os.path.dirname(p), exist_ok=True)
            real = include.get(u, {}).get('url', '')
            if not real:
                # fallback: bin — рядом с gltf, текстура — в Models/jpg/1k/<id>/
                if u.endswith('.bin'):
                    real = f"{url.rsplit('/', 1)[0]}/{u}"
                else:
                    real = (f"https://dl.polyhaven.org/file/ph-assets/Models/"
                            f"jpg/1k/{key}/{u.split('/')[-1]}")
            req = urllib.request.Request(real, headers=hdr)
            open(p, 'wb').write(urllib.request.urlopen(req, timeout=300).read())
        if not pack_gltf_local(f'{src}/{key}.gltf', out):
            return {'key': key, 'status': 'pack-fail'}
        shutil.rmtree(src, ignore_errors=True)
        mb = os.path.getsize(out) / 1048576
        print(f'[ok] {key:24} {mb:6.1f} МБ', flush=True)
        return {'key': key, 'status': 'ok', 'mb': round(mb, 1)}
    except Exception as e:  # noqa: BLE001
        print(f'[ERR] {key}: {type(e).__name__} {str(e)[:90]}', flush=True)
        return {'key': key, 'status': 'error', 'err': f'{type(e).__name__}: {str(e)[:140]}'}


results = []
for key, cat in MODELS:
    results.append(dl(key, cat))
    time.sleep(1)
json.dump(results, open(f'{RAW}/manifest.json', 'w'), ensure_ascii=False, indent=1)
ok = [r for r in results if r['status'] in ('ok', 'cached')]
print(f'\nитог: {len(ok)}/{len(MODELS)} скачано, {sum(r.get("mb", 0) for r in ok):.0f} МБ')
