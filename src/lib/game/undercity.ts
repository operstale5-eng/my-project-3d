// ============================================================
// v113 «ПОДЗЕМНЫЙ ГОРОД — ПЕРЕСБОРКА»: полный реврайт подземки.
// Репорт игрока: «Я ПОД ЗЕМЛЮ УПАЛ ПРЯМ ПОЛНОСТЬ И СТО ЭТО ЗА
// ЛЕСТНИЦЫ» — три корня:
//  1) крыльцо-кольцо v112 было ЗАКРЫТЫМ цилиндром (с крышкой):
//     визуально сплошной диск — игрок проваливался СКВОЗЬ
//     видимую «землю» до самого низа (физика дыры уже была,
//     визуала не было);
//  2) коридорные полы из сегментов-плит шириной 3.4 м при
//     поворотах коридора имели ДЫРЫ до 2.6 м (у угла сегмент
//     не покрывал диагональ) — под землёй можно упасть в бездну;
//  3) ступени-«плиты» были повёрнутыми боксами, а коллайдеры —
//     КВАДРАТНЫЕ (виз ≠ физ: наступаешь «на воздух» рядом с
//     видимой плитой и проваливаешься между ступеней).
//
// Что теперь:
//  - ЛЕСТНИЦЫ «как в метро»: КВАДРАТНЫЕ ступени (виз=физ,
//    BoxGeometry без поворота), непрерывный сплошной настил
//    винта: полное кольцо без щелей (гусеница клиньев-квадратов
//    по дуге), подступёнки-колёса нет — порог шаг-апа 0.55.
//  - ВХОД-КОЛОДЕЦ: НАСТОЯЩАЯ дыра в terrain-меше (world.ts
//    вырезает треугольники r 2.55 по UNDERCITY_HOLES), кромка-
//    обрамление (кольцо-борт над землёй), ЗНАК «М» на мачте.
//  - Полы залов/коридоров НЕПРЕРЫВНЫЕ: коридоры только ПО ОСЯМ
//    (0°/90°/180°/270°) — плиты без поворотов, стыки без щелей.
//  - Потолки на всём: изнутри НЕ видно небо.
//  - ДВЕРИ-проёмы между залом и коридором (виз+физ стены с
//    проёмом из 3 плит).
// ============================================================

import * as THREE from 'three'
import { mergeStaticGroup } from './staticmerge'
import type { Collider } from './physics'
import { dynamicColliders } from './physics'
import type { LootSpot } from './world'

export interface UndercityData {
  colliders: Collider[]
  spawns: { x: number; z: number }[]
  lootSpots: LootSpot[]
}

// точки спавна ботов в подземке (game.ts добавляет их в общий пул)
export const UNDERCITY_SPAWNS: { x: number; z: number }[] = []
/** v121 «ЛИФТ»: платформы-лифты в стволах входов. game.ts вызывает
 *  updateUndercityLifts(dt) каждый кадр — платформа ходит
 *  вверх-вниз маятником (60 с на полный цикл), коллайдер
 *  обновляется на месте (floorHeight видит её как пол), стоящий
 *  на ней игрок едет вместе с ней (перенос по dy) */
export interface UndercityLift {
  mesh: THREE.Mesh
  collider: Collider
  x: number
  z: number
  yBot: number
  yTop: number
  state: 'top' | 'down' | 'toTop' | 'toDown'
  lastY: number
  // v121-2: рычаги вызова (у кромки и у дна)
  tx: number; tz: number; topLeverY: number
  bx: number; bz: number; botLeverY: number
}
export const UNDERCITY_LIFTS: UndercityLift[] = []
// v121-БИЛД-МАРКЕР: живые тесты проверяют, что грузится свежий
// бандл (Turbopack в dev мог отдавать старые чанки — все странности
// прошлого захода объясняются именно этим)
export const UC_BUILD = 'v121b'
/** v121: анимация лифтов (вызов из game.ts). riderDetected —
 *  игрок стоит на ЭТОЙ платформе (проверяет game.ts по позиции):
 *  двигаем меш+коллайдер, пассажиру добавляем dy к pos.y */
export function updateUndercityLifts(dt: number, playerPos?: THREE.Vector3): void {
  // v121-2 «ВЫЗОВ ЛИФТА»: маятник оказался плохим UX (платформа
  // где-то далеко — ждёшь до 40 с). Новая логика — как лифт:
  //  - state 'top' | 'down' | 'toTop' | 'toDown'
  //  - рычаг у кромки [F] → «toDown» (приехал — 'down', ждёт)
  //  - рычаг у дна [F] → «toTop»
  //  - в движении платформа НЕ ждёт: 4 м/с (49 м ≈ 12 с)
  //  - перенос пассажира: если игрок в пределах платформы и его
  //    ноги в 0.9 м от ЕЁ ПОЛА — едет вместе с ней
  const w = globalThis as unknown as { __liftMoves?: number }
  for (const L of UNDERCITY_LIFTS) {
    const SPEED = 4.0
    let y = L.lastY
    if (L.state === 'toDown') {
      y = Math.max(L.yBot + 0.05, L.lastY - SPEED * dt)
      if (y <= L.yBot + 0.05 + 0.01) L.state = 'down'
    } else if (L.state === 'toTop') {
      y = Math.min(L.yTop, L.lastY + SPEED * dt)
      if (y >= L.yTop - 0.01) L.state = 'top'
    }
    const dy = y - L.lastY
    if (playerPos) {
      const dx = playerPos.x - L.x, dz = playerPos.z - L.z
      const onIt = dx * dx + dz * dz < 2.2 * 2.2
        && Math.abs(playerPos.y - L.lastY) < 0.9
      if (onIt && dy !== 0) { playerPos.y += dy; w.__liftMoves = (w.__liftMoves || 0) + 1 }
    }
    L.lastY = y
    L.mesh.position.y = y
    L.collider.y0 = y - 0.16
    L.collider.y1 = y + 0.16
  }
}
/** v121-2: вызов лифта с поверхности/со дна (game.ts вешает на
 *  [F] рядом с рычагом). Возвращает текст тоста или null.
 *  v129 КОРЕНЬ «НЕ МОГУ ЗАЙТИ СВЕРХУ»: зона рычага — r 2.6 вокруг
 *  (x+2.9, z), но игрок, ВСТАВШИЙ НА ПЛАТФОРМУ (центр ствола),
 *  в 2.9 м от рычага — ВНЕ зоны: [F] на платформе ничего не делал,
 *  «лифт сломан». Теперь [F] работает И С ПЛАТФОРМЫ (стоя наверху
 *  → вниз, стоя внизу → вверх), а рычаг ЧЕСТНО ВЫЗЫВАЕТ лифт:
 *  у верхнего рычага при платформе внизу — «поднимается», у ниж-
 *  него при верхней — «опускается» (v121 гоняла её в пустоту) */
export function undercityLiftCall(playerPos: THREE.Vector3): string | null {
  for (const L of UNDERCITY_LIFTS) {
    // игрок НА платформе (центр ствола, ноги у её пола)
    const onPlatform = Math.hypot(playerPos.x - L.x, playerPos.z - L.z) < 2.2
      && Math.abs(playerPos.y - L.lastY) < 1.0
    // рычаг у кромки (2.9 м от центра ствола, уровень земли)
    const nearTop = Math.hypot(playerPos.x - L.tx, playerPos.z - L.tz) < 2.6
      && Math.abs(playerPos.y - L.topLeverY) < 2.5
    // рычаг у дна (у пола зала)
    const nearBot = Math.hypot(playerPos.x - L.bx, playerPos.z - L.bz) < 2.6
      && Math.abs(playerPos.y - L.botLeverY) < 2.5
    // v131-ФИКС «ВХОДЫ ВНИЗУ ЗАКРЫТЫ»: игрок на ДНЕ ствола ПОД
    // колодцем — раньше ни одна зона не покрывала эту позицию:
    // onPlatform требовал |y−lastY|<1 (платформа наверху → ~31 м),
    // зона рычага — r2.6 от точки в 2.9 м от центра (не дотягива-
    // лась). Теперь лифт вызывается прямо с пола под колодцем
    const atBottom = Math.hypot(playerPos.x - L.x, playerPos.z - L.z) < 2.2
      && Math.abs(playerPos.y - L.yBot) < 1.6

    // едем: стоишь на платформе — она везёт (вниз с верха, вверх с низа)
    if (onPlatform && L.state === 'top') {
      L.state = 'toDown'
      return 'ЛИФТ ПОЕХАЛ ВНИЗ — держись'
    }
    if (onPlatform && L.state === 'down') {
      L.state = 'toTop'
      return 'ЛИФТ ПОЕХАЛ ВВЕРХ — держись'
    }
    // вызов с рычага: платформа не здесь — позови её
    if (nearTop && L.state === 'down') {
      L.state = 'toTop'
      return 'ЛИФТ ПОДНИМАЕТСЯ — жди у кромки'
    }
    if (nearBot && L.state === 'top') {
      L.state = 'toDown'
      return 'ЛИФТ ОПУСКАЕТСЯ — жди у дна'
    }
    // v131: вызов С ДНА ПОД КОЛОДЦЕМ (платформа наверху)
    if (atBottom && L.state === 'top') {
      L.state = 'toDown'
      return 'ЛИФТ ОПУСКАЕТСЯ — жди у дна'
    }
    if (atBottom && (L.state === 'toDown' || L.state === 'toTop')) {
      return 'ЛИФТ УЖЕ ЕДЕТ — ЖДИ У ДНА'
    }
    // рычаг рядом, платформа тоже (но игрок не на ней) — подсказка
    if (nearTop && L.state === 'top') return 'ПЛАТФОРМА У ВЕРХА — встань на неё и жми [F]'
    if (nearBot && L.state === 'down') return 'ПЛАТФОРМА У ДНА — встань на неё и жми [F]'
  }
  return null
}

/** v129: постоянная подсказка лифта для interactLabel (game.ts) —
 *  раньше про [F] у ствола не знал никто: одноразовый тост у па-
 *  вильона «М» легко пропустить, лифт казался декорацией */
