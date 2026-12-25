#!/usr/bin/env python3
"""v249_pack_x.py — второй проход: склеить все рассыпные glTF-папки
sf_raw/v249/*_x в .glb (исправляет порядок объявлений v249_sf_download:
там pack_gltf_local был определён ниже цикла → NameError).
python -I scripts/v249_pack_x.py"""
import base64
import json
import os
import shutil
import struct
import sys
import glob

RAW = '/home/z/my-project/sf_raw/v249'
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))


def pack_gltf_local(gltf_path, out_path):
    js = json.load(open(gltf_path, encoding='utf-8'))
    base = os.path.dirname(gltf_path)

    def read_uri(uri):
        if uri.startswith('data:'):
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
    with open(out_path + '.part', 'wb') as f:
        f.write(b'glTF' + struct.pack('<II', 2, total))
        f.write(struct.pack('<I4s', len(js_bytes), b'JSON') + js_bytes)
        f.write(struct.pack('<I4s', len(blob), b'BIN\x00') + bytes(blob))
    os.rename(out_path + '.part', out_path)
    return True


# анимированные (Draco нельзя): качалка/олень/заяц/бабочка
ANIM = {'pumpjack', 'elk_anim', 'hare_anim', 'butterfly'}

packed = 0
for src in sorted(glob.glob(f'{RAW}/*_x')):
    key = os.path.basename(src)[:-2]
    out = f'{RAW}/{key}.glb'
    if os.path.exists(out) and os.path.getsize(out) > 10000:
        continue
    gltf = sorted(glob.glob(f'{src}/**/*.gltf', recursive=True))
    if not gltf:
        print(f'[нет .gltf] {key}')
        continue
    try:
        pack_gltf_local(gltf[0], out)
        sz = os.path.getsize(out) / 1048576
        # треугольники
        d = open(out, 'rb').read()
        jl = struct.unpack('<I', d[12:16])[0]
        js = json.loads(d[20:20 + jl])
        tris = 0
        for m in js.get('meshes', []):
            for p in m.get('primitives', []):
                i = p.get('indices')
                if i is not None:
                    tris += js['accessors'][i]['count'] // 3
        anims = len(js.get('animations', []))
        print(f'[ok] {key:16} {sz:7.1f} МБ  tris={tris:>8,}  anims={anims}')
        packed += 1
        shutil.rmtree(src, ignore_errors=True)
    except Exception as e:  # noqa: BLE001
        print(f'[ERR] {key}: {type(e).__name__} {str(e)[:80]}')

print(f'\nсклеено: {packed}')
# итог по всем glb
total = sum(os.path.getsize(f) for f in glob.glob(f'{RAW}/*.glb'))
print(f'всего glb: {len(glob.glob(f"{RAW}/*.glb"))}, {total / 1048576:.0f} МБ')
