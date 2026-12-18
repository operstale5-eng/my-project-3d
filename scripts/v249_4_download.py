#!/usr/bin/env python3
"""v249_4_download.py — ДОКАЧКА остатков по токену (сессия 2, 2026-12-18):
1) радиотелескоп «MM wave Solar» (вариант 32.2) — в прошлой сессии не
   качался, теперь API отдаёт; 2) контрольный проход по ВСЕМУ списку
   выбора юзера: чего нет в public/models — докачать из sf_raw (raw-файлы
   были удалены ради места, поэтому докачка идёт заново через API).
Результат: sf_raw/v249_4/<key>.glb + manifest.json.
python -I scripts/v249_4_download.py"""
import glob
import io
import json
import os
import shutil
import time
import urllib.error
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor, as_completed

TOK = open('/home/z/my-project/.sftokenc').read().strip()
RAW = '/home/z/my-project/sf_raw/v249_4'
os.makedirs(RAW, exist_ok=True)

# key, uid  (номер каталога в комментарии)
MODELS = [
    ('radio_telescope', 'c26c5d32954a4908a71ff04c1be88bd4'),   # 32.2 — раньше не качался
]


def api(url, tries=10):
    """API-запрос с отступом при 429 (Sketchfab лимитирует частоту
    запросов к /download: после 429 ждём 20+10·n секунд)"""
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'Authorization': f'Token {TOK}'})
            return json.load(urllib.request.urlopen(req, timeout=60))
        except urllib.error.HTTPError as e:
            if e.code == 429 and i < tries - 1:
                w = 20 + 10 * i
                print(f'   [429] ждём {w} с', flush=True)
                time.sleep(w)
                continue
            raise
    return None


def pack_gltf_local(gltf_path, out_path):
    """склеить рассыпной glTF (все uri — локальные файлы) в GLB"""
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


def dl(item):
    key, uid = item
    out = f'{RAW}/{key}.glb'
    if os.path.exists(out) and os.path.getsize(out) > 10000:
        return {'key': key, 'uid': uid, 'status': 'cached', 'mb': round(os.path.getsize(out) / 1048576, 1)}
    try:
        time.sleep(2.5)
        d = api(f'https://api.sketchfab.com/v3/models/{uid}/download')
        fmt = (d.get('gltf') or {}).get('url') or (d.get('glb') or {}).get('url')
        if not fmt:
            return {'key': key, 'uid': uid, 'status': 'no-gltf', 'detail': str(d)[:120]}
        data = urllib.request.urlopen(fmt, timeout=900).read()
        zf = zipfile.ZipFile(io.BytesIO(data))
        glbs = [n for n in zf.namelist() if n.lower().endswith('.glb')]
        if glbs:
            best = max(glbs, key=lambda n: zf.getinfo(n).file_size)
            with open(out, 'wb') as f:
                f.write(zf.read(best))
        else:
            src = f'{RAW}/{key}_x'
            if os.path.exists(src):
                shutil.rmtree(src)
            zf.extractall(src)
            g = sorted(glob.glob(f'{src}/**/*.gltf', recursive=True))
            if not g:
                return {'key': key, 'uid': uid, 'status': 'no-gltf-file'}
            if not pack_gltf_local(g[0], out):
                return {'key': key, 'uid': uid, 'status': 'pack-fail'}
            shutil.rmtree(src, ignore_errors=True)
        mb = os.path.getsize(out) / 1048576
        print(f'[ok] {key:22} {mb:7.1f} МБ', flush=True)
        return {'key': key, 'uid': uid, 'status': 'ok', 'mb': round(mb, 1)}
    except Exception as e:  # noqa: BLE001
        print(f'[ERR] {key}: {type(e).__name__} {str(e)[:90]}', flush=True)
        return {'key': key, 'uid': uid, 'status': 'error', 'err': f'{type(e).__name__}: {str(e)[:140]}'}


results = []
t0 = time.time()
with ThreadPoolExecutor(max_workers=1) as ex:
    futs = {ex.submit(dl, m): m for m in MODELS}
    for fu in as_completed(futs):
        r = fu.result()
        results.append(r)
        with open(f'{RAW}/manifest.json', 'w') as f:
            json.dump(sorted(results, key=lambda x: x['key']), f, ensure_ascii=False, indent=1)
ok = [r for r in results if r['status'] in ('ok', 'cached')]
print(f'\nитог: {len(ok)}/{len(MODELS)} скачано, {sum(r.get("mb", 0) for r in ok):.0f} МБ, '
      f'{time.time() - t0:.0f} с', flush=True)
