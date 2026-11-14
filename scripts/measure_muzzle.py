# measure_muzzle.py — по каждому растру: колонка/строка силуэта и где тоньше.
# Side: muzzle должен быть СЛЕВА (меньше пикселей в левых 25% против правых 25%).
# Top: muzzle ВВЕРХУ (меньше пикселей в верхних 25% против нижних 25%).
from PIL import Image
import os

V = '/home/z/my-project/download/v85'
guns = ['akm', 'awm', 's1897', 'p92', 'nagant', 'p90']

def profile(img):
    w, h = img.size
    px = img.load()
    cols = []
    rows = []
    for x in range(w):
        c = 0
        for y in range(h):
            r, g, b = px[x, y][:3]
            if r > 45 or g > 45 or b > 45:
                c += 1
        cols.append(c)
    for y in range(h):
        c = 0
        for x in range(w):
            r, g, b = px[x, y][:3]
            if r > 45 or g > 45 or b > 45:
                c += 1
        rows.append(c)
    return cols, rows

for g in guns:
    for view in ['side', 'top']:
        p = f'{V}/view_{g}_{view}.png'
        img = Image.open(p).convert('RGB')
        cols, rows = profile(img)
        n = len(cols) if view == 'side' else len(rows)
        prof = cols if view == 'side' else rows
        q = n // 4
        left = sum(prof[:q])
        right = sum(prof[-q:])
        top = sum(rows[:q])
        bot = sum(rows[-q:])
        if view == 'side':
            thin = 'LEFT' if left < right else 'RIGHT'
            ok = 'OK' if thin == 'LEFT' else 'WRONG'
            print(f'{g} side: left={left} right={right} -> thin={thin} [{ok}]')
        else:
            thin = 'TOP' if top < bot else 'BOTTOM'
            ok = 'OK' if thin == 'TOP' else 'WRONG'
            print(f'{g} top:  top={top} bottom={bot} -> thin={thin} [{ok}]')
