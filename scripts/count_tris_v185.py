#!/usr/bin/env python3
"""Подсчёт треугольников GLB-ассетов (JSON-чанк glTF: primitives→indices/POSITION)."""
import json, struct, sys, os

def tris(path):
    with open(path, 'rb') as f:
        data = f.read()
    if data[:4] != b'glTF':
        return None
    # header: magic(4) version(4) length(4)
    json_len = struct.unpack('<I', data[12:16])[0]
    js = json.loads(data[20:20 + json_len].decode('utf-8'))
    accessors = js.get('accessors', [])
    total = 0
    meshes = 0
    for mesh in js.get('meshes', []):
        for prim in mesh.get('primitives', []):
            idx = prim.get('indices')
            if idx is not None:
                total += accessors[idx]['count'] // 3
            else:
                pos = prim['attributes']['POSITION']
                total += accessors[pos]['count'] // 3
            meshes += 1
    return total, meshes

for p in sys.argv[1:]:
    r = tris(p)
    if r is None:
        print(f"{os.path.basename(p):34s} НЕ GLB")
    else:
        t, m = r
        print(f"{os.path.basename(p):34s} {t:>9,} трис ({m} мешей)")