export function undercityLiftLabel(p: THREE.Vector3): string | null {
  for (const L of UNDERCITY_LIFTS) {
    const onPlatform = Math.hypot(p.x - L.x, p.z - L.z) < 2.2 && Math.abs(p.y - L.lastY) < 1.0
    const nearTop = Math.hypot(p.x - L.tx, p.z - L.tz) < 2.6 && Math.abs(p.y - L.topLeverY) < 2.5
    const nearBot = Math.hypot(p.x - L.bx, p.z - L.bz) < 2.6 && Math.abs(p.y - L.botLeverY) < 2.5
    // v131: дно ствола под колодцем — см. atBottom в undercityLiftCall
    const atBottom = Math.hypot(p.x - L.x, p.z - L.z) < 2.2 && Math.abs(p.y - L.yBot) < 1.6
    if (onPlatform) {
      return L.state === 'top' ? 'ЛИФТ ПОДЗЕМКИ: [F] — ПОЕХАТЬ ВНИЗ'
        : L.state === 'down' ? 'ЛИФТ ПОДЗЕМКИ: [F] — ПОЕХАТЬ ВВЕРХ'
        : 'ЛИФТ ПОДЗЕМКИ ЕДЕТ — ДЕРЖИСЬ'
    }
    if (nearTop && L.state === 'top') return 'ЛИФТ ПОДЗЕМКИ: ВСТАНЬ НА ПЛАТФОРМУ · [F] — ВНИЗ'
    if (nearTop && L.state === 'down') return 'ЛИФТ ПОДЗЕМКИ: [F] — ВЫЗВАТЬ ВВЕРХ'
    if (nearBot && L.state === 'down') return 'ЛИФТ ПОДЗЕМКИ: ВСТАНЬ НА ПЛАТФОРМУ · [F] — ВВЕРХ'
    if (nearBot && L.state === 'top') return 'ЛИФТ ПОДЗЕМКИ: [F] — ВЫЗВАТЬ ВНИЗ'
    // v131: подсказка на дне ствола (платформа наверху / едет)
    if (atBottom && L.state === 'top') return 'ЛИФТ ПОДЗЕМКИ: [F] — ВЫЗВАТЬ ВНИЗ'
    if (atBottom) return 'ЛИФТ ПОДЗЕМКИ ЕДЕТ — ЖДИ'
  }
  return null
}
/** v111: позиции ВХОДОВ (павильоны «М») — маркеры миникарты и
 *  подсказка «вход в подземный город» при приближении игрока */
export const UNDERCITY_ENTRANCES: { x: number; z: number }[] = []
/** v112: ФИЗ+ВИЗ-ДЫРЫ стволов шахт: groundHeight внутри радиуса
 *  НЕ держит игрока, world.ts ВЫРЕЗАЕТ треугольники terrain-меша
 *  в этом радиусе (r 2.55 — чуть шире физ-дыры 2.5: видимой
 *  «сплошной земли» над стволом нет) */
export const UNDERCITY_HOLES: { x: number; z: number; r: number; topY: number }[] = []

/** v117-ФИКС «НЕ МОГУ ЗАЙТИ» (КОРЕНЬ, половина 1): terrain-меш
 *  строится в buildWorld ДО buildUndercity — вырез emitTri читал
 *  UNDERCITY_ENTRANCES, который заполняется ТОЛЬКО при постройке
 *  подземки → список в момент выреза ПУСТ → дыр в меше НЕ БЫЛО:
 *  над стволами сплошная земля, визуально «входа нет». Координаты
 *  входов теперь СТАТИЧНЫ и экспортированы — вырез работает с
 *  первого треугольника, до всякой постройки */
export const UNDERCITY_ENTRANCE_COORDS: [number, number][] = [
  // v123: вход А ПЕРЕНЕСЁН с асфальта Р-1 (стоял в 1 м от оси —
  // прямо на полотне дороги) на (-60,100): 33 м от Р-1, 46 м от
  // Р-16, ровное плато Центрального; ствол — на конце нового
  // северного коридора от западного колодца (см. buildUndercity)
  [-60, 100], // зал А: северный коридор → западное крыло → зал
  // v123-ФИКС РАССИНХРОНА (найден разведкой): было (-36,165.4) —
  // ствол прошивал СПЛОШНУЮ северную стену зала Б и потолок,
  // низ висел глухим карманом (вход «закрыт»). Зеркало зала А:
  // люк потолка по формуле (cx+4, cz−5.4) = (-36,154.6) — теперь
  // ствол точно над люком, спуск прямо в зал
  [-36, 154.6], // в зале Б — спуск через потолочный люк
  [-80, 40], // конец западного крыла — теперь развилка на север
]

/** v133 «ВЕНТШАХТЫ»: координаты 4 вентиляционных шахт (статично —
 *  как UNDERCITY_ENTRANCE_COORDS: world.ts вырезает дыры в terrain
 *  ДО вызова buildUndercity). Каждая — узкий короб 1.4×1.4 со
 *  скобами-ступенями от потолка коридора до поверхности: тихий
 *  вход/выход подземки в обход кемпа лифта (решётка [F] сверху) */
export const VENT_COORDS: [number, number][] = [
  [-10, 40],   // прогон А→Т (z=40)
  [54, 132],   // прогон Б→Т (x=54, вертикальный)
  [-66, 40],   // западное крыло (z=40)
  [-80, 70],   // северное крыло (x=-80, вертикальный)
]

/** v133: состояние решёток вентшахт ([F] сверху — открыть/закрыть;
 *  коллайдер живёт в dynamicColliders — открытая решётка убирается) */
export interface VentShaft {
  x: number; z: number; gy: number
  open: boolean
  mesh: THREE.Object3D
  collider: Collider
}
export const VENT_SHAFTS: VentShaft[] = []

/** v133: [F] у решётки вентшахты (сверху, r 1.7) — снять/поставить.
 *  Возвращает сообщение для тоста, null — не рядом */
export function ventShaftCall(p: THREE.Vector3): string | null {
  for (const v of VENT_SHAFTS) {
    if (Math.hypot(p.x - v.x, p.z - v.z) < 1.7 && Math.abs(p.y - v.gy) < 2.0) {
      v.open = !v.open
      v.mesh.visible = !v.open
      const i = dynamicColliders.indexOf(v.collider)
      if (v.open) { if (i >= 0) dynamicColliders.splice(i, 1) }
      else if (i < 0) dynamicColliders.push(v.collider)
      return v.open ? 'решётка снята — вход в вентшахту' : 'решётка закрыта'
    }
  }
  return null
}

/** v133: подсказка у решётки (для interactLabel) */
export function ventShaftLabel(p: THREE.Vector3): string | null {
  for (const v of VENT_SHAFTS) {
    if (Math.hypot(p.x - v.x, p.z - v.z) < 1.7 && Math.abs(p.y - v.gy) < 2.0) {
      return (v.open ? 'ЗАКРЫТЬ' : 'СНЯТЬ') + ' РЕШЁТКУ [F] — ВЕНТШАХТА'
    }
  }
  return null
}

/** v133: физика — открытая решётка вентшахты = дыра в земле
 *  (groundHeight видит −Infinity; закрытая держит коллайдером) */
export function ventShaftOpenAt(x: number, z: number): boolean {
  for (const v of VENT_SHAFTS) {
    if (v.open && Math.hypot(x - v.x, z - v.z) < 0.8) return true
  }
  return false
}

export function undercityHoleAt(x: number, z: number, feetY: number): boolean {
  // дыра активна на ВСЕЙ высоте ствола (порог topY+0.1: на кромке
  // стоять можно — держат клинья кольца-крыльца; шагнул в радиус
  // 2.5 — земли нет, подбирают ступени винта ниже ног)
  for (const h of UNDERCITY_HOLES) {
    const dx = x - h.x, dz = z - h.z
    if (dx * dx + dz * dz < h.r * h.r && feetY < h.topY + 0.1) return true
  }
  return false
}

/** v117-ФИКС «НЕ МОГУ ЗАЙТИ» (половина 2): автораскрытие парашюта
 *  (agl<110 в updateFreefall) срабатывало УЖЕ ВНУТРИ ствола — над
 *  шахтой AGL по floorHeight = −9 (пол подземки), парашют «летел»
 *  вниз со скоростью купола, игрока заносило в стены ствола и он
 *  висел в темноте между ступенями. В радиусе ствола автораскрытие
 *  запрещено: у ствола прыжок короткий (пол зала −9 — это 3-5 м
 *  над кромкой... нет: 31 м). Прыжок в ствол = честное падение
 *  до ступеней винта, которые подхватывают как ступени */
export function undercityShaftNear(x: number, z: number): boolean {
  for (const [ex, ez] of UNDERCITY_ENTRANCE_COORDS) {
    if (Math.hypot(x - ex, ez - z) < 3.6) return true
  }
  return false
}

/** v158 «СТОРОЖА»: реестр полов подземки (прямоугольники по осям,
 *  как TUNNEL у v34-«ПОДКОПА»). Заполняет buildUndercity: станции
 *  (12.5×5), тех-зал (6×6) и коридоры (полуширина 2). groundHeight
 *  при ногах НИЖЕ кромки рельефа отдаёт пол −9: игрок/боты/лут
 *  стоят на этаже подземки, а не выдавливаются на рельеф сверху */
export const UNDERCITY_FLOORS: { x0: number; z0: number; x1: number; z1: number }[] = []

/** v158: пол подземки в точке, если ноги в диапазоне этажа
 *  (−9.. потолок); null — точка вне подземки */
export function undercityFloorAt(x: number, z: number, feetY: number): number | null {
  if (feetY > DEPTH + TUNNEL_H + 1.2 || feetY < DEPTH - 2) return null
  for (const f of UNDERCITY_FLOORS) {
    if (x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1) return DEPTH
  }
  return null
}

const DEPTH = -9 // уровень пола подземки
const TUNNEL_H = 2.6 // высота прохода
const R_SHAFT = 2.5 // радиус шахты-ствола

// палитра: бетон/плитка/ржавый металл — Lamberts без текстур
const MAT = {
  wall: new THREE.MeshLambertMaterial({ color: 0x4a4d52 }),
  wallTile: new THREE.MeshLambertMaterial({ color: 0x5d6672 }),
  floor: new THREE.MeshLambertMaterial({ color: 0x3a3d42 }),
  platform: new THREE.MeshLambertMaterial({ color: 0x6a6d72 }),
  column: new THREE.MeshLambertMaterial({ color: 0x55585e }),
  metal: new THREE.MeshLambertMaterial({ color: 0x6a4a3a }),
  lamp: new THREE.MeshBasicMaterial({ color: 0xffe9b0 }),
  generator: new THREE.MeshLambertMaterial({ color: 0x4e5a2e }),
  bone: new THREE.MeshLambertMaterial({ color: 0xe8e2d0 }), // v124: скелеты в тоннелях (как MAT.bone fearisland)
}

