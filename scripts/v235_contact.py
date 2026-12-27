#!/usr/bin/env python3
# v235_contact.py — контактный лист из крупных планов галереи
# (download/v235_пруф_крупно_<ключ>.jpg → download/v235_пруф_модели_лута.jpg).
# Один кадр — один предмет; подпись = ключ модели и её файл.
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = '/home/z/my-project/download'
ORDER = ['ammo_9mm', 'ammo_45', 'ammo_rifle', 'ammo_old', 'firstaid', 'medkit',
         'pills', 'energy', 'vest', 'helmet', 'grenade']
LABEL = {
    'ammo_9mm': 'ammo_9mm — 9x18', 'ammo_45': 'ammo_45 — .45 ACP', 'ammo_rifle': 'ammo_rifle — 5.56/5.45/7.62',
    'ammo_old': 'ammo_old — 12k', 'firstaid': 'firstaid', 'medkit': 'medkit', 'pills': 'pills',
    'energy': 'energy', 'vest': 'vest (Summer Engine)', 'helmet': 'helmet (Summer Engine)', 'grenade': 'grenade RGD-5',
}
COLS, TW, TH = 3, 480, 270
rows = (len(ORDER) + COLS - 1) // COLS
sheet = Image.new('RGB', (COLS * TW, rows * (TH + 22)), (18, 22, 28))
draw = ImageDraw.Draw(sheet)
try:
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 15)
except Exception:
    font = ImageFont.load_default()
for i, key in enumerate(ORDER):
    p = os.path.join(ROOT, f'v235_пруф_крупно_{key}.jpg')
    if not os.path.exists(p):
        continue
    im = Image.open(p).convert('RGB').resize((TW, TH), Image.LANCZOS)
    x, y = (i % COLS) * TW, (i // COLS) * (TH + 22)
    sheet.paste(im, (x, y + 22))
    draw.text((x + 8, y + 3), LABEL.get(key, key), fill=(255, 255, 255), font=font)
out = os.path.join(ROOT, 'v235_пруф_модели_лута.jpg')
sheet.save(out, quality=88)
print(out, sheet.size, os.path.getsize(out), 'байт')
