#!/usr/bin/env python3
# v236_glbjson.py — структура GLB без библиотек: JSON-чанк файла
# (атрибуты примитивов, узлы, масштабы, скины, материалы).
# Запуск: python3 -I scripts/v236_glbjson.py file.glb [file2.glb ...]
import json
import struct
import sys

for path in sys.argv[1:]:
    with open(path, 'rb') as f:
        magic, ver, length = struct.unpack('<III', f.read(12))
        clen, ctype = struct.unpack('<II', f.read(8))
        j = json.loads(f.read(clen))
    print('==', path.rsplit('/', 1)[-1], f'{length/1e6:.1f} МБ', 'ext:', j.get('extensionsUsed'))
    acc = j.get('accessors', [])
    mats = [m.get('name', '') for m in j.get('materials', [])]
    print('  материалы:', mats)
    skins = j.get('skins', [])
    print('  скинов:', len(skins), '| узлов:', len(j.get('nodes', [])), '| мешей:', len(j.get('meshes', [])))
    CT = {5120: 'i8', 5121: 'u8', 5122: 'i16', 5123: 'u16', 5125: 'u32', 5126: 'f32'}
    NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
    for ni, n in enumerate(j.get('nodes', [])):
        if 'mesh' not in n:
            continue
        m = j['meshes'][n['mesh']]
        sc = n.get('scale')
        tr = n.get('translation')
        print(f"  узел {ni} '{n.get('name','')}' mesh='{m.get('name','')}' skin={n.get('skin')} scale={sc} trans={tr} rot={bool(n.get('rotation'))} matrix={'matrix' in n}")
        for p in m['primitives']:
            at = p.get('attributes', {})
            desc = []
            for k in ('POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'):
                if k in at:
                    a = acc[at[k]]
                    desc.append(f"{k}:{CT.get(a['componentType'])}{'N' if a.get('normalized') else ''}x{NC.get(a.get('type'), '?')}({a['count']})")
            print('     прим.', mats[p['material']] if 'material' in p else '-', '|', ' '.join(desc), '| ext:', list(p.get('extensions', {}).keys()))
