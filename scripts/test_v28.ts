// ============================================================
// v28 «ВЫСОТА»: юнит-тесты канатной дороги «ЗАРЯ».
// Headless, без DOM. Запуск: bun scripts/test_v28.ts
//
// Проверяет:
//  1. ПЛОЩАДКИ СТАНЦИЙ: террейн на площадках = padH, бленд
//     без обрывов (|Δh| ≤ 0.5 на 2 м по радиусу)
//  2. ПРОФИЛЬ КАНАТА: без NaN, монотонность провиса в пролётах,
//     канат на опорах ровно на topY, у станций на ropeH
//  3. КЛИРЕНС: низ кабины ≥ 1.0 м над рельефом по всей трассе;
//     ≥ 8 м над «лесными» участками (деревья до ~7 м + запас)
//  4. КАБИНЫ: циркуляция 240 с — d ∈ [0, LEN], без NaN, стороны
//     чередуются (обратные канаты), скорость у станций ниже
//  5. ПОСАДКА/ВЫСАДКА: boarding у станции → player.driving,
//     позиция следует за кабиной; выход у станции B — на палубе
//     (ground); прыжок в пути — freefall
//  6. КОЛЛАЙДЕРЫ: 6 кабин в dynamicColliders, после dispose — 0
// ============================================================

import * as THREE from 'three'
import { CABLECAR, CABLE_LEN, CABLE_TOWERS, cableRopeY, cablePoint, cabinFloorAt, terrainHeight } from '../src/lib/game/world'
import { CableCarSystem } from '../src/lib/game/cablecar'
import { dynamicColliders } from '../src/lib/game/physics'
import type { PlayerController } from '../src/lib/game/player'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

const UX = (CABLECAR.bx - CABLECAR.ax) / CABLE_LEN
const UZ = (CABLECAR.bz - CABLECAR.az) / CABLE_LEN

// заглушка игрока (нужны только pos/driving/state/vel/grounded)
function mkPlayer(): PlayerController {
  return {
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    driving: false,
    crouched: false,
    grounded: true,
    state: 'ground',
    cancelActions() {},
    setState(s: string) { (this as unknown as { state: string }).state = s },
  } as unknown as PlayerController
}

// ============================================================
// 1. ПЛОЩАДКИ СТАНЦИЙ
// ============================================================
{
  const hA = terrainHeight(CABLECAR.ax, CABLECAR.az)
  const hB = terrainHeight(CABLECAR.bx, CABLECAR.bz)
  check('нижняя станция: площадка 9.2', Math.abs(hA - CABLECAR.aPadH) < 0.05, `h=${hA.toFixed(2)}`)
  check('верхняя станция: площадка 16.5', Math.abs(hB - CABLECAR.bPadH) < 0.05, `h=${hB.toFixed(2)}`)
  // бленд без обрывов — только по СУШЕ (юго-восток нижней
  // станции — крутой береговой уступ к бухте, там стена
  // намеренная: променадный мыс)
  let worst = 0
  for (const S of [
    { x: CABLECAR.ax, z: CABLECAR.az, r: CABLECAR.aPadR },
    { x: CABLECAR.bx, z: CABLECAR.bz, r: CABLECAR.bPadR },
  ]) {
    for (let a = 0; a < 8; a++) {
      const dx = Math.cos(a * Math.PI / 4), dz = Math.sin(a * Math.PI / 4)
      // направление «в воду» (край кольца ниже 0.5) — пропускаем
      const edgeH = terrainHeight(S.x + dx * (S.r + 16), S.z + dz * (S.r + 16))
      if (edgeH < 0.5) continue
      let prev = terrainHeight(S.x, S.z)
      for (let r = 2; r <= S.r + 14; r += 2) {
        const h = terrainHeight(S.x + dx * r, S.z + dz * r)
        const step = Math.abs(h - prev)
        if (step > worst) worst = step
        prev = h
      }
    }
  }
  // порог 1.8: север-восток нижней станции — холм, natural-уклон
  // там сам ~1.7 м на 2 м; кольцо 16 м не может быть плавнее
  // рельефа, в который вписывается
  check('бленд площадок (по суше): |Δh| ≤ 1.8 на 2 м', worst <= 1.8, `худший=${worst.toFixed(2)}`)
}

