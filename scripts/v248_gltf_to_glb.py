#!/usr/bin/env python3
"""v248_gltf_to_glb.py — превращает .gltf + include-файлы PolyHaven
в единый самодостаточный .glb: текстуры вкладываются как bufferView
(image mimeType по расширению), URI заменяются на индексы. Используется
из v248_download_ph.py (pack_gltf)."""
import base64
import json
import os
import struct
import subprocess
import urllib.request


def _fetch(url, dst, ua):
    if os.path.exists(dst) and os.path.getsize(dst) > 0:
        return True
    req = urllib.request.Request(url, headers={'User-Agent': ua})
    try:
        with urllib.request.urlopen(req, timeout=240) as r, open(dst + '.part', 'wb') as f:
            while True:
                b = r.read(1 << 20)
                if not b:
                    break
                f.write(b)
        os.rename(dst + '.part', dst)
        return True
    except Exception:  # noqa: BLE001
        if os.path.exists(dst + '.part'):
            os.remove(dst + '.part')
        return False


MIME = {'.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp'}


def pack_gltf(slug, entry, out_path, ua):
    """entry — словарь gltf-описания PH с url/include. Возвращает 'ok'/'cached'/'fail'."""
    if os.path.exists(out_path) and os.path.getsize(out_path) > 0:
        return 'cached'
    tmp = out_path + '.src'
    os.makedirs(tmp, exist_ok=True)
    # 1. главный .gltf
    gltf_path = os.path.join(tmp, 'model.gltf')
    if not _fetch(entry['url'], gltf_path, ua):
        return 'fail'
    with open(gltf_path, 'rb') as f:
        data = f.read()
    # 2. .bin (если есть)
    js = json.loads(data.decode('utf-8', 'replace'))
    bins = []
    for b in js.get('buffers', []):
        uri = b.get('uri', '')
        if uri.startswith('data:'):
            b64 = uri.split(',', 1)[1]
            bins.append(base64.b64decode(b64))
        else:
            name = uri.split('/')[-1]
            p = os.path.join(tmp, name)
            inc = (entry.get('include') or {}).get(uri) or (entry.get('include') or {}).get('textures/' + name)
            url = inc['url'] if inc else entry['url'].rsplit('/', 1)[0] + '/' + uri
            if not _fetch(url, p, ua):
                return 'fail'
            with open(p, 'rb') as f:
                bins.append(f.read())
            b['uri'] = None
    # 3. текстуры -> data URI не нужны: вкладываем как bufferView
    images = js.get('images', [])
    new_views = []
    for img in images:
        uri = img.get('uri', '')
        if uri.startswith('data:'):
            raw = base64.b64decode(uri.split(',', 1)[1])
            ext = '.png' if img.get('mimeType', '').endswith('png') else '.jpg'
        else:
            name = uri.split('/')[-1]
            p = os.path.join(tmp, name)
            inc = (entry.get('include') or {}).get(uri) or (entry.get('include') or {}).get('textures/' + name)
            url = inc['url'] if inc else entry['url'].rsplit('/', 1)[0] + '/' + uri
            if not _fetch(url, p, ua):
                return 'fail'
            with open(p, 'rb') as f:
                raw = f.read()
            ext = os.path.splitext(name)[1].lower()
        js.setdefault('bufferViews', []).append({
            'buffer': 0, 'byteOffset': 0, 'byteLength': len(raw)})  # offset заполним ниже
        img.pop('uri', None)
        img['bufferView'] = len(js['bufferViews']) - 1
        img['mimeType'] = MIME.get(ext, 'image/jpeg')
        new_views.append((len(js['bufferViews']) - 1, raw))
    # 4. собрать единый binary: buffers[0] + все картинки
    blob = bytearray(bins[0] if bins else b'')
    if not bins:
        js['buffers'] = [{'byteLength': 0}]
    js['buffers'][0]['byteLength'] = len(blob)
    js['buffers'][0].pop('uri', None)
    # выравнивание 4 байта
    for view_idx, raw in new_views:
        while len(blob) % 4:
            blob += b'\x00'
        js['bufferViews'][view_idx]['byteOffset'] = len(blob)
        js['bufferViews'][view_idx]['byteLength'] = len(raw)
        blob += raw
    js['buffers'][0]['byteLength'] = len(blob)
    # 5. GLB
    js_bytes = json.dumps(js, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    while len(js_bytes) % 4:
        js_bytes += b' '
    total = 12 + 8 + len(js_bytes) + 8 + len(blob)
    with open(out_path + '.part', 'wb') as f:
        f.write(b'glTF' + struct.pack('<II', 2, total))
        f.write(struct.pack('<I4s', len(js_bytes), b'JSON') + js_bytes)
        f.write(struct.pack('<I4s', len(blob), b'BIN\x00') + bytes(blob))
    os.rename(out_path + '.part', out_path)
    subprocess.run(['rm', '-rf', tmp])
    return 'ok'
