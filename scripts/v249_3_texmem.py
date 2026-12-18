#!/usr/bin/env python3
"""v249_3_texmem.py — бюджет видеопамяти текстур новых моделей v249.3
(декодированные RGBA + мип-уровни ×1.33) по GLB из public/models.
python -I scripts/v249_3_texmem.py [файлы .done...] (без аргументов — все
.done, созданные для v249.3 — список NEW)"""
import glob
import json
import os
import struct
import sys

M = '/home/z/my-project/public/models'
NEW = ['xmas_tree_decorated', 'icicles', 'snow_pile', 'rock_snow', 'amanita', 'snow_bush',
       'residential_old', 'fire_lookout', 'carousel_xmas', 'grain_elevator', 'gas_station_soviet',
       'garages_soviet', 'old_pier', 'substation_soviet', 'shop_soviet', 'meteo_station',
       'ski_gondola_station', 'vault_door', 'bus_stop_soviet', 'park_bench', 'furniture_soviet',
       'industrial_set', 'farm_set', 'snowman', 'traffic_cones', 'dnepr_sidecar', 'fisher_boat',
       'an2', 'paramotor', 'raven', 'seagull', 'fox_standing', 'boar_anim', 'drone',
       'backpack_soviet', 'flashlight_soviet', 'knife_hunting', 'landmine', 'fishing_rod']


def img_size(d, o, n):
    t = d[o:o + min(n, 4096)]
    if t[:8] == b'\x89PNG\r\n\x1a\n':
        return struct.unpack('>II', t[16:24])
    if t[:2] == b'\xff\xd8':
        i = 2
        while i + 9 < len(t):
            if t[i] != 0xff:
                i += 1
                continue
            if t[i + 1] in (0xc0, 0xc1, 0xc2):
                return struct.unpack('>HH', t[i + 7:i + 11])
            i += 2 + struct.unpack('>H', t[i + 2:i + 4])[0]
        return (0, 0)
    if t[:4] == b'RIFF' and t[8:12] == b'WEBP':
        k = t[12:16]
        if k == b'VP8X':
            return (int.from_bytes(t[24:27], 'little') + 1, int.from_bytes(t[27:30], 'little') + 1)
        if k == b'VP8L':
            b = int.from_bytes(t[21:25], 'little')
            return ((b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1)
        if k == b'VP8 ':
            w, h = struct.unpack('<HH', t[26:30])
            return (w & 0x3fff, h & 0x3fff)
    return (0, 0)


def audit(path):
    d = open(path, 'rb').read()
    cl = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20 + cl].decode('utf-8'))
    bvs = j.get('bufferViews', [])
    base = 20 + cl + 8
    px = 0
    tex = []
    seen = set()
    for im in j.get('images', []):
        bvi = im.get('bufferView')
        if bvi is None or bvi in seen:
            continue
        seen.add(bvi)
        bv = bvs[bvi]
        o = base + bv.get('byteOffset', 0)
        w, h = img_size(d, o, bv['byteLength'])
        px += w * h
        tex.append(f'{w}x{h}')
    return len(tex), px, tex


files = sys.argv[1:] or [glob.glob(f'{M}/*/{k}.glb')[0] for k in NEW if glob.glob(f'{M}/*/{k}.glb')]
tot = 0
print(f"{'модель':22} {'текс':>4} {'MPix':>7} {'VRAM МБ':>8}  размеры")
for f in files:
    n, px, tex = audit(f)
    mb = px * 4 * 1.33 / 1048576
    tot += mb
    print(f"{os.path.basename(f)[:-4]:22} {n:4d} {px / 1e6:7.1f} {mb:8.1f}  {' '.join(tex[:6])}")
print(f'ИТОГО VRAM текстур: {tot:.0f} МБ ({len(files)} моделей)')
