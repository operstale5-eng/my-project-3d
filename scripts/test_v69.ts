// test_v69.ts — юнит-тесты v69 «ПОБЕГ/ВХОД»:
//  A. ТУННЕЛЬ ИТК-9: трапы обеих шахт — нижняя ступень НА ПОЛУ
//     хода 3.0 (v34: 3.5 — вход замурован с 2 сторон); 11×0.4 = 4.4 —
//     точное перекрытие проёма; крышки-щиты откинуты от проёмов;
//     тачка вплотную к восточной стене (запад ≥1.28 м — пройти)
//  B. ГОЛОВА/ПОТОЛОК у устья: floorY 3.0 + рост 1.8 = 4.8 < 5.3
//     (потолок хода/перемычка) — вход/выход проходимы МАТЕМАТИКОЙ
//  C. ЗИПЛАЙН L6 «ПОБЕГ»: 6 линий в сети, анкер ЮВ вышки (17.9),
//     длина 51 м, уклон 13%, клиренс над рельефом ≥2 м, над южной
//     стеной/егозой ≥2.4 м, финиш на поле 9.0 в ≥2.5 м от настила
//     ПОДКОПА, boardable из кабины вышки (dy ≤ 2)
//  D. WORLD-структура: кронштейн анкера на ЮВ вышке (ti 3),
//     finishInfo['ПОБЕГ'], старых формул нет
import * as fs from 'fs'
import { ZIPLINES, TUNNEL, PRISON, terrainHeight, isWater } from '../src/lib/game/world'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => {
  ok ? (pass++, console.log('OK ' + n + (e ? ' — ' + e : ''))) : (fail++, console.log('FAIL ' + n + (e ? ' — ' + e : '')))
}
const world = fs.readFileSync('src/lib/game/world.ts', 'utf8')

// ============================================================
// A. ТУННЕЛЬ: константы трапа
// ============================================================
{
  check('A1 трап: 11 ступеней, подъём 0.6, шаг 0.4 (56°)',
    TUNNEL.rungs === 11 && TUNNEL.rise === 0.6 && TUNNEL.run === 0.4,
    `${TUNNEL.rungs}×${TUNNEL.rise}/${TUNNEL.run}`)
  check('A2 перекрытие проёма ТОЧНОЕ: 11×0.4 = 4.4 = ширина шахты',
    Math.abs(TUNNEL.rungs * TUNNEL.run - TUNNEL.shaftHalfZ * 2) < 1e-9,
    `${(TUNNEL.rungs * TUNNEL.run).toFixed(2)} vs ${(TUNNEL.shaftHalfZ * 2).toFixed(2)}`)
  // ступени: ВХОД ry = gy - i*rise → низ = 9 - 10×0.6 = 3.0
  const gy = PRISON.baseH
  const inTop = gy, inBot = gy - (TUNNEL.rungs - 1) * TUNNEL.rise
  const outBot = TUNNEL.floorY, outTop = TUNNEL.floorY + (TUNNEL.rungs - 1) * TUNNEL.rise
  check('A3 ВХОДНАЯ шахта: верх 9.0 / НИЗ 3.0 = ПОЛ хода (v69)',
    Math.abs(inTop - 9) < 1e-9 && Math.abs(inBot - TUNNEL.floorY) < 1e-9,
    `${inTop.toFixed(2)}/${inBot.toFixed(2)}`)
  check('A4 ВЫХОДНОЙ колодец: низ 3.0 = ПОЛ хода, верх 9.0 (v69)',
    Math.abs(outBot - TUNNEL.floorY) < 1e-9 && Math.abs(outTop - gy) < 1e-9,
    `${outBot.toFixed(2)}..${outTop.toFixed(2)}`)
}