/** box: пол/стена/колонна одним вызовом — меш + коллайдер */
function slab(
  root: THREE.Object3D,
  colliders: Collider[],
  mat: THREE.Material,
  cx: number, cy: number, cz: number,
  hx: number, hy: number, hz: number,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2), mat)
  m.position.set(cx, cy, cz)
  root.add(m)
  colliders.push({ kind: 'box', cx, cz, y0: cy - hy, y1: cy + hy, hx, hz })
  return m
}

/** лампа: светящийся бокс + мягкая подкладка света на полу */
function lamp(root: THREE.Object3D, x: number, y: number, z: number): void {
  const l = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.55), MAT.lamp)
  l.position.set(x, y, z)
  root.add(l)
  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(1.5, 12),
    new THREE.MeshBasicMaterial({ color: 0x554a30, transparent: true, opacity: 0.35 }),
  )
  glow.rotation.x = -Math.PI / 2
  glow.position.set(x, y - 2.35, z)
  root.add(glow)
}

/** v120-хвост «СКЕЛЕТ В ТОННЕЛЕ»: останки строителя подземки —
 *  ЧИСТО ВИЗУАЛЬНЫЙ декор (без коллайдеров — по костям ходят),
 *  лежит у стены прохода, центр коридора свободен. Сборка как
 *  у скелета клетки острова страха (fearisland.ts): череп-сфера,
 *  позвоночник, рёбра, раскинутые конечности. Group с rotation.y
 *  — фигуру можно ориентировать вдоль любой стены */
function skeleton(root: THREE.Object3D, x: number, z: number, rotY: number): void {
  const g = new THREE.Group()
  g.position.set(x, DEPTH, z) // пол коридора
  g.rotation.y = rotY
  root.add(g)
  const bone = (px: number, py: number, pz: number, hx: number, hy: number, hz: number, ry = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2), MAT.bone)
    m.position.set(px, py, pz)
    m.rotation.y = ry
    g.add(m)
    return m
  }
  // череп: сфера + глазницы-тёмные пятна не делаем (масштаб мал)
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), MAT.bone)
  skull.position.set(0, 0.11, -0.62)
  g.add(skull)
  // челюсть
  bone(0, 0.05, -0.5, 0.07, 0.04, 0.1)
  // позвоночник вдоль z
  for (let i = 0; i < 6; i++) bone(0, 0.06, -0.36 + i * 0.13, 0.06, 0.05, 0.05)
  // рёбра: 4 пары, ширина растёт к центру
  for (let i = 0; i < 4; i++) {
    const w = 0.1 + i * 0.03
    bone(-w, 0.07, -0.2 + i * 0.14, 0.04, 0.03, 0.09)
    bone(w, 0.07, -0.2 + i * 0.14, 0.04, 0.03, 0.09)
  }
  // таз
  bone(0, 0.07, 0.46, 0.14, 0.05, 0.08)
  // руки: раскинуты от позвоночника под углами (согнутый локоть
  // одной — «дотянулся до стены»)
  bone(-0.24, 0.05, -0.05, 0.18, 0.045, 0.05, 0.35)
  bone(0.24, 0.05, -0.05, 0.18, 0.045, 0.05, -0.5)
  bone(-0.5, 0.05, -0.18, 0.14, 0.04, 0.045, 0.9)
  bone(0.5, 0.05, 0.12, 0.14, 0.04, 0.045, -1.2)
  // ноги: в стороны от таза, одна подогнута
  bone(-0.12, 0.05, 0.72, 0.05, 0.045, 0.3)
  bone(0.13, 0.05, 0.66, 0.05, 0.045, 0.26, 0.4)
  bone(0.3, 0.05, 0.9, 0.05, 0.04, 0.16, 1.1)
}

/** v113: КОРИДОР ТОЛЬКО ПО ОСЯМ (ось x или z) — плиты пола
 *  НЕПРЕРЫВНЫЕ без поворотов: стыки без щелей (v110-полы были
 *  из повёрнутых сегментов 3.4 м: на стыках/углах дыры до 2.6 м
 *  — падение в бездну). dir: 'x' или 'z'; width 2.0 полуширина */
function corridor(
  root: THREE.Object3D,
  colliders: Collider[],
  x0: number, z0: number, x1: number, z1: number,
  openStart = 0, openEnd = 0,
): void {
  const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0)
  if (!alongX && Math.abs(z1 - z0) < 0.1) return
  if (alongX && Math.abs(x1 - x0) < 0.1) return
  const W = 2.0 // полуширина прохода
  const len = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0)
  const nSeg = Math.max(1, Math.ceil(len / 6))
  const segLen = len / nSeg
  for (let i = 0; i < nSeg; i++) {
    // сегмент ПО ОСИ: никаких поворотов
    if (alongX) {
      const cx = Math.min(x0, x1) + segLen * (i + 0.5)
      const cz = (z0 + z1) / 2
      // пол — непрерывная плита сегмента (ширина 2W+0.4: внахлёст
      // со стенами и смежными залами — щелей нет физически)
      slab(root, colliders, MAT.floor, cx, DEPTH - 0.15, cz, segLen / 2 + 0.21, 0.15, W + 0.2)
      UNDERCITY_FLOORS.push({ x0: cx - segLen / 2 - 0.2, x1: cx + segLen / 2 + 0.2, z0: cz - W, z1: cz + W }) // v158
      // стены вдоль z = ±(W+0.2)
      slab(root, colliders, MAT.wall, cx, DEPTH + TUNNEL_H / 2 - 0.2, cz - (W + 0.2), segLen / 2 + 0.05, TUNNEL_H / 2, 0.2)
      slab(root, colliders, MAT.wall, cx, DEPTH + TUNNEL_H / 2 - 0.2, cz + (W + 0.2), segLen / 2 + 0.05, TUNNEL_H / 2, 0.2)
      // потолок + лампа
      // v125 «ДНО СТВОЛА ЗАБЛОКИРОВАНО»: потолочная плита у торца
      // заходила в шахту на 2.71 м (segLen/2+0.21 past конца) —
      // упавший в ствол садился на КРЫШУ тоннеля (y −6.15), а
      // платформа лифта проезжала сквозь плиту и выталкивала его
      // вбок. openStart/openEnd (м от конца): потолок останавливается
      // за 2.8 м от центра ствола — открытый диск r 2.5 чист, стык
      // у кольца стен (внешний край 2.825)
      let cLo = cx - (segLen / 2 + 0.21), cHi = cx + (segLen / 2 + 0.21)
      if (openEnd > 0) {
        if (x1 >= x0) cHi = Math.min(cHi, x1 - openEnd)
        else cLo = Math.max(cLo, x1 + openEnd)
      }
      if (openStart > 0) {
        if (x0 <= x1) cLo = Math.max(cLo, x0 + openStart)
        else cHi = Math.min(cHi, x0 - openStart)
      }
      if (cHi - cLo > 0.4) {
        // v133 «ВЕНТШАХТЫ» + v134-2 ЧЕСТНАЯ ДЫРА: раньше резали
        // плиту ТОЛЬКО вдоль оси (щель 1.5 × длине сегмента —
        // полосы неба сквозь потолок по бокам шахты). Теперь
        // КВАДРАТ 1.5×1.5: плита режется вдоль И поперёк —
        // 2 боковые половины по Z (±0.75 от центра шахты)
        const ventHere = VENT_COORDS.filter(([vx, vz]) =>
          Math.abs(vz - cz) < 2.6 && vx > cLo && vx < cHi)
        const pieces: [number, number][] = [[cLo, cHi]]
        for (const [vx] of ventHere) {
          const gA = vx - 0.75, gB = vx + 0.75
          const np: [number, number][] = []
          for (const [lo, hi] of pieces) {
            if (Math.min(hi, gB) - Math.max(lo, gA) > 0.05) {
              if (gA > lo + 0.05) np.push([lo, gA])
              if (gB < hi - 0.05) np.push([gB, hi])
            } else np.push([lo, hi])
          }
          pieces.length = 0; pieces.push(...np)
        }
        for (const [plo, phi] of pieces) {
          // поперечная резка: если шахта в ЭТОМ сегменте по Z —
          // каждую продольную полосу делим на 2 (до/после дыры)
          const vzHere = ventHere.find(([, vz]) => Math.abs(vz - cz) < 1.0)
          if (vzHere) {
            // центр плиты по Z = cz; дыра по Z: vz±0.75 → но плита
            // тянется z±(W+0.5). Дыра ближе центра — делим на 2 бокса
            // ВНИМАНИЕ: cz плиты ≠ vz шахты (сегмент 6 м). Считаем
            // пересечение диапазонов плиты и дыры по Z
            const zLo = cz - (W + 0.5), zHi = cz + (W + 0.5)
            const gzA = vzHere[1] - 0.75, gzB = vzHere[1] + 0.75
            if (gzA > zLo + 0.05 && gzB < zHi - 0.05) {
              slab(root, colliders, MAT.wall, (plo + phi) / 2, DEPTH + TUNNEL_H + 0.1, (zLo + gzA) / 2, (phi - plo) / 2, 0.15, (gzA - zLo) / 2)
              slab(root, colliders, MAT.wall, (plo + phi) / 2, DEPTH + TUNNEL_H + 0.1, (gzB + zHi) / 2, (phi - plo) / 2, 0.15, (zHi - gzB) / 2)
            } else {
              slab(root, colliders, MAT.wall, (plo + phi) / 2, DEPTH + TUNNEL_H + 0.1, cz, (phi - plo) / 2, 0.15, W + 0.5)
            }
          } else {
            slab(root, colliders, MAT.wall, (plo + phi) / 2, DEPTH + TUNNEL_H + 0.1, cz, (phi - plo) / 2, 0.15, W + 0.5)
          }
        }
        lamp(root, (cLo + cHi) / 2, DEPTH + TUNNEL_H - 0.1, cz)
      }
    } else {
      const cz = Math.min(z0, z1) + segLen * (i + 0.5)
      const cx = (x0 + x1) / 2
      slab(root, colliders, MAT.floor, cx, DEPTH - 0.15, cz, W + 0.2, 0.15, segLen / 2 + 0.21)
      UNDERCITY_FLOORS.push({ x0: cx - W, x1: cx + W, z0: cz - segLen / 2 - 0.2, z1: cz + segLen / 2 + 0.2 }) // v158
      slab(root, colliders, MAT.wall, cx - (W + 0.2), DEPTH + TUNNEL_H / 2 - 0.2, cz, 0.2, TUNNEL_H / 2, segLen / 2 + 0.05)
      slab(root, colliders, MAT.wall, cx + (W + 0.2), DEPTH + TUNNEL_H / 2 - 0.2, cz, 0.2, TUNNEL_H / 2, segLen / 2 + 0.05)
      // v125: потолок у ствола — см. openStart/openEnd выше (alongX)
      let cLo = cz - (segLen / 2 + 0.21), cHi = cz + (segLen / 2 + 0.21)
      if (openEnd > 0) {
        if (z1 >= z0) cHi = Math.min(cHi, z1 - openEnd)
        else cLo = Math.max(cLo, z1 + openEnd)
      }
      if (openStart > 0) {
        if (z0 <= z1) cLo = Math.max(cLo, z0 + openStart)
        else cHi = Math.min(cHi, z0 - openStart)
      }
      if (cHi - cLo > 0.4) {
        // v133 «ВЕНТШАХТЫ» + v134-2 ЧЕСТНАЯ КВАДРАТНАЯ ДЫРА (alongZ):
        // зеркало alongX-ветки — поперечная резка по X тоже
        const ventHere = VENT_COORDS.filter(([vx, vz]) =>
          Math.abs(vx - cx) < 2.6 && vz > cLo && vz < cHi)
        const pieces: [number, number][] = [[cLo, cHi]]
        for (const [, vz] of ventHere) {
          const gA = vz - 0.75, gB = vz + 0.75
          const np: [number, number][] = []
          for (const [lo, hi] of pieces) {
            if (Math.min(hi, gB) - Math.max(lo, gA) > 0.05) {
              if (gA > lo + 0.05) np.push([lo, gA])
              if (gB < hi - 0.05) np.push([gB, hi])
            } else np.push([lo, hi])
          }
          pieces.length = 0; pieces.push(...np)
        }
        for (const [plo, phi] of pieces) {
          const vxHere = ventHere.find(([vx]) => Math.abs(vx - cx) < 1.0)
          if (vxHere) {
            const xLo = cx - (W + 0.5), xHi = cx + (W + 0.5)
            const gxA = vxHere[0] - 0.75, gxB = vxHere[0] + 0.75
            if (gxA > xLo + 0.05 && gxB < xHi - 0.05) {
              slab(root, colliders, MAT.wall, (xLo + gxA) / 2, DEPTH + TUNNEL_H + 0.1, (plo + phi) / 2, (gxA - xLo) / 2, 0.15, (phi - plo) / 2)
              slab(root, colliders, MAT.wall, (gxB + xHi) / 2, DEPTH + TUNNEL_H + 0.1, (plo + phi) / 2, (xHi - gxB) / 2, 0.15, (phi - plo) / 2)
            } else {
              slab(root, colliders, MAT.wall, cx, DEPTH + TUNNEL_H + 0.1, (plo + phi) / 2, W + 0.5, 0.15, (phi - plo) / 2)
            }
          } else {
            slab(root, colliders, MAT.wall, cx, DEPTH + TUNNEL_H + 0.1, (plo + phi) / 2, W + 0.5, 0.15, (phi - plo) / 2)
          }
        }
        lamp(root, cx, DEPTH + TUNNEL_H - 0.1, (cLo + cHi) / 2)
      }
    }
  }
}

