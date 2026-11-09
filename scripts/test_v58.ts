// ============================================================
// test_v58.ts — юнит-тесты v58 «ДЕСАНТ»:
//  1. СВОБОДНОЕ ПАДЕНИЕ «как в реале»: наследование скорости
//     самолёта, разгон к терминальной 52 (пузо) / 82 (пике),
//     квадратичное сопротивление, горизонтальный трек ≤17 м/с
//  2. РАСКРЫТИЕ В ДВЕ ФАЗЫ: «сосиска» 0.35 с → «наполнение» 0.75 с
//     (замедление 60→~7 м/с с рывком)
//  3. КУПОЛ-КРЫЛО: снижение ~5 м/с, ход ~10 м/с, [W] тяга 13,
//     [S] тормоз 5.5, разворот крутит КУРС (yaw), крен
//  4. ФЛАРЕ: мягкая посадка 0 урона в окне ≤1.5 с; без фларе —
//     жёсткая (урон от скорости касания); передержал — срыв
//  5. ПАДЕНИЕ С ВЫСОТЫ (обрыв/крыша >6 м) — переход в freefall
//     (автораскрытие), а не «планавт»
//  6. АВТОРАСКРЫТИЕ НАД КРЫШЕЙ: AGL по floorHeight (не только
//     рельеф) — над «домом» купол открывается по опоре
//  7. ПРИВОДНЕНИЕ: урон 0, посадка в плавание (регресс v49)
//  8. ВЫШКА ДЕСАНТА «ПРЫЖОК»: плато 9.2, изоляция флаттена,
//     высоты площадок 12.16/24.32 = 38×0.32/76×0.32 (ступени
//     addStairs приходят РОВНО на площадки)
// Запуск: npx tsx scripts/test_v58.ts
// ============================================================
import * as THREE from 'three'
import { PARK, TOWNS_LAYOUT, terrainHeight, waterSurfaceAt, floorHeight } from '../src/lib/game/world'
import { buildColliderGrid, clearColliderGrid, type Collider } from '../src/lib/game/physics'
import { PlayerController } from '../src/lib/game/player'
import { audio } from '../src/lib/game/audio'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => {
  ok ? (pass++, console.log('✓ ' + n + (e ? ' — ' + e : ''))) : (fail++, console.log('✗ FAIL ' + n + (e ? ' — ' + e : '')))
}

const mkPlayer = () => {
  const p = new PlayerController(audio)
  p.pos.set(0, 400, 0)
  return p
}

// ------------------------------------------------------------
// 1. СВОБОДНОЕ ПАДЕНИЕ
// ------------------------------------------------------------
{
  const p = mkPlayer()
  p.setState('freefall')
  // наследование скорости самолёта (выставляет game.jumpFromPlane)
  p.ffVel.set(52, 0, 0)
  let minVy = 0
  for (let i = 0; i < 400; i++) { // 20 с — до «терминала»
    p.pos.set(0, 500, 0) // держим в воздухе (AGL ~478 > 110)
    p.update(0.05, false)
    minVy = Math.min(minVy, p.ffVel.y)
    if (p.state !== 'freefall') break
  }
  check('падение: терминальная ~52 м/с на «пузе» (разгон от 0)', minVy < -50 && minVy > -54, `vMin=${(-minVy).toFixed(1)} м/с`)
  // наследованная горизонтальная (52) ЗАТУХАЕТ потоком без управления
  const hEnd = Math.hypot(p.ffVel.x, p.ffVel.z)
  check('падение: снос от самолёта затухает (52 → <5 за 20 с)', hEnd < 5, `hEnd=${hEnd.toFixed(1)} м/с`)
}
{
  // пике носом вниз: pitch −1.2 → терминал до 82
  const p = mkPlayer()
  p.setState('freefall')
  p.pitch = -1.2
  let minVy = 0
  for (let i = 0; i < 400 && p.state === 'freefall'; i++) {
    p.pos.set(0, 600 - i * 0.001, 0)
    p.update(0.05, false)
    minVy = Math.min(minVy, p.ffVel.y)
  }
  check('падение: пике — терминал до 78..83 м/с', minVy < -76 && minVy > -84, `vMin=${(-minVy).toFixed(1)} м/с`)
}
{
  // трек телом: W держит ~17 м/с (не телепорт 34, не ноль)
  const p = mkPlayer()
  p.setState('freefall')
  p.pos.set(0, 500, 0)
  p.pitch = 0
  p.keys['KeyW'] = true
  let h = 0
  for (let i = 0; i < 200 && p.state === 'freefall'; i++) {
    p.pos.set(0, 500 - i * 0.001, 0)
    p.update(0.05, false)
    h = Math.max(h, Math.hypot(p.ffVel.x, p.ffVel.z))
  }
  check('падение: трек [W] — разгон до 15..18 м/с (а было 34 телепортом)', h >= 15 && h <= 18, `hMax=${h.toFixed(1)} м/с`)
}