// ============================================================
// B. ПРОХОДИМОСТЬ УСТЬЯ МАТЕМАТИКОЙ (репорт «не могу войти»)
// ============================================================
{
  const PLAYER_H = 1.8
  // УСТЬЕ (перемычка 5.3 над ПОЛОМ хода 3.0): игрок проходит устье
  // на нижней ступени (= пол хода) — зазор головы до потолка ≥0.4
  const mouthY = Math.max(
    PRISON.baseH - (TUNNEL.rungs - 1) * TUNNEL.rise,   // вход: низ трапа
    TUNNEL.floorY,                                      // выход: низ трапа
  )
  const worst = (TUNNEL.floorY + TUNNEL.ceilClear) - mouthY - PLAYER_H
  check('B1 у устья: голова ≥0.4 м ЗАПАСА до перемычки 5.3',
    worst >= 0.4, `запас ${worst.toFixed(2)} м`)
  // шахты открыты сверху (hatchCeil 9.35) — верхним ступеням потолка нет
  check('B1b шахты открыты: hatchCeil 9.35, потолок только у устья 5.3',
    TUNNEL.hatchCeil > TUNNEL.floorY + TUNNEL.ceilClear + 3,
    `hatch ${TUNNEL.hatchCeil}`)
  // v34-баг: на нижней 3.5 запас был -0.0 (5.3 - 3.5 - 1.8 = 0)
  const v34Gap = (TUNNEL.floorY + TUNNEL.ceilClear) - (TUNNEL.floorY + 0.5) - PLAYER_H
  check('B2 (контраст) v34 давала запас 0.0 — FP-чирк потолка = замок',
    Math.abs(v34Gap) < 1e-9, `${v34Gap.toFixed(2)}`)
  // пол хода: floorY 3.0 + 1.8 = 4.8 < 5.3
  check('B3 в самом ходе: голова 4.8 < потолок 5.3 (запас 0.5)',
    TUNNEL.floorY + PLAYER_H < TUNNEL.floorY + TUNNEL.ceilClear - 0.45,
    `${(TUNNEL.floorY + PLAYER_H).toFixed(2)}`)
}

// ============================================================
// C. ЗИПЛАЙН L6 «ПОБЕГ»
// ============================================================
{
  check('C1 СЕТЬ: 6 линий, L6 = «ПОБЕГ» (последняя)',
    ZIPLINES.length === 6 && ZIPLINES[5].name === 'ПОБЕГ',
    ZIPLINES.map(z => z.name).join('/'))
  const z = ZIPLINES[5]
  const L = Math.hypot(z.bx - z.ax, z.bz - z.az)
  check('C2 длина 50.4 м', Math.abs(L - 50.4) <= 1, `${L.toFixed(1)} м`)
  const slope = (z.ay - z.by) / L
  check('C3 уклон 12-14%', slope > 0.12 && slope < 0.14, `${(slope * 100).toFixed(1)}%`)
  // клиренс над рельефом
  let minClr = Infinity, at = 0
  for (let s = 0; s <= 240; s++) {
    const t = s / 240
    if (t < 0.02 || t > 0.95) continue
    const x = z.ax + (z.bx - z.ax) * t, zz = z.az + (z.bz - z.az) * t
    const cy = z.ay + (z.by - z.ay) * t - z.sag * Math.sin(Math.PI * t)
    const c = cy - terrainHeight(x, zz)
    if (c < minClr) { minClr = c; at = t }
  }
  check('C4 клиренс над рельефом ≥2 м по трассе', minClr >= 2, `мин ${minClr.toFixed(1)} м @t=${at.toFixed(2)}`)
  // южная стена периметра: z 646, верх 14.0 + егоза 0.9
  {
    const tW = (646 - z.az) / (z.bz - z.az)
    const cy = z.ay + (z.by - z.ay) * tW - z.sag * Math.sin(Math.PI * tW)
    check('C5 над южной стеной/егозой (14.9) запас ≥2.4 м', cy - 14.9 >= 2.4,
      `трос ${cy.toFixed(1)} м, запас ${(cy - 14.9).toFixed(1)} м`)
  }
  // приоритет [F]: турель «УТЁС» (r 1.75 от центра кабины) не глотает
  // зону анкера: расстояние анкер→центр > 1.75
  const dAnchorTurret = Math.hypot(z.ax - (PRISON.x + 28), z.az - (PRISON.z + 22))
  check('C5b анкер вне зоны турели (≥1.75 м от центра кабины)', dAnchorTurret >= 1.75,
    `${dAnchorTurret.toFixed(2)} м`)
  // финиш: плоское поле 9.0 (флаттен тюрьмы), сухо
  const hF = terrainHeight(z.bx, z.bz)
  check('C6 финиш на поле 9.0', Math.abs(hF - 9) <= 0.15, `h=${hF.toFixed(2)}`)
  let wet = 0
  for (let s = 0; s <= 20; s++) {
    const t = 0.95 + s / 20 * 0.04
    const x = z.ax + (z.bx - z.ax) * t, zz = z.az + (z.bz - z.az) * t
    if (isWater(x, zz)) wet++
  }
  check('C7 хвост финиша сухой', wet === 0, `вода ${wet}/21`)
  // расстояние от финишных столбов до настила ПОДКОПА (вост. кромка x -62.525)
  check('C8 финиш ≥2.5 м от настила ПОДКОПА', Math.abs(z.bx + 62.525) >= 2.5,
    `${(z.bx + 62.525).toFixed(1)} м до кромки`)
  // boardable из кабины ЮВ вышки: пол 16.86 (9+7.7+0.16), |dy| ≤ 2
  const cabY = PRISON.baseH + PRISON.towerH + 0.16
  check('C9 анкер в 1.1 м над полом кабины (boardable dy ≤ 2)',
    Math.abs(z.ay - cabY) <= 2 && Math.abs(z.ay - cabY) > 0.5,
    `dy=${(z.ay - cabY).toFixed(2)}`)
  // XZ от центра кабины (южный парапет) ≤ 2.4
  const dXZ = Math.hypot(z.ax - (PRISON.x + 28), z.az - (PRISON.z + 22))
  check('C10 анкер ≤2.4 м XZ от центра кабины', dXZ <= 2.4, `${dXZ.toFixed(2)} м`)
  // ранний сход: назад в кабину (backD 1.4 → z 642.8 внутри 640.4..643.6)
  const yaw = Math.atan2(z.bx - z.ax, z.bz - z.az)
  const bx = z.ax - Math.sin(yaw) * z.backD, bz = z.az - Math.cos(yaw) * z.backD
  check('C11 ранний сход [F] — назад в кабину', z.backD === 1.4
    && Math.abs(bx + 32) <= 1.8 && bz > PRISON.z + 22 - 1.6 && bz < PRISON.z + 22 + 1.6,
    `(${bx.toFixed(1)}, ${bz.toFixed(1)})`)
}

