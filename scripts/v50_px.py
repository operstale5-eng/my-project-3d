#!/usr/bin/env python3
# v50_px.py — пиксельный анализ «трава на трассе»: в нижней центральной
# зоне кадра (полотно перед камерой) доля зелени vs асфальта
import sys
from PIL import Image

def analyze(path, label):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    # дорога перед камерой: центральная полоса, нижние 45% кадра
    box = im.crop((int(w*0.30), int(h*0.55), int(w*0.70), int(h*0.99)))
    px = list(box.getdata())
    n = len(px)
    green = sum(1 for r,g,b in px if g > 70 and g > r*1.15 and g > b*1.12)
    asphalt = sum(1 for r,g,b in px if abs(r-g) < 18 and abs(g-b) < 18 and 55 < r < 150 and 55 < g < 150)
    sky = sum(1 for r,g,b in px if b > 150 and b > r*1.2)
    print(f"{label}: зелень {green/n*100:.1f}%  асфальт {asphalt/n*100:.1f}%  (пикс {n})")
    return green/n, asphalt/n

for label, path in [
    ('R3 Железногорск (выемка 7 м)', '/home/z/my-project/download/v50_probe_r3_zhelez.jpg'),
    ('R2 Дубки (выемка 4 м)   ', '/home/z/my-project/download/v50_probe_r2_dubki.jpg'),
    ('R17 Санаторий (выемка 8 м)', '/home/z/my-project/download/v50_probe_r17_sana.jpg'),
]:
    analyze(path, label)
