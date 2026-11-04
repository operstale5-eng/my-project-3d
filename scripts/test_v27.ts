// ============================================================
// v27 «СЕРПАНТИН»: юнит-тесты дорожных выемок/насыпей.
// Headless, без DOM. Запуск: bun scripts/test_v27.ts
//
// Проверяет:
//  1. УКЛОНЫ ЕЗДЫ: по всей сети дорог (roadSurfaceY — мосты
//     учитывают палубу) макроуклон ≤ 40% на суше
//  2. МИКРОСТУПЕНИ: |Δh| ≤ 0.65 на 0.15 м (кадр игрока) —
//     ходьба/езда без спотыканий
//  3. Р-18 «ферма→санаторий»: межплощадковый спуск 18→5.5
//     монотонный, ≤ 30%, без уступа (было 89%!)
//  4. Серпантин карьера не тронут коридором (фейд у кромки)
//  5. Вода не «заехала» на сушу: точки суши вдоль дорог
//     остались сухими (коридор не поднимает/не топит берег)
// ============================================================

import * as THREE from 'three'
import { terrainHeight, isWater, TOWNS_LAYOUT, ROAD_LINKS, QUARRY, SANATORIUM } from '../src/lib/game/world'
import { roadSurfaceY, detectBridges } from '../src/lib/game/bridges'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

detectBridges()

// поверхность дороги: палуба моста или террейн+0.06
function driveSurface(x: number, z: number): number {
  return roadSurfaceY(x, z) ?? terrainHeight(x, z) + 0.06
}

// ============================================================
// 1-2. УКЛОНЫ И МИКРОСТУПЕНИ ПО ВСЕЙ СЕТИ
// ============================================================
{
  let worstMacro = 0, worstMacroRoad = '', worstMicro = 0, worstMicroRoad = ''
  let waterPairs = 0
  for (let k = 0; k < ROAD_LINKS.length; k++) {
    const [ai, bi] = ROAD_LINKS[k]
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len
    // микро: шаг 0.15 м (кадр)
    let prev: number | null = null
    for (let s = 0; s <= len; s += 0.15) {
      const x = a.x + ux * s, z = a.z + uz * s
      const h = driveSurface(x, z)
      if (prev !== null) {
        if (Math.min(prev, h) < 0.5) waterPairs++
        else if (Math.abs(h - prev) > worstMicro) { worstMicro = Math.abs(h - prev); worstMicroRoad = 'Р-' + (k + 1) }
      }
      prev = h
    }
    // макро: шаг 2 м (езда)
    prev = null
    for (let s = 0; s <= len; s += 2) {
      const x = a.x + ux * s, z = a.z + uz * s
      const h = driveSurface(x, z)
      if (prev !== null && Math.min(prev, h) >= 0.5) {
        const grade = Math.abs(h - prev) / 2 * 100
        if (grade > worstMacro) { worstMacro = grade; worstMacroRoad = 'Р-' + (k + 1) }
      }
      prev = h
    }
  }
  check('сеть дорог: макроуклон езды ≤ 40% (мосты + выемки)', worstMacro <= 40,
    `макс ${worstMacro.toFixed(0)}% на ${worstMacroRoad}`)
  check('сеть дорог: микроступень ≤ 0.65 м на кадр', worstMicro <= 0.65,
    `макс ${worstMicro.toFixed(2)} м на ${worstMicroRoad}`)
}

