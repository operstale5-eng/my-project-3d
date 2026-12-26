#!/usr/bin/env python3
"""menucmp8.py — хвост perf-панели: Кадр по частям + Железо."""
import re

def dec(path):
    b = open(path, encoding='utf-8', errors='replace').read()
    return re.sub(r'\\u([0-9A-Fa-f]{4})', lambda m: chr(int(m.group(1), 16)), b)

b = dec('/tmp/menucmp/a271/resources/app.js')
i = b.find('ИИ: всё в порядке')
seg = b[i:i+12000]
j = seg.find('Кадр по частям')
print(seg[j:j+2800])