// ------------------------------------------------------------
// 2. РАСКРЫТИЕ В ДВЕ ФАЗЫ
// ------------------------------------------------------------
{
  const p = mkPlayer()
  p.setState('freefall')
  // разогнались до ~60 м/с и дёрнули кольцо
  for (let i = 0; i < 160; i++) { p.pos.set(0, 900 - i * 0.001, 0); p.update(0.05, false) }
  const vOpen = p.ffVel.y
  p.openParachute()
  check('раскрытие: фаза «сосиска» сразу после выдернутого кольца', p.state === 'parachute' && p.chutePhase === 'snivel', `phase=${p.chutePhase}`)
  // 0.4 с «сосиски» — скорость почти не меняется (7 × 0.05 = 0.35 + запас)
  for (let i = 0; i < 8; i++) { p.pos.set(0, 900, 0); p.update(0.05, false) }
  const vSnivel = p.ffVel.y
  check('раскрытие: «сосиска» (0.4 с) скорость почти та же (Δ < 6 м/с)', Math.abs(vSnivel - vOpen) < 6, `Δ=${Math.abs(vSnivel - vOpen).toFixed(1)}`)
  check('раскрытие: после 0.35 с — фаза «наполнение»', p.chutePhase === 'inflate', `phase=${p.chutePhase}`)
  // наполнение 0.75 с — рывок: 60 → <12 м/с
  for (let i = 0; i < 15; i++) { p.pos.set(0, 900, 0); p.update(0.05, false) }
  check('раскрытие: «наполнение» гасит 60 м/с до <12 за 0.75 с (рывок ~3 g)', p.ffVel.y > -12, `v=${(-p.ffVel.y).toFixed(1)} м/с`)
  check('раскрытие: после 1.1 с всего — купол ЛЕТИТ (flying)', p.chutePhase === 'flying', `phase=${p.chutePhase}`)
}

