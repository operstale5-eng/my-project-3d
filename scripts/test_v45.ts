// ============================================================
// test_v45.ts — юнит-тесты v45 «ПРОКАТ»:
//  1. RIDE-константы: геометрия посадки (сиденье кабинки над
//     землёй, глаз в поясе окон, «стремена» лошадки)
//  2. RideSystem на СИНТЕТИЧЕСКОМ parkAnim (формулы world.ts):
//     посадка у нижней точки, синхронизация позиции с кабинкой,
//     подъём на верх (26.7 м), прыжок с парашютом из верхней
//     точки, чистая высадка внизу (сбоку, на рельеф), карусель
//     (посадка с борта, вращение вокруг центра, спешивание
//     наружу на r = CR+1.8)
//  3. ТИР «МИШЕНЬ»: 5 уток, попадание лучом из-за прилавка,
//     приз каждое 3-е попадание, сбитая падает и встаёт,
//     спрятанная утка НЕ хитится, прилавок — коллайдер
//  4. ГЕОМЕТРИЯ МИРА: утки/фонтан/клумбы — не на дороге,
//     не в карусели, не на аллеях (по константам world.ts)
// Запуск: bun scripts/test_v45.ts
// ============================================================
import * as THREE from 'three'
import { PARK, TIR, TOWNS_LAYOUT } from '../src/lib/game/world'
import { RideSystem, RIDE, type ParkAnimRef } from '../src/lib/game/rides'
import { TirSystem } from '../src/lib/game/tir'
import { dynamicColliders } from '../src/lib/game/physics'
import type { PlayerController } from '../src/lib/game/player'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

// ---------- заглушка игрока (RideSystem использует только эти поля) ----------
function makePlayer(x = 0, y = 0, z = 0) {
  const p = {
    riding: false, crouched: false, prone: false, manning: false, driving: false,
    pos: new THREE.Vector3(x, y, z),
    vel: new THREE.Vector3(),
    grounded: true,
    state: 'ground' as string,
    setState(s: string) { (this as unknown as { state: string }).state = s },
    cancelActions() {},
  }
  return p as unknown as PlayerController
}

// ---------- синтетический parkAnim (формулы world.ts) ----------
function makeParkAnim(): ParkAnimRef {
  const pa: ParkAnimRef = {
    wheel: new THREE.Group(), gondolas: [],
    carousel: new THREE.Group(), horses: [], horseBaseY: [],
    wheelSpin: PARK.wheelSpin, carouselSpin: PARK.carouselSpin,
    jet: null, balloons: null,
  }
  pa.wheel.position.set(PARK.wheelX, PARK.baseH + PARK.hubH, PARK.wheelZ)
  for (let k = 0; k < PARK.gondolas; k++) {
    const a = k * Math.PI * 2 / PARK.gondolas
    const g = new THREE.Group()
    g.position.set(Math.cos(a) * PARK.wheelR, Math.sin(a) * PARK.wheelR, 0)
    pa.wheel.add(g)
    pa.gondolas.push(g)
  }
  pa.carousel.position.set(PARK.carouselX, PARK.baseH, PARK.carouselZ)
  for (let k = 0; k < PARK.horses; k++) {
    const a = k * Math.PI * 2 / PARK.horses
    const h = new THREE.Group()
    h.position.set(Math.cos(a) * 3.9, 1.05, Math.sin(a) * 3.9)
    pa.carousel.add(h)
    pa.horses.push(h)
    pa.horseBaseY.push(1.05)
  }
  return pa
}

/** установить угол колеса + контр-вращение кабинок (как game.ts) */
function setWheelAngle(pa: ParkAnimRef, wa: number) {
  pa.wheel.rotation.z = wa
  for (let i = 0; i < pa.gondolas.length; i++) {
    pa.gondolas[i].rotation.z = -wa  // без покачивания — детерминизм
  }
}