/** v114: ПОТОЛОК с квадратным ПРОЁМОМ (wx,wz)±r — 4 плиты:
 *  колодец шахты входит в зал СВЕРХУ (потолок не запирает) */
function ceilHole(
  root: THREE.Object3D,
  colliders: Collider[],
  cx: number, cz: number, hx: number, hz: number,
  wx: number, wz: number, r: number,
): void {
  const y = DEPTH + TUNNEL_H + 0.9
  const w0 = wx - r, w1 = wx + r, z0 = wz - r, z1 = wz + r
  // границы зала
  const ex0 = cx - hx, ex1 = cx + hx, ez0 = cz - hz, ez1 = cz + hz
  const mid = (a: number, b: number) => (a + b) / 2, half = (a: number, b: number) => (b - a) / 2
  if (w0 > ex0) slab(root, colliders, MAT.wall, mid(ex0, w0), y, cz, half(ex0, w0), 0.15, hz) // запад
  if (ex1 > w1) slab(root, colliders, MAT.wall, mid(w1, ex1), y, cz, half(w1, ex1), 0.15, hz) // восток
  if (z0 > ez0) slab(root, colliders, MAT.wall, wx, y, mid(ez0, z0), r, 0.15, half(ez0, z0)) // юг
  if (ez1 > z1) slab(root, colliders, MAT.wall, wx, y, mid(z1, ez1), r, 0.15, half(z1, ez1)) // север
}

/** станция: платформа 24×8 + колонны + касса + лампы + лут
 *  v133 northGapX: X-координата проёма в СЕВЕРНОЙ стене (под
 *  ствол лифта, стоящий вплотную к стене — зал Б: ствол
 *  (−36,154.6), стена z=155.1 проходила СКВОЗЬ ствол и за-
 *  печатывала его v131-проём; без проёма выход с платформы
 *  упирался в «текстуру стены» — репорт юзера) */
function station(
  root: THREE.Object3D,
  colliders: Collider[],
  loot: LootSpot[],
  cx: number, cz: number,
  northGapX?: number,
): void {
  // пол станции (непрерывный)
  slab(root, colliders, MAT.floor, cx, DEPTH - 0.15, cz, 12.5, 0.15, 5)
  UNDERCITY_FLOORS.push({ x0: cx - 12.5, x1: cx + 12.5, z0: cz - 5, z1: cz + 5 }) // v158
  // платформа (бортик 0.4 м: шаг-ап)
  slab(root, colliders, MAT.platform, cx, DEPTH + 0.2, cz + 3.4, 12, 0.2, 1.4)
  // колонны по залу
  for (let i = -2; i <= 2; i++) {
    slab(root, colliders, MAT.column, cx + i * 5.5, DEPTH + 1.6, cz - 1.5, 0.2, 1.6, 0.2)
  }
  // касса-будка у торца
  slab(root, colliders, MAT.wallTile, cx - 10.5, DEPTH + 1.1, cz, 1.2, 1.1, 2.2)
  // стены зала с ПРОЁМАМИ под коридоры: северная/южная стены —
  // с дверью по центру (проём 2.4 м), торцы — сплошные
  // (двери торцевых коридоров прорезаются по факту координат
  // в buildUndercity — стены ставим сегментами)
  // левая стена (z-): сегменты вокруг проёма x ±3
  slab(root, colliders, MAT.wall, cx - 8.0, DEPTH + TUNNEL_H / 2 + 0.4, cz - 4.9, 4.5, (TUNNEL_H + 1) / 2, 0.2)
  slab(root, colliders, MAT.wall, cx + 8.0, DEPTH + TUNNEL_H / 2 + 0.4, cz - 4.9, 4.5, (TUNNEL_H + 1) / 2, 0.2)
  // правая стена (z+): сплошная (платформа у неё)
  // v133 northGapX: у зала Б — проём под ствол лифта (−36,154.6):
  // стена режется на 2 сегмента с проходом 3.2 м по центру ствола
  if (northGapX !== undefined) {
    const gy0 = cx - 12.5, gy1 = cx + 12.5
    const gA = northGapX - 1.6, gB = northGapX + 1.6
    if (gA > gy0 + 0.3) slab(root, colliders, MAT.wall, (gy0 + gA) / 2, DEPTH + TUNNEL_H / 2 + 0.4, cz + 5.1, (gA - gy0) / 2, (TUNNEL_H + 1) / 2, 0.2)
    if (gy1 > gB + 0.3) slab(root, colliders, MAT.wall, (gB + gy1) / 2, DEPTH + TUNNEL_H / 2 + 0.4, cz + 5.1, (gy1 - gB) / 2, (TUNNEL_H + 1) / 2, 0.2)
    // перемычка над проёмом (до потолка −9..−5.8 открыто, выше — стена)
    slab(root, colliders, MAT.wall, northGapX, DEPTH + TUNNEL_H + 0.05 + 0.4, cz + 5.1, 1.6, 0.4, 0.2)
  } else {
    slab(root, colliders, MAT.wall, cx, DEPTH + TUNNEL_H / 2 + 0.4, cz + 5.1, 12.5, (TUNNEL_H + 1) / 2, 0.2)
  }
  // v114: ТОРЦЫ — ДВЕ ПЛИТЫ с ПРОЁМОМ 2.6 в центре (коридоры
  // входят в зал СКВОЗЬ торцы: А→Т и Б→Т — стык «встык»)
  slab(root, colliders, MAT.wall, cx - 12.7, DEPTH + TUNNEL_H / 2 + 0.4, cz - 4.05, 0.2, (TUNNEL_H + 1) / 2, 3.15)
  slab(root, colliders, MAT.wall, cx - 12.7, DEPTH + TUNNEL_H / 2 + 0.4, cz + 4.05, 0.2, (TUNNEL_H + 1) / 2, 3.15)
  slab(root, colliders, MAT.wall, cx + 12.7, DEPTH + TUNNEL_H / 2 + 0.4, cz - 4.05, 0.2, (TUNNEL_H + 1) / 2, 3.15)
  slab(root, colliders, MAT.wall, cx + 12.7, DEPTH + TUNNEL_H / 2 + 0.4, cz + 4.05, 0.2, (TUNNEL_H + 1) / 2, 3.15)
  // v114: ПОТОЛОК с КОЛОДЦЕМ-проёмом: спуск из шахты прямо в зал
  ceilHole(root, colliders, cx, cz, 12.7, 5.2, cx + 4, cz - 5.4, 2.6)
  // лампы по потолку (двойной ряд — светлее)
  for (let i = -2; i <= 2; i++) {
    lamp(root, cx + i * 5.5, DEPTH + TUNNEL_H + 0.9, cz)
    lamp(root, cx + i * 5.5, DEPTH + TUNNEL_H + 0.9, cz + 3.2)
  }
  // лут: аптечка/патроны на платформе, оружие у кассы
  loot.push(
    { x: cx - 8, y: DEPTH + 0.45, z: cz + 3.4, tier: 'mid', inside: true },
    { x: cx + 8, y: DEPTH + 0.45, z: cz + 3.4, tier: 'common', inside: true },
    { x: cx - 10, y: DEPTH + 0.45, z: cz - 2, tier: 'military', inside: true },
  )
}