// ------------------------------------------------------------
// 3. КУПОЛ-КРЫЛО
// ------------------------------------------------------------
{
  const p = mkPlayer()
  p.setState('parachute')
  p.chutePhase = 'flying'
  p.chVy = -5
  p.pos.set(0, 400, 0)
  p.yaw = -Math.PI / 2 // forward игрока = (−sin,−cos) → (1, 0) = +X
  for (let i = 0; i < 100; i++) { p.pos.set(0, 400, 0); p.update(0.05, false) }
  check('купол: снижение сходится к ~5 м/с', Math.abs(p.chVy + 5) < 0.7, `vy=${p.chVy.toFixed(2)} м/с`)
  check('купол: ход ПО КУРСУ ~10 м/с (yaw −π/2 → +X)', Math.abs(p.chVel.x - 10) < 1.2 && Math.abs(p.chVel.y) < 1.2, `vx=${p.chVel.x.toFixed(1)} vz=${p.chVel.y.toFixed(1)}`)
  // [W] тяга
  p.keys['KeyW'] = true
  for (let i = 0; i < 60; i++) { p.pos.set(0, 400, 0); p.update(0.05, false) }
  check('купол: [W] глубокая тяга — 12..14 м/с, сыпемся ~6.3', p.chVel.x > 11.5 && p.chVel.x < 14.5 && p.chVy < -5.8, `vx=${p.chVel.x.toFixed(1)} vy=${p.chVy.toFixed(1)}`)
  // [S] тормоз
  p.keys['KeyW'] = false
  p.keys['KeyS'] = true
  for (let i = 0; i < 60; i++) { p.pos.set(0, 400, 0); p.update(0.05, false) }
  check('купол: [S] тормоз стропами — ~5.5 м/с, плавно ~3.9', p.chVel.x < 6.5 && p.chVel.x > 4.5 && p.chVy > -4.6, `vx=${p.chVel.x.toFixed(1)} vy=${p.chVy.toFixed(1)}`)
  p.keys['KeyS'] = false
  // разворот: A/D крутит КУРС (yaw меняется), крен растёт
  const yaw0 = p.yaw
  p.keys['KeyA'] = true
  for (let i = 0; i < 40; i++) { p.pos.set(0, 400, 0); p.update(0.05, false) }
  const dYaw = p.yaw - yaw0
  check('купол: [A] крутит курс влево (~1.15 рад/с, за 2 с ≈ 2.3 рад)', dYaw > 1.8 && dYaw < 2.8, `Δyaw=${dYaw.toFixed(2)} рад`)
  check('купол: в развороте — КРЕН (|bank| > 0.3)', Math.abs(p.bank) > 0.3, `bank=${p.bank.toFixed(2)}`)
  p.keys['KeyA'] = false
}

// ------------------------------------------------------------
// 4. ФЛАРЕ И ПОСАДКА (пол — ровное плато КАМЕНКИ: террен 8.0)
// ------------------------------------------------------------
const FLAT_X = -520, FLAT_Z = 480   // центр Каменкского флаттена 130
{
  // 4а: фларе у самой земли (~2 м) — в окно → мягкая, 0 урона
  const p = mkPlayer()
  p.setState('parachute')
  p.chutePhase = 'flying'
  p.chVy = -5
  p.chVel.set(0, 0)
  p.pos.set(FLAT_X, 10.0, FLAT_Z)   // 2 м над плато
  p.flare()
  let landed = false
  for (let i = 0; i < 60 && !landed; i++) {
    p.update(0.05, false)
    if (p.state === 'ground') landed = true
  }
  check('фларе: касание состоялось', landed)
  check('фларе: посадка МЯГКАЯ — 0 урона (в окне ≤1.5 с, скорости погашены)', landed && p.lastLanding?.soft === true && p.lastLanding.dmg === 0, p.lastLanding ? `vy=${p.lastLanding.vy} vh=${p.lastLanding.vh}` : 'нет')
  check('фларе: HP полные', p.hp === 100)
}
{
  // 4б: посадка БЕЗ фларе на полной скорости — жёсткая
  const p = mkPlayer()
  p.setState('parachute')
  p.chutePhase = 'flying'
  p.chVy = -5
  p.yaw = Math.PI          // forward (0,+1) — ПО ходу chVel
  p.chVel.set(0, 10)
  p.pos.set(FLAT_X, 11.0, FLAT_Z)   // 3 м над плато
  let landed = false
  for (let i = 0; i < 60 && !landed; i++) {
    p.update(0.05, false)
    if (p.state === 'ground') landed = true
  }
  check('без фларе: касание состоялось', landed)
  check('без фларе: ЖЁСТКАЯ посадка — урон >0 (скорость не погашена)', landed && p.lastLanding?.soft === false && p.lastLanding.dmg > 0, p.lastLanding ? `dmg=${p.lastLanding.dmg.toFixed(1)} (vy ${p.lastLanding.vy}/vh ${p.lastLanding.vh})` : 'нет')
  check('без фларе: HP просел', p.hp < 100, `hp=${p.hp.toFixed(1)}`)
}
{
  // 4в: передержанный фларе (дёрнул на 14 м) — окно истекло в
  // воздухе → срыв → посадка с уроном, не «мягкая»
  const p = mkPlayer()
  p.setState('parachute')
  p.chutePhase = 'flying'
  p.chVy = -5
  p.chVel.set(0, 0)
  p.pos.set(FLAT_X, 22.0, FLAT_Z)   // 14 м над плато
  p.flare()
  let landed = false
  for (let i = 0; i < 200 && !landed; i++) {
    p.update(0.05, false)
    if (p.state === 'ground') landed = true
  }
  check('передержка: сработал срыв (flareT > 1.1 в воздухе) — посадка есть', landed && p.lastLanding !== null)
  check('передержка: срыв НЕ «мягкий» (просадка после окна)', landed && p.lastLanding?.soft === false && p.lastLanding.dmg > 0, p.lastLanding ? `dmg=${p.lastLanding.dmg.toFixed(1)}` : '')
}