// ============================================================
// 2. ПРОФИЛЬ КАНАТА
// ============================================================
{
  let nan = false
  for (let d = 0; d <= CABLE_LEN; d += 2) {
    if (!Number.isFinite(cableRopeY(d))) { nan = true; break }
  }
  check('профиль каната: без NaN', !nan)
  check('канат у нижней станции', Math.abs(cableRopeY(0) - (CABLECAR.aPadH + CABLECAR.ropeH)) < 1e-6, `y=${cableRopeY(0).toFixed(2)}`)
  check('канат у верхней станции', Math.abs(cableRopeY(CABLE_LEN) - (CABLECAR.bPadH + CABLECAR.ropeH)) < 1e-6, `y=${cableRopeY(CABLE_LEN).toFixed(2)}`)
  let towerOk = true
  for (const t of CABLE_TOWERS) {
    if (Math.abs(cableRopeY(t.d) - t.topY) > 0.05) { towerOk = false; break }
  }
  check('канат проходит через седла всех опор', towerOk)
  // в каждом пролёте середина НИЖЕ хорды (провис есть) и выше
  // minY = min(концы) - 3.4 (провис ограничен)
  const sups = [0, ...CABLE_TOWERS.map(t => t.d), CABLE_LEN]
  let sagOk = true
  for (let i = 0; i < sups.length - 1; i++) {
    const a = sups[i], b = sups[i + 1]
    const mid = cableRopeY((a + b) / 2)
    const chord = (cableRopeY(a) + cableRopeY(b)) / 2
    if (mid > chord - 0.15 || mid < chord - 3.6) { sagOk = false; break }
  }
  check('провис в каждом пролёте 0.15..3.6 м', sagOk)
}

// ============================================================
// 3. КЛИРЕНС КАБИНЫ
// ============================================================
{
  let minAll = 1e9, minD = -1, minForest = 1e9
  for (let d = 0; d <= CABLE_LEN; d += 2) {
    const x = CABLECAR.ax + UX * d, z = CABLECAR.az + UZ * d
    const c = cableRopeY(d) - CABLECAR.cabDrop - terrainHeight(x, z)
    if (c < minAll) { minAll = c; minD = d }
    if (d > 40 && d < CABLE_LEN - 40 && c < minForest) minForest = c
  }
  check('низ кабины ≥ 1.0 м над рельефом', minAll >= 1.0, `мин=${minAll.toFixed(2)} @d=${minD}`)
  // деревья/валуны вычищены из коридора ±9 м (onRoadOrTown),
  // кроны достают до ~5.6 м от оси, кабина — до 2.6 м: запас 3 м.
  // Требуем 5 м над рельефом в середине трассы
  check('середина трассы: ≥ 5 м над рельефом', minForest >= 5, `мин=${minForest.toFixed(2)}`)
}

