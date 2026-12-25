#!/usr/bin/env python3
"""menucmp4.py — контекст пропавших строк v271 (правильный декод эскейпов)."""
import re

def dec(path):
    b = open(path, encoding='utf-8', errors='replace').read()
    return re.sub(r'\\u([0-9A-Fa-f]{4})', lambda m: chr(int(m.group(1), 16)), b)

b271 = dec('/tmp/menucmp/a271/resources/app.js')

for needle in ('ИИ-диагностика', 'тормозит ВИДЕОКАРТА', 'Железо', 'ИГРАТЬ СЕЙЧАС'):
    print(f'======== {needle} ========')
    for m in re.finditer(re.escape(needle), b271):
        s = max(0, m.start()-350); e = m.end()+350
        print('---')
        print(b271[s:e].replace('\n', ' '))
    print()
