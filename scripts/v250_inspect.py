#!/usr/bin/env python3
"""v250_inspect.py — что внутри трёх новых GLB: bbox, анимации, меши, текстуры.
python -I scripts/v250_inspect.py"""
import json
import struct
import sys


def parse_glb(path):
    data = open(path, 'rb').read()
    assert data[:4] == b'glTF', 'не GLB'
    js_len = struct.unpack('<I', data[12:16])[0]
    js = json.loads(data[20:20 + js_len])
    return js


for key in ('c17', 'hm_airplane', 'polaris_850'):
    p = f'/home/z/my-project/sf_raw/v250/{key}.glb'
    js = parse_glb(p)
    print(f'=== {key} ===')
    print(' meshes:', len(js.get('meshes', [])), '| nodes:', len(js.get('nodes', [])), '| materials:', len(js.get('materials', [])), '| images:', len(js.get('images', [])))
    print(' animations:', [(a.get('name', '?')) for a in js.get('animations', [])][:12])
    # bbox по accessor'ам POSITION
    mn = [1e9] * 3
    mx = [-1e9] * 3
    for acc_i in {pr['attributes']['POSITION'] for m in js.get('meshes', []) for pr in m.get('primitives', [])}:
        acc = js['accessors'][acc_i]
        if 'min' in acc and 'max' in acc:
            for i in range(3):
                mn[i] = min(mn[i], acc['min'][i])
                mx[i] = max(mx[i], acc['max'][i])
    if mn[0] < 1e9:
        w = [mx[i] - mn[i] for i in range(3)]
        print(f' bbox: {w[0]:.2f} x {w[1]:.2f} x {w[2]:.2f}  (X-длина, Y-высота, Z-ширина); min={[round(v,2) for v in mn]}')
    # node-имена (первые 12) — искать колёса/двери/проп
    names = [n.get('name', '') for n in js.get('nodes', [])]
    print(' nodes[:14]:', names[:14])
    print(' scenes:', js.get('scenes', [{}])[0].get('nodes', [])[:10])
