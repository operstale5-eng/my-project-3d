#!/usr/bin/env python3
"""v247_frame_grid.py — грубая карта кадра (средняя яркость и цвет по клеткам),
чтобы без просмотра картинки понять, где что находится.
python -I scripts/v247_frame_grid.py <кадр.png> [cols] [rows]"""
import sys

import numpy as np
from PIL import Image

im = np.asarray(Image.open(sys.argv[1]).convert('RGB'), dtype=np.float32)
H, W = im.shape[:2]
cols = int(sys.argv[2]) if len(sys.argv) > 2 else 12
rows = int(sys.argv[3]) if len(sys.argv) > 3 else 7
lum = 0.2126 * im[..., 0] + 0.7152 * im[..., 1] + 0.0722 * im[..., 2]
print('карта яркости (средняя по клетке), затем карта цвета в формате R-G-B/10 для ярких клеток')
for r in range(rows):
    print(' '.join('%3d' % lum[r * H // rows:(r + 1) * H // rows, c * W // cols:(c + 1) * W // cols].mean() for c in range(cols)))
print('цвет ярких клеток (lum>150):')
for r in range(rows):
    cells = []
    for c in range(cols):
        cell = im[r * H // rows:(r + 1) * H // rows, c * W // cols:(c + 1) * W // cols]
        m = cell.mean(axis=(0, 1))
        cells.append('%02x%02x%02x' % tuple(int(v) for v in m))
    print(' '.join(cells))
