#!/usr/bin/env python3
"""v249_3_glbnodes.py — размеры мешей GLB по узлам (min/max акцессоров
× матрицы узлов): ищет «мусорные» меши-невидимки, из-за которых bbox
модели в разы больше видимой геометрии (dnepr: 160 м вместо 2 м).
python -I scripts/v249_3_glbnodes.py файл.glb"""
import json
import struct
import sys


def mul(a, b):
    return [sum(a[i * 4 + k] * b[k * 4 + j] for k in range(4)) for i in range(4) for j in range(4)]


d = open(sys.argv[1], 'rb').read()
cl = struct.unpack('<I', d[12:16])[0]
j = json.loads(d[20:20 + cl].decode('utf-8'))
I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
rows = []


def walk(ni, parent):
    n = j['nodes'][ni]
    if 'matrix' in n:
        m = n['matrix']
    else:
        t = n.get('translation', [0, 0, 0])
        s = n.get('scale', [1, 1, 1])
        q = n.get('rotation', [0, 0, 0, 1])
        x, y, z, w = q
        r = [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 0,
             2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 0,
             2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y), 0, 0, 0, 0, 1]
        m = mul(r + t + [1], [s[0], 0, 0, 0, 0, s[1], 0, 0, 0, 0, s[2], 0, 0, 0, 0, 1])
    m = mul(m, parent)
    if 'mesh' in n:
        for p in j['meshes'][n['mesh']]['primitives']:
            a = j['accessors'][p['attributes']['POSITION']]
            lo, hi = a.get('min', [0, 0, 0]), a.get('max', [0, 0, 0])
            pts = [[lo[0] if i & 1 else hi[0], lo[1] if i & 2 else hi[1], lo[2] if i & 4 else hi[2]] for i in range(8)]
            w = [[sum(m[c * 4 + r] * pt[r] for r in range(3)) + m[c * 4 + 3] for c in range(3)] for pt in pts]
            mn = [min(p[c] for p in w) for c in range(3)]
            mx = [max(p[c] for p in w) for c in range(3)]
            rows.append((max(mx[c] - mn[c] for c in range(3)), n.get('name', '?'), j['meshes'][n['mesh']].get('name', '?'),
                         len(j['meshes'][n['mesh']]['primitives']), a['count'], [round(v, 2) for v in mn], [round(v, 2) for v in mx]))
    for c in n.get('children', []):
        walk(c, m)


for r in j['scenes'][j.get('scene', 0)]['nodes']:
    walk(r, I)
rows.sort(key=lambda r: -r[0])
for sz, nn, mn_, np_, cnt, lo, hi in rows[:int(sys.argv[2]) if len(sys.argv) > 2 else 12]:
    print(f'{sz:9.2f} м  node «{nn[:28]}» mesh «{str(mn_)[:24]}» примитивов {np_} верт {cnt}  min {lo} max {hi}')
