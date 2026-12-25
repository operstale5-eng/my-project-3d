#!/usr/bin/env python3
"""menucmp6.py — где ИИ-диагностика/ПРЯМОЙ ЭФИР жили в UI v271."""
import re

def dec(path):
    b = open(path, encoding='utf-8', errors='replace').read()
    return re.sub(r'\\u([0-9A-Fa-f]{4})', lambda m: chr(int(m.group(1), 16)), b)

b = dec('/tmp/menucmp/a271/resources/app.js')

# ИИ-диагностика: ищем «тормозит ВИДЕОКАРТА» и смотрим ближайшие заголовки выше
i = b.find('тормозит ВИДЕОКАРТА')
print('=== вокруг тормозит ВИДЕОКАРТА (400 до) ===')
print(b[max(0, i-1500):i+200].replace('\n', ' ')[:1700])