/** тех-зал: генератор + ящики + лут */
function techHall(
  root: THREE.Object3D,
  colliders: Collider[],
  loot: LootSpot[],
  cx: number, cz: number,
): void {
  slab(root, colliders, MAT.floor, cx, DEPTH - 0.15, cz, 6, 0.15, 6)
  UNDERCITY_FLOORS.push({ x0: cx - 6, x1: cx + 6, z0: cz - 6, z1: cz + 6 }) // v158
  // стены с проёмами по осям (входы коридоров запад/восток/север/юг)
  slab(root, colliders, MAT.wall, cx - 6.2, DEPTH + 1.6, cz - 3.55, 0.2, 1.6, 2.65)
  slab(root, colliders, MAT.wall, cx - 6.2, DEPTH + 1.6, cz + 3.55, 0.2, 1.6, 2.65)
  slab(root, colliders, MAT.wall, cx + 6.2, DEPTH + 1.6, cz - 3.55, 0.2, 1.6, 2.65)
  slab(root, colliders, MAT.wall, cx + 6.2, DEPTH + 1.6, cz + 3.55, 0.2, 1.6, 2.65)
  slab(root, colliders, MAT.wall, cx - 3.55, DEPTH + 1.6, cz - 6.2, 2.65, 1.6, 0.2)
  slab(root, colliders, MAT.wall, cx + 3.55, DEPTH + 1.6, cz - 6.2, 2.65, 1.6, 0.2)
  slab(root, colliders, MAT.wall, cx - 3.55, DEPTH + 1.6, cz + 6.2, 2.65, 1.6, 0.2)
  slab(root, colliders, MAT.wall, cx + 3.55, DEPTH + 1.6, cz + 6.2, 2.65, 1.6, 0.2)
  // генератор (большой зелёный бокс + труба)
  slab(root, colliders, MAT.generator, cx - 3, DEPTH + 0.9, cz - 3, 1.4, 0.9, 1.4)
  slab(root, colliders, MAT.metal, cx - 3, DEPTH + 2.2, cz - 3, 0.25, 0.4, 0.25)
  // ящики
  slab(root, colliders, MAT.metal, cx + 3, DEPTH + 0.5, cz - 2, 0.8, 0.5, 0.8)
  slab(root, colliders, MAT.metal, cx + 3, DEPTH + 0.5, cz + 2, 0.8, 0.5, 0.8)
  // v114: потолок с КОЛОДЦЕМ-проёмом (спуск в тех-зал сверху)
  ceilHole(root, colliders, cx, cz, 6.2, 6.2, cx + 3, cz + 3, 2.6)
  // лампы (красноватые — тех)
  lamp(root, cx, DEPTH + 3.2, cz)
  // лут
  loot.push(
    { x: cx + 3, y: DEPTH + 1.1, z: cz, tier: 'military', inside: true },
    { x: cx - 3, y: DEPTH + 0.45, z: cz + 3, tier: 'mid', inside: true },
  )
}

/** v133 «ВЕНТШАХТА»: узкий сервисный короб 1.4×1.4 от потолка
 *  коридора до поверхности. Скобы-ступени 0.55×0.55 через 0.28 м
 *  по вертикали (порог лестниц), зигзаг лево/право стенки. Сверху
 *  — решётка [F] (ventShaftCall), кромка-борт над землёй. Тихий
 *  вход в подземку в обход кемпа лифта */
function ventShaft(
  root: THREE.Object3D,
  colliders: Collider[],
  loot: LootSpot[],
  x: number, z: number,
  groundY: number,
): void {
  const yBot = DEPTH + TUNNEL_H + 0.15 // −6.45: верх потолка коридора
  const H = groundY - yBot
  const S = 0.7 // полуширина короба (1.4×1.4)
  // 4 стены короба от потолка коридора до поверхности (сегменты
  // 1.8 м, чтобы не гонять гигантские боксы) — коллайдеры на всю
  // высоту, меши — тоже (пусть дороговато, но честно; их всего 4)
  for (const [wx, wz, hx, hz] of [
    [x, z - S, S, 0.1], [x, z + S, S, 0.1],
    [x - S, z, 0.1, S], [x + S, z, 0.1, S],
  ] as [number, number, number, number][]) {
    const nSeg = Math.max(1, Math.ceil(H / 1.8))
    for (let i = 0; i < nSeg; i++) {
      const y0 = yBot + (H / nSeg) * i, y1 = yBot + (H / nSeg) * (i + 1)
      slab(root, colliders, MAT.wall, wx, (y0 + y1) / 2, wz, hx, (y1 - y0) / 2, hz)
    }
  }
  // скобы-ступени: v134-2 ПЕРЕДЕЛКА (живой зонд): «зигзаг» v133 был
  // монотонной диагональю (сдвиг 0.007/скобу) — W-ходьба сносила
  // игрока с 0.28-й колонки скоб, подъём срывался. Теперь КВАДРАТ-
  // НАЯ СПИРАЛЬ по углам короба (±0.35): шаг 0.7 вбок + 0.5 вверх
  // (порог степ-апа 0.8), оборот = 2.0 м > роста игрока — голова
  // не задевает виток над головой. Вниз — прыжок (скобы ломают
  // падение), вверх — «иди по углам»
  const climbH = groundY - DEPTH
  const riseStep = 0.5
  const nSteps = Math.ceil(climbH / riseStep)
  const corners: [number, number][] = [[-0.35, -0.35], [0.35, -0.35], [0.35, 0.35], [-0.35, 0.35]]
  for (let i = 0; i < nSteps; i++) {
    const [ox, oz] = corners[i % 4]
    const sy = DEPTH + (i + 1) * riseStep
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.56), MAT.metal)
    m.position.set(x + ox, sy, z + oz)
    root.add(m)
    colliders.push({
      kind: 'box', cx: x + ox, cz: z + oz, y0: sy - 0.03, y1: sy + 0.03,
      hx: 0.28, hz: 0.28, stair: true,
    })
  }
  // кромка-борт над землёй: кольцо из 4 планок, середина открыта
  for (const [rx, rz, rxx, rzz] of [
    [x, z - S - 0.08, S + 0.15, 0.07], [x, z + S + 0.08, S + 0.15, 0.07],
    [x - S - 0.08, z, 0.07, S + 0.15], [x + S + 0.08, z, 0.07, S + 0.15],
  ] as [number, number, number, number][]) {
    slab(root, colliders, MAT.wall, rx, groundY + 0.14, rz, rxx, 0.14, rzz)
  }
  // решётка сверху: 5 прутьев-планок + рама (закрыта = коллайдер
  // в dynamicColliders; [F] снимает — ventShaftCall)
  {
    const grid = new THREE.Group()
    grid.name = 'vent_grid'
    const bar = new THREE.MeshLambertMaterial({ color: 0x7a6a50 })
    for (let i = 0; i < 5; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(S * 2 - 0.1, 0.05, 0.09), bar)
      b.position.set(0, 0, -S + 0.2 + i * ((S * 2 - 0.4) / 4))
      b.castShadow = true
      grid.add(b)
    }
    grid.position.set(x, groundY + 0.08, z)
    root.add(grid)
    const col: Collider = {
      kind: 'box', cx: x, cz: z, y0: groundY - 0.1, y1: groundY + 0.12,
      hx: S, hz: S,
    }
    dynamicColliders.push(col)
    VENT_SHAFTS.push({ x, z, gy: groundY, open: false, mesh: grid, collider: col })
  }
  // лут в нише у низа шахты (у стены коридора, не на проходе)
  loot.push({ x: x + (x < 0 ? -S - 0.9 : S + 0.9), y: DEPTH + 0.45, z, tier: 'mid', inside: true })
  // лампа-фейк на дне шахты (видно выход снизу)
  lamp(root, x, yBot + 0.35, z)
}

/** v113 «ЛЕСТНИЦА-МЕтРО»: вход — прямой КОЛОДЕЦ-ствол ⌀5 со
 *  ВИНТОВОЙ лестницей из КВАДРАТНЫХ ступеней (виз=физ: никаких
 *  повёрнутых плит — v112-плиты вращались, а коллайдеры были
 *  квадратные: «ступаешь на воздух» и падаешь между ступеней).
 *  Ступени — «гусеница» клиньев 0.55×0.55 ПО ДУГЕ: непрерывное
 *  кольцо-настил (перекрытие соседей), подъём 0.28 ≤ 0.7.
 *  Ствол открыт СВЕРХУ: world.ts вырезает дыру в terrain-меше
 *  (r 2.55) — провал «сквозь видимую землю» невозможен: дыра
 *  НАСТОЯЩАЯ, видна как колодец с бортиком. Пол-диск на дне —
 *  страховка (падение в центр = 1.7 м на пол, не в бездну −30). */
