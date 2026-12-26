#!/usr/bin/env python3
"""v247: прочитать буферы GLB/glTF «как есть» и показать первые значения каждого
аксессора (позиции/нормали/UV) + радиусы. Это независимая проверка того, что
видит three.js. python -I scripts/v247_glb_raw.py <file.glb|scene.gltf>"""
import base64
import json
import math
import os
import struct
import sys


def load(path):
    if path.endswith('.glb'):
        data = open(path, 'rb').read()
        clen, _ = struct.unpack('<II', data[12:20])
        js = json.loads(data[20:20 + clen])
        boff = 20 + clen
        _blen, _ = struct.unpack('<II', data[boff:boff + 8])
        blob = data[boff + 8:]
    else:
        js = json.load(open(path))
        b = js['buffers'][0]
        uri = b.get('uri')
        if uri and uri.startswith('data:'):
            blob = base64.b64decode(uri.split(',', 1)[1])
        else:
            blob = open(os.path.join(os.path.dirname(path), uri), 'rb').read()
    return js, blob


CT = {5120: ('b', 1), 5121: ('B', 1), 5122: ('h', 2), 5123: ('H', 2), 5125: ('I', 4), 5126: ('f', 4)}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def acc(js, blob, i):
    a = js['accessors'][i]
    bv = js['bufferViews'][a['bufferView']]
    fmt, sz = CT[a['componentType']]
    n = NC[a['type']]
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    stride = bv.get('byteStride') or sz * n
    out = []
    for k in range(a['count']):
        o = off + k * stride
        out.append(struct.unpack_from('<' + fmt * n, blob, o))
    return out


def main():
    js, blob = load(sys.argv[1])
    print('extensionsUsed:', js.get('extensionsUsed'))
    for mi, m in enumerate(js.get('meshes', [])[:6]):
        for pi, p in enumerate(m['primitives']):
            print(f'mesh {mi} «{m.get("name")}» prim {pi}: attrs={list(p["attributes"])} '
                  f'ext={list(p.get("extensions", {}))} mat={p.get("material")}')
            for name, ai in p['attributes'].items():
                if 'extensions' in p:
                    print('   (draco — атрибуты в extension, сырые не читаются)')
                    break
                a = js['accessors'][ai]
                v = acc(js, blob, ai)
                bad = sum(1 for t in v for x in t if math.isnan(x) or abs(x) > 1e6)
                r = [math.sqrt(t[0] ** 2 + t[1] ** 2 + t[2] ** 2) for t in v] if len(v[0]) == 3 and name == 'POSITION' else None
                print(f'   {name}: count={a["count"]} bad={bad} first={v[0]} second={v[1] if len(v) > 1 else None}'
                      + (f' r=[{min(r):.3f},{max(r):.3f}]' if r else '')
                      + f' min={a.get("min")} max={a.get("max")}')
            if len(m['primitives']) > 1 and pi >= 1:
                break
    for i, im in enumerate(js.get('images', [])):
        print('image', i, im.get('mimeType'), 'bufferView' if 'bufferView' in im else im.get('uri'))
    for i, s in enumerate(js.get('samplers', [])):
        print('sampler', i, s)


if __name__ == '__main__':
    main()
