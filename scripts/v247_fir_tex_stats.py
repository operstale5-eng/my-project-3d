#!/usr/bin/env python3
"""v247_fir_tex_stats.py — альфа-гистограмма и цвет текстуры хвои/коры пака ёлок
(что теряет alphaTest 0.4 при упаковке BLEND-листвы в атлас).
python -I scripts/v247_fir_tex_stats.py <img> [<img> ...]"""
import sys

import numpy as np
from PIL import Image

for p in sys.argv[1:]:
    im = Image.open(p)
    a = np.asarray(im.convert('RGBA'), dtype=np.float32) / 255
    al = a[..., 3]
    n = al.size
    edges = [0, 0.1, 0.4, 0.6, 0.9, 1.0001]
    print(p.rsplit('/', 1)[-1], im.size, im.mode)
    for lo, hi in zip(edges[:-1], edges[1:]):
        print('  альфа [%.1f, %.1f): %.1f %%' % (lo, hi, 100 * ((al >= lo) & (al < hi)).sum() / n))
    op = al >= 0.9
    semi = (al >= 0.1) & (al < 0.9)
    rgb = a[..., :3]
    if op.any():
        print('  цвет непрозрачных (α≥0.9), sRGB 8-бит: средний', np.round(rgb[op].mean(axis=0) * 255).astype(int).tolist(),
              'p10/p50/p90 яркости', np.percentile((0.2126 * rgb[op][:, 0] + 0.7152 * rgb[op][:, 1] + 0.0722 * rgb[op][:, 2]) * 255, [10, 50, 90]).round(0).tolist())
    if semi.any():
        print('  цвет полупрозрачных (0.1≤α<0.9): средний', np.round(rgb[semi].mean(axis=0) * 255).astype(int).tolist(),
              'доля полупрозрачных среди всех α≥0.1: %.1f %%' % (100 * semi.sum() / max(1, (al >= 0.1).sum())))
