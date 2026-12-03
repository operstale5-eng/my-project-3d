// ============================================================
// v114 «ПЕЩЕРА СТРАХА» — новая локация (по фото игрока: тёмное
// змеиное логово LEGO-стиля: вход-пасть с красными глазами,
// мост над лавой, тронный зал в красно-фиолетовом тумане).
//
// Место: северо-восток карты (центр 450, −150; площадь ~110×120:
// «немаленькая»). Поверхность 8..12 м — локация НА земле:
//  - ГУСТОЙ ЛЕС по периметру (конусы-ели плотно + втор ярус)
//  - ОГРОМНЫЕ СКАЛЫ: 7 монолитов 12..22 м с сегментами
//  - ВХОД-ПАСТЬ ЗМЕИ: арка из блоков + каменная голова, КРАС-
//    НЫЕ светящиеся глаза, белые КЛЫКИ, красные ЗНАМЁНА, ог-
//    ненные ЧАШИ
//  - КАНЬОН-ЛАВА: щель 14 м с ярко-красной лавой, ПЕРЕВЁРНЫЙ
//    верёвочно-дощатый МОСТ (тросы+доски, покачивание game.ts
//    НЕ нужно — статично, но узко: риск упасть)
//  - ТРОННЫЙ ЗАЛ: колонны, факелы, каменный ТРОН со змеиным
//    гербом, лут military
//  - СТАЛАКТИТЫ с потолка / сталагмиты
// Вход в НОРМАЛЬНЫЙ мир: игрок ходит по поверхности (это не
// подземка: пол = поверхность + настил зала). Внутри — стены-
// скалы высотой до 18, потолок на 14..16 м — снаружи видна
// «гора» из скал, изнутри — тёмный зал.
// ============================================================

import * as THREE from 'three'
import type { Collider } from './physics'
import type { LootSpot } from './world'

export interface FearCaveData {
  colliders: Collider[]
  lootSpots: LootSpot[]
  spawns: { x: number; z: number }[]
}

/** точки спавна ботов-сторожей логова */
export const FEAR_CAVE_SPAWNS: { x: number; z: number }[] = []
/** маркер миникарты: «ПЕЩЕРА СТРАХА» */
export const FEAR_CAVE_CENTER = { x: 450, z: -150 }

// палитра логова: тёмный камень, змеиный красный, лава
const MAT = {
  rock: new THREE.MeshLambertMaterial({ color: 0x35383e }), // тёмно-серый камень
  rockDark: new THREE.MeshLambertMaterial({ color: 0x23262b }), // почти чёрный
  block: new THREE.MeshLambertMaterial({ color: 0x4a4e55 }), // блоки арки
  floor: new THREE.MeshLambertMaterial({ color: 0x2c2f34 }), // пол зала
  lava: new THREE.MeshBasicMaterial({ color: 0xff3300, side: THREE.DoubleSide }), // ЯРРО-красная лава
  lavaGlow: new THREE.MeshBasicMaterial({ color: 0xff7722, side: THREE.DoubleSide }), // свечение лавы
  wood: new THREE.MeshLambertMaterial({ color: 0x6b4a2a }), // доски моста
  rope: new THREE.MeshLambertMaterial({ color: 0x8a7a52 }), // тросы
  eye: new THREE.MeshBasicMaterial({ color: 0xff2200 }), // красные глаза
  fang: new THREE.MeshLambertMaterial({ color: 0xd8d4c8 }), // белые клыки
  banner: new THREE.MeshLambertMaterial({ color: 0x8a1418, side: THREE.DoubleSide }), // знамёна
  fire: new THREE.MeshBasicMaterial({ color: 0xffaa00 }), // огонь чаш
  throne: new THREE.MeshLambertMaterial({ color: 0x3a3d44 }), // трон
  gem: new THREE.MeshBasicMaterial({ color: 0x33ff44 }), // зелёные кристаллы
}

