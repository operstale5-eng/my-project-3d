#!/usr/bin/env python3
"""v247: анализ развёртки оригинальной луны (NASA CGI Moon Kit).
Для каждого патча: диапазоны долготы/широты, остаток линейной_fit (lat,lon)->(u,v)
и (x,y,z)->(u,v), доля тёмных пикселей «морей» в его полосе атласа.
python -I scripts/v247_moon_uvfit.py"""
import json
import math
import sys

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
SRC = '/home/z/my-project/_dl_v245/moon/_x'
OUT = '/home/z/my-project/_probe247'


def main():
    d = json.load(open(SRC + '/scene.gltf'))
    blob = open(SRC + '/scene.bin', 'rb').read()

    def acc(i):
        a = d['accessors'][i]
        bv = d['bufferViews'][a['bufferView']]
        off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        n = {'VEC2': 2, 'VEC3': 3}[a['type']]
        dt = {5126: '<f4', 5125: '<u4', 5123: '<u2'}[a['componentType']]
        sz = np.dtype(dt).itemsize
        stride = bv.get('byteStride') or sz * n
        if stride == sz * n:
            raw = np.frombuffer(blob, dtype=dt, count=a['count'] * n, offset=off)
        else:
            raw = np.zeros(a['count'] * n, dtype=dt)
            for k in range(a['count']):
                raw[k * n:(k + 1) * n] = np.frombuffer(blob, dtype=dt, count=n, offset=off + k * stride)
        return raw.reshape(a['count'], n)

    tex = np.asarray(Image.open(SRC + '/textures/None_baseColor.jpeg').convert('L'), dtype=np.float32)
    TH, TW = tex.shape
    print('атлас', TW, 'x', TH)
    rows = []
    for mi in range(32):
        pr = d['meshes'][mi]['primitives'][0]
        P = acc(pr['attributes']['POSITION']).astype(np.float64)
        U = acc(pr['attributes']['TEXCOORD_0']).astype(np.float64)
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        lon = np.degrees(np.arctan2(-x, z))
        lat = np.degrees(np.arcsin(np.clip(y / 10, -1, 1)))
        A1 = np.stack([np.ones_like(lon), lat, lon], 1)
        A2 = np.stack([np.ones_like(lon), x, y, z], 1)
        r1 = max(np.abs(A1 @ np.linalg.lstsq(A1, U[:, k], rcond=None)[0] - U[:, k]).max() for k in (0, 1))
        r2 = max(np.abs(A2 @ np.linalg.lstsq(A2, U[:, k], rcond=None)[0] - U[:, k]).max() for k in (0, 1))
        # полоса атласа: u∈[umin,umax], v∈[0,1]; доля тёмных (L<90)
        u0, u1 = U[:, 0].min(), U[:, 0].max()
        px = tex[:, int(u0 * TW):max(int(u0 * TW) + 1, int(u1 * TW))]
        dark = float((px < 90).mean())
        cx, cy, cz = (P / np.linalg.norm(P, axis=1, keepdims=True)).mean(0)
        cdir = np.array([cx, cy, cz]); cdir /= np.linalg.norm(cdir)
        clon = math.degrees(math.atan2(-cdir[0], cdir[2])); clat = math.degrees(math.asin(cdir[1]))
        rows.append((mi, lon.min(), lon.max(), lat.min(), lat.max(), r1, r2, dark, clon, clat, cdir))
        print(f'{mi:2d}: lon[{lon.min():7.1f},{lon.max():7.1f}] lat[{lat.min():6.1f},{lat.max():5.1f}] '
              f'остаток (lat,lon)={r1:.4f} (xyz)={r2:.4f} тёмных={dark:.3f} центр lon={clon:7.1f} lat={clat:6.1f}')
    # ось «морей»: взвешенная сумма (dark − среднее)·центр
    dk = np.array([r[7] for r in rows]); cds = np.stack([r[10] for r in rows])
    w = dk - dk.mean()
    axis = (w[:, None] * cds).sum(0); axis /= np.linalg.norm(axis)
    alon = math.degrees(math.atan2(-axis[0], axis[2])); alat = math.degrees(math.asin(axis[1]))
    print(f'ОСЬ ТЁМНОЙ СТОРОНЫ (ближняя сторона): dir=({axis[0]:.3f},{axis[1]:.3f},{axis[2]:.3f}) lon={alon:.1f} lat={alat:.1f}; dark min/max={dk.min():.3f}/{dk.max():.3f}')


if __name__ == '__main__':
    main()
