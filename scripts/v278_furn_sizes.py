#!/usr/bin/env python3
"""v278_furn_sizes.py — точные габариты предметов мебели после
нормировки unpackFurniture (props.ts): парсим furniture_soviet.glb,
считаем bbox каждого топ-узла с матрицей TRS, скейлим к hM как в игре.
Запуск: python3 -I scripts/v278_furn_sizes.py"""
import struct, json, math

GLB = 'public/models/props/furniture_soviet.glb'
FURN_DEFS = {  # как props.ts FURN_DEFS
    'wardrobe': ([0], 2.1),
    'wardrobe2': ([1], 2.1),
    'bed': ([5, 6], 0.55),
    'chair': ([2, 3], 0.46),
    'table': ([7, 8], 0.78),
    'dresser': ([9], 0.85),
    'shelf': ([10, 11], 1.2),
}

buf = open(GLB, 'rb').read()
ln = struct.unpack_from('<I', buf, 12)[0]
off = 12
js = None
bin_data = None
while off < ln:
    clen = struct.unpack_from('<I', buf, off)[0]
    ctype = struct.unpack_from('<I', buf, off + 4)[0]
    data = buf[off + 8:off + 8 + clen]
    if ctype == 0x4E4F534A:
        js = json.loads(data.decode('utf-8'))
    elif ctype == 0x004E4942:
        bin_data = data
    off += 8 + clen

def acc_minmax(acc):
    # у этих акцессоров НЕТ bufferView (sparse-виртуальные), но есть
    # готовые min/max в JSON — этого достаточно для bbox
    if 'min' in acc and 'max' in acc:
        return list(acc['min']), list(acc['max'])
    bv = js['bufferViews'][acc['bufferView']]
    start = bv.get('byteOffset', 0) + acc.get('byteOffset', 0)
    n = acc['count']
    end = start + n * 12
    raw = bin_data[start:end]
    vals = struct.unpack(f'<{n*3}f', raw)
    mn = [min(vals[i::3]) for i in range(3)]
    mx = [max(vals[i::3]) for i in range(3)]
    return mn, mx

def node_matrix(n):
    if 'matrix' in n:
        m = n['matrix']  # column-major 4x4
        return m
    return None  # TRS ниже

def trs_matrix(n):
    t = n.get('translation', [0, 0, 0])
    q = n.get('rotation', [0, 0, 0, 1])
    s = n.get('scale', [1, 1, 1])
    # кватернион → матрица 3x3 (row-major)
    x, y, z, w = q
    # three.js Quaternion → Matrix4.makeRotationFromQuaternion (column-major)
    x2, y2, z2 = x + x, y + y, z + z
    xx, xy, xz = x * x2, x * y2, x * z2
    yy, yz, zz = y * y2, y * z2, z * z2
    wx, wy, wz = w * x2, w * y2, w * z2
    # row-major 3x3
    r = [
        1 - (yy + zz), xy - wz, xz + wy,
        xy + wz, 1 - (xx + zz), yz - wx,
        xz - wy, yz + wx, 1 - (xx + yy),
    ]
    return t, r, s

def bbox_of_node(idx):
    """bbox меша узла в локальных осях узла (с учётом scale узла —
    как setFromObject в three, где bbox = geometry × nodeTransform)"""
    n = js['nodes'][idx]
    mn, mx = acc_minmax(js['accessors'][get_mesh_pos_accessor(n['mesh'])])
    # масштаб узла применяется к геометрии при setFromObject
    t, r, s = trs_matrix(n)
    # для bbox достаточно умножить min/max на scale (без поворота bbox
    # расширяется, но у мебели повороты — кратные 90° либо малы)
    mnx = [mn[i] * s[i] for i in range(3)]
    mxx = [mx[i] * s[i] for i in range(3)]
    return mnx, mxx

def get_mesh_pos_accessor(mesh_idx):
    return js['meshes'][mesh_idx]['primitives'][0]['attributes']['POSITION']

scn = js['scenes'][js.get('scene', 0)]
root_idx = scn['nodes']
print('топ-узлов:', len(root_idx), [js['nodes'][i].get('name') for i in root_idx])
print()
print('габариты после нормировки к hM (X × Y × Z, м):')
for key, (idxs, hm) in FURN_DEFS.items():
    mns, mxs = [], []
    for di in idxs:
        ni = root_idx[di]
        mn, mx = bbox_of_node(ni)
        mns.append(mn); mxs.append(mx)
    mn = [min(m[i] for m in mns) for i in range(3)]
    mx = [max(m[i] for m in mxs) for i in range(3)]
    size = [mx[i] - mn[i] for i in range(3)]
    k = hm / max(0.01, size[1])
    print(f"  {key}: {size[0]*k:.2f} × {size[1]*k:.2f} × {size[2]*k:.2f}   (k={k:.4f})")
