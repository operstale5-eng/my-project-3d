#!/usr/bin/env python3
"""v244_glb_tris.py — треугольники/вершины по сценам GLB (сколько стоит
каждая ёлка кита). Запуск: python3 -I scripts/v244_glb_tris.py <file.glb> [...]"""
import json
import struct
import sys


def accessor_len(js, ai):
    acc = js['accessors'][ai]
    return acc['count']


for path in sys.argv[1:]:
    raw = open(path, 'rb').read()
    _, _, length = struct.unpack('<III', raw[:12])
    off = 12
    js = None
    while off < length:
        clen, ctype = struct.unpack('<II', raw[off:off + 8])
        if ctype == 0x4E4F534A:
            js = json.loads(raw[off + 8:off + 8 + clen])
        off += 8 + clen
    nodes = js['nodes']
    meshes = js['meshes']

    def walk(ni, acc):
        n = nodes[ni]
        if 'mesh' in n:
            for p in meshes[n['mesh']]['primitives']:
                acc[0] += accessor_len(js, p['indices']) if 'indices' in p else accessor_len(js, p['attributes']['POSITION'])
                acc[1] += accessor_len(js, p['attributes']['POSITION'])
        for c in n.get('children', []):
            walk(c, acc)

    print('==', path)
    total = [0, 0]
    for i, s in enumerate(js.get('scenes', [])):
        acc = [0, 0]
        for ni in s['nodes']:
            walk(ni, acc)
        total[0] += acc[0]
        total[1] += acc[1]
        print(f"  scene {i} {s.get('name')}: {acc[0] // 3} трис, {acc[1]} вершин")
    print(f"  всего: {total[0] // 3} трис; draco: {'KHR_draco_mesh_compression' in js.get('extensionsUsed', [])}")