function entrance(
  root: THREE.Object3D,
  colliders: Collider[],
  x: number, z: number, groundY: number,
  openAngles: number[],
): void {
  const R = R_SHAFT
  const yTop = groundY
  const yBot = DEPTH
  const g = new THREE.Group()
  g.name = 'uc_entrance'

  // --- 1) ПОЛ-ДИСК на дне ствола: страховка от бездны (падение
  // в центр шахты = 1.7 м посадка на пол, НЕ −30)
  // v117-3: пол расширен до r 3.6 (плиты 5×5 в шахматном порядке
  // hx 1.1): раньше пол был r 2.5, а мёртвая зона r 2.6..3.4 (за
  // внешним краем стен, уже вне физ-дыры) оставалась БЕЗ опоры —
  // игрок, сдвинутый стеной к краю, выпадал ПОД пол в бездну.
  // Теперь любое падение в стволе заканчивается на полу зала
  const floorGeo = new THREE.CylinderGeometry(3.6, 3.6, 0.3, 24)
  const floor = new THREE.Mesh(floorGeo, MAT.floor)
  floor.position.set(x, yBot - 0.15, z)
  root.add(floor)
  // физика пола — плиты 5×5 в шахматном порядке до r≈3.6
  for (let gx = -2; gx <= 2; gx++) {
    for (let gz = -2; gz <= 2; gz++) {
      if (Math.abs(gx) + Math.abs(gz) > 3.5) continue // углы квадрата — лишние
      colliders.push({ kind: 'box', cx: x + gx * 1.35, cz: z + gz * 1.35, y0: yBot - 0.3, y1: yBot, hx: 1.1, hz: 1.1 })
    }
  }

  // --- 2) v121 «ЛИФТ»: КОРЕНЬ «не могу зайти» был в винте из
  // сотен ступеней-коллайдеров: живые пробы показали (а) без WASD
  // игрок падал на верхние ступени и СТОЯЛ там вечно — винт не
  // «ведёт» вниз; (б) с WASD 2 прогона из 3 ЗАСТРЕВАЛИ между
  // спиралями (y 14.7 / y 4.7 на 300+ тиков). Замена: ПЛАТФОРМА-
  // ЛИФТ ⌀4.4 вокруг ядра — ходит вверх-вниз (маятник 60 с),
  // стоя на ней игрок едет сам (динамический коллайдер, паттерн
  // канатной дороги: floorHeight видит платформу как пол, обнов-
  // ляемый каждый кадр; перенос пассажира — в UndercityLift).
  // Ступени-клинья СОХРАНЕНЫ только как редкие КОЛЬЦА-СТРАХОВКИ
  // (каждые ~5 м) — поймать падение, не мешая платформе
  const platform = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.22, 20), MAT.platform)
  // v121-2: платформа ПАРКУЕТСЯ у верха (игрок сразу видит её в
  // стволе и заходит как на крыльцо; вниз зовёт рычагом [F])
  platform.position.set(x, yTop - 0.25, z)
  g.add(platform)
  const liftCol: Collider = {
    // v121-4 КОРЕНЬ «ПАДЕНИЕ СКВОЗЬ ПЛАТФОРМУ»: тонкий бокс-пол
    // в applyCollider при пересечении по вертикали телепортировал
    // игрока ПО БОКАМ за пределы ствола (XZ-выброс «изнутри»),
    // и он приземлялся на землю ямы (y 22). deck: true — настил
    // НЕ выталкивает (как палубы мостов v59), посадку ловит
    // floorHeight по динамическому коллайдеру
    kind: 'box', cx: x, cz: z, y0: yTop - 0.41, y1: yTop - 0.09, hx: 2.2, hz: 2.2,
    deck: true,
  }
  dynamicColliders.push(liftCol)
  // рычаги вызова: у кромки (север, на пороге кольца-крыльца) и
  // у дна (у стены зала); визуал — красная тумба-столбик
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.05, 0.3), MAT.metal)
  lever.position.set(x + 2.9, yTop + 0.52, z)
  g.add(lever)
  colliders.push({ kind: 'box', cx: x + 2.9, cz: z, y0: yTop, y1: yTop + 1.05, hx: 0.15, hz: 0.15 })
  const leverBottom = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.05, 0.3), MAT.metal)
  leverBottom.position.set(x + 2.9, yBot + 0.52, z)
  g.add(leverBottom)
  // регистрируем для анимации (массив ниже — обновляет game.ts)
  UNDERCITY_LIFTS.push({
    mesh: platform, collider: liftCol,
    x, z, yBot, yTop: yTop - 0.25,
    state: 'top',
    lastY: yTop - 0.25,
    tx: x + 2.9, tz: z, topLeverY: yTop + 0.5,
    bx: x + 2.9, bz: z, botLeverY: yBot + 0.5,
  })
  // v121-2: КОЛЬЦА-СТРАХОВКИ УДАЛЕНЫ. Живой тест показал: игрок
  // падал на верхнее кольцо (y 33) и стоял вечно — платформа
  // проезжает мимо на той же высоте, но перенос пассажира
  // срабатывает только если игрок УЖЕ стоит на платформе
  // (|y − lastY| < 0.6). Кольца соревновались с лифтом за игрока.
  // Теперь в стволе НЕТ статических опор, кроме пола зала внизу:
  // платформа ⌀4.4 перекрывает весь просвет ствола (r 2.5) —
  // упавший обязательно попадает на неё (или летит до пола-диска)

  // --- 3) ЦЕНТРАЛЬНАЯ КОЛОННА-ЯДРО ⌀2.3: винт вокруг неё;
  // верх ядра −1.4 м от кромки (v112-3): центр открыт сверху
  const colGeo = new THREE.CylinderGeometry(1.15, 1.15, yTop - yBot - 1.4, 10)
  const col = new THREE.Mesh(colGeo, MAT.column)
  col.position.set(x, (yTop + yBot) / 2 - 0.7, z)
  g.add(col)
  colliders.push({ kind: 'cylinder', cx: x, cz: z, y0: yBot, y1: yTop - 1.4, r: 1.15 })
  root.add(g)

  // --- 4) СТЕНЫ ШАХТЫ: 12 сегментов по кругу, от пола до −0.4 м
  // НАД кромкой (v112-стены заканчивались ровно у кромки: на
  // поверхности «дыра» в стенах была видна как щель в траве)
  // v131-ФИКС «ВХОДЫ ВНИЗУ ЗАКРЫТЫ» (ГЕОМЕТРИЯ, корень жалобы):
  // кольцо стояло ВО ВСЮ ВЫСОТУ без единого пропуска — у дна
  // ствола оно НАГЛУХО запечатывало устье: игрок со дна не мог
  // выйти в коридор/зал (живые тесты v129/v130 телепортирова-
  // лись на платформу — проход никто не проверял). Теперь сег-
  // менты в секторе ±60° от openAngle ниже потолка коридора
  // (y < −5.8) НЕ ставятся — честный проём на уровне пола;
  // выше — полное кольцо (ствол остаётся трубой)
  const N = 12
  const OPEN_HALF = Math.PI / 3
  const yOpen = DEPTH + TUNNEL_H + 0.6 // −5.8: чуть выше потолка прохода
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2
    const wx = x + Math.cos(a) * (R + 0.2)
    const wz = z + Math.sin(a) * (R + 0.2)
    // сектор проёма? (atan2-нормализация угла в −π..π)
    const nearOpen = openAngles.some(o =>
      Math.abs(Math.atan2(Math.sin(a - o), Math.cos(a - o))) < OPEN_HALF)
    const y0 = nearOpen ? yOpen : yBot
    const hgt = (yTop + 0.2) - y0
    if (hgt <= 0.1) continue
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.35, hgt, 0.25), MAT.wallTile)
    m.position.set(wx, y0 + hgt / 2 - 0.2, wz)
    m.rotation.y = -a + Math.PI / 2
    root.add(m)
    colliders.push({
      kind: 'box', cx: wx, cz: wz, y0, y1: yTop + 0.2,
      hx: 0.68, hz: 0.13,
    })
  }

  // --- 4.5) v121-5 ФУНДАМЕНТ-ПЛОЩАДКА: вход стоит на дне широкой
  // ямы рельефа (18 м) — между кромкой ствола (yTop = уровень
  // окрестной земли) и дном ямы (terrainHeight точки) зиял бы
  // вертикальный разрыв. Плита 9×9 от yBot до yTop + настил
  // 11×11 на уровне yTop + 4 пандуса-заезда (по осям: со дна
  // ямы подъезжаешь/подходишь — и ты на площадке у ствола)
  {
    const padY0 = yBot - 0.2
    // v121-7 КОРЕНЬ: тело площадки было СПЛОШНЫМ боксом 9×9 —
    // ЗАПОЛНЯЛО ствол бетоном до yTop (игрок стоял на крышке
    // монолита, платформа ездила ВНУТРИ него). Тело = КОЛЬЦО
    // из 4 наружных стен (просвет 5×5 над стволом — как дыра
    // в настиле): платформа свободно ходит по стволу
    // v133 «НА ДНЕ ЛИФТА — ТОЛЬКО ТЕКСТУРА СТЕНЫ» (репорт юзера,
    // «у всех»): v131 открыл кольцо СТВОЛА (сегменты ниже yOpen
    // в секторе ±60° не ставятся), но за ним стоит ЭТО фундамент-
    // кольцо — СПЛОШНОЕ от yBot до yTop. Проём v131 упирался в
    // стену площадки в 0.85-1.35 м за кольцом: у всех 3 стволов
    // выход был запечатан. ФИКС: режем в стенах площадки ТОТ ЖЕ
    // проём (те же направления openAngles, та же высота −9..−5.8):
    // стены ниже yOpen строятся СЕГМЕНТАМИ вокруг дуги проёма —
    // сквозной проход ствол→коридор, визуал=физика
    const padOpenY = DEPTH + TUNNEL_H + 0.6 // = yOpen = −5.8
    // дуга проёма в стенах площадки: сектор ±60° (как v131),
    // радиус до наружной грани стен ~4.6 — хорда ±3.9, но режем
    // честно по углам: стена «заметае­тся» сегментом если её
    // центр-угол попадает в сектор
    const angleOf = (wx: number, wz: number) => Math.atan2(wz - z, wx - x)
    const nearOpenDir = (ang: number) => openAngles.some(o =>
      Math.abs(Math.atan2(Math.sin(ang - o), Math.cos(ang - o))) < Math.PI / 3)
    // вертикальные куски стен над проёмом (от yOpen до yTop)
    const upperH = (yTop + 0.2) - padOpenY
    const upperY = padOpenY + upperH / 2
    // север/юг (полосы 9×0.9) и запад/восток (1.9×6.2) режем на
    // сегменты по 0.9 м вдоль стены; сегмент ниже padOpenY ставим
    // только если его центр НЕ в секторе проёма
    const segWall = (
      alongX: boolean, // стена тянется по x (север/юг) или по z
      fixed: number, // координата стены (z для N/S, x для W/E)
      halfLen: number, // полуширина стены вдоль её оси
      sgn: 1 | -1,
    ) => {
      const step = 0.45
      const n = Math.ceil((halfLen * 2) / step)
      for (let i = 0; i < n; i++) {
        const t = -halfLen + (i + 0.5) * step
        const wx = alongX ? x + t * sgn : fixed
        const wz = alongX ? fixed : z + t * sgn
        const ang = angleOf(wx, wz)
        const isOpen = nearOpenDir(ang)
        // ниже проёма: глухая стена если НЕ в секторе; над проёмом — всегда
        if (!isOpen) {
          const h0 = padY0, h1 = padOpenY
          if (h1 - h0 > 0.1) {
            slab(root, colliders, MAT.wall, wx, (h0 + h1) / 2, wz,
              alongX ? step / 2 : 0.475, (h1 - h0) / 2, alongX ? 0.475 : step / 2)
          }
        }
        if (upperH > 0.1) {
          slab(root, colliders, MAT.wall, wx, upperY, wz,
            alongX ? step / 2 : 0.475, upperH / 2, alongX ? 0.475 : step / 2)
        }
      }
    }
    segWall(true, z - 4.05, 4.5, 1)   // север
    segWall(true, z + 4.05, 4.5, 1)   // юг
    segWall(false, x - 3.55, 3.1, 1)  // запад
    segWall(false, x + 3.55, 3.1, 1)  // восток
    // настил-крыша площадки = пол, по которому ходим у ствола.
    // v121-6 КОРЕНЬ-КОНЦОВКА «НЕ МОГУ ЗАЙТИ»: сплошная плита 5.5×5.5
    // закрывала СТВОЛ крышкой над дырой — игрок падал на настил и
    // не попадал внутрь. Теперь настил = 4 плиты-уголка с КВАДРАТ-
    // НЫМ ОТВЕРСТИЕМ 5×5 над стволом (стены ствола r 2.02..3.38 —
    // настил держит только за их внешним краем, центр открыт)
    const PAD = 5.5, HOLE = 2.5 // полуширины: площадки и отверстия
    for (const [qx, qz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const cx = x + qx * (HOLE + (PAD - HOLE) / 2)
      const cz = z + qz * (HOLE + (PAD - HOLE) / 2)
      slab(root, colliders, MAT.platform, cx, yTop + 0.06, cz,
        (PAD - HOLE) / 2, 0.12, PAD)
      slab(root, colliders, MAT.platform, x + qx * (HOLE + (PAD - HOLE) / 2), yTop + 0.06, z,
        (PAD - HOLE) / 2, 0.12, HOLE * 2)
    }
    // пандусы по 4 сторонам: со дна ямы (локальный рельеф gy0)
    // на площадку yTop; уклон ≤ 45° — шаг-ап проходит по сегментам
    const gy0 = Math.max(0.2, yTop - 18) // дно ямы ~18 м ниже
    for (let s = 0; s < 4; s++) {
      const aa = (s / 4) * Math.PI * 2
      const dx = Math.cos(aa), dz = Math.sin(aa)
      const L = Math.max(4, yTop - gy0) // длина = перепад
      const steps = Math.ceil((yTop - gy0) / 0.6)
      for (let i = 0; i < steps; i++) {
        const t0 = i / steps, t1 = (i + 1) / steps
        const yy = gy0 + (yTop - gy0) * t1
        slab(root, colliders, MAT.platform,
          x + dx * (5.5 + (1 - (t0 + t1) / 2) * L), yy - 0.1,
          z + dz * (5.5 + (1 - (t0 + t1) / 2) * L),
          1.6, 0.1, (L / steps) / 2 + 0.35)
      }
    }
  }

  // --- 5) КРОМКА-ОБРАМЛЕНИЕ над землёй: кольцо-борт (24 клина-
  // бокса на r R+0.3, y yTop..yTop+0.35) — видимая кромка дыры
  // (без неё срез terrain-меша выглядит «разрывом»); СВЕРХУ
  // кольцо-крыльцо: настил-кольцо вокруг ствола (заходишь с лю-
  // бой стороны: подходишь к кромке и шагаешь в ствол)
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2
    const rr = R + 0.42
    colliders.push({
      kind: 'box', cx: x + Math.cos(a) * rr, cz: z + Math.sin(a) * rr,
      y0: yTop - 0.05, y1: yTop + 0.35, hx: 0.44, hz: 0.44,
    })
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.4, 0.9), MAT.platform)
    m.position.set(x + Math.cos(a) * rr, yTop + 0.15, z + Math.sin(a) * rr)
    root.add(m)
  }

  // --- 6) ПАВИЛЬОН: крыша на 4 ножках + борта-дуги с проходами
  // по осям (v112-2) + ЗНАК «М» на мачте 12 м + лампа
  // v126 «ТЕКСТУРА СВЕРХУ»: сплошная крыша 6.6×6.6 на yTop+3.1
  // полностью накрывала вырез терраина r2.95 — сверху вход выглядел
  // «замурованным» ржаво-бурым слэбом (коллайдера у крыши НЕ было,
  // падали сквозь, но ВИД убивал). ФИКС: кольцевая крыша из 4-х
  // угловых сегментов с дырой 5×5 (как у настила v121-6) — ствол
  // и платформа лифта видны сверху; вдоль осей крыша накрывает
  // кромку выреза 2.5..2.95, по диагонали (3.54) — открыто
  const roofSegs: [number, number, number, number][] = [
    // [cx, cz, hx, hz] — 4 «L-уголка» по сторонам дыры 5×5
    [x - 2.9, z - 2.9, 0.8, 0.8], [x + 2.9, z - 2.9, 0.8, 0.8],
    [x - 2.9, z + 2.9, 0.8, 0.8], [x + 2.9, z + 2.9, 0.8, 0.8],
    [x, z - 2.9, 2.1, 0.8], [x, z + 2.9, 2.1, 0.8],
    [x - 2.9, z, 0.8, 2.1], [x + 2.9, z, 0.8, 2.1],
  ]
  for (const [rcx, rcz, rhx, rhz] of roofSegs) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(rhx * 2, 0.22, rhz * 2), MAT.metal)
    seg.position.set(rcx, yTop + 3.1, rcz)
    root.add(seg)
  }
  for (const [ox, oz] of [[-2.9, -2.9], [2.9, -2.9], [-2.9, 2.9], [2.9, 2.9]]) {
    colliders.push({ kind: 'cylinder', cx: x + ox, cz: z + oz, y0: yTop + 0.3, y1: yTop + 3.1, r: 0.12 })
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.8, 6), MAT.column)
    leg.position.set(x + ox, yTop + 1.7, z + oz)
    root.add(leg)
  }
  for (const [a0, a1] of [[0.35, 1.15], [1.95, 2.75], [3.5, 4.3], [5.1, 5.9]]) {
    const N2 = 5
    for (let i = 0; i < N2; i++) {
      const a = a0 + (a1 - a0) * (i / (N2 - 1))
      const wx = x + Math.cos(a) * 3.0
      const wz = z + Math.sin(a) * 3.0
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.05, 0.16), MAT.wallTile)
      m.position.set(wx, yTop + 0.85, wz)
      m.rotation.y = -a + Math.PI / 2
      root.add(m)
      colliders.push({ kind: 'box', cx: wx, cz: wz, y0: yTop + 0.3, y1: yTop + 1.35, hx: 0.55, hz: 0.09 })
    }
  }
  // ЗНАК «М» на мачте (виден с 100+ м над кронами).
  // v121-3: мачта УБРАНА с оси ствола (стояла в центре: падающий
  // в шахту игрок цеплялся за её коллайдер — живой зонд показал
  // игрока, стоявшего на мачте y 33). Теперь знак на краю павильона
  const signMat = new THREE.MeshBasicMaterial({ color: 0xff2222 })
  const sx = x + 4.2, sz = z
  const sign = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.6, 0.16), signMat)
  sign.position.set(sx, yTop + 11.4, sz)
  root.add(sign)
  const signPole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 10.4, 8), MAT.metal)
  signPole.position.set(sx, yTop + 5.6, sz)
  root.add(signPole)
  colliders.push({ kind: 'cylinder', cx: sx, cz: sz, y0: yTop + 3.1, y1: yTop + 11, r: 0.16 })
  // табличка у кромки
  const sign2 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.0, 0.1), signMat)
  sign2.position.set(x + 2.6, yTop + 1.7, z + 2.6)
  root.add(sign2)
  const sign2Leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 6), MAT.metal)
  sign2Leg.position.set(x + 2.6, yTop + 0.9, z + 2.6)
  root.add(sign2Leg)
  // лампа под крышей + лампа в шахте (внизу)
  // v126: лампа павильона С ОСИ ствола (висела пятном в открытом
  // проёме после сноса сплошной крыши) → на угол к табличке
  lamp(root, x + 2.6, yTop + 2.8, z + 2.6)
  lamp(root, x, yBot + 2.2, z)
  // v126 «МАЯЧОК»: полупрозрачный тёплый столб над углом крыши —
  // вход подземки виден ИЗДАЛИ и СВЕРХУ (прецедент: fog:false
  // квады пасти fearisland.ts v125; здесь цилиндр на ножке)
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.55, 5.5, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffc24a, fog: false, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }),
  )
  beacon.position.set(x + 2.9, yTop + 5.9, z + 2.9)
  root.add(beacon)
}

