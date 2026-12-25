#!/usr/bin/env python3
"""Шаг 1: JSON-чанки GLB (asset.extras) для сырых моделей — лёгкий разбор без мета-чанков."""
import json, struct, os, re, hashlib, sys

CACHE = '/home/z/my-project/cache'

def glb_json_chunk(path):
    with open(path, 'rb') as fh:
        magic, ver, length = struct.unpack('<III', fh.read(12))
        if magic != 0x46546C67:
            return None
        pos = 12
        while pos < length:
            clen, ctype = struct.unpack('<II', fh.read(8))
            pos += 8
            chunk = fh.read(clen)
            pos += clen
            if ctype == 0x4E4F534A:
                return json.loads(chunk.decode('utf-8', 'replace'))
    return None

targets = []
for sub, names in [('v145raw', ['jeep', 'buggy', 'moto', 'pickup', 'truck', 'spare_jeep', 'spare_moto', 'spare_pickup', 'spare_truck']),
                   ('v150raw', ['bike', 'bikeQ13', 'boat', 'boatQ15', 'boat_dec', 'rowboat'])]:
    for n in names:
        p = f'{CACHE}/{sub}/{n}.glb'
        if os.path.exists(p):
            targets.append((sub, n, p))

for sub, n, p in targets:
    size = os.path.getsize(p)
    md5 = hashlib.md5(open(p, 'rb').read()).hexdigest()
    try:
        j = glb_json_chunk(p)
    except Exception as e:
        print(f'{sub}/{n}: size={size} md5={md5} JSON-ERROR {e}')
        continue
    if j is None:
        print(f'{sub}/{n}: size={size} md5={md5} NO-GLB-MAGIC')
        continue
    asset = j.get('asset', {})
    extras = asset.get('extras', {})
    gen = (asset.get('generator') or '')[:70]
    print(f'== {sub}/{n}: size={size} md5={md5}')
    print(f'   generator: {gen!r}')
    if extras:
        print(f'   asset.extras: {json.dumps(extras, ensure_ascii=False)[:700]}')
    tx = j.get('extras', {})
    if tx:
        print(f'   scene.extras: {json.dumps(tx, ensure_ascii=False)[:400]}')
    s = json.dumps(j)
    hashes = sorted(set(re.findall(r'\b[0-9a-f]{32}\b', s)))
    if hashes:
        print(f'   32-hex: {hashes[:8]}')
    if not extras and not tx and not hashes:
        print('   (нет источников в JSON)')
