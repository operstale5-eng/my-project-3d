#!/usr/bin/env python3
# v215_candidates.py — разбор ВСЕХ деревьев из v178-файла (кроме «этих»
# birch3_sf — юзер просил удалить): tris/alphaMode/текстуры/анимация.
# Решает: кто пойдёт в массу (легко+cutout), кто героями (тяжело),
# кто в аним-рощи (клипы ветра).
import struct, json, os

CANDS = [
    # из v178 «Сканы-деревья» (кроме уже в ките oak_scan/pine_scan)
    'birch_scan', 'birch_scan_lod', 'oak_group', 'oak_group_lod', 'oak_group_lod2',
    'tree_scan', 'tree_scan_lod', 'birch_twist', 'birch_twist_lod',
    # из v178 «Анимированные деревья» (сняты v212 как «бумажные»)
    'oak_wind', 'blossom_wind', 'node_oak_wind', 'node_tree_wind',
    # «эти» (эталон для сравнения — юзер просил удалить)
    'birch3_sf',
]

def parse(fn):
    raw = open(f'public/models/nature/{fn}.glb', 'rb').read()
    jlen = struct.unpack('<I', raw[12:16])[0]
    js = json.loads(raw[20:20 + jlen].decode('utf-8', 'ignore'))
    accs = js['accessors']
    total_tris = 0
    for m in js.get('meshes', []):
        for p in m.get('primitives', []):
            if 'indices' in p:
                total_tris += accs[p['indices']]['count'] // 3
            else:
                total_tris += accs[p['attributes']['POSITION']]['count'] // 3
    mats = []
    for mt in js.get('materials', []):
        pbr = mt.get('pbrMetallicRoughness', {})
        tex = 'T' if pbr.get('baseColorTexture') else '!'
        mats.append(f"{mt.get('name','?')[:12]}:{mt.get('alphaMode','OPQ')[:4]}{tex}")
    ntex = len(js.get('images', []))
    anims = [c.get('name', '?')[:18] for c in js.get('animations', [])]
    sz = os.path.getsize(f'public/models/nature/{fn}.glb')
    return fn, sz, total_tris, ntex, anims, mats

print(f"{'модель':16s} {'МБ':>6s} {'трис':>8s} {'ткс':>4s} анимации / материалы")
for fn in CANDS:
    try:
        n, sz, tris, ntex, anims, mats = parse(fn)
        an = ','.join(anims) if anims else '—'
        print(f'{n:16s} {sz/1048576:6.2f} {tris:8d} {ntex:4d} {an[:34]:34s} {" ".join(mats)[:72]}')
    except Exception as e:
        print(f'{n:16s} ERR {e}')