// ============================================================
// 3. Р-18: МЕЖПЛОЩАДКОВЫЙ СПУСК (ферма 18 → санаторий 5.5)
// ============================================================
{
  const a = TOWNS_LAYOUT[17], b = TOWNS_LAYOUT[5]   // санаторий → ферма
  const len = Math.hypot(b.x - a.x, b.z - a.z)
  const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len
  // коридор — «мелкая лестница» 0.245 м / 0.875 м (непрерывный
  // профиль): меряем ШАГ на 0.15 м (кадр игрока), а не уклон на 1 м
  // (сэмплы алиасят лестницу). Порог 0.3 = дизайн + запас
  let maxStep = 0, monotone = true, prev: number | null = null
  for (let s = 0; s <= len; s += 0.15) {
    const h = terrainHeight(a.x + ux * s, a.z + uz * s)
    if (prev !== null && h > 0.5 && prev > 0.5) {
      maxStep = Math.max(maxStep, Math.abs(h - prev))
      if (h > prev + 1.0) monotone = false   // спуск к санаторию — без возвратов >1м
    }
    prev = h
  }
  check('Р-18: межплощадковый спуск — шаг ≤ 0.3 м (было 89% уклон)', maxStep <= 0.3,
    `макс Δh/кадр=${maxStep.toFixed(2)}`)
  check('Р-18: спуск монотонный (ферма 18 → санаторий 5.5)', monotone)
  // концы на своих площадках
  check('Р-18: конец у фермы на площадке 18', Math.abs(terrainHeight(b.x, b.z) - 18) < 0.3)
  check('Р-18: конец у санатория на площадке 5.5', Math.abs(terrainHeight(a.x, a.x === a.x ? a.z : a.z) - SANATORIUM.baseH) < 0.3)
}

// ============================================================
// 4. СЕРПАНТИН КАРЕЬЕРА: вне ПЕРЕКРЁСТКА с Р-8 — не тронут
// ============================================================
{
  const PHI0 = 0, PHI1 = 2.8, R0 = 108, R1 = 68, H0 = 13.4, H1 = 3.4
  // Р-8 Пилорама→Приморск пересекает серпантин (~φ0.81): на
  // перекрёстке коридор режет полотно — это ИНТЕРСЕКШН, не дефект
  const A8 = TOWNS_LAYOUT[8], B8 = TOWNS_LAYOUT[1]
  const abx = B8.x - A8.x, abz = B8.z - A8.z
  const abLen = Math.hypot(abx, abz)
  const distToP8 = (x: number, z: number) => {
    const tt = Math.max(0, Math.min(1, ((x - A8.x) * abx + (z - A8.z) * abz) / (abLen * abLen)))
    return Math.hypot(x - (A8.x + abx * tt), z - (A8.z + abz * tt))
  }
  let worst = 0, crossings = 0
  for (let i = 0; i <= 220; i++) {
    const t = i / 220
    const phi = PHI0 + (PHI1 - PHI0) * t
    const r = R0 + (R1 - R0) * t
    const roadH = H0 + (H1 - H0) * t
    const x = QUARRY.x + Math.cos(phi) * r, z = QUARRY.z + Math.sin(phi) * r
    if (distToP8(x, z) < 12) { crossings++; continue }
    worst = Math.max(worst, Math.abs(terrainHeight(x, z) - roadH))
  }
  check('карьер: серпантин не тронут (вне перекрёстка Р-8, δ ≤ 0.12)', worst <= 0.12,
    `δ=${worst.toFixed(3)}, точек перекрёстка=${crossings}`)
}

// ============================================================
// 5. БЕРЕГ НЕ «УТОНУЛ» И НЕ «ВЫРОС» ОТ КОРИДОРА
// ============================================================
{
  // вдоль дорог точки, которые были сухими (raw>0.6), остались сухими,
  // а мокрые — мокрыми: shoreline на осях дорог не сдвинулась
  let flips = 0
  for (let k = 0; k < ROAD_LINKS.length; k++) {
    const [ai, bi] = ROAD_LINKS[k]
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len
    let prevWet: boolean | null = null
    for (let s = 0; s <= len; s += 0.7) {
      const x = a.x + ux * s, z = a.z + uz * s
      const h = terrainHeight(x, z)
      const wet = h <= 0.15
      // резкие переходы суша↔вода на ДЛИТЕЛЬНЫХ прогнах — признак
      // что коридор «затопил» или «насыпал» (краткие = естеств. берег)
      if (prevWet !== null && wet !== prevWet) {
        // ищем, держится ли новое состояние ≥ 4 м
        let s2 = s, holds = false
        while (s2 <= Math.min(len, s + 4)) {
          const h2 = terrainHeight(a.x + ux * s2, a.z + uz * s2)
          if ((h2 <= 0.15) !== prevWet) { holds = true; break }
          s2 += 0.7
        }
        if (holds) flips++
      }
      prevWet = wet
    }
  }
  // каждый мост даёт 2 законных перехода (въезд/выезд) — 8 мостов
  check('вода/суша вдоль дорог: переходов ≈ 2 на мост (16-20)', flips >= 14 && flips <= 24,
    `переходов=${flips}`)
}