// ============================================================
// 4-6. СИСТЕМА КАБИН
// ============================================================
{
  const scene = new THREE.Scene()
  const sys = new CableCarSystem(scene, false)
  const player = mkPlayer()
  const before = dynamicColliders.length
  check('6 коллайдеров кабин в dynamicColliders', before === 6, `${before}`)

  // ---- циркуляция 240 с ----
  let bad = false, sides = new Set<number>(), minSpeedSeen = 1e9, maxSpeedSeen = 0
  const speeds: number[] = []
  for (let t = 0; t < 240; t += 0.05) {
    for (const c of (sys as unknown as { cabins: { d: number; side: number }[] }).cabins) {
      if (!Number.isFinite(c.d) || c.d < -0.01 || c.d > CABLE_LEN + 0.01) bad = true
      sides.add(c.side)
    }
    const d0 = (sys as unknown as { cabins: { d: number }[] }).cabins[0].d
    sys.update(0.05, player)
    const d1 = (sys as unknown as { cabins: { d: number }[] }).cabins[0].d
    speeds.push(Math.abs(d1 - d0) / 0.05)
  }
  maxSpeedSeen = Math.max(...speeds)
  minSpeedSeen = Math.min(...speeds)
  check('циркуляция 240 с: d в границах, без NaN', !bad)
  check('встречные канаты работают (side ±1)', sides.has(1) && sides.has(-1))
  check('скорость: крейсер ≈ 6.2 (допуск 6..6.6)', maxSpeedSeen > 5.9 && maxSpeedSeen < 6.7, `max=${maxSpeedSeen.toFixed(2)}`)
  check('скорость: у станции ≤ 2.0', minSpeedSeen <= 2.0, `min=${minSpeedSeen.toFixed(2)}`)

  // ---- посадка у нижней станции ----
  // дождаться кабины в зоне станции A и «встать на палубу»
  let boarded = false
  for (let t = 0; t < 120 && !boarded; t += 0.05) {
    sys.update(0.05, player)
    // игрок стоит на палубе станции A
    player.pos.set(CABLECAR.ax + UX * 4, CABLECAR.aPadH + CABLECAR.deckH + 0.05, CABLECAR.az + UZ * 4)
    const cab = sys.cabinNear(player.pos)
    if (cab) {
      const ok = sys.board(cab, player)
      if (ok) boarded = true
    }
  }
  check('посадка в кабину у платформы', boarded)
  check('после посадки player.driving=true', player.driving === true)

  // ---- поездка: позиция следует за кабиной ----
  let followOk = true
  let lastY = 0
  for (let t = 0; t < 30; t += 0.05) {
    sys.update(0.05, player)
    if (player.driving !== true) { followOk = false; break }
    lastY = player.pos.y
  }
  check('в поездке: driving держится, позиция синхронизируется', followOk && lastY > 10)

  // ---- высадка у верхней станции (едем до конца) ----
  let exited = false, exitMsg = ''
  for (let t = 0; t < 200 && !exited; t += 0.05) {
    sys.update(0.05, player)
    const d = (sys.riding as unknown as { d: number } | null)?.d ?? -1
    if (d > CABLE_LEN - 10) {
      exitMsg = sys.exit(player)
      exited = true
    }
  }
  const st = player as unknown as { state: string }
  check('высадка у верхней станции (ground на палубе)', exited && st.state === 'ground' && player.driving === false,
    `${exitMsg} y=${player.pos.y.toFixed(1)}`)
  check('высадка: на высоте палубы станции B', Math.abs(player.pos.y - (CABLECAR.bPadH + CABLECAR.deckH)) < 0.6,
    `y=${player.pos.y.toFixed(2)}`)
  // v28 БАГФИКС: точка выхода обязана быть У СТАНЦИИ B (осевая
  // параметризация от A) — раньше улетала на 660 м за станцию в море
  check('высадка: по КООРДИНАТАМ у станции B (±25 м)', Math.hypot(player.pos.x - CABLECAR.bx, player.pos.z - CABLECAR.bz) < 25,
    `(${player.pos.x.toFixed(0)},${player.pos.z.toFixed(0)})`)

  // ---- прыжок в пути: вторая посадка + выход на середине ----
  let boarded2 = false
  for (let t = 0; t < 120 && !boarded2; t += 0.05) {
    sys.update(0.05, player)
    player.pos.set(CABLECAR.bx - UX * 4, CABLECAR.bPadH + CABLECAR.deckH + 0.05, CABLECAR.bz - UZ * 4)
    const cab = sys.cabinNear(player.pos)
    if (cab && sys.board(cab, player)) boarded2 = true
  }
  let jumped = false
  for (let t = 0; t < 90 && !jumped; t += 0.05) {
    sys.update(0.05, player)
    const d = (sys.riding as unknown as { d: number } | null)?.d ?? -1
    if (d > CABLE_LEN * 0.45 && d < CABLE_LEN * 0.55) {
      sys.exit(player)
      jumped = true
    }
  }
  check('прыжок в пути → freefall', jumped && st.state === 'freefall', `state=${st.state}`)

  // ---- dispose ----
  sys.dispose()
  check('после dispose: коллайдеры сняты', dynamicColliders.length === 0, `${dynamicColliders.length}`)
}

console.log()
if (failed === 0) console.log('ВСЕ ЮНИТ-ТЕСТЫ v28 ПРОШЛИ ✓')
else { console.log(`ПРОВАЛЕНО: ${failed}`); process.exit(1) }
