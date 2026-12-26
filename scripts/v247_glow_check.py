#!/usr/bin/env python3
"""v247_glow_check.py — горит ли гирлянда нарядной ёлки ночью: яркие пиксели
слева (где ёлка) и справа (небо), их средний цвет; очень яркие белые/тёплые
точки в зоне ёлки. python -I scripts/v247_glow_check.py <ночной кадр.png>"""
import sys

import numpy as np
from PIL import Image

im = np.asarray(Image.open(sys.argv[1]).convert('RGB'), dtype=np.float32)
H, W = im.shape[:2]
r, g, b = im[..., 0], im[..., 1], im[..., 2]
lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
for name, sl in (('левая половина (ёлка)', slice(0, W // 2)), ('правая половина (небо)', slice(W // 2, W))):
    m = lum[:, sl] > 200
    print('%s: пикселей с яркостью>200 — %d, средний цвет %s' % (name, int(m.sum()), np.round(im[:, sl][m].mean(axis=0)).astype(int).tolist() if m.any() else None))
# маленькие очень яркие точки (лампочки): яркость>235, соседи темнее
m = lum > 235
# связные «точки»: грубо — считаем кластеры через сдвиги
iso = m.copy()
print('всего пикселей >235:', int(m.sum()))
ys, xs = np.nonzero(m[:, :W // 2])
if len(xs):
    print('в зоне ёлки: %d пикселей, bbox x %d..%d y %d..%d' % (len(xs), xs.min(), xs.max(), ys.min(), ys.max()))
