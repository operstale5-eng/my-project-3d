#!/usr/bin/env python3
"""v249_3_patch_places.py — координаты докачанных моделей v249.3 по
результатам паспорта (scripts/sfview: мир + кит, дословный код putW) и
поиска ровных площадок (__sf.flat): убраны вода/уклон/дорога под
подошвой. Мотоцикл «Днепр» — высота 1.2 м (модель в СМ: без масштаба
вставал гигантом 211 м с коробкой-коллайдером 12×12 м)."""
P = '/home/z/my-project/src/lib/game/game.ts'
s = open(P, encoding='utf-8').read()
pairs = [
    ("putW('garages_sf', -614 + 36, -110, 3.2, 0, { dry: true })",
     "putW('garages_sf', -566, -110, 3.2, 0, { dry: true })"),
    ("putW('garages_sf', -614 + 58, -110, 3.2, Math.PI, { dry: true })",
     "putW('garages_sf', -556, -110, 3.2, Math.PI, { dry: true })"),
    ("putW('residential_sf', 250, 424, 15, Math.atan2(100, -44), { dry: true })",
     "putW('residential_sf', 272, 396, 15, Math.atan2(100, -44), { dry: true })"),
    ("putW('residential_sf', -592, 522, 15, Math.atan2(72, -42), { dry: true })",
     "putW('residential_sf', -556, 520, 15, Math.atan2(72, -42), { dry: true })"),
    ("putW('substation_sf', -68, 182, 0, 0.9, { dry: true })",
     "putW('substation_sf', 18, 170, 0, 0.9, { dry: true })"),
    ("putW('grain_elevator_sf', 452, 30, 22, 0, { dry: true })",
     "putW('grain_elevator_sf', 466, -38, 22, 0, { dry: true })"),
    ("putW('meteo_sf', -265 + 16, -296 + 9, 1.9, 0.6, { dry: true })",
     "putW('meteo_sf', -264, -280, 1.9, 0.6, { dry: true, sink: 0.4 })"),
    ("putW('fire_lookout_sf', 448, 470, 18, 0.4, { dry: true })",
     "putW('fire_lookout_sf', 428, 450, 14, 0.4, { dry: true, sink: 0.6 })"),
    ("putW('industrial_sf', 478, 338, 10, 0.5, { dry: true })",
     "putW('industrial_sf', 416, 360, 6, 0.5, { dry: true })"),
    ("putW('farm_set_sf', 96, 232, 8, 0, { dry: true })",
     "putW('farm_set_sf', 50, 200, 8, 0, { dry: true })"),
    ("putW('dnepr_sf', -614 + 47, -110 + 7, 0, 0.9, { dry: true })",
     "putW('dnepr_sf', -567, -103, 1.2, 0.9, { dry: true })"),
]
for old, new in pairs:
    assert s.count(old) == 1, (old, s.count(old))
    s = s.replace(old, new)
open(P, 'w', encoding='utf-8').write(s)
print('[ok]', len(pairs), 'расстановок')
