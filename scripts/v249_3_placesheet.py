#!/usr/bin/env python3
"""v249_3_placesheet.py — контактный лист из снимков расстановки
(/tmp/render/sfv/<сезон>_<вид>_<i>_<ключ>.jpg): подпись — имя файла,
кадры в N колонок по 640×360.
python -I scripts/v249_3_placesheet.py out.jpg cols file1.jpg file2.jpg ..."""
import sys

from PIL import Image, ImageDraw, ImageFont

out, cols, files = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
W, H = 640, 360
rows = (len(files) + cols - 1) // cols
sheet = Image.new('RGB', (cols * W, rows * (H + 22)), (24, 26, 30))
font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 15)
d = ImageDraw.Draw(sheet)
for i, f in enumerate(files):
    im = Image.open(f).convert('RGB').resize((W, H), Image.LANCZOS)
    x, y = (i % cols) * W, (i // cols) * (H + 22)
    sheet.paste(im, (x, y + 22))
    d.text((x + 6, y + 3), f.split('/')[-1][:-4], fill=(255, 230, 140), font=font)
sheet.save(out, quality=82)
print(out, sheet.size, len(files), 'кадров')