// ============================================================
// 1. КОНСТАНТЫ ПОСАДКИ
// ============================================================
{
  // нижняя кабинка: сиденье на 2.62 ниже подвеса; подвес низ = hubH−R
  const seatLow = PARK.baseH + PARK.hubH - PARK.wheelR - RIDE.wheelSeatDrop
  check('сиденье нижней кабинки: 0.2..0.6 м над землёй (шаг в кабинку)',
    seatLow - PARK.baseH > 0.2 && seatLow - PARK.baseH < 0.6,
    `+${(seatLow - PARK.baseH).toFixed(2)} м`)
  // глаз сидя (crouch 1.05) — в поясе окон кабинки v44 (−1.525..−2.075
  // от подвеса): глаз = подвес −2.62 + 1.05 = −1.57
  const eyeFromAttach = -RIDE.wheelSeatDrop + 1.05
  check('глаз в кабинке — внутри пояса окон (−1.53..−2.08)',
    eyeFromAttach < -1.52 && eyeFromAttach > -2.08,
    `${eyeFromAttach.toFixed(2)}`)
  // верхняя точка сиденья
  const seatTop = PARK.baseH + PARK.hubH + PARK.wheelR - RIDE.wheelSeatDrop
  check('верхняя кабинка: сиденье > 26 м (снайперское гнездо)', seatTop > 26,
    `${seatTop.toFixed(1)} м`)
  // высадка сбоку от кабинки — не в ногах колеса (опоры на ±4 м)
  check('высадка сбоку 1.6..2.2 м (между кабиной и опорами)',
    RIDE.wheelExitOffset > 1.6 && RIDE.wheelExitOffset < 2.2,
    `${RIDE.wheelExitOffset}`)
  // карусель: выход наружу за борт платформы
  check('спешивание: r = CR+1.8 > барьера платформы',
    RIDE.carouselExitR > PARK.carouselR + 1.0,
    `${RIDE.carouselExitR} > ${PARK.carouselR}`)
}

// ============================================================
// 2. RideSystem — КОЛЕСО
// ============================================================
{
  const pa = makeParkAnim()
  const rides = new RideSystem(pa)
  const player = makePlayer()

  // gondola 0 на нижней точке: a0=0 → wa=−π/2
  setWheelAngle(pa, -Math.PI / 2)
  pa.wheel.updateMatrixWorld(true)
  const seat = new THREE.Vector3()
  rides.gondolaSeat(0, seat)
  check('нижняя кабинка: сиденье = расчётное (подвес − 2.62)',
    Math.abs(seat.y - (PARK.baseH + PARK.hubH - PARK.wheelR - RIDE.wheelSeatDrop)) < 0.01,
    `y=${seat.y.toFixed(2)}`)

  // игрок стоит у кабинки — посадка
  player.pos.set(seat.x, PARK.baseH, seat.z)
  const t = rides.boardable(player.pos)
  check('boardable у нижней кабинки → wheel', !!t && t.kind === 'wheel',
    t ? `idx=${t.idx}` : 'нет')
  if (t && t.kind === 'wheel') {
    const msg = rides.board(t, player)
    check('посадка: riding=true, crouched (глаз в окнах), тост',
      player.riding && player.crouched && msg.includes('КОЛЕСО'),
      msg.slice(0, 40))
    check('посадка: позиция = сиденье кабинки',
      player.pos.distanceTo(seat) < 0.01,
      `d=${player.pos.distanceTo(seat).toFixed(3)}`)
    // кабинка уехала наверх — игрок едет с ней
    setWheelAngle(pa, -Math.PI / 2 + Math.PI)
    rides.update(player)
    check('пол-оборота: игрок НА ВЕРХУ (>26 м)',
      player.pos.y > 26, `y=${player.pos.y.toFixed(2)}`)
    // выход наверху — прыжок с парашютом
    const msg2 = rides.exit(player)
    check('выход наверху: ПРЫЖОК (freefall)', msg2.includes('ПРЫЖОК')
      && (player as unknown as { state: string }).state === 'freefall'
      && !player.riding, msg2)
  }

  // обратный цикл: внизу — чистая высадка
  {
    const p2 = makePlayer()
    setWheelAngle(pa, -Math.PI / 2)
    const t2 = rides.boardable(p2.pos.set(seat.x, PARK.baseH, seat.z))
    check('boardable повторно (низ)', !!t2)
    if (t2) rides.board(t2, p2)
    const attachX = seat.x, attachZ = seat.z
    const msg3 = rides.exit(p2)
    const dOut = Math.hypot(p2.pos.x - attachX, p2.pos.z - attachZ)
    check('выход внизу: высадка сбоку ~1.9 м, на рельефе, ground',
      msg3.includes('НИЖНЕЙ ТОЧКИ')
      && Math.abs(dOut - RIDE.wheelExitOffset) < 0.01
      && Math.abs(p2.pos.y - PARK.baseH) < 0.05
      && (p2 as unknown as { state: string }).state === 'ground',
      `d=${dOut.toFixed(2)} y=${p2.pos.y.toFixed(2)}`)
  }

  // за пределами парка boardable не тратит матрицы (гейт 45 м)
  {
    const p3 = makePlayer(600, 5, 600)
    check('boardable далеко от парка → null (гейт 45 м)',
      rides.boardable(p3.pos) === null)
  }
}