// ============================================================
// D. WORLD-структура
// ============================================================
{
  check('D1 кронштейн анкера на ЮВ вышке (ti 3, ZIPLINES.find ПОБЕГ)',
    /if \(ti === 3\) \{/.test(world) && /ZIPLINES\.find\(z => z\.name === 'ПОБЕГ'\)/.test(world))
  check('D2 finishInfo: щит ПОБЕГА («ТЮРЬМА … ВЫШКА»)',
    /'ПОБЕГ': \['ТЮРЬМА «ЮЖНАЯ» · ЮВ ВЫШКА'/.test(world))
  check('D3 старой формулы ступеней НЕТ (F + 0.5 + i)',
    !/F \+ 0\.5 \+ i \* T\.rise/.test(world))
  check('D4 тачка у восточной стены (TX + 0.64)',
    /tray\.position\.set\(TX \+ 0\.64/.test(world)
    && /cx: TX \+ 0\.64, cz: wz/.test(world))
  check('D5 крышка ВХОДА откинута запад (TX - 2.6, без наезда на настил)',
    /lid\.position\.set\(TX - 2\.6, gy \+ 0\.06, T\.inZ - 0\.2\)/.test(world))
  check('D6 крышка ВЫХОДА откинута юг (+2.6 от кромки)',
    /lid\.position\.set\(TX, gy \+ 0\.06, cz \+ T\.shaftHalfZ \+ 2\.6\)/.test(world))
  check('D7 куст у выхода уехал из-под щита ([2.4, 4.4])',
    /\[2\.4, 4\.4, 0\.8\]/.test(world) && !/\[0\.1, 4\.0, 0\.8\]/.test(world))
  // тачка: западный проход ≥ 1.28 м (0.95*2 - 0.62) — игрок 0.8 проходит
  {
    const west = TUNNEL.clearW - 0.62
    check('D8 запад тачки свободен ≥1.2 м (проход игрока 0.8)', west >= 1.2, `${west.toFixed(2)} м`)
  }
  // вымпел/щит не забыты
  check('D9 вымпел-метка анкера построен (pennant)',
    /pennant\.position\.set\(zP\.ax, zP\.ay \+ 0\.42, zP\.az\)/.test(world))
}

console.log(`\n=== v69: ${pass} OK / ${fail} FAIL ===`)
if (fail > 0) process.exit(1)
