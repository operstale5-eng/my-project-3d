#!/usr/bin/env python3
"""Анализ скриншотов v15: непустые, не бланки, ключевые пиксели на месте."""
from PIL import Image
import sys

def stats(path, region=None):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    if region:
        x0, y0, x1, y1 = region
        im2 = im.crop((int(x0*w), int(y0*h), int(x1*w), int(y1*h)))
    else:
        im2 = im
    px = list(im2.getdata())
    n = len(px)
    nonwhite = sum(1 for p in px if not (p[0]>235 and p[1]>235 and p[2]>235))
    nonblack = sum(1 for p in px if not (p[0]<20 and p[1]<20 and p[2]<20))
    # цветовые акценты
    blueish = sum(1 for p in px if p[2] > p[0]+25 and p[2] > p[1]+10 and p[2] > 110)   # выносливость/туман
    yellowish = sum(1 for p in px if p[0]>170 and p[1]>140 and p[2]<110)               # тост/фид
    lightgray = sum(1 for p in px if 150<p[0]<235 and 155<p[1]<240 and 155<p[2]<240)   # молочный туман
    return {
        'size': (w, h),
        'nonwhite_pct': round(nonwhite/n*100, 1),
        'nonblack_pct': round(nonblack/n*100, 1),
        'blueish_px': blueish,
        'yellowish_px': yellowish,
        'lightgray_pct': round(lightgray/n*100, 1),
    }

checks = []

# 1. выносливость: полоса под HP в левом нижнем углу (синяя полоса)
r = stats('download/v15_stamina.png', region=(0.0, 0.82, 0.30, 0.98))
checks.append(('stamina: экран отрисован', r['nonwhite_pct'] > 3, r))
# полоса тонкая (~122×6 px) + антиалиасинг → порог 120
checks.append(('stamina: синяя полоса в зоне HP (низ-слева)', r['blueish_px'] > 120, r))

# 2. тост: жёлтая плашка вверху-центре
r = stats('download/v15_toast.png', region=(0.30, 0.10, 0.70, 0.28))
checks.append(('toast: жёлтый текст плашки вверху-центре', r['yellowish_px'] > 60, r))

# 3. туман: молочная дымка на всём экране
r = stats('download/v15_fog.png')
checks.append(('fog: экран отрисован', r['nonwhite_pct'] > 2, r))
checks.append(('fog: много молочно-серых пикселей (дымка)', r['lightgray_pct'] > 6, r))

ok = True
for name, cond, r in checks:
    print(('✓' if cond else '✗ FAIL'), name, '—', {k: v for k, v in r.items() if k != 'size'})
    ok = ok and cond
sys.exit(0 if ok else 1)
