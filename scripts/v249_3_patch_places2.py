#!/usr/bin/env python3
"""v249_3_patch_places.py (2-я часть) — координаты СТАРЫХ мировых моделей
v249.1/2 (водонапорная башня, радиовышка, караулка, кран, экскаватор,
ангар, сруб, контейнеры, беседка) по результатам паспорта на лёгкой
странице (scripts/sfview) и поиска ровных площадок (__sf.flat): убраны
уклон до 12 м, вода под подошвой и дорога вплотную. Контейнеры порта
«ЗАТОН» — ряд из трёх стопок (стояли в одной точке, взаимно пересекаясь).
Маяк не тронут: стоит на берегу у воды (сухих площадок под подошву 42 м
в радиусе 40 м нет)."""
P = '/home/z/my-project/src/lib/game/game.ts'
s = open(P, encoding='utf-8').read()
pairs = [
    ("putW('watertower_sf', -30, -360 + 34, 16, 0.2)",
     "putW('watertower_sf', -38, -348, 16, 0.2)"),
    ("putW('radiotower_sf', 225 - 30, 50, 30, 0.9)",
     "putW('radiotower_sf', 213, 78, 30, 0.9)"),
    ("putW('watchtower_sf', -60 + 26, 620 - 26, 11, 2.4)",
     "putW('watchtower_sf', -36, 588, 11, 2.4)"),
    ("putW('crane_sf', 540 - 22, 100 + 8, 26, -0.6)",
     "putW('crane_sf', 502, 120, 26, -0.6)"),
    ("putW('excavator_sf', -455 + 40, -75 + 30, 6.5, 2.1)",
     "putW('excavator_sf', -437, -17, 6.5, 2.1)"),
    ("putW('hangar_sf', 560 - 40, -80 + 20, 12, 1.57)",
     "putW('hangar_sf', 470, -52, 12, 1.57)"),
    ("putW('logcabin_sf', t.x + dx, t.z + dz, 6.5, a)",
     "putW('logcabin_sf', t.x + dx + 6, t.z + dz - 10, 6.5, a)"),
    ("putW('container_sf', 540 + 12, 100 - 24, 5.9, 0.3)",
     "putW('container_sf', 545.1, 122.6, 5.9, 0.3)"),
    ("putW('container_sf', 540 + 18.5, 100 - 24, 5.9, 0.31)",
     "putW('container_sf', 560, 118, 5.9, 0.33)"),
    ("putW('container_sf', 540 + 15.2, 100 - 24, 5.9, 1.86)",
     "putW('container_sf', 574.9, 113.4, 5.9, 0.28)"),
    ("putW('beach_kit_sf', 145 + 24, 178 + 20, 4.2, 0.4)",
     "putW('beach_kit_sf', 165, 206, 4.2, 0.4)"),
]
for old, new in pairs:
    assert s.count(old) == 1, (old, s.count(old))
    s = s.replace(old, new)
open(P, 'w', encoding='utf-8').write(s)
print('[ok]', len(pairs), 'расстановок (старые модели v249.1/2)')
