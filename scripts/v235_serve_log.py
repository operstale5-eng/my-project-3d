#!/usr/bin/env python3
# v235_serve_log.py — доказательство из ЖУРНАЛА локального сервера: какие
# файлы моделей игра запросила, пока работала (аудит scripts/v235_verify.js
# в режиме «Свободный мир»; страницы под программным рендером виснут раньше,
# чем успевают разобраться все модели, — журнал показывает сами запросы).
#   python3 scripts/v235_serve_log.py <журнал сервера> <ЧЧ:ММ начала> <ЧЧ:ММ конца>
# Проверяет: каждый из 11 файлов массового лута (LOOT_GLBS) запрошен ровно
# один раз (лениво, без повторов) и получен с кодом 200; декодер Draco — тоже.
import re, sys

FILES = {  # ключ → файл (как в src/lib/game/lootglb.ts)
    'ammo_9mm': 'ammo9.glb', 'ammo_45': 'ammo40.glb', 'ammo_rifle': 'ammo_stack.glb',
    'ammo_old': 'ammo_old.glb', 'firstaid': 'first_aid_box.glb', 'medkit': 'aid_kit_ai.glb',
    'pills': 'pill_bottle.glb', 'energy': 'hexaberry_soda.glb', 'vest': 'vest.glb',
    'helmet': 'helmet.glb', 'grenade': 'grenade_rgd_5.glb',
}
log, t0, t1 = sys.argv[1], sys.argv[2], sys.argv[3]
ok = True
cnt = {}


def check(label, cond, info=''):
    global ok
    ok = ok and bool(cond)
    print(('OK   ' if cond else 'FAIL ') + label + (f'   [{info}]' if info else ''))


line_re = re.compile(r'\[(\d\d/\w{3}/\d{4} )?(\d\d:\d\d:\d\d)[^\]]*\] "GET (\S+) HTTP/[\d.]+" (\d{3}) ')
n_lines = 0
for line in open(log, encoding='utf-8', errors='replace'):
    m = line_re.search(line)
    if not m:
        continue
    t, path, status = m.group(2), m.group(3), m.group(4)
    if not (t0 <= t <= t1):
        continue
    n_lines += 1
    if path.startswith('/models/items/') or 'draco' in path:
        cnt.setdefault(path, []).append(status)
print(f'запросов за {t0}–{t1}: {n_lines}; из них модели предметов и декодер Draco: {sum(len(v) for v in cnt.values())}')
for key, f in FILES.items():
    st = cnt.get(f'/models/items/{f}', [])
    check(f'{key}: {f} запрошен один раз, получен (200)', st == ['200'], ' '.join(st) or 'запросов не было')
for d in ['draco_decoder.wasm', 'draco_wasm_wrapper.js']:
    st = [s for p, ss in cnt.items() if p.endswith(d) for s in ss]
    check(f'декодер Draco {d} получен (200)', '200' in st, ' '.join(st) or 'запросов не было')
extra = sorted(p for p in cnt if p.startswith('/models/items/') and p.split('/')[-1] not in FILES.values())
print(f'прочие модели предметов (прочий лут и снаряжение): {len(extra)} файлов, '
      f'все с кодом 200: {all("200" in cnt[p] for p in extra)}')
print('ИТОГ:', 'ВСЕ 11 МОДЕЛЕЙ МАССОВОГО ЛУТА ЗАПРОШЕНЫ И ПОЛУЧЕНЫ' if ok else 'ЕСТЬ РАСХОЖДЕНИЯ')
sys.exit(0 if ok else 1)
