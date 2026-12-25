#!/usr/bin/env python3
"""menucmp7.py — полный блок perf-панели v271 (Логика/Рендер/ИИ-диагностика)."""
import re

def dec(path):
    b = open(path, encoding='utf-8', errors='replace').read()
    return re.sub(r'\\u([0-9A-Fa-f]{4})', lambda m: chr(int(m.group(1), 16)), b)

b = dec('/tmp/menucmp/a271/resources/app.js')

# Находим после "ИИ: всё в порядке" — начало блока v=[], потом рендер панели
i = b.find('ИИ: всё в порядке')
# панель рендерится ПОСЛЕ вычислений v — ищем вперёд "r===1" или "r===2" или r&&(
seg = b[i:i+9000]
# печатаем отрисовку панели
j = seg.find('r===1')
if j < 0: j = seg.find('r!==0')
print(seg[max(0,j-200):j+5000])
