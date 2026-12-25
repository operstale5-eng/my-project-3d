#!/usr/bin/env python3
"""v247: собрать текстуры неба из ИСХОДНЫХ архивов Sketchfab (не из битых GLB).
  луна:    запечённая экваториальная карта (bake) → 4096x2048 WebP
  млечный: панорама 2048x2048 PNG → WebP
python -I scripts/v247_make_sky_textures.py"""
import os

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
ROOT = '/home/z/my-project'
MOON = ROOT + '/_dl_v245/moon/_x/textures/None_baseColor.jpeg'
MILKY = ROOT + '/_dl_v245/milky/_x/textures/material_emissive.png'
BAKED = ROOT + '/_probe247/moon_equirect_raw.jpg'
OUT = ROOT + '/public/models/sky'
os.makedirs(OUT, exist_ok=True)


def stats(path, label):
    im = Image.open(path)
    g = np.asarray(im.convert('L'), dtype=np.float32)
    print(f'{label}: {im.size} {im.format} {os.path.getsize(path) / 1024:.0f} КБ  L mean={g.mean():.1f} p50={np.percentile(g, 50):.0f} p99={np.percentile(g, 99):.0f}')


def main():
    # луна: запечённая экваториальная карта (scripts/v247_bake_run.mjs —
    # оригинальная модель NASA 1,03М трис + атлас 8192×4096 → сфера 4096×2048)
    moon = Image.open(BAKED).convert('RGB')
    print('запечённая карта луны', moon.size)
    moon.save(OUT + '/moon_albedo.webp', 'WEBP', quality=88, method=6)
    stats(OUT + '/moon_albedo.webp', 'луна 4096x2048')
    milky = Image.open(MILKY).convert('RGB')
    print('оригинал панорамы', milky.size)
    # панорама: у исходника нижняя половина — сплошное «молочное» свечение
    # (L≈70/255), от него серело ВСЁ небо (зонд v247). В линейном свете
    # приглушаем всё ниже полосы (v>0.53, плавно) до 13 %: туман уходит,
    # звёзды-точки остаются (яркая звезда 200 → ~100), полоса не тронута
    rgb = np.asarray(milky, dtype=np.float32) / 255
    lin = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    v = (np.arange(rgb.shape[0], dtype=np.float32) / rgb.shape[0])[:, None, None]
    t = np.clip((v - 0.53) / 0.09, 0, 1)
    wgt = 1 - (1 - 0.13) * (t * t * (3 - 2 * t))
    out = lin * wgt
    out = np.where(out <= 0.0031308, out * 12.92, 1.055 * np.power(np.maximum(out, 0), 1 / 2.4) - 0.055)
    milky = Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype('uint8'), 'RGB')
    # мягкое свечение + звёздный шум: q78 достаточно, ~0.6 МБ
    milky.save(OUT + '/milkyway.webp', 'WEBP', quality=78, method=6)
    stats(OUT + '/milkyway.webp', 'млечный 2048x2048')


if __name__ == '__main__':
    main()
