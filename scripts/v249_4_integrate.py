#!/usr/bin/env python3
"""v249_4_integrate.py — встроить радиотелескоп «MM wave Solar» (32.2):
props.ts (определение, «нога»-цилиндр как у вышек) + game.ts (двор
метеостанции «МЕТЕО», 40 м от самой станции)."""

P1 = '/home/z/my-project/src/lib/game/props.ts'
s = open(P1, encoding='utf-8').read()
old1 = "  ['meteo_sf', 'meteo_station.glb', 'buildings', 1, 0xb9c2c6],   // без текстур — «крашеный металл»"
new1 = old1 + "\n  ['radiotelescope_sf', 'radio_telescope.glb', 'buildings', 1],  // v249.4: 32.2 «MM wave Solar» — 0.8 МБ, 126К трис"
assert s.count(old1) == 1
open(P1, 'w', encoding='utf-8').write(s.replace(old1, new1))
print('[ok] props.ts: radiotelescope_sf')

P2 = '/home/z/my-project/src/lib/game/game.ts'
s = open(P2, encoding='utf-8').read()
# 1) TOWER-класс коллайдера (нога-цилиндр, подойти можно вплотную)
old2 = "'crane_sf', 'pumpjack_sf', 'fire_lookout_sf'])"
assert s.count(old2) == 1
s = s.replace(old2, "'crane_sf', 'pumpjack_sf', 'fire_lookout_sf', 'radiotelescope_sf'])")
# 2) постановка: 40 м от метеостанции, чашей на юго-запад (в сторону моря)
old3 = "        // 25.0 СТАНЦИЯ КАНАТНОЙ ДОРОГИ (длинная ось X, платформа −X,"
new3 = """        // 24.1 РАДИОТЕЛЕСКОП «MM WAVE SOLAR» (32.2, v249.4) — научный двор
        // «МЕТЕО»: 40 м от метеостанции, тарелка смотрит на юго-запад
        if (putW('radiotelescope_sf', -296, -252, 7, Math.PI * 0.75, { dry: true })) n++
        // 25.0 СТАНЦИЯ КАНАТНОЙ ДОРОГИ (длинная ось X, платформа −X,"""
assert s.count(old3) == 1
s = s.replace(old3, new3)
open(P2, 'w', encoding='utf-8').write(s)
print('[ok] game.ts: TOWER-коллайдер + постановка (-296,-252)')
