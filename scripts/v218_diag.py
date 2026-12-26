#!/usr/bin/env python3
# v218 diag: (1) cablewagon_hq пропорции против cabDrop=3.05
# (2) an2 multi-material меши — потеря цвета в bakeExterior(mats[0])
import struct, json, sys

def glb_json(path):
    with open(path, 'rb') as f:
        data = f.read()
    if data[:4] != b'glTF':
        print(path, ': not GLB'); sys.exit(1)
    cl, ct = struct.unpack('<II', data[12:20])
    return json.loads(data[20:20+cl].decode('utf-8', errors='replace')), data

def mesh_stats(j, path):
    """bin-данные: внешний .bin ИЛИ BIN-чанк GLB"""
    uri = j['buffers'][0].get('uri', '')
    if uri.endswith('.bin'):
        with open(path.rsplit('.', 1)[0] + '.glb.bin', 'rb') as f:
            return f.read()
    with open(path, 'rb') as f:
        data = f.read()
    cl0 = struct.unpack('<I', data[12:16])[0]
    pos = 20 + cl0
    if pos + 8 > len(data):
        return b''
    bl, bt = struct.unpack('<II', data[pos:pos+8])
    return data[pos+8:pos+8+bl]

def acc_view(bin_chunk, acc, j):
    bv = j['bufferViews'][acc['bufferView']]
    start = bv.get('byteOffset', 0) + acc.get('byteOffset', 0)
    comp = acc.get('componentType', 5126)
    count = acc['count']
    import struct as st
    sizes = {5120:1, 5121:1, 5122:2, 5123:2, 5125:4, 5126:4}
    fmts = {5120:'b', 5121:'B', 5122:'h', 5123:'H', 5125:'i', 5126:'f'}
    n = {5120:1,5121:1,5122:1,5123:1,5125:1,5126:1}[comp]
    # POSITION vec3 float обычно
    itemsize = sizes[comp]*3
    end = start + count*itemsize
    import array
    a = array.array('f')
    a.frombytes(bin_chunk[start:end])
    return a

print('==== 1. CABIN (cablewagon_hq.glb) vs cabDrop=3.05 ====')
j, _ = glb_json('public/models/props/cablewagon_hq.glb')
bin_chunk = mesh_stats(j, 'public/models/props/cablewagon_hq.glb')
print('bin bytes:', len(bin_chunk), '| buffers:', j['buffers'][0].get('uri', '(embedded)'))
nodes = j['nodes']
def node_bbox(name):
    for ni, n in enumerate(nodes):
        if n.get('name') != name: continue
        if 'mesh' not in n: continue
        m = j['meshes'][n['mesh']]
        pts = []
        for prim in m['primitives']:
            if 'POSITION' not in prim['attributes']: continue
            acc = j['accessors'][prim['attributes']['POSITION']]
            a = acc_view(bin_chunk, acc, j)
            for i in range(0, len(a), 3):
                pts.append((a[i], a[i+1], a[i+2]))
        if not pts: return None
        xs=[p[0] for p in pts]; ys=[p[1] for p in pts]; zs=[p[2] for p in pts]
        return (min(xs),max(xs),min(ys),max(ys),min(zs),max(zs))
    return None

# полный bbox сцены: все меши всех узлов (с трансформами узлов не считаем —
# узлы Sketchfab обычно identity, проверим)
total = [node_bbox(n.get('name')) for n in nodes if 'mesh' in n]
total = [t for t in total if t]
if total:
    X0=min(t[0] for t in total); X1=max(t[1] for t in total)
    Y0=min(t[2] for t in total); Y1=max(t[3] for t in total)
    Z0=min(t[4] for t in total); Z1=max(t[5] for t in total)
    print(f'FULL bbox: X {X0:.2f}..{X1:.2f} ({X1-X0:.2f})  Y {Y0:.2f}..{Y1:.2f} ({Y1-Y0:.2f})  Z {Z0:.2f}..{Z1:.2f} ({Z1-Z0:.2f})')
    print('nodes transform check (non-identity):')
    for n in nodes:
        if 'matrix' in n or 'scale' in n or 'rotation' in n or ('translation' in n and n['translation'] != [0,0,0]):
            print('  ', n.get('name'), n.get('translation'), n.get('scale'), 'rot' if 'rotation' in n else '', 'matrix' if 'matrix' in n else '')
    for nm in ['cab', 'mount.1', 'suspension.1', 'door.1', 'window.1']:
        b = node_bbox(nm)
        if b: print(f'  {nm:14s} Y {b[2]:.3f}..{b[3]:.3f}  (h {b[3]-b[2]:.3f})  X {b[0]:.3f}..{b[1]:.3f}  Z {b[4]:.3f}..{b[5]:.3f}')
    # норм-масштаб k = max(1.9/x, 1.9/y, 1.6/z) по ПОЛНОМУ bbox
    x = X1-X0; y = Y1-Y0; z = Z1-Z0
    # с поворотом Y90 если x>z
    if x > z: x, z = z, x
    k = max(1.9/x, 1.9/y, 1.6/z)
    print(f'после поворота (x>{"z" if x>z else "z<x — нет"}) x={x:.2f} z={z:.2f}; k = max(1.9/{x:.2f}, 1.9/{y:.2f}, 1.6/{z:.2f}) = {k:.3f}')
    print(f'итог габарит: {x*k:.2f} x {y*k:.2f} x {z*k:.2f}  → ВЫСОТА корпуса {y*k:.2f} м при подвесе-канате 3.05')

print()
print('==== 2. AN2 multi-material меши ====')
j2, _ = glb_json('public/models/vehicles/an2.glb')
bin2 = mesh_stats(j2, 'public/models/vehicles/an2.glb')
mats = j2['materials']
def mat_color(mi):
    m = mats[mi]
    pbr = m.get('pbrMetallicRoughness', {})
    c = pbr.get('baseColorFactor', [1,1,1,1])
    return (c[0], c[1], c[2])
multi = 0
for mi, m in enumerate(mats):
    c = mat_color(mi)
    print(f'  mat[{mi:2d}] {m.get("name","?"):20s} rgb=({c[0]:.2f},{c[1]:.2f},{c[2]:.2f})')
print('meshes (node name: prim materials):')
for n in j2['nodes']:
    if 'mesh' not in n: continue
    m = j2['meshes'][n['mesh']]
    prims = m['primitives']
    mlist = [p.get('material', -1) for p in prims]
    # сколько вершин в каждом примитиве
    counts = []
    for p in prims:
        acc = j2['accessors'][p['attributes']['POSITION']]
        counts.append(acc['count'])
    flag = ' <<< MULTI' if len(set(mlist)) > 1 else ''
    if flag: multi += 1
    if flag or len(prims) > 1:
        print(f'  {n.get("name","?"):28s} prims={len(prims)} mats={mlist} vtx={counts}{flag}')
print('multi-material meshes:', multi)
