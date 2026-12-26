#!/usr/bin/env python3
"""v247_montage.py — собрать несколько скринов зонда в одну сетку с подписями
(одно чтение картинки вместо многих).
python -I scripts/v247_montage.py <out.jpg> <cols> <cell_w> <img1> [<img2> ...]"""
import sys

from PIL import Image, ImageDraw

out, cols, cw = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
files = sys.argv[4:]
ims = []
for f in files:
    im = Image.open(f).convert('RGB')
    h = round(im.height * cw / im.width)
    im = im.resize((cw, h), Image.LANCZOS)
    d = ImageDraw.Draw(im)
    name = f.rsplit('/', 1)[-1].replace('.png', '')
    d.rectangle([0, 0, 8 + 7 * len(name), 14], fill=(0, 0, 0))
    d.text((4, 1), name, fill=(255, 255, 0))
    ims.append(im)
ch = max(i.height for i in ims)
rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (cols * cw, rows * ch), (20, 20, 20))
for k, im in enumerate(ims):
    sheet.paste(im, ((k % cols) * cw, (k // cols) * ch))
sheet.save(out, quality=82)
print(out, sheet.size, len(ims), 'кадров')