// ============================================================
// 3. RideSystem — КАРУСЕЛЬ
// ============================================================
{
  const pa = makeParkAnim()
  const rides = new RideSystem(pa)
  const player = makePlayer()
  pa.carousel.rotation.y = 0
  pa.carousel.updateMatrixWorld(true)
  // лошадка 0: локально (3.9, 1.05, 0) → мир (88+3.9, 490)
  const horseW = new THREE.Vector3()
  rides.horseSeat(0, horseW)
  check('лошадка 0: сиденье = (carousel + 3.9) − 0.55 по Y',
    Math.abs(horseW.x - (PARK.carouselX + 3.9)) < 0.01
    && Math.abs(horseW.z - PARK.carouselZ) < 0.01
    && Math.abs(horseW.y - (PARK.baseH + 1.05 - RIDE.horseSeatDrop)) < 0.01,
    `(${horseW.x.toFixed(1)}, ${horseW.y.toFixed(2)}, ${horseW.z.toFixed(1)})`)

  // игрок у борта платформы (r 6.0 — барьер 5.6 + корпус) на луче лошадки
  player.pos.set(PARK.carouselX + 6.0, PARK.baseH, PARK.carouselZ)
  const t = rides.boardable(player.pos)
  check('boardable у борта → carousel (лошадка в 2.1 м)', !!t && t.kind === 'carousel',
    t ? `dist=${(6.0 - 3.9).toFixed(1)}` : 'нет')
  if (t && t.kind === 'carousel') {
    const msg = rides.board(t, player)
    check('посадка на лошадку: riding, БЕЗ crouch, тост',
      player.riding && !player.crouched && msg.includes('КАРУСЕЛЬ'), msg.slice(0, 30))
    // карусель повернулась на 90° — игрок уехал с лошадкой
    // (R_y(π/2): локальная (3.9,0) → мир (0,−3.9) от центра)
    pa.carousel.rotation.y = Math.PI / 2
    rides.update(player)
    const r = Math.hypot(player.pos.x - PARK.carouselX, player.pos.z - PARK.carouselZ)
    check('поворот на 90°: игрок на радиусе лошадки (3.9), позиция повернулась',
      Math.abs(r - 3.9) < 0.02
      && Math.abs(player.pos.x - PARK.carouselX) < 0.02
      && Math.abs(player.pos.z - (PARK.carouselZ - 3.9)) < 0.02,
      `r=${r.toFixed(2)} pos=(${player.pos.x.toFixed(1)}, ${player.pos.z.toFixed(1)})`)
    // спешивание — наружу от платформы
    const msg2 = rides.exit(player)
    const rOut = Math.hypot(player.pos.x - PARK.carouselX, player.pos.z - PARK.carouselZ)
    check('спешивание: r = CR+1.8, ground, на рельефе',
      msg2.includes('КАРУСЕЛЬ') && Math.abs(rOut - RIDE.carouselExitR) < 0.02
      && (player as unknown as { state: string }).state === 'ground'
      && Math.abs(player.pos.y - PARK.baseH) < 0.05,
      `r=${rOut.toFixed(2)}`)
  }
}

