#!/usr/bin/env python3
"""v248_waiting_list.py — список выбранных юзером Sketchfab-моделей,
которые НЕ скачаны (нет .sftokenc). Номера — из каталога v247
(категория.вариант). Записывает download/v248_ждут_токен_sketchfab.txt
и печатает список. python -I scripts/v248_waiting_list.py"""
import re

TXT = '/home/z/my-project/download/v247_catalog_HQ_models.txt'
OUT = '/home/z/my-project/download/v248_ждут_токен_sketchfab.txt'

# выбор юзера (SF-часть): категория → вариант
WANT = {
    3: 1, 7: 1, 8: 1, 9: 1, 14: 2, 15: 2, 16: 1, 18: 1, 19: 1, 24: 1,
    25: 2, 26: 2, 28: 1, 32: 2, 39: 1, 41: 1, 46: 4, 47: 1, 50: 1,
    51: 1, 53: 1, 55: 1, 56: 1, 60: 2, 65: 1, 67: 1, 72: 1, 75: 1, 76: (1, 2),
}
# 14/15/16 — «возможно», 51 — «дополнением, не на замену», 66.3/42.1 уже PH

txt = open(TXT, encoding='utf-8').read()
cats = re.findall(r'^\[(.+?)\]$', txt, re.M)
rows = []
for i in sorted(WANT):
    v = WANT[i]
    cat = cats[i - 1]
    seg = txt.split('[' + cat + ']', 1)[1].split('[')[0]
    lines = [l.strip() for l in seg.split('\n') if l.strip()]
    idxs = v if isinstance(v, tuple) else (v,)
    for ix in idxs:
        if ix <= len(lines):
            rows.append((i, ix, cat, lines[ix - 1]))

NOTE = {
    14: 'возможно', 15: 'возможно', 16: 'возможно',
    51: 'дополнением к нашим, не на замену',
    56: 'краб — новый вид фауны побережья',
}
hdr = ['МОДЕЛИ ПО ВАШЕМУ ВЫБОРУ, ОЖИДАЮТ ТОКЕН SKETCHFAB',
       'НЕТ .sftokenc — скачать оригиналы нельзя. Пришлите токен',
       '(файл /home/z/my-project/.sftokenc), и все встанут в игру.',
       'Формат номера: категория.вариант из каталога v247.', '']
with open(OUT, 'w', encoding='utf-8') as f:
    f.write('\n'.join(hdr) + '\n')
    for i, ix, cat, line in rows:
        note = (' — ' + NOTE[i]) if i in NOTE else ''
        f.write('%d.%d [%s]%s\n  %s\n' % (i, ix, cat, note, line))
    f.write('\nИТОГО: %d моделей\n' % len(rows))
print('\n'.join(hdr))
for i, ix, cat, line in rows:
    note = (' — ' + NOTE[i]) if i in NOTE else ''
    print('%d.%d [%s]%s' % (i, ix, cat, note))
    print('   ' + line[:120])
print('ИТОГО:', len(rows), 'моделей →', OUT)
