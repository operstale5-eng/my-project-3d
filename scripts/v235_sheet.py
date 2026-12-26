#!/usr/bin/env python3
# v235_sheet.py — сводный лист вариантов ориентации одной модели:
# python3 scripts/v235_sheet.py <ключ> <вид: eye|side> <вариант;вариант;…> <выход.jpg>
# Кадры берутся из download/.orient/<ключ>_<x_y_z>_<вид>.jpg, подписи — вариант.
import os, sys
from PIL import Image, ImageDraw, ImageFont

key, view, cands, out = sys.argv[1], sys.argv[2], sys.argv[3].split(';'), sys.argv[4]
SRC = '/home/z/my-project/download/.orient'
COLS, TW, TH = 4, 360, 202
rows = (len(cands) + COLS - 1) // COLS
sheet = Image.new('RGB', (COLS * TW, rows * (TH + 22)), (18, 22, 28))
draw = ImageDraw.Draw(sheet)
font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 14)
for i, c in enumerate(cands):
    p = os.path.join(SRC, f'{key}_{c.replace(",", "_")}_{view}.jpg')
    if not os.path.exists(p):
        continue
    im = Image.open(p).convert('RGB').resize((TW, TH), Image.LANCZOS)
    x, y = (i % COLS) * TW, (i // COLS) * (TH + 22)
    sheet.paste(im, (x, y + 22))
    draw.text((x + 6, y + 3), f'{chr(65 + i)}: rot {c}', fill=(255, 255, 255), font=font)
sheet.save(out, quality=86)
print(out, sheet.size, os.path.getsize(out), 'байт')