// ============================================================
// 4. ТИР «МИШЕНЬ»
// ============================================================
{
  const scene = new THREE.Scene()
  const tir = new TirSystem(scene, false)
  check('5 уток в ТИРе', tir.ducks.length === TIR.ducks.length && tir.ducks.length === 5)

  // прилавок — динамический коллайдер (пули/игрок не проходят)
  const col = dynamicColliders.find(c => c.kind === 'box' && c.cx === TIR.x && c.cz === TIR.z)
  check('прилавок ТИРа — коллайдер в dynamicColliders', !!col,
    col ? `y ${col.y0.toFixed(1)}..${col.y1.toFixed(1)}` : 'нет')

  // выстрел из-за прилавка (глаз 1.6) в утку 2 (100, 483)
  const origin = new THREE.Vector3(TIR.x, PARK.baseH + 1.6, TIR.z)
  const target = tir.ducks[2].center.clone()
  const dir = target.clone().sub(origin).normalize()
  const hit = tir.raycastHit(origin, dir, 400)
  check('пуля из-за прилавка попадает в утку 2', !!hit && hit.idx === 2,
    hit ? `dist=${hit.dist.toFixed(1)} м` : 'мимо')
  // дистанция стрельбы 12–18 м
  const range = origin.distanceTo(target)
  check('дистанция до утки 2: 12–18 м', range > 12 && range < 18, `${range.toFixed(1)} м`)

  // 3 попадания → приз
  const r1 = tir.hit(2)
  const r2 = tir.hit(0)
  const r3 = tir.hit(1)
  check('попадания считаются (1..3)', r1.hits === 1 && r2.hits === 2 && r3.hits === 3,
    `${r1.hits},${r2.hits},${r3.hits}`)
  check('3-е попадание — ПРИЗ (бинт ×2)', !!r3.prize && r3.prize[0].id === 'bandage',
    r3.prize ? `${r3.prize[0].kind}/${r3.prize[0].id}×${r3.prize[0].amount}` : 'нет')
  check('1-е и 2-е — без приза', !r1.prize && !r2.prize)

  // сбитая утка падает и НЕ хитится повторно
  const again = tir.hit(2)
  check('сбитая утка не считается повторно', again.hits === 3)
  tir.update(0.3)
  check('сбитая утка падает (rotation.x < −0.5)', tir.ducks[2].group.rotation.x < -0.5,
    tir.ducks[2].group.rotation.x.toFixed(2))
  const hitHidden = tir.raycastHit(origin, dir, 400)
  check('падающая утка НЕ хитится', hitHidden === null || hitHidden.idx !== 2)

  // knockRest → утка встаёт
  tir.update(TIR.knockRest + 0.1)
  check('после отдыха утка снова поднята', tir.ducks[2].group.rotation.x === 0 && tir.ducks[2].up)

  // цикл: утка прячется за берму (upT) — не хитится
  for (const d of tir.ducks) { d.cycleT = 0; d.up = true; d.knocked = false; d.group.rotation.x = 0 }
  tir.update(TIR.upT + 0.1)
  check('цикл: после upT утка прячется', tir.ducks.every(d => !d.up))
  check('спрятанная утка НЕ хитится', tir.raycastHit(origin, dir, 400) === null)
  tir.update(TIR.downT + 0.1)
  check('после downT утка снова поднята', tir.ducks.every(d => d.up))

  // приз на прилавке (высота — над столешницей)
  const spot = tir.prizeSpot
  check('точка призов — над прилавком (y ≈ baseH+1.12)',
    Math.abs(spot.y - (PARK.baseH + 1.12)) < 0.01 && Math.abs(spot.x - TIR.x) < 0.01)

  // dispose: коллайдер снят, мешей нет
  tir.dispose()
  check('dispose: коллайдер прилавка снят', !dynamicColliders.some(c => c.cx === TIR.x && c.cz === TIR.z))
}

