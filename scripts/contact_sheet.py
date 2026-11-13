#!/usr/bin/env python3
# v80: контакт-лист силуэтов GLB-оружия Quaternius (боковая проекция XY)
# для определения направления дула и раскладки по игровым ID
import struct, json, glob, os
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

def load_glb(path):
    data = open(path, 'rb').read()
    magic, ver, total = struct.unpack('<III', data[0:12])
    assert magic == 0x46546C67, 'not GLB'
    json_len, json_type = struct.unpack('<II', data[12:20])
    gltf = json.loads(data[20:20+json_len])
    off = 20 + json_len
    # возможны доп.пропуски до выравнивания
    chunks = {}
    while off < total - 8:
        clen, ctype = struct.unpack('<II', data[off:off+8])
        chunks[ctype] = data[off+8:off+8+clen]
        off += 8 + clen + ((4 - (clen % 4)) % 4 if clen % 4 else 0)
    return gltf, chunks.get(0x004E4942, b'')

def qmat(q):
    x, y, z, w = q
    return np.array([
        [1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)],
        [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)],
        [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)],
    ])

def node_matrix(node):
    m = np.eye(4)
    if 'scale' in node:
        s = node['scale']
        m = m @ np.diag([s[0], s[1], s[2], 1.0])
    if 'rotation' in node:
        r = np.eye(4); r[:3, :3] = qmat(node['rotation'])
        m = m @ r
    if 'translation' in node:
        t = node['translation']
        tt = np.eye(4); tt[:3, 3] = t
        m = m @ tt
    return m

def world_matrices(gltf):
    nodes = gltf.get('nodes', [])
    roots = gltf.get('scenes', [{}])[gltf.get('scene', 0)].get('nodes', [])
    world = {}
    def rec(idx, parent):
        m = parent @ node_matrix(nodes[idx])
        world[idx] = m
        for c in nodes[idx].get('children', []):
            rec(c, m)
    for r in roots:
        rec(r, np.eye(4))
    return world, nodes

def positions(gltf, bindata, node, nodes, world):
    """все мировые позиции вершин меша узла (сцена-граф + accessors)"""
    mesh = gltf['meshes'][node['mesh']]
    out = []
    M = world  # мировая матрица узла будет подставлена снаружи
    return mesh, M

def main():
    files = sorted(glob.glob('/tmp/quat_guns/glb/*.glb'))
    # только стволы (аксессуары отсеем по имени)
    gunfiles = [f for f in files if any(f'{k}_' in os.path.basename(f) or os.path.basename(f).startswith(k)
              for k in ['AssaultRifle', 'Bullpup', 'Pistol', 'Revolver', 'Shotgun', 'Sniper'])]
    print('guns:', len(gunfiles))
    fig, axes = plt.subplots(6, 7, figsize=(22, 19))
    axes = axes.flatten()
    info = {}
    for i, f in enumerate(gunfiles):
        gltf, bindata = load_glb(f)
        world, nodes = world_matrices(gltf)
        pts = []
        for idx, node in enumerate(nodes):
            if 'mesh' not in node:
                continue
            M = world[idx]
            mesh = gltf['meshes'][node['mesh']]
            for prim in mesh['primitives']:
                pos_acc = prim['attributes']['POSITION']
                acc = gltf['accessors'][pos_acc]
                bv = gltf['bufferViews'][acc['bufferView']]
                start = bv.get('byteOffset', 0) + acc.get('byteOffset', 0)
                stride = bv.get('byteStride', 12)
                cnt = acc['count']
                if stride == 12:
                    arr = np.frombuffer(bindata, dtype='<f4', count=cnt*3, offset=start).reshape(cnt, 3)
                else:
                    arr = np.zeros((cnt, 3))
                    for j in range(cnt):
                        o = start + j*stride
                        arr[j] = struct.unpack('<3f', bindata[o:o+12])
                # в мир
                w = arr @ M[:3, :3].T + M[:3, 3]
                pts.append(w)
        P = np.vstack(pts)
        name = os.path.basename(f)[:-4]
        info[name] = {
            'min': np.round(P.min(axis=0), 3).tolist(),
            'max': np.round(P.max(axis=0), 3).tolist(),
            'x_span': round(float(np.ptp(P[:, 0])), 3),
            'y_span': round(float(np.ptp(P[:, 1])), 3),
            'z_span': round(float(np.ptp(P[:, 2])), 3),
        }
        ax = axes[i]
        ax.scatter(P[:, 0], P[:, 1], s=0.4, c='k')  # glTF: X вдоль ствола, Y вверх
        ax.set_title(name, fontsize=9)
        ax.set_aspect('equal')
        ax.axis('off')
    for j in range(len(gunfiles), len(axes)):
        axes[j].axis('off')
    plt.tight_layout()
    plt.savefig('/tmp/quat_guns/contact_sheet.png', dpi=72)
    json.dump(info, open('/tmp/quat_guns/glb_dims.json', 'w'), indent=1)
    print('saved /tmp/quat_guns/contact_sheet.png')

if __name__ == '__main__':
    main()
