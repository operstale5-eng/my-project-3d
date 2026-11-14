# contact_sheet.py — 12 растров (6 оружий × вид сбоку/сверху) в одну сетку
from PIL import Image, ImageDraw
import os

V = '/home/z/my-project/download/v85'
guns = ['akm', 'awm', 's1897', 'p92', 'nagant', 'p90']
W, H = 480, 240
cols = 4
rows = 3
sheet = Image.new('RGB', (W * cols, H * rows + 30), (12, 12, 12))
d = ImageDraw.Draw(sheet)
labels = {
    'akm': 'AKM', 'awm': 'AWM', 's1897': 'S1897',
    'p92': 'P92', 'nagant': 'NAGANT', 'p90': 'P90',
}
i = 0
for g in guns:
    for view in ['side', 'top']:
        p = f'{V}/view_{g}_{view}.png'
        if not os.path.exists(p):
            continue
        im = Image.open(p)
        x = (i % cols) * W
        y = (i // cols) * H + 30
        sheet.paste(im, (x, y))
        d.text((x + 8, y - 22), f'{labels[g]} {view.upper()} (muzzle LEFT/UP)', fill=(255, 220, 120))
        i += 1
sheet.save(f'{V}/guns_contact.png')
print('ok', i)
