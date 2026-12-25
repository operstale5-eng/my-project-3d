#!/usr/bin/env python3
"""crop_sky.py — вырезать летающие объекты со скринов крупно для VLM."""
from PIL import Image
import os

os.makedirs('/tmp/skycrops', exist_ok=True)

# скрин 1 (тёмная лопасть вверху) — верхняя половина
im1 = Image.open('/home/z/my-project/upload/pasted_image_1798128887122.png')
w, h = im1.size
print('scr1', im1.size)
im1.crop((0, 0, w, int(h*0.55))).resize((int(w*1.6), int(h*0.55*1.6)), Image.LANCZOS).save('/tmp/skycrops/scr1_top.png')

# скрин 2 (белая глыба + 3 плиты) — верхняя половина
im2 = Image.open('/home/z/my-project/upload/pasted_image_1798128910995.png')
w, h = im2.size
print('scr2', im2.size)
im2.crop((0, 0, w, int(h*0.6))).resize((int(w*1.6), int(h*0.6*1.6)), Image.LANCZOS).save('/tmp/skycrops/scr2_top.png')

print('done')
