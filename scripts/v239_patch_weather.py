#!/usr/bin/env python3
# v239 «ЗИМА»: погода — дождевые фронты зимой идут СНЕГОМ (snowK),
# дождевая сетка/брызги/потёки/лужи/гроза спят, слова — зимние.
import sys

P = 'src/lib/game/weather.ts'
s = open(P, encoding='utf-8').read()


def rep(old, new, count=1):
    global s
    n = s.count(old)
    assert n == count, f'ожидалось {count} вхождений, найдено {n}: {old[:70]!r}'
    s = s.replace(old, new)


rep("""import { terrainHeight, waterSurfaceAt } from './world'
""", """import { terrainHeight, waterSurfaceAt } from './world'
import { isWinter } from './winter'
""")

rep("""  cloudK = 0.15
  rainK = 0
  stormK = 0
  fogK = 0
""", """  cloudK = 0.15
  rainK = 0
  stormK = 0
  fogK = 0
  /** v239 «ЗИМА»: интенсивность снегопада 0..1 — влага дождевых
   *  фронтов зимой выпадает снегом (game.ts → Snowfall) */
  snowK = 0
""")

rep("""    this.cloudK = s.cloud
    this.rainK = s.rain
    this.stormK = s.storm
    this.fogK = s.fog
""", """    this.cloudK = s.cloud
    this.fogK = s.fog
    // v239 «ЗИМА»: дождевых фронтов нет — их влага идёт в СНЕГ;
    // дождевая сетка, брызги, потёки, лужи и гроза зимой спят
    // (rainK/stormK = 0), мир сухой и морозный
    if (isWinter()) {
      this.snowK = s.rain
      this.rainK = 0
      this.stormK = 0
    } else {
      this.snowK = 0
      this.rainK = s.rain
      this.stormK = s.storm
    }
""")

rep("""  label(): string {
    if (this.fogK > 0.6) return 'ТУМАН'
""", """  label(): string {
    if (isWinter()) {
      if (this.fogK > 0.6) return 'МОРОЗНЫЙ ТУМАН'
      if (this.snowK > 0.62) return 'МЕТЕЛЬ'
      if (this.snowK > 0.12) return 'СНЕГОПАД'
      if (this.cloudK > 0.62) return 'ПАСМУРНО'
      if (this.cloudK > 0.32) return 'ОБЛАЧНО'
      return 'ЯСНО · МОРОЗ'
    }
    if (this.fogK > 0.6) return 'ТУМАН'
""")

open(P, 'w', encoding='utf-8').write(s)
print('weather.ts: зимние фронты внесены')
