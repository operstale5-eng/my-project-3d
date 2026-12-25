#!/usr/bin/env python3
# v236_gunsheet.py — контактный лист кадров галереи оружия (для VLM-проверки)
# Запуск: python3 scripts/v236_gunsheet.py out.jpg frame1.jpg frame2.jpg ...
import sys
from PIL import Image, ImageDraw

out, frames = sys.argv[1], sys.argv[2:]
W, H = 640, 320
cols = 2
rows = (len(frames) + cols - 1) // cols
sheet = Image.new('RGB', (W * cols, H * rows), (20, 20, 20))
d = ImageDraw.Draw(sheet)
for i, f in enumerate(frames):
    im = Image.open(f).convert('RGB').resize((W, H), Image.LANCZOS)
    x, y = (i % cols) * W, (i // cols) * H
    sheet.paste(im, (x, y))
    name = f.rsplit('/', 1)[-1].rsplit('.', 1)[0]
    d.rectangle([x + 4, y + 4, x + 12 + 9 * len(name), y + 22], fill=(0, 0, 0))
    d.text((x + 8, y + 7), name, fill=(255, 255, 0))
sheet.save(out, quality=88)
print(out, sheet.size)
