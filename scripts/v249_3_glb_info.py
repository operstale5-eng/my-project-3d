#!/usr/bin/env python3
"""v249_3_glb_info.py — паспорт сырых GLB (sf_raw/v249_3): трисы, меши,
материалы, текстуры (макс. сторона), анимации/скины, bbox по POSITION
accessor'ам, источник Sketchfab. Вывод — таблица + info.json.
python -I scripts/v249_3_glb_info.py [каталог]"""
import json
import os
import struct
import sys

RAW = sys.argv[1] if len(sys.argv) > 1 else '/home/z/my-project/sf_raw/v249_3'
CT = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def img_size(buf, bv, img):
    """размер картинки из BIN (png/jpeg/webp)"""
    off = bv.get('byteOffset', 0) + (img.get('byteOffset', 0) if 'bufferView' in img else 0)
    d = buf[off:off + min(bv['byteLength'], 4096)]
    if d[:8] == b'\x89PNG\r\n\x1a\n':
        return struct.unpack('>II', d[16:24])
    if d[:2] == b'\xff\xd8':
        i = 2
        while i + 9 < len(d):
            if d[i] != 0xff:
                i += 1
                continue
            m = d[i + 1]
            if m in (0xc0, 0xc1, 0xc2):
                return struct.unpack('>HH', d[i + 7:i + 11])[::-1]
            i += 2 + struct.unpack('>H', d[i + 2:i + 4])[0]
        return (0, 0)
    if d[:4] == b'RIFF' and d[8:12] == b'WEBP':
        t = d[12:16]
        if t == b'VP8X':
            w = int.from_bytes(d[24:27], 'little') + 1
            h = int.from_bytes(d[27:30], 'little') + 1
            return (w, h)
        if t == b'VP8L':
            b = int.from_bytes(d[21:25], 'little')
            return ((b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1)
        if t == b'VP8 ':
            w, h = struct.unpack('<HH', d[26:30])
            return (w & 0x3fff, h & 0x3fff)
    return (0, 0)


def info(path):
    d = open(path, 'rb').read()
    jl = struct.unpack('<I', d[12:16])[0]
    js = json.loads(d[20:20 + jl].decode('utf-8'))
    bin_off = 20 + jl + 8
    buf = d[bin_off:]
    bvs = js.get('bufferViews', [])
    accs = js.get('accessors', [])
    tris = 0
    lo = [1e9] * 3
    hi = [-1e9] * 3
    for m in js.get('meshes', []):
        for p in m.get('primitives', []):
            if 'indices' in p:
                tris += accs[p['indices']]['count'] // 3
            else:
                tris += accs[p['attributes']['POSITION']]['count'] // 3
    for a in accs:
        if a.get('type') == 'VEC3' and a.get('min') and a.get('max'):
            for i in range(3):
                lo[i] = min(lo[i], a['min'][i])
                hi[i] = max(hi[i], a['max'][i])
    tex_max = 0
    tex_n = 0
    for im in js.get('images', []):
        if 'bufferView' in im and im['bufferView'] < len(bvs):
            w, h = img_size(buf, bvs[im['bufferView']], im)
            tex_n += 1
            tex_max = max(tex_max, w, h)
        elif 'uri' in im:
            tex_n += 1
    sz = [hi[i] - lo[i] for i in range(3)]
    return {
        'mb': round(len(d) / 1048576, 1),
        'tris': tris,
        'meshes': len(js.get('meshes', [])),
        'mats': len(js.get('materials', [])),
        'tex': tex_n,
        'tex_max': tex_max,
        'anims': len(js.get('animations', [])),
        'anim_names': [a.get('name', '')[:18] for a in js.get('animations', [])][:6],
        'skins': len(js.get('skins', [])),
        'morph': sum(1 for m in js.get('meshes', []) for p in m.get('primitives', []) if p.get('targets')),
        'size_xyz': [round(v, 2) for v in sz],
        'min_y': round(lo[1], 2),
        'src': (js.get('asset', {}).get('extras', {}) or {}).get('source', '')[:90],
    }


out = {}
print(f"{'key':22} {'MB':>6} {'tris':>8} {'msh':>4} {'mat':>3} {'tex':>3} {'max':>5} {'anm':>3} {'skn':>3} {'mrp':>3}  size x×y×z (м)      src")
for f in sorted(os.listdir(RAW)):
    if not f.endswith('.glb'):
        continue
    try:
        i = info(os.path.join(RAW, f))
    except Exception as e:  # noqa: BLE001
        print(f'{f[:-4]:22} ОШИБКА {type(e).__name__}: {str(e)[:80]}')
        continue
    out[f[:-4]] = i
    s = i['size_xyz']
    print(f"{f[:-4]:22} {i['mb']:6.1f} {i['tris']:8d} {i['meshes']:4d} {i['mats']:3d} {i['tex']:3d} {i['tex_max']:5d} "
          f"{i['anims']:3d} {i['skins']:3d} {i['morph']:3d}  {s[0]:6.2f}×{s[1]:5.2f}×{s[2]:6.2f}  {'ДА' if i['src'] else '—'}")
json.dump(out, open(os.path.join(RAW, 'info.json'), 'w'), ensure_ascii=False, indent=1)
