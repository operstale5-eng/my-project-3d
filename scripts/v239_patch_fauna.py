#!/usr/bin/env python3
# v239 «ЗИМА»: звери — следы на снегу (по полушагу), снег слегка
# вязнет; водоёмы для зверей остаются непроходимыми и под льдом
# (двигаются они по terrainHeight — на лёд не выходят). Чайки и
# поплавок удочки — на УРОВЕНЕ льда.
import re

def rep_all(path, old, new, count):
    s = open(path, encoding='utf-8').read()
    n = s.count(old)
    assert n == count, f'{path}: ожидалось {count}, найдено {n}: {old[:60]!r}'
    open(path, 'w', encoding='utf-8').write(s.replace(old, new))


# ---------- fauna.ts ----------
P = 'src/lib/game/fauna.ts'
s = open(P, encoding='utf-8').read()


def rep(old, new, count=1):
    global s
    n = s.count(old)
    assert n == count, f'ожидалось {count} вхождений, найдено {n}: {old[:70]!r}'
    s = s.replace(old, new)


rep("""import { terrainHeight, ROAD_AXES, TOWNS_LAYOUT, resolveCollisions, waterSurfaceAt } from './world'
""", """// v239 «ЗИМА»: водоём остаётся препятствием и под льдом (звери ходят
// по terrainHeight — на лёд не выходят), поэтому — летнее зеркало
import { terrainHeight, ROAD_AXES, TOWNS_LAYOUT, resolveCollisions, openWaterSurfaceAt as waterSurfaceAt } from './world'
import { isWinter } from './winter'
""")

rep("""  /** v200: текущее проигрываемое имя клипа (для смены crossfade) */
  curClip: string
}
""", """  /** v200: текущее проигрываемое имя клипа (для смены crossfade) */
  curClip: string
  /** v239 «ЗИМА»: путь с последнего следа и чередование ног (лево/право) */
  trackAcc?: number
  trackSide?: number
}
""")

rep("""  onPlayerDamaged: ((dmg: number, dirX: number, dirZ: number, attacker: string) => void) | null = null
""", """  onPlayerDamaged: ((dmg: number, dirX: number, dirZ: number, attacker: string) => void) | null = null
  /** v239 «ЗИМА»: след зверя на снегу — side ±1 (чередование ног) */
  onTrack: ((a: Animal, side: number) => void) | null = null
""")

rep("""          const step = a.speed * dt
          const nx = a.pos.x + Math.sin(a.yaw) * step
""", """          // v239 «ЗИМА»: снег слегка вязнет (шаг −12%)
          const step = a.speed * dt * (isWinter() ? 0.88 : 1)
          const nx = a.pos.x + Math.sin(a.yaw) * step
""")

rep("""            a.pos.x = nx
            a.pos.z = nz
            a.pos.y = terrainHeight(nx, nz)
""", """            a.pos.x = nx
            a.pos.z = nz
            a.pos.y = terrainHeight(nx, nz)
            // v239 «ЗИМА»: СЛЕДЫ — каждый полушаг печатает одну ногу
            // (олень 0.75 м, лиса 0.5 м, заяц 0.42 м; чередование сторон)
            if (isWinter() && this.onTrack) {
              a.trackAcc = (a.trackAcc ?? 0) + step
              const half = a.kind === 'hare' ? 0.42 : a.kind === 'fox' ? 0.5 : 0.75
              if (a.trackAcc >= half) {
                a.trackAcc = 0
                a.trackSide = -(a.trackSide ?? 1)
                this.onTrack(a, a.trackSide)
              }
            }
""")

open(P, 'w', encoding='utf-8').write(s)
print('fauna.ts: следы внесены')

# ---------- birds.ts / fishing.ts: уровень льда ----------
rep_all("src/lib/game/birds.ts", "waterSurfaceAt", "waterLevelAt", 4)
rep_all('src/lib/game/fishing.ts', 'waterSurfaceAt', 'waterLevelAt', 2)
print('birds.ts / fishing.ts: уровень льда')
