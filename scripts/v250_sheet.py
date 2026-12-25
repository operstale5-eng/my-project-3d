#!/usr/bin/env python3
"""v250_sheet.py — контакт-листы по моделям из download/.orient250:
4 вида (eye/side/top/front) в сетку 4×N на каждый поворот-кандидат.
python3 -I scripts/v250_sheet.py"""
import os
import sys
from PIL import Image, ImageDraw, ImageFont

SRC = '/home/z/my-project/download/.orient250'
OUT = '/home/z/my-project/download'
FONT = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 15)
VIEWS = ['eye', 'side', 'top', 'front']

for key in ('c17', 'hm_airplane', 'polaris_850'):
    if not any(f.startswith(key) for f in os.listdir(SRC)):
        continue
    rots = sorted({f.rsplit('_', 1)[0].replace(f'{key}_', '') for f in os.listdir(SRC) if f.startswith(key)})
    TW, TH, LBL = 320, 200, 24
    sheet = Image.new('RGB', (4 * TW, len(rots) * (TH + LBL)), (16, 20, 26))
    d = ImageDraw.Draw(sheet)
    for r, rot in enumerate(rots):
        d.text((6, r * (TH + LBL) + 4), f'rot {rot.replace("_", ",")}', fill=(255, 220, 80), font=FONT)
        for c, v in enumerate(VIEWS):
            p = f'{SRC}/{key}_{rot}_{v}.jpg'
            if not os.path.exists(p):
                continue
            im = Image.open(p).convert('RGB').resize((TW, TH), Image.LANCZOS)
            sheet.paste(im, (c * TW, r * (TH + LBL) + LBL))
        if c == 3:
            d.text((TW + 4, r * (TH + LBL) + 4), 'eye | side | top | front', fill=(140, 150, 160), font=FONT)
    out = f'{OUT}/v250_контакт_{key}.jpg'
    sheet.save(out, quality=82)
    print(out, sheet.size, os.path.getsize(out), 'байт')
