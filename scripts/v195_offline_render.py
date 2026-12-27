#!/usr/bin/env python3
"""v195b: офлайн-рендер СИЛУЭТА GLB (форма без цвета: один тон +
Z-шейдинг). Только проверить форму кандидатов АН-2 (не вывернуты ли,
не гиганты ли, есть ли крылья/винт)."""
import json, struct, sys, os
import numpy as np

def load_glb(path):
    data = open(path, 'rb').read()
    jlen = struct.unpack('<I', data[12:16])[0]
    j = json.loads(data[20:20 + jlen])
    return data, j, 12 + 8 + jlen + 8

def acc_data(data, j, bin_off, idx, nc):
    acc = j['accessors'][idx]
    bv = j['bufferViews'][acc['bufferView']]
    off = bin_off + bv.get('byteOffset', 0) + acc.get('byteOffset', 0)
    dt = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}[acc.get('componentType', 5126)]
    return np.frombuffer(data, dtype=dt, count=acc['count'] * nc, offset=off).reshape(acc['count'], nc)

def node_matrix(nd, nodes):
    """локальная матрица узла (TRS или matrix)"""
    if 'matrix' in nd:
        return np.array(nd['matrix'], dtype=np.float32).reshape(4, 4)
    t = np.array(nd.get('translation', [0, 0, 0]), dtype=np.float32)
    q = nd.get('rotation', [0, 0, 0, 1])
    s = np.array(nd.get('scale', [1, 1, 1]), dtype=np.float32)
    x, y, z, w = q
    R = np.array([
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
    ], dtype=np.float32)
    M = np.eye(4, dtype=np.float32)
    M[:3, :3] = R * s
    M[:3, 3] = t
    return M

def world_matrix(ni, nodes, cache):
    if ni in cache: return cache[ni]
    nd = nodes[ni]
    M = node_matrix(nd, nodes)
    if 'children' in nd:
        pass
    cache[ni] = M  # родителя применим сверху
    return M

def render(path, out_png, W=640, H=480):
    data, j, bin_off = load_glb(path)
    meshes = j.get('meshes', [])
    nodes = j.get('nodes', [])
    # матрицы с наследованием (обход в глубину)
    worldm = [np.eye(4, dtype=np.float32)] * len(nodes)
    def walk(ni, parent):
        M = parent @ node_matrix(nodes[ni], nodes)
        worldm[ni] = M
        for ch in nodes[ni].get('children', []):
            walk(ch, M)
    for ri in j.get('scenes', [{}])[0].get('nodes', []):
        walk(ri, np.eye(4, dtype=np.float32))
    verts_all, tris_all = [], []
    vbase = 0
    for ni, nd in enumerate(nodes):
        if 'mesh' not in nd or 'skin' in nd: continue
        M = worldm[ni]
        mesh = meshes[nd['mesh']]
        for pr in mesh.get('primitives', []):
            attrs = pr.get('attributes', {})
            if 'POSITION' not in attrs: continue
            pos = acc_data(data, j, bin_off, attrs['POSITION'], 3).astype(np.float32)
            pos4 = np.hstack([pos, np.ones((len(pos), 1), dtype=np.float32)])
            pos = (pos4 @ M.T)[:, :3]
            if 'indices' in pr:
                idx = acc_data(data, j, bin_off, pr['indices'], 1).astype(np.int64).ravel()
                tris = idx.reshape(-1, 3) + vbase
            else:
                tris = np.arange(vbase, vbase + len(pos), dtype=np.int64).reshape(-1, 3)
            verts_all.append(pos)
            tris_all.append(tris)
            vbase += len(pos)
    if not verts_all:
        print(f"{os.path.basename(path)}: ПУСТО"); return
    V = np.concatenate(verts_all)
    T = np.concatenate(tris_all)
    mn, mx = V.min(axis=0), V.max(axis=0)
    print(f"{os.path.basename(path)}: {len(V)} верш, {len(T)} трис, bbox={np.round(mx-mn,1)}")

    ctr = (mn + mx) / 2
    span = (mx - mn).max()
    Vs = (V - ctr) / span
    az, el = 0.65, 0.3
    dirv = np.array([np.cos(el) * np.cos(az), np.sin(el), np.cos(el) * np.sin(az)], dtype=np.float32)
    right = np.array([-np.sin(az), 0, np.cos(az)], dtype=np.float32)
    up = np.cross(right, dirv)
    # нормали по треугольнику для шейдинга
    tri_v = Vs[T]
    nrm = np.cross(tri_v[:, 1] - tri_v[:, 0], tri_v[:, 2] - tri_v[:, 0])
    ln = np.linalg.norm(nrm, axis=1, keepdims=True)
    nrm = np.where(ln > 1e-9, nrm / np.where(ln > 1e-9, ln, 1), 0)
    lam = np.abs(nrm @ dirv) * 0.7 + 0.3  # 0.3..1.0
    depth = -(tri_v @ dirv)
    x = (tri_v @ right) / 0.62 * W * 0.92 + W / 2
    y = -(tri_v @ up) / 0.62 * H * 0.92 + H / 2

    img = np.zeros((H, W), dtype=np.float32)
    zbuf = np.full((H, W), 1e9, dtype=np.float32)
    # сортировка по средней глубине (дальние сначала)
    order = np.argsort(depth.mean(axis=1))
    step = 8192
    for t0 in range(0, len(order), step):
        sel = order[t0:t0 + step]
        xs = x[sel]; ys = y[sel]; ds = depth[sel]; ls = lam[sel]
        for i in range(len(sel)):
            X = xs[i]; Y = ys[i]
            minx = max(0, int(X.min())); maxx = min(W - 1, int(X.max()) + 1)
            miny = max(0, int(Y.min())); maxy = min(H - 1, int(Y.max()) + 1)
            if minx >= maxx or miny >= maxy: continue
            d = (Y[1] - Y[2]) * (X[0] - X[2]) + (X[2] - X[1]) * (Y[0] - Y[2])
            if abs(d) < 1e-9: continue
            d = 1.0 / d
            yy, xx = np.mgrid[miny:maxy, minx:maxx].astype(np.float32)
            w0 = ((Y[1] - Y[2]) * (xx - X[2]) + (X[2] - X[1]) * (yy - Y[2])) * d
            w1 = ((Y[2] - Y[0]) * (xx - X[2]) + (X[0] - X[2]) * (yy - Y[2])) * d
            w2 = 1 - w0 - w1
            m = (w0 >= -0.03) & (w1 >= -0.03) & (w2 >= -0.03)
            if not m.any(): continue
            z = w0 * ds[i, 0] + w1 * ds[i, 1] + w2 * ds[i, 2]
            zz = zbuf[miny:maxy, minx:maxx]
            upd = m & (z < zz)
            if not upd.any(): continue
            zz[upd] = z[upd]
            img[miny:maxy, minx:maxx][upd] = ls[i]
    from PIL import Image
    out = np.stack([img * 0.55, img * 0.72, img * 0.9], axis=-1)
    Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(out_png)
    print(f"  → {out_png} силуэт-покрытие {100*(img>0).mean():.0f}%")

if __name__ == '__main__':
    render(sys.argv[1], sys.argv[2])
