#!/usr/bin/env python3
"""v253-аудит: какие GLB-модели игры несут EXT_mesh_gpu_instancing
(InstancedMesh) — их НЕЛЬЗЯ клеить mergeStaticGroup как обычные меши:
клон геометрии теряет матрицы экземпляров. Плюс сводка по каждому файлу:
меши, примитивы, материалы, текстуры, вершины/треугольники, анимации,
скины, морфы. Читает только JSON-чанк GLB (без распаковки)."""
import json
import struct
import sys
import os
import glob


def glb_json(path):
    try:
        with open(path, 'rb') as f:
            magic, ver, length = struct.unpack('<III', f.read(12))
            if magic != 0x46546C67:
                return None
            clen, ctype = struct.unpack('<II', f.read(8))
            if ctype == 0x4E4F534A:
                return json.loads(f.read(clen).decode('utf-8', 'replace'))
            # JSON не первым чанком — идём по чанкам
            while f.tell() < length - 8:
                clen, ctype = struct.unpack('<II', f.read(8))
                data = f.read(clen)
                if ctype == 0x4E4F534A:
                    return json.loads(data.decode('utf-8', 'replace'))
    except Exception as e:  # noqa
        return {'_err': str(e)}
    return None


def tris_of(g, prim):
    acc = g['accessors'][prim['indices']] if 'indices' in prim else None
    if acc is not None:
        return acc['count'] // 3
    return g['accessors'][prim['attributes']['POSITION']]['count'] // 3


def main():
    root = sys.argv[1] if len(sys.argv) > 1 else '/home/z/my-project/public/models'
    only = sys.argv[2:]  # необязательные подстроки фильтра
    rows = []
    for p in sorted(glob.glob(os.path.join(root, '**', '*.glb'), recursive=True)):
        if only and not any(o in p for o in only):
            continue
        g = glb_json(p)
        if not g or '_err' in g:
            rows.append((p, 'ERR', (g or {}).get('_err', 'not glb')))
            continue
        ext_used = g.get('extensionsUsed', [])
        inst = 'EXT_mesh_gpu_instancing' in ext_used
        n_inst = sum(1 for n in g.get('nodes', []) if 'EXT_mesh_gpu_instancing' in n.get('extensions', {}))
        inst_total = 0
        for n in g.get('nodes', []):
            ia = n.get('extensions', {}).get('EXT_mesh_gpu_instancing', {}).get('attributes', {})
            if 'TRANSLATION' in ia:
                cnt = g['accessors'][ia['TRANSLATION']]['count'] if isinstance(ia['TRANSLATION'], int) else 0
                inst_total += cnt
        tris = sum(tris_of(g, pr) for m in g.get('meshes', []) for pr in m.get('primitives', []))
        verts = sum(g['accessors'][pr['attributes']['POSITION']]['count']
                    for m in g.get('meshes', []) for pr in m.get('primitives', []))
        skins = len(g.get('skins', []))
        anims = len(g.get('animations', []))
        morphs = sum(1 for m in g.get('meshes', []) for pr in m.get('primitives', [])
                     if pr.get('targets'))
        has_color = any('COLOR_0' in pr.get('attributes', {}) for m in g.get('meshes', []) for pr in m.get('primitives', []))
        unlit = 'KHR_materials_unlit' in ext_used
        rows.append((os.path.relpath(p, root), 'OK', dict(
            meshes=len(g.get('meshes', [])), prims=sum(len(m.get('primitives', [])) for m in g.get('meshes', [])),
            mats=len(g.get('materials', [])), tex=len(g.get('textures', [])), imgs=len(g.get('images', [])),
            verts=verts, tris=tris, anims=anims, skins=skins, morphs=morphs,
            inst=inst, inst_nodes=n_inst, inst_total=inst_total, color=has_color, unlit=unlit,
            ext=ext_used, mb=round(os.path.getsize(p) / 1048576, 2))))

    tot_tris = 0
    print(f"{'файл':52s} {'МБ':>6s} {'меш':>4s} {'прим':>4s} {'мат':>4s} {'текс':>4s} {'верш':>8s} {'трис':>8s} {'аним':>4s} {'скин':>4s} {'морф':>4s} {'инст':>4s} {'VC':>2s} флаги")
    for name, st, d in rows:
        if st != 'OK':
            print(f'{name:52s} {d}')
            continue
        tot_tris += d['tris']
        flag = ''
        if d['inst']:
            flag += f" INST×{d['inst_total']}(!)"
        if d['skins']:
            flag += ' SKIN'
        if d['morphs']:
            flag += ' MORPH'
        if d['color']:
            flag += ' COLOR'
        print(f"{name:52s} {d['mb']:6.2f} {d['meshes']:4d} {d['prims']:4d} {d['mats']:4d} {d['tex']:4d} {d['verts']:8d} {d['tris']:8d} {d['anims']:4d} {d['skins']:4d} {d['morphs']:4d} {d['inst_nodes']:4d} {'да' if d['color'] else '—':>2s} {flag}")
    print('ИТОГО треугольников (по одному экземпляру каждой модели):', tot_tris)


if __name__ == '__main__':
    main()