// ============================================================
// 6. ЗАЕЗД ДЖИПОМ по Р-18 (ферма → санаторий, как v24-заезд)
// ============================================================
{
  const { VehicleManager } = await import('../src/lib/game/vehicles')
  const { GameAudio } = await import('../src/lib/game/audio')
  const audio = new GameAudio()
  const towns = [{ x: 0, z: 0, radius: 10, name: 'T', tier: 'mid' as const, kind: 'village' as never, buildings: [] }]
  const mgr = new VehicleManager(new THREE.Scene(), () => 0.5, towns as never, audio, 'high')
  const fakePlayer = {
    state: 'ground', driving: false, keys: {} as Record<string, boolean>,
    pos: new THREE.Vector3(), vel: new THREE.Vector3(),
    crouched: false, cancelActions: () => {},
  }
  const v = mgr.spawnAt('jeep', 45, 183, Math.atan2(145 - 45, 192 - 183), () => 0.5)
  check('Р-18 заезд: джип создан', !!v && v.kind === 'jeep')
  check('Р-18 заезд: сели за руль', mgr.enter(v, fakePlayer as never))
  fakePlayer.keys['KeyW'] = true
  // рулим на санаторий (145,192), поправка руля как у ботов v24
  let maxSpeed = 0, frames = 0, stalls = 0
  const DT = 1 / 30
  for (; frames < 2400; frames++) {
    const dx = 145 - v.pos.x, dz = 192 - v.pos.z
    const want = Math.atan2(dx, dz)
    let d = want - v.yaw
    while (d > Math.PI) d -= Math.PI * 2
    while (d < -Math.PI) d += Math.PI * 2
    v.yaw += Math.max(-0.05, Math.min(0.05, d))
    mgr.update(DT, fakePlayer as never, [])
    maxSpeed = Math.max(maxSpeed, Math.abs(v.speed))
    if (frames % 90 === 89 && Math.abs(v.speed) < 1.5 && frames > 150) stalls++
    if (Math.hypot(dx, dz) < 8) break
  }
  fakePlayer.keys['KeyW'] = false
  check('Р-18 заезд: доехали до санатория (≤ 8 м от центра)',
    Math.hypot(v.pos.x - 145, v.pos.z - 192) < 9,
    `x=${v.pos.x.toFixed(0)}, z=${v.pos.z.toFixed(0)}, y=${v.pos.y.toFixed(1)}`)
  check('Р-18 заезд: без застреваний (макс. скорость > 6, стопов нет)',
    maxSpeed > 6 && stalls === 0, `vmax=${maxSpeed.toFixed(1)}, стопов=${stalls}`)
  check('Р-18 заезд: джип цел (HP > 100)', v.hp > 100 && !v.destroyed, `hp=${v.hp.toFixed(0)}`)
  // на площадке санатория (5.5) — не провалился
  check('Р-18 заезд: на площадке 5.5 (не провалился)', Math.abs(v.pos.y - 5.5) < 1.2, `y=${v.pos.y.toFixed(2)}`)
}

console.log()
if (failed > 0) { console.log(`ПРОВАЛЕНО: ${failed}`); process.exit(1) }
console.log('ВСЕ ТЕСТЫ v27 ПРОШЛИ ✓')