// ============================================================
// 5. ГЕОМЕТРИЯ МИРА (по константам): утки/фонтан/клумбы
// ============================================================
{
  // сегмент Р-21: (120,490) → Железногорск (350,380)
  const A = { x: PARK.x, z: PARK.z }
  const B = TOWNS_LAYOUT[3]
  const dx = B.x - A.x, dz = B.z - A.z
  const len = Math.hypot(dx, dz)
  const ux = dx / len, uz = dz / len
  const distToRoad = (px: number, pz: number) => {
    const rx = px - A.x, rz = pz - A.z
    const t = rx * ux + rz * uz
    if (t <= 0) return Math.hypot(rx, rz)          // за концом (парк)
    if (t >= len) return Math.hypot(px - B.x, pz - B.z)
    return Math.abs(rx * uz - rz * ux)              // до отрезка
  }

  // утки и прилавок — вне дорожного коридора (полотно ~9 м + запас)
  let okDucks = true, worstDuck = 1e9
  for (const d of TIR.ducks) {
    const dd = distToRoad(d.x, d.z)
    worstDuck = Math.min(worstDuck, dd)
    if (dd < 8) okDucks = false
  }
  check('утки ТИРа ≥8 м от оси Р-21', okDucks, `мин ${worstDuck.toFixed(1)} м`)
  check('прилавок ТИРа ≥8 м от оси Р-21', distToRoad(TIR.x, TIR.z) >= 8,
    `${distToRoad(TIR.x, TIR.z).toFixed(1)} м`)

  // утки — вне карусели (платформа r 5.6 + берма 0.4)
  let okCar = true
  for (const d of TIR.ducks) {
    if (Math.hypot(d.x - PARK.carouselX, d.z - PARK.carouselZ) < 6.5) okCar = false
  }
  check('утки ≥6.5 м от центра карусели', okCar)

  // фонтан: центр плазы, чаша r 2.9 — не на дороге и не на аллеях
  const fx = PARK.x, fz = PARK.plazaZ
  check('фонтан ≥7.5 м от оси/конца Р-21', distToRoad(fx, fz) >= 7.5,
    `${distToRoad(fx, fz).toFixed(1)} м`)
  const alleys: [number, number, number, number][] = [
    [112, PARK.plazaZ - 4, PARK.carouselX + 6.5, PARK.carouselZ],   // к карусели
    [128, PARK.plazaZ + 2, PARK.swingX - 5, PARK.swingZ - 3],       // к качелям
    [PARK.x, 506, PARK.wheelX, PARK.wheelZ - 5.5],                  // к колесу
  ]
  const distToSeg = (px: number, pz: number, s: [number, number, number, number]) => {
    const [ax, az, bx, bz] = s
    const ddx = bx - ax, ddz = bz - az
    const L = Math.hypot(ddx, ddz) || 1
    const t = Math.max(0, Math.min(L, (px - ax) * ddx + (pz - az) * ddz) / L)
    return Math.hypot(px - ax - ddx / L * t, pz - az - ddz / L * t)
  }
  let worstF = 1e9
  for (const s of alleys) worstF = Math.min(worstF, distToSeg(fx, fz, s))
  check('чаша фонтана ≥4 м от осей аллей (край чаши 2.9)', worstF >= 4,
    `${worstF.toFixed(1)} м`)

  // клумбы — не на аллеях и не в карусели
  const beds: [number, number][] = [[135, 504], [109, 496], [124, 504], [97, 515], [146, 486], [85, 478]]
  let okBeds = true, worstBed = 1e9
  for (const [bx, bz] of beds) {
    for (const s of alleys) {
      const dd = distToSeg(bx, bz, s)
      worstBed = Math.min(worstBed, dd)
      if (dd < 2.45) okBeds = false   // полуширина аллеи 1.3 + клумба 1.15
    }
    if (Math.hypot(bx - PARK.carouselX, bz - PARK.carouselZ) < 6.9) okBeds = false
    if (distToRoad(bx, bz) < 6) okBeds = false
  }
  check('клумбы: ≥2.45 м от аллей, вне карусели/дороги', okBeds,
    `мин до аллей ${worstBed.toFixed(1)} м`)

  // шары над порталом: якорь = along 28 по оси Р-21 (как портал v44)
  const bpx = PARK.x + ux * 28, bpz = PARK.z + uz * 28
  check('якорь шаров = позиции портала (along 28)', Math.abs(bpx - 145.26) < 0.2 && Math.abs(bpz - 477.9) < 0.2,
    `(${bpx.toFixed(1)}, ${bpz.toFixed(1)})`)
}

console.log(failed ? `\n✗ ${failed} FAIL` : '\n✓ ALL OK')
process.exit(failed ? 1 : 0)
