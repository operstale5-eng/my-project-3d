#!/usr/bin/env python3
# v245_sky_report.py — разбор скачанных glTF (луна, Млечный Путь):
# сцены, размеры, материалы, текстуры, полигоны. Данные — из
# /tmp/w245 (архивы Sketchfab распакованы туда).
import json, os, struct, sys

def read_gltf(path):
    d = json.load(open(path, encoding='utf-8'))
    base = os.path.dirname(path)
    bin_path = os.path.join(base, d.get('buffers', [{}])[0].get('uri', 'scene.bin'))
    bin_size = os.path.getsize(bin_path) if os.path.exists(bin_path) else 0
    return d, bin_size

def tris(d):
    total = 0
    per = []
    for m in d.get('meshes', []):
        for p in m.get('primitives', []):
            n = 0
            for attr in ('indices',):
                pass
            idx = p.get('indices')
            if idx is not None:
                acc = d['accessors'][idx]
                n = acc.get('count', 0) // 3
            else:
                acc = d['accessors'][p['attributes']['POSITION']]
                n = acc.get('count', 0) // 3
            total += n
            per.append((m.get('name', '?'), n))
    return total, per

for name, path in [('ЛУНА NASA CGI Moon Kit', '/tmp/w245/moon/scene.gltf'),
                   ('МЛЕЧНЫЙ ПУТЬ (панорама)', '/tmp/w245/milky/scene.gltf')]:
    print('=' * 60)
    print(name)
    d, binsz = read_gltf(path)
    print('  сцен:', len(d.get('scenes', [])), '| узлов:', len(d.get('nodes', [])),
          '| мешей:', len(d.get('meshes', [])), '| материалов:', len(d.get('materials', [])),
          '| текстур:', len(d.get('images', [])), '| bin:', round(binsz / 1e6, 1), 'МБ')
    t, per = tris(d)
    print('  треугольников:', t)
    for mn, n in per[:6]:
        print('    меш', mn, n, 'трис')
    for i, im in enumerate(d.get('images', [])):
        print('    image', i, im.get('uri', ''), 'mime:', im.get('mimeType', ''))
    for mn in d.get('materials', []):
        print('    материал:', mn.get('name'), '| doubleSided:', mn.get('doubleSided'),
              '| emissive:', mn.get('emissiveFactor'))
    # размеры сцены (боксы узлов)
    for n in d.get('nodes', [])[:8]:
        print('    узел:', n.get('name'), '| scale:', n.get('scale'), '| mesh:', n.get('mesh'))
