#!/usr/bin/env python3
# v254_voxel_first.py — ветка воксельных коллайдеров ставится ПЕРВОЙ в
# цепочке классов (иначе её перехватывал SOLID-класс: live-проба v254
# показала «воксельные коллайдеры: {}»). Башни (TOWER) не трогаем —
# у них свои подъёмы/лестницы.
import re, sys
p = 'src/lib/game/game.ts'
s = open(p, encoding='utf-8').read()
if 'else if (SOLID.has(key)) {' not in s:
    s2 = re.sub(r"            if \(VOXEL\.has\(key\)\) \{\n              try \{\n                const vx = voxelColliders\(b\.group, \{ door: VOXEL_DOOR\[key\] \}\).*?\} else if \(ENTERABLE\.has\(key\)\) \{",
                "            if (ENTERABLE.has(key)) {", s, count=1, flags=re.S)
    if s2 == s: print('!! мёртвая ветка не найдена'); sys.exit(1)
    s = s2
    a = "          if (SOLID.has(key)) {"
    if s.count(a) != 1: print('!! SOLID-ветка не уникальна:', s.count(a)); sys.exit(1)
    b = """          if (VOXEL.has(key)) {
            // v254 «войти в модель»: коллайдеры по реальной геометрии (VOXEL выше)
            try {
              const vx = voxelColliders(b.group, { door: VOXEL_DOOR[key] })
              if (!vx.length) throw new Error('пусто')
              for (const v of vx) lateCols.push(v)
              vxStat[key] = (vxStat[key] ?? 0) + vx.length
            } catch {
              // страховка — прежняя глухая коробка по bbox
              const lim0 = 60
              lateCols.push({ kind: 'box', cx: cy.x, cz: cy.z, y0, y1, hx: Math.min(hx, lim0), hz: Math.min(hz, lim0) })
              vxStat[key] = -1
            }
          } else if (SOLID.has(key)) {"""
    s = s.replace(a, b, 1)
    old = "'rural_house_sf', 'grain_elevator_sf', 'excavator_sf', 'crane_sf', 'bus_stop_sf', 'fire_lookout_sf',\n          'watchtower_sf', 'watertower_sf', 'container_sf', 'an2_sf'])"
    new = "'rural_house_sf', 'grain_elevator_sf', 'excavator_sf', 'crane_sf', 'bus_stop_sf',\n          'container_sf', 'an2_sf'])"
    if old not in s: print('!! список VOXEL не найден'); sys.exit(1)
    s = s.replace(old, new, 1)
    open(p, 'w', encoding='utf-8').write(s)
    print('ok: VOXEL — первая ветка, башни исключены')
else:
    print('уже применено')
