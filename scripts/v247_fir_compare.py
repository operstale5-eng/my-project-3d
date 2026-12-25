#!/usr/bin/env python3
"""v247_fir_compare.py — до/после атласного фикса: доля «зелёных» (хвоя) и
тёмных пикселей в кадре. python -I scripts/v247_fir_compare.py <dir> <name> ...
Для каждого имени берутся <name>_before.png и <name>.png."""
import sys

import numpy as np
from PIL import Image

d = sys.argv[1]
for name in sys.argv[2:]:
    row = []
    for suffix in ('_before', ''):
        im = np.asarray(Image.open('%s/%s%s.png' % (d, name, suffix)).convert('RGB'), dtype=np.float32)
        r, g, b = im[..., 0], im[..., 1], im[..., 2]
        lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
        green = (g > r + 12) & (g > b + 12)
        dark = lum < 90
        white = (lum > 215) & (np.abs(r - b) < 30)
        row.append('зелёные %.1f %% | тёмные %.1f %% | белые %.1f %% | контраст(std) %.1f' % (
            100 * green.mean(), 100 * dark.mean(), 100 * white.mean(), lum.std()))
    print('%-26s ДО: %s\n%-26s ПОСЛЕ: %s' % (name, row[0], '', row[1]))