/** box-слэб: меш+коллайдер (как undercity) */
function slab(
  root: THREE.Object3D,
  colliders: Collider[],
  mat: THREE.Material,
  cx: number, cy: number, cz: number,
  hx: number, hy: number, hz: number,
  stair = false,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2), mat)
  m.position.set(cx, cy, cz)
  root.add(m)
  colliders.push({ kind: 'box', cx, cz, y0: cy - hy, y1: cy + hy, hx, hz, ...(stair ? { stair: true } : {}) })
  return m
}

/** огромная скала-монолит: 3-4 сегмента-бокса (виз=физ) со сдвигом
 *  — «угловатая LEGO-скала»: основание шире, вершина уже */
function boulder(
  root: THREE.Object3D,
  colliders: Collider[],
  x: number, z: number, baseY: number, h: number, w: number,
): void {
  const segs = 3
  for (let i = 0; i < segs; i++) {
    const t = i / segs
    const sw = w * (1 - t * 0.28) // сужение к вершине
    const sh = h / segs
    const sx = (i - 1) * w * 0.07 // лёгкий сдвиг — угловатость
    const sz = (i % 2 === 0 ? 1 : -1) * w * 0.05
    slab(root, colliders, i === segs - 1 ? MAT.rockDark : MAT.rock,
      x + sx, baseY + sh * (i + 0.5), z + sz, sw / 2, sh / 2, sw / 2)
  }
}

/** ель: ствол-бокс + 3 конуса-яруса (виз-меш; физика — цилиндр-
 *  коллайдер ствола, чтобы лес был ПРОХОДИМ между стволами) */
function pine(
  root: THREE.Object3D,
  colliders: Collider[],
  x: number, z: number, y: number, s: number,
): void {
  const g = new THREE.Group()
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * s, 0.22 * s, 2.2 * s, 5), MAT.wood)
  trunk.position.set(x, y + 1.1 * s, z)
  g.add(trunk)
  const cmat = new THREE.MeshLambertMaterial({ color: 0x1e3d24 })
  for (let i = 0; i < 3; i++) {
    const r = (1.6 - i * 0.42) * s
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, 1.8 * s, 6), cmat)
    cone.position.set(x, y + (1.6 + i * 1.05) * s, z)
    g.add(cone)
  }
  root.add(g)
  colliders.push({ kind: 'cylinder', cx: x, cz: z, y0: y, y1: y + 2.4 * s, r: 0.25 * s })
}