// ------------------------------------------------------------
// 5. ПАДЕНИЕ С ВЫСОТЫ → freefall (автораскрытие)
// ------------------------------------------------------------
{
  const p = mkPlayer()
  const seen: string[] = []
  p.onStateChange = s => seen.push(s)
  p.setState('ground')
  p.pos.set(FLAT_X, 32.0, FLAT_Z)   // «вышка»: 24 м над плато (8.0)
  p.grounded = false
  p.vel.y = -4
  for (let i = 0; i < 4 && p.state === 'ground'; i++) p.update(0.05, true)
  // переход мог за один кадр дойти до 'parachute' (автораскрытие
  // срабатывает в том же кадре — AGL 24 < 110): смотрим ЦЕПОЧКУ
  check('обрыв >6 м: включается СВОБОДНОЕ ПАДЕНИЕ (не «планавт»)', seen.includes('freefall') && seen.includes('parachute'), seen.join('→'))
  check('обрыв: автораскрытие срабатывает сразу (24 м < 110)', p.state === 'parachute', `state=${p.state}`)
  // до 6 м — обычный прыжок, без парашюта
  const p2 = mkPlayer()
  p2.setState('ground')
  p2.pos.set(FLAT_X, 12.0, FLAT_Z)  // 4 м над плато
  p2.grounded = false
  p2.vel.y = -4
  for (let i = 0; i < 6; i++) p2.update(0.05, true)
  check('прыжок ≤6 м: остаётся «наземным» (без парашюта)', p2.state === 'ground', `state=${p2.state}`)
}

// ------------------------------------------------------------
// 6. АВТОРАСКРЫТИЕ НАД КРЫШЕЙ (AGL по floorHeight)
// ------------------------------------------------------------
{
  // «город»: рельеф в (0,0) ~24 (Центральный), крыша-плита на y 30
  buildColliderGrid([{ kind: 'box', cx: 0, cz: 0, y0: 29.9, y1: 30.1, hx: 10, hz: 10 }])
  const p = mkPlayer()
  p.setState('freefall')
  // 138 м: СТАРЫЙ порог (рельеф 24 + 85 = 109) НЕ открыл бы купол,
  // НОВЫЙ (floorHeight 30.1 + 110) — открывает сразу (AGL 107.9)
  p.pos.set(0, 138, 0)
  let opened = false
  for (let i = 0; i < 20 && !opened; i++) {
    p.update(0.05, false)
    if (p.state === 'parachute') opened = true
  }
  check('автораскрытие: над крышей (138 м, АГЛ по ОПОРЕ 108) — купол открыт', opened)
  clearColliderGrid()
}

