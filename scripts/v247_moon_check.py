#!/usr/bin/env python3
"""v247: эталонный вид луны «как видно с Земли» из запечённой карты
(полушарие с центром 0°,0°, север сверху) и сверка с кадром зонда.
python -I scripts/v247_moon_check.py <кадр.png>"""
import sys

import numpy as np
from PIL import Image

MAP = '/home/z/my-project/public/models/sky/moon_albedo.webp'
OUT = '/home/z/my-project/_probe247'
N = 400


def srgb_to_lin(x):
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)


def lin_to_srgb(x):
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(np.maximum(x, 0), 1 / 2.4) - 0.055)


def main():
    m = np.asarray(Image.open(MAP).convert('RGB'), dtype=np.float32) / 255
    H, W = m.shape[:2]
    # направление для пикселя диска: экран x вправо, y вверх, z к зрителю
    ax = (np.arange(N) + 0.5) / N * 2 - 1
    xs, ys = np.meshgrid(ax, -ax)
    r2 = xs ** 2 + ys ** 2
    inside = r2 <= 1
    zs = np.sqrt(np.clip(1 - r2, 0, 1))
    # three.SphereGeometry: d = (-cos(phi) sin(theta), cos(theta), sin(phi) sin(theta)),
    # phi = u*2π, theta = v*π; точка (0°,0°) = +X. Поворот rotation.y=-90°: +X → +Z
    # (к зрителю), поэтому координаты сферы до поворота: x = z_screen, z = -x_screen
    X = zs
    Y = ys
    Z = -xs
    theta = np.arccos(np.clip(Y, -1, 1))
    phi = np.arctan2(Z, -X) % (2 * np.pi)
    u = phi / (2 * np.pi)
    v = theta / np.pi
    px = np.clip((u * W).astype(int), 0, W - 1)
    py = np.clip((v * H).astype(int), 0, H - 1)
    disc = m[py, px]
    # яркость как в игре: карта × 1.3 (в линейном), фон — небо 0.04
    lin = srgb_to_lin(disc) * 1.3
    out = lin_to_srgb(lin)
    img = np.where(inside[..., None], out, 0.04)
    Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype('uint8')).save(OUT + '/moon_reference_disc.png')
    g = np.asarray(Image.open(OUT + '/moon_reference_disc.png').convert('L'), dtype=np.float32)
    gi = g[inside]
    print('эталон: доля «морей» (<140) среди пикселей диска: %.3f, нагорий (>=170): %.3f, p10/p50/p90 = %s' % (
        (gi < 140).mean(), (gi >= 170).mean(), [int(np.percentile(gi, q)) for q in (10, 50, 90)]))
    # сверка с кадром зонда (если дан): ищем диск в центре кадра
    if len(sys.argv) > 1:
        fr = np.asarray(Image.open(sys.argv[1]).convert('L'), dtype=np.float32)
        fh, fw = fr.shape
        best = None
        for cx in range(fw // 2 - 30, fw // 2 + 31, 6):
            for cy in range(fh // 2 - 30, fh // 2 + 31, 6):
                # масштаб: радиус диска на кадре — по доле ярких пикселей вокруг центра
                pass
        # радиус по яркости: порог небо+25
        sub = fr[fh // 2 - 160:fh // 2 + 160, fw // 2 - 160:fw // 2 + 160]
        mask = sub > 60
        rr = np.sqrt(mask.sum() / np.pi)
        print('кадр: радиус диска ≈ %.0f px' % rr)
        ref = np.asarray(Image.fromarray(g.astype('uint8')).resize((int(2 * rr) + 1, int(2 * rr) + 1), Image.BILINEAR), dtype=np.float32)
        bestv = -2
        bestxy = None
        for cx in range(160 - 20, 160 + 21, 4):
            for cy in range(160 - 20, 160 + 21, 4):
                r0 = int(round(cy - rr)); c0 = int(round(cx - rr))
                if r0 < 0 or c0 < 0 or r0 + ref.shape[0] > sub.shape[0] or c0 + ref.shape[1] > sub.shape[1]:
                    continue
                patch = sub[r0:r0 + ref.shape[0], c0:c0 + ref.shape[1]]
                ins = np.fromfunction(lambda i, j: (i - rr) ** 2 + (j - rr) ** 2 <= rr ** 2, ref.shape)
                a = patch[ins]; b = ref[ins]
                if a.std() < 1 or b.std() < 1:
                    continue
                c = float(((a - a.mean()) * (b - b.mean())).mean() / (a.std() * b.std()))
                if c > bestv:
                    bestv = c; bestxy = (cx, cy)
        print('корреляция кадра с эталоном (внутри диска): %.3f при смещении центра %s' % (bestv, bestxy))


if __name__ == '__main__':
    main()
