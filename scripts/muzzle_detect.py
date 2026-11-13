#!/usr/bin/env python3
# v80: ГЕОМЕТРИЧЕСКОЕ определение направления дула (VLM сомнителен):
# ствол — тонкая часть вдоль оси X (дульный край тонкий, казённый
# край с прикладом — толстый). Бин по X, меряем толщину сечения:
# край, где сечение остаётся тонким = ДУЛО.
import struct, json, glob, os
import numpy as np

def load_glb(path):
    data = open(path, 'rb').read()
    total = struct.unpack('<I', data[8:12])[0]
    json_len = struct.unpack('<I', data[12:16])[0]
    gltf = json.loads(data[20:20 + json_len])
    off = 20 + json_len
    chunks = {}
    while off < total - 8:
        clen, ctype = struct.unpack('<II', data[off:off + 8])
        chunks[ctype] = data[off + 8:off + 8 + clen]
        off += 8 + clen
    return gltf, chunks.get(0x004E4942, b'')

def qmat(q):
    x, y, z, w = q
    return np.array([
        [1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)],
        [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)],
        [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)],
    ])

def verts(path):
    gltf, bindata = load_glb(path)
    nodes = gltf.get('nodes', [])
    roots = gltf.get('scenes', [{}])[gltf.get('scene', 0)].get('nodes', [])
    world = {}
    def nmat(n):
        m = np.eye(4)
        if 'scale' in n: m = m @ np.diag([*n['scale'], 1.0])
        if 'rotation' in n:
            r = np.eye(4); r[:3, :3] = qmat(n['rotation']); m = m @ r
        if 'translation' in n:
            t = np.eye(4); t[:3, 3] = n['translation']; m = m @ t
        return m
    def rec(i, pm):
        m = pm @ nmat(nodes[i])
        world[i] = m
        for c in nodes[i].get('children', []): rec(c, m)
    for r in roots: rec(r, np.eye(4))
    out = []
    for i, n in enumerate(nodes):
        if 'mesh' not in n: continue
        for prim in gltf['meshes'][n['mesh']]['primitives']:
            acc = gltf['accessors'][prim['attributes']['POSITION']]
            bv = gltf['bufferViews'][acc['bufferView']]
            start = bv.get('byteOffset', 0) + acc.get('byteOffset', 0)
            arr = np.frombuffer(bindata, dtype='<f4', count=acc['count'] * 3, offset=start).reshape(-1, 3)
            w = arr @ world[i][:3, :3].T + world[i][:3, 3]
            out.append(w)
    return np.vstack(out)

def muzzle_side(P):
    """дульный край = край X, где сечение ТОНКОЕ; толстый край = приклад"""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    NB = 24
    x0, x1 = x.min(), x.max()
    edges = np.linspace(x0, x1, NB + 1)
    thick = []
    for i in range(NB):
        m = (x >= edges[i]) & (x < edges[i + 1])
        if not m.any():
            thick.append(np.nan); continue
        # толщина: полувысота + полуширина сечения
        thick.append(0.5 * (np.ptp(y[m]) + np.ptp(z[m])))
    thick = np.array(thick)
    tmax = np.nanmax(thick)
    # края: первые/последние не-NaN бины
    valid = np.where(~np.isnan(thick))[0]
    left = thick[valid[0]:valid[0] + 3].max()
    right = thick[valid[-1] - 2:valid[-1] + 1].max()
    # дульный край тонкий ОТНОСИТЕЛЬНО максимума
    tl = left / tmax
    tr = right / tmax
    if tl < 0.45 and tr >= 0.45: return 'LEFT', tl, tr
    if tr < 0.45 and tl >= 0.45: return 'RIGHT', tl, tr
    if tl < 0.45 and tr < 0.45:
        return 'THIN-BOTH(двустволка?)', tl, tr
    return 'THICK-BOTH?', tl, tr

MAPPING = {
  'm416': 'AssaultRifle2_1', 'akm': 'AssaultRifle_1', 'aks74u': 'AssaultRifle_3',
  'val': 'AssaultRifle2_3', 'vss': 'AssaultRifle2_2', 'rpk': 'SniperRifle_2',
  'sks': 'SniperRifle_4', 'svd': 'SniperRifle_3', 'kar98': 'SniperRifle_1',
  'awm': 'SniperRifle_5', 'ump': 'Bullpup_2', 'bizon': 'Bullpup_1',
  'uzi': 'Pistol_6', 'p92': 'Pistol_1', 'voron': 'Pistol_4',
  'nagant': 'Revolver_1', 's686': 'Shotgun_1', 's1897': 'Shotgun_3',
  'saiga12': 'Shotgun_2',
}

res = {}
print(f"{'id':10s} {'model':20s} {'дULO':22s} tl tr")
for wid, model in sorted(MAPPING.items()):
    P = verts(f'/tmp/quat_guns/glb/{model}.glb')
    side, tl, tr = muzzle_side(P)
    res[wid] = {'model': model, 'side': side, 'tl': round(float(tl), 2), 'tr': round(float(tr), 2)}
    print(f"{wid:10s} {model:20s} {side:22s} {tl:.2f} {tr:.2f}")
json.dump(res, open('/tmp/quat_guns/muzzle.json', 'w'), indent=1)
