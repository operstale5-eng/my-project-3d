#!/usr/bin/env python3
# v214_candidates.py — разбор лиственных кандидатов с диска:
# alphaMode (BLEND = риск «бумаги» в атласе), tris (FPS-бюджет массы),
# текстуры, node-scale. Без браузера — чистый разбор GLB JSON.
import struct, json, os

CANDS = [
    'tree_scan', 'tree_scan_lod', 'birch_twist', 'birch_twist_lod',
    'oak_group', 'oak_group_lod', 'oak_group_lod2', 'oak_scan_lod',
    'birch_sf', 'birch3_sf', 'oak_sf', 'birch_scan_lod',
    'pine_lod2',  # эталон массы (хвойный, лёгкий)
]

def parse(fn):
    raw = open(f'public/models/nature/{fn}.glb', 'rb').read()
    jlen = struct.unpack('<I', raw[12:16])[0]
    js = json.loads(raw[20:20 + jlen].decode('utf-8', 'ignore'))
    # трис: суммируем index-accessor count/3 (по мешам); если нет индексов — position/3
    accs = js['accessors']
    total_tris = 0
    mesh_info = []
    for m in js.get('meshes', []):
        for p in m.get('primitives', []):
            if 'indices' in p:
                total_tris += accs[p['indices']]['count'] // 3
            else:
                total_tris += accs[p['attributes']['POSITION']]['count'] // 3
    mats = []
    for i, mt in enumerate(js.get('materials', [])):
        pbr = mt.get('pbrMetallicRoughness', {})
        tex = bool(pbr.get('baseColorTexture'))
        mats.append(f"{mt.get('name','?')[:14]}:{mt.get('alphaMode','OPQ')[:4]}{'T' if tex else '!'}")
    ntex = len(js.get('images', []))
    scale = max((max(nd.get('scale', [0,0,0])) if nd.get('scale') else 0) for nd in js.get('nodes', [])) if js.get('nodes') else 0
    sz = os.path.getsize(f'public/models/nature/{fn}.glb')
    return fn, sz, total_tris, ntex, scale, mats

print(f"{'модель':18s} {'МБ':>6s} {'трис':>8s} {'текс':>4s} {'scale':>7s} материалы")
for fn in CANDS:
    try:
        n, sz, tris, ntex, scale, mats = parse(fn)
        print(f'{n:18s} {sz/1048576:6.1f} {tris:8d} {ntex:4d} {scale:7.1f} {" ".join(mats)[:80]}')
    except Exception as e:
        print(f'{n:18s} ERR {e}')
