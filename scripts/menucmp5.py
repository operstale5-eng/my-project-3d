#!/usr/bin/env python3
"""menucmp5.py — как v271 управлял LoadingScreen: onEnter/ge, Q, прогресс."""
import re

def dec(path):
    b = open(path, encoding='utf-8', errors='replace').read()
    return re.sub(r'\\u([0-9A-Fa-f]{4})', lambda m: chr(int(m.group(1), 16)), b)

b = dec('/tmp/menucmp/a271/resources/app.js')
i = b.find('fixed inset-0 bg-black')
zone = b[max(0, i - 45000):i]

# ge — это onEnter. Ищем определение ge= и вызовы ge(
print('=== ge= (onEnter) ===')
for m in re.finditer(r'\bge=', zone):
    print(zone[max(0, m.start()-250):m.end()+250].replace('\n', ' '))
    print('---')

print()
print('=== mz={onEnter:ge} ===')
j = b.find('mz,{onEnter:ge}')
print(b[max(0, j-100):j+400].replace('\n', ' '))