/** построить подземный город. groundY(x,z) — высота земли
 *  (terrainHeight мира) для входов. Возвращает точки спавна ботов */
export function buildUndercity(
  scene: THREE.Scene,
  groundY: (x: number, z: number) => number,
): UndercityData {
  const root = new THREE.Group()
  root.name = 'undercity'
  const colliders: Collider[] = []
  const loot: LootSpot[] = []
  UNDERCITY_SPAWNS.length = 0
  UNDERCITY_ENTRANCES.length = 0
  UNDERCITY_HOLES.length = 0
  UNDERCITY_FLOORS.length = 0 // v158
  // v133: решётки вентшахт тоже пересоздаются
  for (const v of VENT_SHAFTS) {
    const i = dynamicColliders.indexOf(v.collider)
    if (i >= 0) dynamicColliders.splice(i, 1)
  }
  VENT_SHAFTS.length = 0
  // v121: при перестройке мира — снять старые коллайдеры лифтов
  for (const L of UNDERCITY_LIFTS) {
    const i = dynamicColliders.indexOf(L.collider)
    if (i >= 0) dynamicColliders.splice(i, 1)
  }
  UNDERCITY_LIFTS.length = 0

  // === СХЕМА: залы строго по осям, коридоры ТОЛЬКО осевые ===
  // Станция А (север) — Станция Б (юг), между ними тех-зал;
  // 4 входа-колодца с поверхности
  // v114 «СОЕДИНИТЬ»: репорт «не соединён с городом» — колодцы
  // v113 висели В ЗЕМЛЕ отдельно (вход −28,28 в 7 м ГРУНТА от
  // стены зала А; коридор А→Т упирался в СПЛОШНУЮ стену-торец:
  // проёмов в торцах не было). Новая схема: колодцы ВСТЫК к за-
  // лам, коридоры ПО ОСЯМ через проёмы стен, замкнутое кольцо.
  const A = { x: -40, z: 40 }
  const B = { x: -40, z: 160 }
  const T = { x: 60, z: 100 } // тех-зал

  station(root, colliders, loot, A.x, A.z)
  // v133: у зала Б — проём в северной стене под ствол лифта
  // (−36,154.6): без него стена проходила СКВОЗЬ ствол и за-
  // печатывала выход (репорт «на дне только текстура стены»)
  station(root, colliders, loot, B.x, B.z, -36)
  techHall(root, colliders, loot, T.x, T.z)

  // v114-2 Г-ОБРАЗНЫЙ тех-маршрут: коридоры входят в ПРОЁМЫ
  // тех-зала (проёмы на осях x=60/z=100): А→Т: (−28,40)→(54,40)
  // →вниз (54,40..94)→восток (54..60,94)→ЮЖНЫЙ проём залa (60,94)
  // →внутрь (60, 94..100)
  corridor(root, colliders, -28, 40, 54, 40)
  corridor(root, colliders, 54, 40, 54, 94)
  corridor(root, colliders, 54, 94, 60, 94)
  corridor(root, colliders, 60, 94, 60, 100)
  // Б→Т: (−28,160)→(54,160)→вверх (54,106..160)→восток (54..60,106)
  // →СЕВЕРНЫЙ проём (60,106)→внутрь (60,100..106)
  corridor(root, colliders, -28, 160, 54, 160)
  corridor(root, colliders, 54, 106, 54, 160)
  corridor(root, colliders, 54, 106, 60, 106)
  corridor(root, colliders, 60, 100, 60, 106)
  // западное крыло зала А до внешнего колодца
  // v125: openEnd 5.2 — потолок коридора НЕ заходит в ствол
  // западного входа (-80,40): раньше плита длилась segLen/2+0.21
  // за торцом и накрывала восточную половину дна шахты (y −6.15):
  // упавший в ствол сидел на крыше тоннеля, а платформа лифта
  // проезжала сквозь плиту и выбрасывала пассажира вбок
  corridor(root, colliders, -53, 40, -80, 40, 0, 5.2)
  // v123 «ВХОД ПОДАЛЬШЕ ОТ ДОРОГИ»: северное крыло от западного
  // колодца (-80,40) к НОВОМУ входу (-60,100) — ствол стоит на
  // конце коридора, как у западного (проверенный паттерн стыков:
  // коридор упирается точно в центр ствола, низ открывается в
  // проход, пол −9). Г-образный: вверх по z на x=-80, потом
  // восток по x до -60
    corridor(root, colliders, -80, 40, -80, 100, 5.2)
  // v125: openEnd 5.2 — потолок не накрывает дно ствола (-60,100)
  corridor(root, colliders, -80, 100, -60, 100, 0, 5.2)

  // v120-хвост (v124): СКЕЛЕТЫ В ТОННЕЛЯХ — останки строителей
  // подземки; у стены, центр прохода свободен, без коллайдеров.
  // Прогон А→Т z=40 (82 м, пустой): у южной стены
  skeleton(root, 20, 41.4, 0)
  // Прогон Б→Т x=54 (54 м): у западной стены
  skeleton(root, 52.5, 132, Math.PI / 2)
  // Северное крыло x=-80 (60 м): у восточной стены, в 28 м от
  // входа — первый, кого видит спускающийся
  skeleton(root, -78.5, 68, Math.PI / 2)

  // v114: КОЛОДЦЫ В ЗАЛАХ: спуск на пол зала (игрок из ствола
  // выходит СРАЗУ в зале — вход «соединён с городом»)
  // v117: координаты — из UNDERCITY_ENTRANCE_COORDS (единый
  // источник с вырезом terrain-меша, см. там же)
  const entrances = UNDERCITY_ENTRANCE_COORDS
  for (const [x, z] of entrances) {
    // v121-3 КОРЕНЬ «НЕ МОГУ ЗАЙТИ» (НАЙДЕН ЖИВЫМ ЗОНДОМ): входы
    // стоят на дне ШИРОКОЙ ЯМЫ рельефа (~18 м: terrainHeight в
    // точке 22 при окрестности ~40; яма шире кольца 10 м — проба
    // кольцом давала всё ещё 22). Ствол строился «в породе ямы»,
    // платформа парковалась на 21.8 под землёй. ФИКС: веер лучей
    // 4..28 м (24 направления × 7 дистанций) — yTop = уровень
    // ОКРЕСТНОЙ земли; дыра/кромка/павильон поднимаются к ней,
    // а пространство между кромкой и склоном ямы закрывает
    // ФУНДАМЕНТ-ПЛОЩАДКА (см. entrance, padY)
    let gy = 0
    for (let a = 0; a < 24; a++) {
      const aa = (a / 24) * Math.PI * 2
      for (const rr of [4, 8, 12, 16, 20, 24, 28]) {
        gy = Math.max(gy, groundY(x + Math.cos(aa) * rr, z + Math.sin(aa) * rr))
      }
    }
    gy = Math.max(gy, 0.2)
    // v131: углы проёмов внизу ствола — куда идут коридоры/зал
    // (atan2 от центра ствола; ствол 3 — развилка: юг и восток)
    const opens: number[] = []
    if (x === -60 && z === 100) opens.push(Math.PI) // коридор на запад
    else if (x === -36 && z === 154.6) opens.push(Math.PI / 2) // зал Б на юг... atan2(dz,dx): юг = +π/2
    else if (x === -80 && z === 40) { opens.push(0, Math.PI / 2) } // коридор на восток и север
    entrance(root, colliders, x, z, gy, opens)
    UNDERCITY_ENTRANCES.push({ x, z })
    UNDERCITY_HOLES.push({ x, z, r: R_SHAFT, topY: gy })
  }

  // v133 «ВЕНТШАХТЫ»: 4 узких сервисных хода с поверхности в
  // коридоры (тихий вход в обход кемпа лифта). yTop — тот же
  // веер лучей, что у входов (шахта должна выйти на уровень
  // окрестной земли, дыра в terrain вырезается по VENT_COORDS)
  for (const [vx, vz] of VENT_COORDS) {
    let vgy = 0
    for (let a = 0; a < 24; a++) {
      const aa = (a / 24) * Math.PI * 2
      for (const rr of [4, 8, 12, 16, 20, 24, 28]) {
        vgy = Math.max(vgy, groundY(vx + Math.cos(aa) * rr, vz + Math.sin(aa) * rr))
      }
    }
    vgy = Math.max(vgy, 0.2)
    ventShaft(root, colliders, loot, vx, vz, vgy)
  }

  // спавны ботов: по станциям и тех-залу
  for (const p of [
    { x: A.x + 4, z: A.z }, { x: A.x - 6, z: A.z + 2 },
    { x: B.x - 4, z: B.z }, { x: B.x + 8, z: B.z - 2 },
    { x: T.x, z: T.z + 3 }, { x: T.x - 2, z: T.z - 4 },
  ]) UNDERCITY_SPAWNS.push(p)

  // свет подземки: мягкий точечный (один на станцию)
  const amb = new THREE.PointLight(0xffd9a0, 1.05, 38, 1.4)
  amb.position.set(A.x, DEPTH + 2.5, A.z)
  root.add(amb)
  const amb2 = new THREE.PointLight(0xffd9a0, 1.05, 38, 1.4)
  amb2.position.set(B.x, DEPTH + 2.5, B.z)
  root.add(amb2)
  const amb3 = new THREE.PointLight(0xc0d8ff, 0.8, 26, 1.4)
  amb3.position.set(T.x, DEPTH + 2.8, T.z)
  root.add(amb3)

  // v131 «ВЫХОД»: зелёные светящиеся таблички у дна каждого ствола
  // (Basic — светятся в темноте как MAT.lamp, без новых источников
  // света). Одна общая канва-текстура на все; вешаем над проёмом
  // каждого ствола, повёрнуты к идущему из коридора/зала
  const exitCanvas = document.createElement('canvas')
  exitCanvas.width = 256; exitCanvas.height = 128
  const ec = exitCanvas.getContext('2d')!
  ec.fillStyle = '#0a4a2a'; ec.fillRect(0, 0, 256, 128)
  ec.strokeStyle = '#3dff7c'; ec.lineWidth = 8; ec.strokeRect(6, 6, 244, 116)
  ec.fillStyle = '#3dff7c'
  ec.font = 'bold 44px Arial'
  ec.textAlign = 'center'; ec.textBaseline = 'middle'
  ec.fillText('ВЫХОД', 128, 52)
  // стрелка вверх (лифт)
  ec.beginPath()
  ec.moveTo(128, 68); ec.lineTo(108, 94); ec.lineTo(148, 94)
  ec.closePath(); ec.fill()
  const exitTex = new THREE.CanvasTexture(exitCanvas)
  exitTex.colorSpace = THREE.SRGBColorSpace
  const exitMat = new THREE.MeshBasicMaterial({ map: exitTex, side: THREE.DoubleSide })
  // нормаль таблички — к центру ствола (видна игроку на дне);
  // v133: висит НАД ПРОЁМОМ за гранью фундамент-кольца (радиус
  // 3.35: было 2.55 — табличка была утоплена В стену площадки,
  // у A и C её вообще не было видно)
  const exitAngles: [number, number, number][] = [
    [-60, 100, Math.PI], [-36, 154.6, Math.PI / 2], [-80, 40, 0],
  ]
  for (const [sx, sz, ang] of exitAngles) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.95), exitMat)
    sign.position.set(sx + Math.cos(ang) * 3.35, DEPTH + 2.6, sz + Math.sin(ang) * 3.35)
    sign.rotation.y = Math.atan2(-Math.cos(ang), -Math.sin(ang))
    root.add(sign)
  }

  // v179 «ОПТИМИЗАЦИЯ»: подземка = 2084 отдельных меша → 2565 draw
  // calls всей карты! Статику (стены/полы/трубы/станции) СКЛЕИВАЕМ
  // по материалу в десятки мешей. НЕ склеиваем: платформы лифтов
  // (L.mesh ездит: position.y) и решётки вентшахт (visible вкл/выкл)
  // — их выносим в scene напрямую, до merge
  {
    const moving: THREE.Object3D[] = []
    for (const L of UNDERCITY_LIFTS) {
      if (L.mesh.parent === root) { root.remove(L.mesh); moving.push(L.mesh) }
    }
    for (const V of VENT_SHAFTS) {
      if (V.mesh.parent === root) { root.remove(V.mesh); moving.push(V.mesh) }
    }
    const merged = mergeStaticGroup(root)
    for (const m of merged) scene.add(m)
    for (const m of moving) scene.add(m)
  }
  return { colliders, spawns: UNDERCITY_SPAWNS.slice(), lootSpots: loot }
}
