#!/usr/bin/env python3
"""v249_3_sheet.py — контактный лист скриншотов v249_3_shots.mjs:
по 6 моделей на лист, строка = front | side | top + подпись (ключ,
исходный и игровой габарит, число анимаций). Каждый вид уменьшен
до VW×VH. python -I scripts/v249_3_sheet.py <каталог скринов> [лист]"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

D = sys.argv[1] if len(sys.argv) > 1 else '/tmp/render/glbview'
VW, VH = 320, 240
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
font = ImageFont.truetype(FONT, 13)
fontB = ImageFont.truetype(FONT, 14)
info = json.load(open(f'{D}/info.json'))
keys = sorted(k for k in info if 'shots' not in info[k] and 'error' not in info[k])
per = 6
sheets = [keys[i:i + per] for i in range(0, len(keys), per)]
for si, grp in enumerate(sheets):
    im = Image.new('RGB', (VW * 3 + 8, (VH + 34) * len(grp) + 6), (24, 26, 30))
    dr = ImageDraw.Draw(im)
    for ri, k in enumerate(grp):
        y = ri * (VH + 34) + 4
        r = info[k]
        cap = (f"{k}   raw {r['raw']['x']}×{r['raw']['y']}×{r['raw']['z']}  →  game {r['out']['x']}×{r['out']['y']}×{r['out']['z']} м"
               f"   anims={len(r.get('anims', []))}")
        dr.text((6, y), cap, fill=(235, 235, 120), font=fontB)
        for vi in range(3):
            p = f'{D}/{k}_{vi + 1}.jpg'
            if not os.path.exists(p):
                continue
            v = Image.open(p).resize((VW, VH))
            im.paste(v, (vi * VW + 4, y + 20))
        dr.text((8, y + 22), 'front', fill=(120, 220, 255), font=font)
        dr.text((VW + 8, y + 22), 'side', fill=(120, 220, 255), font=font)
        dr.text((2 * VW + 8, y + 22), 'top', fill=(120, 220, 255), font=font)
    out = f'{D}/sheet{si + 1}.jpg'
    im.save(out, quality=80)
    print(out, im.size, [k for k in grp])