/** v114: ПЕЩЕРА СТРАХА (по фото). groundY — высота поверхности */
export function buildFearCave(
  scene: THREE.Scene,
  groundY: (x: number, z: number) => number,
): FearCaveData {
  const root = new THREE.Group()
  root.name = 'fearcave'
  const colliders: Collider[] = []
  const loot: LootSpot[] = []
  FEAR_CAVE_SPAWNS.length = 0

  const CX = 450, CZ = -150
  const gy = groundY(CX, CZ) // ~12: пол зала

  // === 1) ВНУТРЕННЯЯ ЧАШКА: пол зала 34×34 (настил над землёй
  // +0.3): по нему ходим; стены = огромные скалы по периметру
  const FLOOR_Y = gy + 0.3
  slab(root, colliders, MAT.floor, CX, FLOOR_Y - 0.15, CZ, 17, 0.15, 17)

  // === 2) СКАЛЫ-СТЕНЫ по периметру зала: 10 монолитов h 14..22
  // с проходом-ВХОДОМ на западе (арка пасти) и КАНЬОНОМ-щелью
  // на востоке (мост над лавой ведёт к тронному залу)
  // ВХОД (запад): арка на (CX−17, CZ)
  // скалы: по кругу, пропуская запад (вход) и восток (каньон)
  const wallR = 17.5
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    // пропускаем запад (±35°: вход) и восток (±25°: каньон-мост)
    const deg = a * 180 / Math.PI
    if ((deg > 145 && deg < 215)) continue // запад: пасть
    if (deg < 33 || deg > 327) continue // восток: каньон
    const bx = CX + Math.cos(a) * wallR
    const bz = CZ + Math.sin(a) * wallR
    boulder(root, colliders, bx, bz, groundY(bx, bz) - 0.5, 13 + (i % 4) * 3, 7 + (i % 3) * 2)
  }

  // === 3) ВХОД-ПАСТЬ ЗМЕИ (запад): АРКА из блоков + ГОЛОВА
  const mx = CX - 17.5, mz = CZ
  // арка: 2 пилона + перемычка (проём 3.4×3.2)
  slab(root, colliders, MAT.block, mx - 1.9, gy + 2.2, mz - 1.9, 0.7, 2.2, 0.7)
  slab(root, colliders, MAT.block, mx - 1.9, gy + 2.2, mz + 1.9, 0.7, 2.2, 0.7)
  slab(root, colliders, MAT.block, mx - 1.9, gy + 4.8, mz, 0.7, 0.5, 2.6)
  // каменная ГОЛОВА змеи НАД аркой: клин-морда + глаза-сферы
  const headG = new THREE.Group()
  const headMat = MAT.rockDark
  // череп
  const skull = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 3.0), headMat)
  skull.position.set(mx - 2.6, gy + 6.6, mz)
  headG.add(skull)
  // морда-клин (сужение к арке)
  const snout = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.5, 1.8), headMat)
  snout.position.set(mx - 1.2, gy + 5.6, mz)
  headG.add(snout)
  // ГЛАЗА: 2 красные светящиеся сферы по бокам морды
  for (const dz of [-1.1, 1.1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), MAT.eye)
    eye.position.set(mx - 1.6, gy + 6.3, mz + dz)
    headG.add(eye)
  }
  // КЛЫКИ: 4 белых конуса сверху проёма (пасть)
  for (const dz of [-1.0, 0, 1.0]) {
    for (const dx of [0.35, 1.0]) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.9, 4), MAT.fang)
      fang.position.set(mx - 1.2 + dx, gy + 4.35 - (dz === 0 ? 0 : 0.2), mz + dz * 1.05)
      fang.rotation.z = Math.PI // остриём вниз
      headG.add(fang)
    }
  }
  root.add(headG)
  // коллайдер головы (чтоб не «войти» в неё)
  colliders.push({ kind: 'box', cx: mx - 2.2, cz: mz, y0: gy + 5.4, y1: gy + 7.8, hx: 1.9, hz: 1.6 })

  // v114-2 ПОДЪЕЗД-РАМПА: рельеф у восточного края падает к мо-
  // рю (terrain(432,−150)≈−1): подход к пасти — ЛЕСТНИЦА-НАСТИЛ
  // из ступеней от земли до порога арки (gy): 12 ступеней-секций
  // 2.3×0.9 (подъём ≤0.9), по оси z=центр, ширина 4
  {
    // от точки на земле (mx−32) ДО порога арки (mx−0.5):
    // ступени вплотную (последняя = уровень порога gy)
    const xStart = mx - 32
    const yStart = groundY(xStart, mz)
    const steps = Math.max(6, Math.ceil((gy - yStart) / 0.85))
    const stepLen = (mx - 0.5 - xStart) / steps
    for (let i = 0; i <= steps; i++) {
      const sx = xStart + i * stepLen
      const sy = yStart + (i / steps) * (gy - yStart) + 0.42
      slab(root, colliders, MAT.rock, sx, sy, mz, stepLen / 2 + 0.15, 0.08, 2.0, true)
    }
  }
  // ЗНАМЁНА: 2 красных полотна на пилонах арки
  for (const dz of [-2.8, 2.8]) {
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.8), MAT.banner)
    banner.position.set(mx - 0.6, gy + 2.6, mz + dz)
    banner.rotation.y = Math.PI / 2
    root.add(banner)
  }
  // ОГНЕННЫЕ ЧАШИ: тумба-бокс + огонь-сфера у входа
  for (const dz of [-4.2, 4.2]) {
    slab(root, colliders, MAT.rockDark, mx + 0.8, gy + 0.5, mz + dz, 0.45, 0.5, 0.45)
    const fire = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), MAT.fire)
    fire.position.set(mx + 0.8, gy + 1.35, mz + dz)
    root.add(fire)
  }

  // === 4) КАНЬОН-ЛАВА (восток): щель в полу 14 м шириной,
  // идёт наружу от зала; ЛАВА на дне (−7 от пола)
  // трещина: из зала на восток 26 м длиной: стены-скалы по бокам
  const LX0 = CX + 17 // начало щели (стена зала)
  const LZ = CZ
  for (let i = 0; i < 7; i++) {
    const lx = LX0 + 1.5 + i * 3.8
    // стены щели (север/юг)
    boulder(root, colliders, lx, LZ - 6.5, groundY(lx, LZ - 6.5) - 0.5, 8 + (i % 3) * 2, 4.5)
    boulder(root, colliders, lx, LZ + 6.5, groundY(lx, LZ + 6.5) - 0.5, 8 + ((i + 1) % 3) * 2, 4.5)
  }
  // ЛАВА: плоскость-меш на дне щели (ярко-красная) + свечение
  const lava = new THREE.Mesh(new THREE.PlaneGeometry(30, 13), MAT.lava)
  lava.rotation.x = -Math.PI / 2
  lava.position.set(CX + 31, FLOOR_Y - 7.5, LZ)
  root.add(lava)
  // свечение лавы (слабое, выше поверхности)
  const lavaGlow = new THREE.Mesh(new THREE.PlaneGeometry(28, 11), MAT.lavaGlow)
  lavaGlow.rotation.x = -Math.PI / 2
  lavaGlow.position.set(CX + 31, FLOOR_Y - 7.4, LZ)
  root.add(lavaGlow)
  // лава НЕ держит (коллайдеров нет) — упал = упал на дно
  // (пол дна щели — «земля»: террейн ниже)... дно заливаем лавой-
  // плоскостью: под ней terrain держит (не бездна): умереть от
  // лавы? упрощаем: дно на FLOOR_Y−7.5 = solid пол-плита:
  slab(root, colliders, MAT.rockDark, CX + 31, FLOOR_Y - 7.8, LZ, 15, 0.3, 6.5)
  // Урон? — просто «нельзя ходить»: поднимем-КАМНИ: сталагмиты
  for (let i = 0; i < 5; i++) {
    const st = new THREE.Mesh(new THREE.ConeGeometry(0.8, 2.2 + i * 0.3, 5), MAT.rockDark)
    st.position.set(CX + 24 + i * 3.5, FLOOR_Y - 6.4, LZ + Math.sin(i * 2.1) * 2.5)
    root.add(st)
  }

  // === 5) ПОДВЕСНОЙ МОСТ над лавой: тросы+доски, ВЕРХ и НИЗ
  // настил (проход по мосту на высоте FLOOR_Y+0.1)
  const bridgeX0 = CX + 17, bridgeX1 = CX + 45
  const bridgeY = FLOOR_Y + 0.1
  // настил: 10 досок 0.55×1.5 (виз=физ, stair-порог лёгкий)
  const NB = 10
  for (let i = 0; i < NB; i++) {
    const bx = bridgeX0 + 0.5 + (i + 0.5) * ((bridgeX1 - bridgeX0) / NB)
    slab(root, colliders, MAT.wood, bx, bridgeY, LZ, 1.15, 0.06, 0.75, true)
    // тросы: 2 боковые нити (виз) — цилиндр-тонкие боксы
    if (i < NB - 1) {
      for (const dz of [-0.85, 0.85]) {
        slab(root, colliders, MAT.rope, bx + 1.4, bridgeY + 0.75, LZ + dz, 1.4, 0.045, 0.045)
      }
    }
  }
  // опоры-мачты моста (каменные столбы на краях)
  slab(root, colliders, MAT.rockDark, bridgeX0 - 0.5, bridgeY + 1.5, LZ - 1.2, 0.5, 1.6, 0.5)
  slab(root, colliders, MAT.rockDark, bridgeX0 - 0.5, bridgeY + 1.5, LZ + 1.2, 0.5, 1.6, 0.5)
  slab(root, colliders, MAT.rockDark, bridgeX1 + 0.5, bridgeY + 1.5, LZ - 1.2, 0.5, 1.6, 0.5)
  slab(root, colliders, MAT.rockDark, bridgeX1 + 0.5, bridgeY + 1.5, LZ + 1.2, 0.5, 1.6, 0.5)

  // === 6) ТРОННЫЙ ЗАЛ (за мостом, восточнее): площадка 16×14
  // с колоннами, факелами, ТРОНОМ на возвышении
  const TX = CX + 52, TZ = LZ
  const tFloor = groundY(TX, TZ) + 0.3
  slab(root, colliders, MAT.floor, TX, tFloor - 0.15, TZ, 8, 0.15, 7)
  // 6 КОЛОНН по периметру (⌀0.9, h 7)
  for (const [dx, dz] of [[-5.5, -5.5], [-5.5, 0], [-5.5, 5.5], [5.5, -5.5], [5.5, 0], [5.5, 5.5]] as [number, number][]) {
    slab(root, colliders, MAT.rock, TX + dx, tFloor + 3.5, TZ + dz, 0.45, 3.5, 0.45)
  }
  // возвышение + ТРОН (3 ступени + спинка со ЗМЕИНЫМ гербом)
  slab(root, colliders, MAT.rockDark, TX + 4.5, tFloor + 0.25, TZ, 2.6, 0.25, 3.2)
  slab(root, colliders, MAT.rockDark, TX + 4.5, tFloor + 0.55, TZ, 1.9, 0.05, 2.4, true)
  // спинка-трон (высокая, с гербом-змеёй: зелёный кристалл)
  slab(root, colliders, MAT.throne, TX + 6.2, tFloor + 1.6, TZ, 0.35, 1.35, 1.4)
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.4, 5), MAT.gem)
  crest.position.set(TX + 5.7, tFloor + 2.6, TZ)
  root.add(crest)
  // ФАКЕЛЫ: 4 стойки с огнём по залу
  for (const [dx, dz] of [[-3, -4], [-3, 4], [2, -4.5], [2, 4.5]] as [number, number][]) {
    slab(root, colliders, MAT.rockDark, TX + dx, tFloor + 0.8, TZ + dz, 0.18, 0.8, 0.18)
    const fire = new THREE.Mesh(new THREE.SphereGeometry(0.5, 7, 5), MAT.fire)
    fire.position.set(TX + dx, tFloor + 1.95, TZ + dz)
    root.add(fire)
  }
  // стены тронного зала: 5 скал полукругом (восток закрыт)
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i - 2) * 0.42
    const wx = TX + 8.5 + Math.cos(a) * 1.2
    const wz = TZ + Math.sin(a) * 8.5
    boulder(root, colliders, wx, wz, groundY(wx, wz) - 0.5, 10 + (i % 3) * 3, 6.5)
  }

  // === 7) СТАЛАКТИТЫ: с «потолка» зала (подвесные конусы,
  // виз-мешы БЕЗ физики — над головой; и сталагмиты в зале)
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2
    const sx = CX + Math.cos(a) * 9 + Math.sin(i * 3.7) * 3
    const sz = CZ + Math.sin(a) * 9 + Math.cos(i * 2.3) * 3
    const len = 2.5 + (i % 5) * 0.8
    const st = new THREE.Mesh(new THREE.ConeGeometry(0.55, len, 5), MAT.rockDark)
    st.position.set(sx, gy + 11 - len / 2, sz)
    st.rotation.x = Math.PI // остриём вниз
    root.add(st)
  }
  // сталагмиты на полу зала (с физикой — препятствия)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.3
    const sx = CX + Math.cos(a) * (6 + (i % 3) * 3.5)
    const sz = CZ + Math.sin(a) * (6 + (i % 2) * 4)
    slab(root, colliders, MAT.rockDark, sx, FLOOR_Y + 0.9, sz, 0.5, 0.9, 0.5)
  }

  // === 8) ГУСТОЙ ЛЕС вокруг (периметр 110×120, минус чашка):
  // ели ПЛОТНО (шаг 5..7 м: 120+ деревьев) + огромные скалы
  // прямоугольная рама вокруг чашки: 4 полосы
  const bands: [number, number, number, number][] = [
    [CX - 60, CZ - 75, CX + 60, CZ - 45], // север (дальше зала)
    [CX - 60, CZ + 45, CX + 60, CZ + 75], // юг
    [CX - 75, CZ - 45, CX - 45, CZ + 45], // запад (перед пастью)
    [CX + 45, CZ - 45, CX + 75, CZ + 45], // восток (за троном)
  ]
  for (const [bx0, bz0, bx1, bz1] of bands) {
    for (let x = bx0 + 3; x < bx1; x += 6.5) {
      for (let z = bz0 + 3; z < bz1; z += 6.5) {
        // прореживание у арки входа (подход открыт)
        if (Math.abs(z - CZ) < 6 && x < CX - 17) continue
        const s = 0.9 + ((x * 7 + z * 13) % 10) / 18
        pine(root, colliders, x, z, groundY(x, z) - 0.2, s)
      }
    }
  }
  // ОГРОМНЫЕ СКАЛЫ в лесу (7 монолитов 12..22 м)
  for (const [bx, bz, bh, bw] of [
    [CX - 55, CZ - 55, 18, 9], [CX + 52, CZ - 58, 22, 10], [CX - 58, CZ + 50, 16, 8],
    [CX + 58, CZ + 52, 20, 9], [CX - 40, CZ - 68, 14, 7], [CX + 42, CZ + 66, 15, 8],
    [CX - 68, CZ - 10, 17, 8],
  ] as [number, number, number, number][]) {
    boulder(root, colliders, bx, bz, groundY(bx, bz) - 0.5, bh, bw)
  }

  // === 8-б) ЛЕСТНИЦЫ на 2 смотровые скалы (башни-монолиты):
  // винт-ступени вокруг скалы (шаг 0.35) — вершина-площадка
  for (const [tx, tz] of [[CX - 55, CZ - 55], [CX + 52, CZ - 58]] as [number, number][]) {
    const tbase = groundY(tx, tz)
    const ttop = tbase + 17 // высота башни
    const lv = Math.ceil((ttop - tbase) / 0.35)
    for (let li = 0; li < lv; li++) {
      const t = li / lv
      const y = tbase + t * (ttop - tbase)
      const a = t * Math.PI * 3.5
      for (const sr of [4.6, 5.5]) {
        const sx = tx + Math.cos(a) * sr
        const sz = tz + Math.sin(a) * sr
        colliders.push({ kind: 'box', cx: sx, cz: sz, y0: y - 0.14, y1: y + 0.14, hx: 0.31, hz: 0.31, stair: true })
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.62), MAT.rock)
        m.position.set(sx, y, sz)
        root.add(m)
      }
    }
  }

  // === 9) ЛУТ логова: у трона — военный, у моста — риск-лут
  loot.push(
    { x: TX + 4.5, y: tFloor + 0.6, z: TZ, tier: 'military', inside: true },
    { x: CX + 31, y: bridgeY + 0.4, z: LZ - 1.2, tier: 'military', inside: true },
    { x: CX - 8, y: FLOOR_Y + 0.5, z: CZ - 10, tier: 'mid', inside: true },
    { x: CX + 8, y: FLOOR_Y + 0.5, z: CZ + 10, tier: 'mid', inside: true },
  )

  // === 10) СПАВНЫ ботов-сторожей (game.ts добавит: как подземку)
  for (const p of [
    { x: CX - 10, z: CZ + 4 }, { x: CX + 6, z: CZ - 8 },
    { x: TX - 3, z: TZ + 2 }, { x: TX + 2, z: TZ - 4 },
  ]) FEAR_CAVE_SPAWNS.push(p)

  // === 11) СВЕТ: красный PointLight над троном + у лавы
  const throneLight = new THREE.PointLight(0xff2211, 2.6, 34, 1.6)
  throneLight.position.set(TX + 4, tFloor + 3.4, TZ)
  root.add(throneLight)
  const lavaLight = new THREE.PointLight(0xff5500, 1.8, 34, 1.6)
  lavaLight.position.set(CX + 31, FLOOR_Y - 5.4, LZ)
  root.add(lavaLight)
  const mawLight = new THREE.PointLight(0xff3322, 1.1, 18, 1.6)
  mawLight.position.set(mx - 1.5, gy + 6.3, mz)
  root.add(mawLight)

  scene.add(root)
  return { colliders, lootSpots: loot, spawns: FEAR_CAVE_SPAWNS.slice() }
}