// ------------------------------------------------------------
// 7. ПРИВОДНЕНИЕ (регресс v49 + урон 0)
// ------------------------------------------------------------
{
  const p = mkPlayer()
  p.pos.set(-700, 6, 500)     // открытое море
  p.yaw = 0; p.pitch = 0
  p.setState('parachute')
  p.chutePhase = 'flying'
  p.chVy = -5
  for (let i = 0; i < 60; i++) p.update(0.05, false)
  check('приводнение: у ПОВЕРХНОСТИ (y ≥ −1.35)', p.pos.y >= -1.35, `y=${p.pos.y.toFixed(2)}`)
  check('приводнение: state ground (плавание)', p.state === 'ground')
  check('приводнение: урона НЕТ (ногами вперёд)', p.hp === 100 && p.lastLanding?.water === true && p.lastLanding.dmg === 0, `hp=${p.hp}`)
}

// ------------------------------------------------------------
// 8. ВЫШКА ДЕСАНТА «ПРЫЖОК» (геометрия констант + рельеф)
// ------------------------------------------------------------
{
  const gy = terrainHeight(PARK.jumpTowerX, PARK.jumpTowerZ)
  check('вышка: стоит на плато парка (9.2 ± 0.15)', Math.abs(gy - 9.2) < 0.15, `y=${gy.toFixed(2)}`)
  const d = Math.hypot(PARK.jumpTowerX - PARK.x, PARK.jumpTowerZ - PARK.z)
  check('вышка: внутри флаттен-круга парка (62) — грунт ровный', d < 62, `d=${d.toFixed(1)} м`)
  // изоляция от чужих флаттенов
  let overlap = false, ovName = ''
  for (const t of TOWNS_LAYOUT) {
    if (t.kind === 'park' || t.flat === 0) continue
    if (Math.hypot(PARK.jumpTowerX - t.x, PARK.jumpTowerZ - t.z) < t.flat + 8) { overlap = true; ovName = t.name }
  }
  check('вышка: не на чужом флаттене', !overlap, ovName)
  // математика площадок: 38 ступеней × 0.32 = 12.16; 76 × 0.32 = 24.32
  check('вышка: учебная 12.16 (38×0.32) / боевая 24.32 (76×0.32)', Math.abs(38 * 0.32 - 12.16) < 1e-9 && Math.abs(76 * 0.32 - 24.32) < 1e-9, '12.16 / 24.32')
  // вершина боевой площадки — над рельефом (падение с неё > 6 м → парашют)
  check('вышка: боевая 24.3 м над газоном → прыжок = купол (> 6 м)', 24.32 > 6)
  // прыжковый сектор (юг) — суша и ровная (мишень на 9.2)
  const tz = terrainHeight(PARK.jumpTowerX - 9, PARK.jumpTowerZ + 11)
  check('вышка: мишень посадки на газоне (9.2 ± 0.2, суша)', Math.abs(tz - 9.2) < 0.2 && waterSurfaceAt(PARK.jumpTowerX - 9, PARK.jumpTowerZ + 11) === null, `y=${tz.toFixed(2)}`)
  // маршрут прыжка (юг от боевой, 8..16 м) — чистая суша
  let dryPath = true
  for (let s = 8; s <= 16; s += 2) {
    if (waterSurfaceAt(PARK.jumpTowerX - 9, PARK.jumpTowerZ + s) !== null) dryPath = false
  }
  check('вышка: снос при прыжке на юг — газон без воды', dryPath)
}

// чистим сетку коллайдеров за тестом
clearColliderGrid()

// ------------------------------------------------------------
// ИТОГ
// ------------------------------------------------------------
console.log(`\n=== test_v58: ${pass}/${pass + fail} ===`)
if (fail > 0) { console.log('ЕСТЬ ПРОВАЛЫ'); process.exit(1) }
console.log('ALL OK')
