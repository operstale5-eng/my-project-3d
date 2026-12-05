// ============================================================
// v115 «ОСТРОВ СТРАХА» — НОВЫЙ ОСТРОВ с настоящей ЗАКРЫТОЙ ПЕЩЕРОЙ
// (по референсам LEGO-сета «Enter the Serpent» 70749 и промо-кад-
// рам, которые игрок приложил):
//   - вход: нависающая тёмно-серо-коричневая ГОЛОВА ЗМЕИ над
//     аркой, крупные глаза, БЕЛЫЕ КЛЫКИ по бокам входа;
//   - мост: светло-бежевые (tan) плиты с перилами на колоннах;
//   - лава: жёлто-оранжевое свечение ПОД мостом ВНУТРИ горы;
//   - тронный зал: каменный трон с ФИОЛЕТОВЫМИ деталями, фиоле-
//     товые змеиные элементы портала;
//   - зелёные пальмы/трава + ЛИАНЫ на колоннах;
//   - палитра: тёмно-серый / фиолетовый / tan / белый / зелёный.
//
// ПЕЩЕРА — ЗАКРЫТАЯ: каменная оболочка-купол (стены+ПОТОЛОК),
// внутри ТЕМНО (свет только от лавы/факелов/глаз).
//
// Геометрия острова (terrainHeight v115): центр (560,620), ради-
// ус 130, плато 12.5. Пещера «вырезана» в плато СВЕРХУ: пол =
// настил-плиты на 12.5, стены-скалы стоят по контуру, потолок —
// сегментированный купол на высоте 10..14 над полом.
// ============================================================

import * as THREE from 'three'
import { mergeStaticGroup } from './staticmerge'
import type { Collider } from './physics'
import type { LootSpot } from './world'

export interface FearIslandData {
  colliders: Collider[]
  lootSpots: LootSpot[]
}

/** маркер: «ОСТРОВ СТРАХА» (для миникарты/проверок) */
export const FEAR_ISLAND = { x: 560, z: 620, r: 130 }

// v126 «LEGO NINJAGO»: палитра Храма Огня (сет 2507, LDraw-цвета):
// камень Dark Bluish Gray, кирпич Bright Red, крыши Dark Red,
// лава Trans Orange, золото Pearl Gold + старая змеиная (Serpentine)
const MAT = {
  rock: new THREE.MeshLambertMaterial({ color: 0x6c6e68 }), // LEGO Dark Bluish Gray (было 0x3b3f46)
  rockDark: new THREE.MeshLambertMaterial({ color: 0x50545a }), // серый темнее (было 0x272b31)
  tan: new THREE.MeshLambertMaterial({ color: 0x958a73 }), // LEGO Dark Tan: мост/порог (было 0xb59a6a)
  purple: new THREE.MeshLambertMaterial({ color: 0x6a3d9e }), // фиолет змеиных деталей
  purpleDark: new THREE.MeshLambertMaterial({ color: 0x4a2d70 }),
  white: new THREE.MeshLambertMaterial({ color: 0xd9d6ce }), // клыки/кости
  // v127 «ЛАВА ВИДНА»: всем светящимся MeshBasic — fog:false + toneMapped:false.
  // fog:false — не тонут в серо-голубом тумане с 140+ м (жалоба «нигде не
  // видел»: из окна купола и с подхода лава растворялась на 25-100%; прецедент —
  // fog:false-квады глаз пасти v125, fearisland.ts:924). toneMapped:false —
  // ACESFilmicToneMapping (game.ts:903, exposure 1.22) десатурировал 0xff9500
  // в грязно-оранжевый вблизи; теперь цвет = ровно hex.
  eye: new THREE.MeshBasicMaterial({ color: 0xff2a00, fog: false, toneMapped: false }), // глаза-свет
  lava: new THREE.MeshBasicMaterial({ color: 0xff9500, side: THREE.DoubleSide, fog: false, toneMapped: false }), // лава-«корка» LEGO Trans Orange
  lavaCore: new THREE.MeshBasicMaterial({ color: 0xff8c1a, side: THREE.DoubleSide, fog: false, toneMapped: false }), // ядро — сочный КРАСНО-оранжевый (v127-3: 0xffa824 VLM звала «жёлтым ковром»; ядро на y 9.9 заслоняет корку с берега)
  wood: new THREE.MeshLambertMaterial({ color: 0x8a6b3d }), // настилы
  green: new THREE.MeshLambertMaterial({ color: 0x2e6b3a }), // листья пальм/лианы
  greenDark: new THREE.MeshLambertMaterial({ color: 0x1f4a2a }),
  trunk: new THREE.MeshLambertMaterial({ color: 0x7a5c38 }),
  // v118 «КАК НА ФОТО»: доп-палитра референса
  banner: new THREE.MeshLambertMaterial({ color: 0x8a1418, side: THREE.DoubleSide }), // змеиные знамёна
  chain: new THREE.MeshLambertMaterial({ color: 0x3a3f46 }), // ржавые цепи/клетка
  acid: new THREE.MeshBasicMaterial({ color: 0x39ff5e, side: THREE.DoubleSide, fog: false, toneMapped: false }), // кислотная лужа (v127: светится сквозь туман)
  bone: new THREE.MeshLambertMaterial({ color: 0xe8e2d0 }), // скелет
  gemPurple: new THREE.MeshBasicMaterial({ color: 0xa96bff, fog: false, toneMapped: false }), // фиолет кристаллы (свет)
  emblem: new THREE.MeshBasicMaterial({ color: 0xc22222, fog: false, toneMapped: false }), // красный диск-эмблема на полу
  moon: new THREE.MeshBasicMaterial({ color: 0xbfd4ff, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }), // лунный луч
  // v126 LEGO NINJAGO «ХРАМ ОГАЯ» (Fire Temple 2507)
  legoRed: new THREE.MeshLambertMaterial({ color: 0xc91a09 }), // Bright Red — стены пагоды
  legoDarkRed: new THREE.MeshLambertMaterial({ color: 0x720e0f }), // Dark Red — крыши 45°
  legoBlack: new THREE.MeshLambertMaterial({ color: 0x1b2a34 }), // Black — трим/окна/стойки
  legoGold: new THREE.MeshBasicMaterial({ color: 0xcc9c2b, fog: false, toneMapped: false }), // Pearl Gold — шпиль (v127: сквозь туман)
  legoGoldHi: new THREE.MeshBasicMaterial({ color: 0xdbac34, fog: false, toneMapped: false }), // золото-блик — Меч Огня (v127: без ACES-десатурации)
  legoWindow: new THREE.MeshBasicMaterial({ color: 0xffb84d, fog: false, toneMapped: false }), // тёплое свечение «расписных» окон (v127)
  legoPink: new THREE.MeshLambertMaterial({ color: 0xc4707f }), // сакура
  legoSteel: new THREE.MeshLambertMaterial({ color: 0x9ca3a8 }), // катана-сталь
}

/** box-слэб: меш+коллайдер */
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

/** конус без физики (виз-декор: сталактиты, клыки) */
function coneVis(
  root: THREE.Object3D,
  mat: THREE.Material,
  x: number, y: number, z: number, r: number, h: number, flip = false,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), mat)
  m.position.set(x, y, z)
  if (flip) m.rotation.x = Math.PI // остриём вниз
  root.add(m)
  return m
}

/** каменная скала-монолит (3 сегмента, сужение к вершине) */
function boulder(
  root: THREE.Object3D,
  colliders: Collider[],
  x: number, z: number, baseY: number, h: number, w: number,
): void {
  for (let i = 0; i < 3; i++) {
    const t = i / 3
    const sw = w * (1 - t * 0.26)
    const sh = h / 3
    slab(root, colliders, i === 2 ? MAT.rockDark : MAT.rock,
      x + (i - 1) * w * 0.06, baseY + sh * (i + 0.5), z + (i % 2 ? 1 : -1) * w * 0.05,
      sw / 2, sh / 2, sw / 2)
  }
}

/** пальма: изогнутый ствол + 5-6 листьев-плоскостей (виз) */
function palm(
  root: THREE.Object3D,
  colliders: Collider[],
  x: number, z: number, y: number, s: number,
): void {
  const g = new THREE.Group()
  const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * s, 0.2 * s, 4.5 * s, 6), MAT.trunk)
  tr.position.set(x, y + 2.2 * s, z)
  tr.rotation.z = 0.1
  g.add(tr)
  for (let i = 0; i < 6; i++) {
    const leaf = new THREE.Mesh(new THREE.PlaneGeometry(2.6 * s, 0.8 * s), MAT.green)
    const a = (i / 6) * Math.PI * 2
    leaf.position.set(x + Math.cos(a) * 1.1 * s, y + 4.4 * s, z + Math.sin(a) * 1.1 * s)
    leaf.rotation.y = -a + Math.PI / 2
    leaf.rotation.z = -0.45
    g.add(leaf)
  }
  root.add(g)
  colliders.push({ kind: 'cylinder', cx: x, cz: z, y0: y, y1: y + 4.5 * s, r: 0.25 * s })
}

/** лиана: вертикальная тонкая плоскость/бокс (виз) на стене/колонне */
function vine(
  root: THREE.Object3D,
  x: number, y: number, z: number, h: number,
): void {
  const v = new THREE.Mesh(new THREE.BoxGeometry(0.18, h, 0.18), MAT.greenDark)
  v.position.set(x, y + h / 2, z)
  root.add(v)
  // листики
  for (let i = 0; i < 3; i++) {
    const lf = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.3), MAT.green)
    lf.position.set(x + 0.3, y + h * (0.3 + i * 0.25), z)
    lf.rotation.y = Math.PI / 3
    root.add(lf)
  }
}

/** v118 ЦЕПЬ с потолка: вертикальная цепочка малых торов-звеньев
 *  (виз; референс: «ржавые цепи свисают с потолка грота») */
function chain(
  root: THREE.Object3D,
  x: number, yTop: number, z: number, links: number,
): void {
  for (let i = 0; i < links; i++) {
    const link = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.045, 5, 8), MAT.chain)
    link.position.set(x, yTop - 0.18 - i * 0.3, z)
    link.rotation.y = (i % 2) * Math.PI / 2 // чередование плоскостей звеньев
    root.add(link)
  }
}

/** v118 ЗНАМЯ-ПОСТАМЕНТ: каменный столб-пьедестал + древко + красное
 *  полотнище со змеиным «глазом» (референс: «красные serpent banners
 *  на высоких каменных постаментах flank the entrance») */
function bannerPost(
  root: THREE.Object3D,
  colliders: Collider[],
  x: number, z: number, y: number, rotY: number,
): void {
  // постамент-тумба + столб
  slab(root, colliders, MAT.rockDark, x, y + 0.5, z, 0.5, 0.5, 0.5)
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 5.6, 6), MAT.wood)
  pole.position.set(x, y + 3.3, z)
  root.add(pole)
  colliders.push({ kind: 'cylinder', cx: x, cz: z, y0: y + 1, y1: y + 6.1, r: 0.14 })
  // полотнище
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 3.4), MAT.banner)
  cloth.position.set(x, y + 4.1, z)
  cloth.rotation.y = rotY
  root.add(cloth)
  // змеиный «глаз»-эмблема на полотнище
  const eye = new THREE.Mesh(new THREE.CircleGeometry(0.42, 10), MAT.emblem)
  eye.position.set(x + Math.sin(rotY) * 0.02, y + 4.4, z + Math.cos(rotY) * 0.02)
  eye.rotation.y = rotY
  root.add(eye)
}

/** v118 ОГНЕННАЯ ЧАША: тумба + пламя (референс: «flame lamps on
 *  stone plinths у входа») */
function flamePlinth(
  root: THREE.Object3D,
  colliders: Collider[],
  x: number, z: number, y: number,
): void {
  slab(root, colliders, MAT.rockDark, x, y + 0.55, z, 0.42, 0.55, 0.42)
  const fire = new THREE.Mesh(new THREE.SphereGeometry(0.48, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffb200 }))
  fire.position.set(x, y + 1.35, z)
  fire.scale.y = 1.5 // вытянутое пламя
  root.add(fire)
  // v120 «ЗНАМЁНА ЧЁРНЫЕ НОЧЬЮ»: пламя-сфера светилась САМА
  // (MeshBasic), но СВЕТА не давала — Lambert-полотнища знамён и
  // постаменты в кадре v120_entrance были чёрными при ночном времени
  // суток. PointLight от каждой чаши: тёплый отсвет на подходе
  // v125: дистанция 11 → 26 (гасло в двух шагах от арки — подход
  // к пасти оставался тёмным) + интенсивность 2.0
  const light = new THREE.PointLight(0xffa030, 2.0, 26, 1.6)
  light.position.set(x, y + 1.6, z)
  root.add(light)
}

/** v126 LEGO-ШПИЛЬКА (stud): цилиндр r0.3 h0.16 в цвет
 *  поверхности — «кирпичность» (шаг сетки ~1.4-1.6, только по
 *  краям горизонтальных плоскостей: крыши-карнизы, постаменты) */
function stud(root: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number): void {
  const s = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.16, 10), mat)
  s.position.set(x, y, z)
  root.add(s)
}

// ===== геометрия пещеры =====
// Ось пещеры: ЗАПАД→ВОСТОК по оси z=620.
//   ВХОД (пасть) на ЗАПАДЕ (x 548): игрок заходит С МОРЯ (пляж)
//   затем ПРОХОД-тоннель 14 м → большой ГРОТ-ЗОНА (48×34):
//     - ЮГ-крыло: лава-озеро и МОСТ через него (tan-плиты)
//     - СЕВЕР-крыло: сталактиты/сталагмиты
//   СЕВЕРО-ВОСТОК: ТРОННЫЙ ЗАЛ (24×20) за вторым порталом.
const CX = 568, CZ = 620
const FLOOR = 12.5 // плато острова

/** построить остров+пещеру (вызывается из world.ts) */
export function buildFearIsland(
  scene: THREE.Scene,
  groundY: (x: number, z: number) => number,
): FearIslandData {
  const root = new THREE.Group()
  root.name = 'fearisland'
  const colliders: Collider[] = []
  const loot: LootSpot[] = []

  // ---------- 1) ВХОД-ПАСТЬ (запад, x 548) ----------
  // каменная голова-купол НАД аркой + глаза + клыки (реф):
  // арка-проём 5×4, по бокам массивные «скулы», сверху «череп»
  const mx = 548, mz = CZ
  // скулы (боковые блоки арки)
  slab(root, colliders, MAT.rock, mx, FLOOR + 2.6, mz - 3.2, 1.6, 2.6, 1.0)
  slab(root, colliders, MAT.rock, mx, FLOOR + 2.6, mz + 3.2, 1.6, 2.6, 1.0)
  // перемычка сверху проёма
  slab(root, colliders, MAT.rock, mx, FLOOR + 5.0, mz, 1.6, 1.0, 2.2)
  // ГОЛОВА-купол над входом (3 сегмента: широкая «морда»)
  slab(root, colliders, MAT.rockDark, mx - 1.0, FLOOR + 7.0, mz, 3.2, 1.6, 3.6)
  slab(root, colliders, MAT.rockDark, mx - 0.5, FLOOR + 9.2, mz, 2.4, 1.2, 2.8)
  slab(root, colliders, MAT.rock, mx + 0.5, FLOOR + 11.0, mz, 1.5, 0.9, 1.9)
  // ГЛАЗА: крупные светящиеся, выпуклены из «морды» НАРУЖУ (запад,
  // в сторону моря/подхода — видно с пляжа; v116: сдвинуты НАРУЖУ
  // от головы: раньше центр в mx−3.6 прятал сферу r1.05 внутри
  // головы-слэба (x 543.8..550.2) — торчало 0.45 м, VLM глаз не
  // видел; теперь почти вся сфера ПЕРЕД лицом)
  for (const dz of [-2.2, 2.2]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(1.05, 12, 10), MAT.eye)
    eye.position.set(mx - 4.6, FLOOR + 7.2, mz + dz)
    root.add(eye)
    // тёмное «веко»-козырёк над глазом (не закрывает)
    slab(root, colliders, MAT.rockDark, mx - 3.4, FLOOR + 8.5, mz + dz, 0.6, 0.28, 0.9)
  }
  // КЛЫКИ: БЕЛЫЕ конусы остриём вниз ПО БОКАМ входа (реф)
  for (const [dz, dy] of [[-2.0, 4.6], [2.0, 4.6], [-1.2, 4.9], [1.2, 4.9]] as [number, number][]) {
    coneVis(root, MAT.white, mx - 1.6, FLOOR + dy, mz + dz, 0.22, 1.3, true)
  }
  // фиолетовые «змеиные» накладки на скулах (реф: фиолет на входе)
  slab(root, colliders, MAT.purple, mx + 1.5, FLOOR + 2.2, mz - 3.2, 0.25, 1.8, 0.5)
  slab(root, colliders, MAT.purple, mx + 1.5, FLOOR + 2.2, mz + 3.2, 0.25, 1.8, 0.5)

  // v118 «КАК НА ФОТО»: ЗНАМЁНА на высоких каменных постаментах +
  // ОГНЕННЫЕ ЧАШИ на тумбах — симметричная пара по сторонам подхода
  // (референс: «flanked symmetrically by red serpent banners on tall
  // stone pedestals and flame lamps on stone plinths»)
  for (const dz of [-7.5, 7.5]) {
    bannerPost(root, colliders, mx - 4.5, mz + dz, FLOOR, 0) // полотнище на восток/запад
    flamePlinth(root, colliders, mx - 7.5, mz + dz * 0.6, FLOOR)
  }

  // ---------- 2) ПОДЪЕЗД: tan-плиты лестница от пляжа к пасти ----------
  // пляж ~r 100 от центра (560,620): у (548,620) плато уже 12.5 —
  // порог входа = пол пещеры; с запада ОСТРОВ спускается (x 548:
  // idist ~12 → 12.5): вход прямо на плато, лестница НЕ нужна.
  // tan-порог (мостовая перед пастью — по референсу «tan-плиты»)
  slab(root, colliders, MAT.tan, mx - 2.2, FLOOR - 0.1, mz, 1.4, 0.12, 2.6)

  // ---------- 3) ПРОХОД-тоннель (14 м): x 548..562 ----------
  // стены/потолок тоннеля (замкнуто!)
  for (let i = 0; i < 5; i++) {
    const tx = 548 + i * 3.5
    slab(root, colliders, MAT.rockDark, tx, FLOOR + 3.0, mz - 2.9, 1.75, 3.0, 0.35)
    slab(root, colliders, MAT.rockDark, tx, FLOOR + 3.0, mz + 2.9, 1.75, 3.0, 0.35)
    slab(root, colliders, MAT.rock, tx, FLOOR + 6.0, mz, 1.75, 0.3, 2.9) // потолок
  }

  // ---------- 4) БОЛЬШОЙ ГРОТ (48×34): x 562..610 ----------
  // ПОЛ: x 562..610, z 603..637, МИНУС лава-озеро (x 570..598,
  // z 627..637): 4 плиты вокруг выреза (упасть в лаву МОЖНО)
  // север (z 603..627, вся ширина)
  slab(root, colliders, MAT.rock, 586, FLOOR - 0.15, 615, 24, 0.15, 12)
  // юг-запад от озера (x 562..570, z 627..637)
  slab(root, colliders, MAT.rock, 566, FLOOR - 0.15, 632, 4, 0.15, 5)
  // юг-восток от озера (x 598..610)
  slab(root, colliders, MAT.rock, 604, FLOOR - 0.15, 632, 6, 0.15, 5)
  // и полоса у самой стены юга за озером (z 636.2..637)
  slab(root, colliders, MAT.rock, 584, FLOOR - 0.15, 636.7, 14, 0.15, 0.35)
  // ЛАВА-ОЗЕРО (юг гротa): вырез в полу: x 570..598, z 627..637
  // (в юго-западной части: мост пересекает его ПО ДИАГОНАЛИ зап→вост)
  // дно лавы: ниже пола на 4 м (заполняет вырез: x 570..598, z 627..637)
  slab(root, colliders, MAT.rockDark, 584, FLOOR - 4.3, 632, 14, 0.3, 5) // дно-плита
  const lava = new THREE.Mesh(new THREE.PlaneGeometry(28, 9.4), MAT.lava)
  lava.rotation.x = -Math.PI / 2
  lava.position.set(584, FLOOR - 4.0, 632)
  root.add(lava)
  // v115-2: ЯДРО лавы — ЗАПОЛНЯЕТ чашу почти до кромки выреза.
  // v127-5: ПОДНЯТО FLOOR-2.6 → FLOOR-1.4 (9.9 → 11.1): котлован
  // 4 м и собственный пол игрока перекрывали озеро со всех троп
  // (полоса видимости с С берега < 1°, пиксель-чек 1%) — теперь
  // светящаяся поверхность на 1.4 м ниже пола и читается с тропы
  // северного берега и с моста; меч растёт ИЗ светящейся плоскости
  const lavaCore = new THREE.Mesh(new THREE.PlaneGeometry(26, 8.4), MAT.lavaCore)
  lavaCore.rotation.x = -Math.PI / 2
  lavaCore.position.set(584, FLOOR - 1.4, 632)
  root.add(lavaCore)
  // v127 «ЛАВА ВИДНА С ЛЮБОГО РАКУРСА»: ЖАР-квады над озером — 5
  // вертикальных светящихся плоскостей 4.5×2.4 (fog:false, additive,
  // глубина не пишут) вдоль середины озера, ВЕРХ над уровнем пола
  // (y FLOOR-0.7 → 10.6..13.0): с крутых береговых ракурсов плоская
  // лава скрадывается до «полоски» за северной кромкой котлована
  // (пиксель-чек: 0.8-1.8% оранжа на SE/тоннельных кадрах) — вер-
  // тикальное свечение, торчащее НАД кромкой, решает это; прецедент
  // — fog:false-квады глаз пасти v125
  {
    const heatMat = new THREE.MeshBasicMaterial({ color: 0xff8c1a, fog: false, toneMapped: false, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
    for (let i = 0; i < 5; i++) {
      const hx = 572 + i * 6 // x 572..596, между кромками 570..598
      // v127-4: ПЕРЕКРЁСТНЫЕ пары (N/S + E/W) — одиночные с
      // rotation.y=π/2 были видны только с запада (пиксель-чек:
      // запад 15%, север/ЮВ 1.3% — ребром)
      for (const ry of [0, Math.PI / 2]) {
        const quad = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 2.4), heatMat)
        quad.position.set(hx, FLOOR - 0.7, 632)
        quad.rotation.y = ry
        root.add(quad)
      }
    }
  }
  // ПОДМОСТ-балки: tan-плиты МОСТА (реф: «tan-плиты с перилами»):
  // 9 плит по дуге через лаву: от (566, 624) к (600, 628)
  const br0 = { x: 566, z: 624 }, br1 = { x: 600, z: 628 }
  const NB = 9
  for (let i = 0; i < NB; i++) {
    const t = i / (NB - 1)
    const bx = br0.x + (br1.x - br0.x) * t
    const bz = br0.z + (br1.z - br0.z) * t
    // плиты чуть выше уровня пола: +0.15 (настил моста)
    slab(root, colliders, MAT.tan, bx, FLOOR + 0.12, bz, 1.9, 0.12, 1.4, true)
    // ПЕРИЛА (реф: «плиты с перилами»): фиолет-столбики+продольная
    if (i % 2 === 0) {
      slab(root, colliders, MAT.purple, bx, FLOOR + 0.62, bz - 1.5, 0.14, 0.5, 0.14)
      slab(root, colliders, MAT.purple, bx, FLOOR + 0.62, bz + 1.5, 0.14, 0.5, 0.14)
    }
  }
  // продольные перила-накладки (виз, тонкие)
  slab(root, colliders, MAT.purpleDark, 583, FLOOR + 1.05, 626.5, 17, 0.07, 0.07)
  slab(root, colliders, MAT.purpleDark, 583, FLOOR + 1.05, 629.5, 17, 0.07, 0.07)
  // ОПОРЫ моста: 2 каменные колонны в лаву
  slab(root, colliders, MAT.rock, 576, FLOOR - 1.5, 626, 0.6, 2.7, 0.6)
  slab(root, colliders, MAT.rock, 592, FLOOR - 1.5, 627.5, 0.6, 2.7, 0.6)

  // ---------- 5) СТЕНЫ ГРОТА + ПОТОЛОК (ЗАКРЫТАЯ ПЕЩЕРА) ----------
  // контур грота: x 562..610 (48), z 603..637 (34); вход-тоннель
  // с ЗАПАДА (x 562 у z 617..623), тронный портал на СЕВЕРО-ВОСТОКЕ
  // (x 610 у z 608..616)
  // стены: юг-периметр (за лавой), север, восток (с порталом)
  // СЕВЕРНАЯ стена (z 603): сегменты; v118: ПРОЁМ в зелёный тон-
  // нель-тюрьму (x 582.5..587.5): сегменты wx 581/584/587 НЕ строим
  // как глухие — вместо них ПЕРЕМЫЧКА НАД проёмом (y от 8.3)
  for (let i = 0; i < 16; i++) {
    const wx = 562 + i * 3
    if (wx > 580 && wx < 588) continue // проём в тоннель-тюрьму
    slab(root, colliders, MAT.rock, wx, FLOOR + 5.0, 603, 1.5, 5.0, 0.8)
  }
  // перемычка над проёмом тюрьмы (низ на 8.3 — проход 3 м высотой)
  slab(root, colliders, MAT.rock, 584.5, FLOOR + 9.2, 603, 2.5, 1.2, 0.8)
  // проём-арка тюрьмы: фиолет-наличники по бокам (виз)
  slab(root, colliders, MAT.purple, 582.2, FLOOR + 1.6, 603, 0.25, 1.6, 0.3)
  slab(root, colliders, MAT.purple, 587.8, FLOOR + 1.6, 603, 0.25, 1.6, 0.3)
  // ЮЖНАЯ стена (z 637)
  for (let i = 0; i < 16; i++) {
    const wx = 562 + i * 3
    slab(root, colliders, MAT.rock, wx, FLOOR + 5.0, 637, 1.5, 5.0, 0.8)
  }
  // ЗАПАДНАЯ стена (x 562) — с ДЫРОЙ под тоннель (z 617..623):
  for (const [wz, why] of [[603.4, 6.5], [610, 6.5], [630, 6.5], [637.4, 6.5]] as [number, number][]) {
    slab(root, colliders, MAT.rock, 562, FLOOR + why / 2 + 1.5, wz, 0.8, why / 2 + 1.5, 3.2)
  }
  // над тоннельным проёмом (z 617..623): перемычка
  slab(root, colliders, MAT.rock, 562, FLOOR + 6.2, 620, 0.8, 0.8, 3.2)
  // ЗАПАДНОЕ закрытие над тоннелем: верх тоннеля уже есть (потолок
  // тоннеля на 6 м) — стена грота над проёмом:
  slab(root, colliders, MAT.rock, 562, FLOOR + 8.0, 620, 0.8, 2.0, 3.2)
  // ВОСТОЧНАЯ стена (x 610) — с ПОРТАЛОМ к тронному залу (z 608..616):
  for (const wz of [603.4, 606.5, 620, 626, 630, 633.4, 637.4]) {
    slab(root, colliders, MAT.rock, 610, FLOOR + 4.5, wz, 0.8, 4.5, 1.9)
  }
  // перемычка над порталом
  slab(root, colliders, MAT.rock, 610, FLOOR + 6.5, 612, 0.8, 1.5, 4.5)
  // ПОТОЛОК ГРОТА: сегментированный купол (5 полос по x, тёмные):
  // v125 «ОКНО НАД ЛАВОЙ»: полосы i=1/i=2 (x 569.75..592.75)
  // перекрывали «просвет над мостом» ВСПЛОШНУЮ — окна не было
  // ВООБЩЕ, лунный луч и лава с крыши не виднелись (комментарий
  // v118 врал). Стыкуем края полос с рамкой v118 (575.5/586.5):
  // реальное окно x 575..587 (12 м) над лавой (южн. крыло,
  // z 603..637 в покрытии полос) — лава видна с плато и крыши
  for (let i = 0; i < 5; i++) {
    if (i === 1) {
      // западный край полосы: закрываем 569.75..575, дальше — небо
      slab(root, colliders, MAT.rockDark, 572.4, FLOOR + 9.5 + 0.6, 620, 2.62, 0.35, 17)
    } else if (i === 2) {
      // восточный край полосы: закрываем 587..592.75
      slab(root, colliders, MAT.rockDark, 589.9, FLOOR + 9.5, 620, 2.87, 0.35, 17)
    } else {
      const px = 564 + i * 11.5
      slab(root, colliders, MAT.rockDark, px, FLOOR + 9.5 + (i % 2) * 0.6, 620, 5.75, 0.35, 17)
    }
  }
  // v118 «КАК НА ФОТО»: ПРОСВЕТ В КУПОЛЕ над мостом — «ceiling
  // openings let in cool moonlight»: между 2-й и 3-й полосой потолка
  // (x 575..587) над лавой полоса НЕ закрыта; сверху — ВИЗИР-рамка
  // (не даёт «дыре» выглядеть разрывом меша) и ЛУННЫЙ ЛУЧ:
  // полупрозрачный наклонный конус света вниз к мосту
  {
    // рамка-кромка просвета по периметру (низкие бортики)
    slab(root, colliders, MAT.rockDark, 575.5, FLOOR + 9.2, 620, 0.4, 0.4, 13)
    slab(root, colliders, MAT.rockDark, 586.5, FLOOR + 9.2, 620, 0.4, 0.4, 13)
    // лунный луч: 2 наклонных полупрозрачных плоскости (крест-накрест
    // — читается как объёмный луч из любой точки), падает на мост
    const beam1 = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 13.5), MAT.moon)
    beam1.position.set(580.5, FLOOR + 4.6, 627.5)
    beam1.rotation.set(-Math.PI / 2.28, 0, 0.5)
    root.add(beam1)
    const beam2 = beam1.clone()
    beam2.rotation.set(-Math.PI / 2.28, 0, -0.5)
    root.add(beam2)
    // светлое пятно на мосту (виз, слабое)
    const spot = new THREE.Mesh(new THREE.CircleGeometry(2.6, 14), new THREE.MeshBasicMaterial({ color: 0xcfe0ff, transparent: true, opacity: 0.1, depthWrite: false }))
    spot.rotation.x = -Math.PI / 2
    spot.position.set(580.5, FLOOR + 0.28, 626)
    root.add(spot)
  }
  // v118 ЦЕПИ с потолка грота (референс: «hanging rusty chains from
  // the cavern ceiling») — 6 цепей разной длины над сушей (не над
  // лавой: не мешают мосту), длина 2..4.5 м
  // ЦЕПИ с потолка грота — v126: (590,608) был ВНУТРИ пагоды (x 580..590) → (596,606)
  const chainSpots: [number, number, number][] = [
    [568, 610, 4], [574, 606.5, 3], [596, 606, 5], [600, 611, 3],
    [566, 622, 4], [604, 620, 5], [588, 634, 3], [598, 633, 4],
  ]
  for (const [cx, cz, links] of chainSpots) {
    chain(root, cx, FLOOR + 9.3, cz, links)
  }
  // СТАЛАКТИТЫ с потолка (виз, остриём вниз) — 12 конусов
  // v126: кольцо СДВИНУТО на юг (центр 585,626; было 585,620):
  // северные конусы висели НАД пагодой Храма Огня (низ y FLOOR+5.3
  // резал шпиль/коньки крыши 2). Теперь z 618..634 — над лавой
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    const sx = 585 + Math.cos(a) * 14
    const sz = 626 + Math.sin(a) * 8
    const len = 1.8 + (i % 4) * 0.7
    coneVis(root, MAT.rockDark, sx, FLOOR + 9.2 - len / 2, sz, 0.5, len, true)
  }
  // СТАЛАГМИТЫ — УДАЛЕНЫ в v126: их место (север грота) занял
  // Храм Огня; 7 шипов с коллайдерами торчали СКВОЗЬ пагоду
  // (VLM: «серые шипы/статуи» в кадре храма)

  // ---------- 5-в) v126 «LEGO NINJAGO: ХРАМ ОГНЯ» (сет 2507) ----------
  // Пагода 2 яруса на СЕВЕРНОМ берегу грота (место старых сталаг-
  // митов), центр (585, 610.5), стены 10×10: Bright Red + чёрный
  // трим, крыши Dark Red 45° с загнутыми углами, золотой шпиль.
  // ВЫСОТЫ: потолок над севером грота — y+9.3 (сплошные полосы
  // i=0,3,4 + край i=1); шпиль до y+6.8 — НЕ протыкает. Зелёный
  // тоннель-тюрьма выходит в проём x 581..588 у z 603 — стены
  // пагоды в z 605.5..615.5 его НЕ касаются (зазор 2.5 м)
  {
    const px = 585, pz = 610.5 // центр пагоды
    const py = FLOOR
    const S = 5.0 // полуширина стен яруса 1
    // ЯРУС 1 (высота 3.2): чёрный цоколь + красные стены из боксов
    // (rotation.y для E/W — slab не вращает) + «расписные окна»
    // v126-2: wallBox с ГЛУБИНОЙ посадки y0 — ярусы на своих высотах
    const wallBox = (wx: number, wz: number, ry: number, yBase: number, h: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(3.0, h, 0.4), MAT.legoRed)
      m.position.set(wx, yBase + h / 2, wz)
      m.rotation.y = ry
      root.add(m)
      colliders.push({ kind: 'box', cx: wx, cz: wz, y0: yBase, y1: yBase + h, hx: ry ? 0.2 : 1.5, hz: ry ? 1.5 : 0.2 })
    }
    // 4 стены × 3 сегмента — юг с ПРОЁМОМ (вход): 2 боковых блока
    for (const [wz, ry] of [[pz - S, 0], [pz + S, 0]] as [number, number][]) {
      wallBox(px - 3.5, wz, ry, py + 0.7, 2.6)
      wallBox(px + 3.5, wz, ry, py + 0.7, 2.6)
      if (wz < pz) wallBox(px, wz, ry, py + 0.7, 2.6) // север — глухая, юг — вход
    }
    for (const wx of [px - S, px + S]) {
      wallBox(wx, pz - 3.5, Math.PI / 2, py + 0.7, 2.6)
      wallBox(wx, pz + 3.5, Math.PI / 2, py + 0.7, 2.6)
      wallBox(wx, pz, Math.PI / 2, py + 0.7, 2.6)
    }
    // чёрный цоколь-плита 10.6×10.6 (виз + физика пола-рамы)
    // v126-2: цоколь с ЮЖНОЙ ЛЕСТНИЦЕЙ (пандус 2 плиты со ступенями
    // 0.35 — проход: шаг-ап 0.55 не даёт зайти на платформу 0.7)
    slab(root, colliders, MAT.legoBlack, px, py + 0.35, pz, 5.3, 0.35, 5.3)
    slab(root, colliders, MAT.legoBlack, px, py + 0.24, pz + 5.85, 5.3, 0.24, 0.55) // ступень 1
    slab(root, colliders, MAT.legoBlack, px, py + 0.1, pz + 6.5, 5.3, 0.1, 0.6) // ступень 2 (земля)
    // тёплые «расписные окна» (4 стены, свечение + чёрная рама)
    for (const [wx, wz, ry] of [
      [px, pz - S, 0], [px, pz + S, 0], [px - S, pz, Math.PI / 2], [px + S, pz, Math.PI / 2],
    ] as [number, number, number][]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 0.34), MAT.legoWindow)
      win.position.set(wx, py + 2.0, wz)
      win.rotation.y = ry
      root.add(win)
      const frame = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.0, 0.3), MAT.legoBlack)
      frame.position.set(wx, py + 2.0, wz)
      frame.rotation.y = ry
      root.add(frame)
    }
    // КРЫША 1 (скат 45°): 4 наклонные плиты Dark Red, вынос 1.5,
    // чёрный нижний кант-полоса, УГЛЫ загнуты вверх (клинья +25°)
    const roofY = py + 3.4
    // v126-3: каждой стороне СВОЙ знак наклона (rotateX после ry):
    // север/запад −0.78 (внешний край вниз), юг/восток +0.78 —
    // раньше E/W-скаты росли КРЫЛОМ вверх-наружу (VLM: «детали
    // перекрещены, развалилась»)
    for (const [rx, rz, ry, tilt] of [
      [px, pz - 5.75, 0, -0.78], [px, pz + 5.75, 0, 0.78],
      [px - 5.75, pz, Math.PI / 2, -0.78], [px + 5.75, pz, Math.PI / 2, 0.78],
    ] as [number, number, number, number][]) {
      const slope = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.3, 3.2), MAT.legoDarkRed)
      slope.position.set(rx, roofY + 0.8, rz)
      slope.rotation.set(0, ry, 0); slope.rotateX(tilt)
      root.add(slope)
      for (const cx of [-5.0, 5.0]) {
        const corner = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.24, 2.4), MAT.legoDarkRed)
        corner.position.set(rx + (ry ? 0 : cx), roofY + 1.8, rz + (ry ? cx : 0))
        corner.rotation.set(0, ry, 0); corner.rotateX(tilt * 1.65)
        root.add(corner)
      }
    }
    // шпильки-стады по карнизу крыши 1 (LEGO-кирпичность)
    for (let i = 0; i < 8; i++) {
      stud(root, MAT.legoDarkRed, px - 4.55 + i * 1.3, roofY + 1.5, pz - 4.55)
      stud(root, MAT.legoDarkRed, px - 4.55 + i * 1.3, roofY + 1.5, pz + 4.55)
    }
    for (let i = 0; i < 6; i++) {
      stud(root, MAT.legoDarkRed, px - 4.55, roofY + 1.5, pz - 3.9 + i * 1.3)
      stud(root, MAT.legoDarkRed, px + 4.55, roofY + 1.5, pz - 3.9 + i * 1.3)
    }
    // ЯРУС 2 (8×8): пол-платформа на крыше 1 (v126-2: раньше висел
    // в воздухе) + стены от y+4.2 до y+6.0 + золотая линия
    slab(root, colliders, MAT.legoDarkRed, px, py + 4.1, pz, 3.6, 0.22, 3.6)
    for (const [wz] of [[pz - 2.8], [pz + 2.8]] as [number][]) {
      wallBox(px - 2.5, wz, 0, py + 4.2, 1.8)
      wallBox(px + 2.5, wz, 0, py + 4.2, 1.8)
    }
    for (const wx of [px - 2.8, px + 2.8]) {
      wallBox(wx, pz, Math.PI / 2, py + 4.2, 1.8)
      wallBox(wx, pz - 2.5, Math.PI / 2, py + 4.2, 1.8)
      wallBox(wx, pz + 2.5, Math.PI / 2, py + 4.2, 1.8)
    }
    // золото-кант под крышей 2 (виз-полоса на каждой стене)
    for (const [wx, wz, ry] of [
      [px, pz - 2.8, 0], [px, pz + 2.8, 0], [px - 2.8, pz, Math.PI / 2], [px + 2.8, pz, Math.PI / 2],
    ] as [number, number, number][]) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.16, 0.18), MAT.legoGold)
      trim.position.set(wx, py + 5.85, wz)
      trim.rotation.y = ry
      root.add(trim)
    }
    // КРЫША 2: скаты + ЗОЛОТОЙ ШПИЛЬ с шаром (верх y+6.8 < 9.3 ✓)
    const roof2Y = py + 6.0
    for (const [rx, rz, ry, tilt] of [
      [px, pz - 3.55, 0, -0.78], [px, pz + 3.55, 0, 0.78],
      [px - 3.55, pz, Math.PI / 2, -0.78], [px + 3.55, pz, Math.PI / 2, 0.78],
    ] as [number, number, number, number][]) {
      const slope = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.28, 2.6), MAT.legoDarkRed)
      slope.position.set(rx, roof2Y + 0.7, rz)
      slope.rotation.set(0, ry, 0); slope.rotateX(tilt)
      root.add(slope)
      for (const cx of [-3.2, 3.2]) {
        const corner = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.22, 2.0), MAT.legoDarkRed)
        corner.position.set(rx + (ry ? 0 : cx), roof2Y + 1.5, rz + (ry ? cx : 0))
        corner.rotation.set(0, ry, 0); corner.rotateX(tilt * 1.65)
        root.add(corner)
      }
    }
    // золотой шпиль: стержень + шар (светится)
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.26, 1.1, 8), MAT.legoGold)
    spire.position.set(px, roof2Y + 1.6, pz)
    root.add(spire)
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), MAT.legoGold)
    orb.position.set(px, roof2Y + 2.35, pz)
    root.add(orb)
    // свет из «окон» пагоды (тёплый)
    const pagodaLight = new THREE.PointLight(0xffb84d, 1.6, 16, 1.5)
    pagodaLight.position.set(px, py + 3, pz)
    root.add(pagodaLight)
    // стады на цоколе яруса 1
    for (let i = 0; i < 8; i++) {
      stud(root, MAT.legoRed, px - 4.55 + i * 1.3, py + 0.58, pz - 4.55)
      stud(root, MAT.legoRed, px - 4.55 + i * 1.3, py + 0.58, pz + 4.55)
    }
    // v126: лут внутри Храма Огня (military) — золотые катаны
    loot.push({ x: px, y: FLOOR + 0.5, z: pz, tier: 'military', inside: true })
  }

  // ---------- 5-г) v126 LEGO-ДЕКОР: МЕЧ ОГНЯ + фонарики + Skulkin ----------
  {
    // ЗОЛОТОЙ МЕЧ ОГНЯ (Dragon Sword of Fire): вертикально в лаве
    // у моста, клинок золото 0xDBAC34 (светится), чёрная рукоять —
    // как в сете: меч на постаменте в лаве. Позиция (594, 631) —
    // восточный край озера, виден с моста и с берега
    const swx = 594, swz = 631
    // чёрный купол-пьедестал d2 (из лавы, как в сете)
    const pedestal = new THREE.Mesh(new THREE.SphereGeometry(1.0, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), MAT.legoBlack)
    pedestal.position.set(swx, FLOOR - 2.4, swz)
    root.add(pedestal)
    // рукоять чёрная (0.4), гарда золотая, клинок 3.5 золото-блик
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.0, 8), MAT.legoBlack)
    hilt.position.set(swx, FLOOR - 1.4, swz)
    root.add(hilt)
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, 0.2), MAT.legoGold)
    guard.position.set(swx, FLOOR - 0.85, swz)
    root.add(guard)
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.7, 3.2, 0.24), MAT.legoGoldHi)
    blade.position.set(swx, FLOOR + 0.4, swz)
    root.add(blade)
    const bladeTip = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.9, 4), MAT.legoGoldHi)
    bladeTip.position.set(swx, FLOOR + 2.45, swz)
    root.add(bladeTip)
    // v127: СВЕТЯЩИЙСЯ ОРЕОЛ меча — ЦИЛИНДР света (r0.55, h4.6,
    // open-ended, fog:false, additive): плоские квады с ребра
    // читались «стрелкой» (VLM 2/10); цилиндр виден со всех сторон
    // как колонна света, из которой растёт золотой клинок
    const haloMat = new THREE.MeshBasicMaterial({ color: 0xffd25e, fog: false, toneMapped: false, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
    const halo = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 4.6, 12, 1, true), haloMat)
    halo.position.set(swx, FLOOR + 0.9, swz)
    root.add(halo)
    // свет от меча (золотое свечение над лавой)
    const swordLight = new THREE.PointLight(0xffd25e, 60, 14, 1.5)
    swordLight.position.set(swx, FLOOR + 1.5, swz)
    root.add(swordLight)
  }

  // ---------- 5-д) v126 LEGO-фонарики + кости Skulkin + сакура ----------
  {
    // ФОНАРИКИ вдоль моста (столб чёрный + куб Trans Orange + свет):
    // 4 штуки — по два у концов моста (шаг ~6 м от края настила)
    const lanternSpots: [number, number][] = [
      [566, 621.5], [599, 629.5], [578.5, 624.3], [589, 626.6],
    ]
    for (const [lx, lz] of lanternSpots) {
      // основание-стад и чёрный столб 2.5 м
      stud(root, MAT.legoBlack, lx, FLOOR + 0.24, lz)
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.5, 8), MAT.legoBlack)
      post.position.set(lx, FLOOR + 1.45, lz)
      root.add(post)
      colliders.push({ kind: 'cylinder', cx: lx, cz: lz, y0: FLOOR, y1: FLOOR + 2.7, r: 0.18 })
      // светильник-куб 0.6 Trans Orange (светится сам)
      const lampCube = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), MAT.legoWindow)
      lampCube.position.set(lx, FLOOR + 2.95, lz)
      root.add(lampCube)
      // чёрная «шапочка» сверху (LEGO-крышечка)
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.16, 0.7), MAT.legoBlack)
      cap.position.set(lx, FLOOR + 3.35, lz)
      root.add(cap)
      // тёплый свет
      const ll = new THREE.PointLight(0xffb84d, 1.1, 9, 1.6)
      ll.position.set(lx, FLOOR + 3.0, lz)
      root.add(ll)
    }

    // КОСТИ SKULKIN: 2 кучки черепов на берегу у входа в грот
    // (белые сферы 0.35 + рёбра-боксы, высота ~0.8)
    for (const [bx2, bz2] of [[566.5, 619.5], [600.5, 622.5]] as [number, number][]) {
      for (let i = 0; i < 5; i++) {
        const sk = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), MAT.white)
        sk.position.set(bx2 + (i % 3) * 0.55 - 0.5, FLOOR + 0.3 + Math.floor(i / 3) * 0.5, bz2 + Math.floor(i / 3) * 0.4)
        root.add(sk)
      }
      // пара рёбер-костей (косые белые боксы)
      for (const d of [-0.3, 0.3]) {
        const rb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.09, 0.09), MAT.white)
        rb.position.set(bx2 + d, FLOOR + 0.25, bz2 + 0.9)
        rb.rotation.y = 0.6
        root.add(rb)
      }
    }

    // САКУРА слева от входа в грот (изнутри, у западной стены):
    // ствол Reddish Brown 3 м + 3 сферы розовой кроны
    const treeX = 565.5, treeZ = 633.5
    const trunk2 = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 3.0, 8), MAT.trunk)
    trunk2.position.set(treeX, FLOOR + 1.5, treeZ)
    root.add(trunk2)
    colliders.push({ kind: 'cylinder', cx: treeX, cz: treeZ, y0: FLOOR, y1: FLOOR + 3.0, r: 0.3 })
    for (const [dx, dy, dz, r] of [[-0.9, 3.2, 0.4, 1.3], [0.8, 3.5, -0.5, 1.5], [0, 4.3, 0.3, 1.1]] as [number, number, number, number][]) {
      const blossom = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), MAT.legoPink)
      blossom.position.set(treeX + dx, FLOOR + dy, treeZ + dz)
      root.add(blossom)
    }

    // СТОЙКА КАТАН у входа (3 скрещённых меча: золото/чёрный/сталь)
    const rackX = 564.5, rackZ = 615.5
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.18, 0.5), MAT.legoBlack)
    rack.position.set(rackX, FLOOR + 0.4, rackZ)
    root.add(rack)
    for (const [dx, mat] of [[-0.5, MAT.legoGoldHi], [0, MAT.legoBlack], [0.5, MAT.legoSteel]] as [number, THREE.Material][]) {
      const k = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.2, 0.09), mat)
      k.position.set(rackX + dx, FLOOR + 1.5, rackZ)
      k.rotation.z = dx * 0.5
      root.add(k)
    }
  }

  // ---------- 5-б) v118 «КАК НА ФОТО»: ЗЕЛЁНЫЙ ТОННЕЛЬ-ТЮРЬМА ----------
  // Референс: «narrower corridor with a hanging cage, glowing green
  // toxic pool, skeleton decoration, arched tunnel exit» — боковое
  // ответвление на СЕВЕР от грота (стена z 603 там сегментирована:
  // между сегментами оставляем проём x 582..588 у z 603) — тон-
  // нель идёт на север 16 м (z 603..587), ширина 5, внутри:
  //   - КИСЛОТНАЯ ЛУЖА у стены (светится зелёным, свет!)
  //   - ВИСЯЧАЯ КЛЕТКА на цепи с потолка
  //   - СКЕЛЕТ у стены (белые кости)
  //   - лут mid в конце
  {
    const PX = 585 // ось тоннеля по x
    // проём в северной стене грота: поднимаем соседние сегменты не
    // трогая — стена z 603 строится сегментами wx 562+i*3: сегменты
    // на 581/584/587 попадают в проём → строим их ВЫШЕ (перемычка)
    // НО стена уже построена выше по коду; проём ПРОБИВАЕМ иначе:
    // ставим тоннель-портал ПОВЕРХ (декоративная арка) и НЕ мешаем
    // сегментам: вместо пробоя — проём сделан в стене изначально?
    // Проверка: сегменты wx 562..607 каждые 3: 581, 584, 587 — ГЛУХО.
    // Решение: эти 3 сегмента ПЕРЕКРЫВАЕМ аркой-обходом: НЕЛЬЗЯ уда-
    // лять мешы постфактум (статик запечён позже — можно!). Просто
    // НЕ СТРОИМ их: правим цикл стены ниже (см. «пропуск проёма»).
    const tz0 = 603, tz1 = 587 // от стены грота на север
    // стены тоннеля (зап/вост) + потолок
    for (let i = 0; i < 6; i++) {
      const cz = tz0 - 1.5 - i * 2.7
      slab(root, colliders, MAT.rock, PX - 2.5, FLOOR + 3.0, cz, 0.4, 3.0, 1.35)
      slab(root, colliders, MAT.rock, PX + 2.5, FLOOR + 3.0, cz, 0.4, 3.0, 1.35)
      slab(root, colliders, MAT.rockDark, PX, FLOOR + 6.0, cz, 2.5, 0.3, 1.35)
    }
    // пол тоннеля
    slab(root, colliders, MAT.rock, PX, FLOOR - 0.15, (tz0 + tz1) / 2, 2.5, 0.15, (tz0 - tz1) / 2 + 1)
    // тупиковая стена (север)
    slab(root, colliders, MAT.rock, PX, FLOOR + 3.0, tz1 - 0.5, 2.5, 3.0, 0.4)
    // КИСЛОТНАЯ ЛУЖА (светится): плоскость у стены тупика
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.2), MAT.acid)
    pool.rotation.x = -Math.PI / 2
    pool.position.set(PX, FLOOR + 0.06, tz1 + 1.8)
    root.add(pool)
    // чаша-бортик лужи
    slab(root, colliders, MAT.rockDark, PX, FLOOR + 0.12, tz1 + 0.9, 1.7, 0.12, 0.2)
    slab(root, colliders, MAT.rockDark, PX, FLOOR + 0.12, tz1 + 2.8, 1.7, 0.12, 0.2)
    // ВИСЯЧАЯ КЛЕТКА: каркас-боксы + решётки, на ЦЕПИ с потолка
    const cageY = FLOOR + 3.2 // низ клетки
    const cz2 = tz0 - 4.5 // центр клетки по z
    chain(root, PX, FLOOR + 5.8, cz2, 6) // цепь от потолка
    // каркас: 4 вертикальных угла + верх/низ
    for (const [dx, dz] of [[-0.7, -0.7], [-0.7, 0.7], [0.7, -0.7], [0.7, 0.7]] as [number, number][]) {
      slab(root, colliders, MAT.chain, PX + dx, cageY + 0.9, cz2 + dz, 0.06, 0.9, 0.06)
    }
    slab(root, colliders, MAT.chain, PX, cageY + 1.8, cz2, 0.76, 0.05, 0.76)
    slab(root, colliders, MAT.chain, PX, cageY, cz2, 0.76, 0.05, 0.76)
    // решётки (виз): вертикальные прутья по сторонам
    for (let i = 0; i < 4; i++) {
      const o = -0.55 + i * 0.37
      slab(root, colliders, MAT.chain, PX + o, cageY + 0.9, cz2 - 0.7, 0.035, 0.85, 0.035)
      slab(root, colliders, MAT.chain, PX + o, cageY + 0.9, cz2 + 0.7, 0.035, 0.85, 0.035)
      slab(root, colliders, MAT.chain, PX - 0.7, cageY + 0.9, cz2 + o, 0.035, 0.85, 0.035)
      slab(root, colliders, MAT.chain, PX + 0.7, cageY + 0.9, cz2 + o, 0.035, 0.85, 0.035)
    }
    // СКЕЛЕТ у стены (белые «кости»: череп-сфера + рёбра-боксы)
    const skz = tz0 - 2.2
    const skullM = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), MAT.bone)
    skullM.position.set(PX - 1.8, FLOOR + 0.55, skz)
    root.add(skullM)
    slab(root, colliders, MAT.bone, PX - 1.8, FLOOR + 0.28, skz, 0.14, 0.28, 0.1) // позвоночник
    for (let r = 0; r < 3; r++) {
      slab(root, colliders, MAT.bone, PX - 1.6, FLOOR + 0.35 + r * 0.12, skz, 0.05, 0.05, 0.3 + r * 0.06)
    }
    // зелёный СВЕТ лужи (PointLight)
    const acidLight = new THREE.PointLight(0x39ff5e, 1.9, 17, 1.6)
    acidLight.position.set(PX, FLOOR + 1.4, tz1 + 1.8)
    root.add(acidLight)
    // лут в тоннеле-тюрьме
    loot.push({ x: PX + 1.2, y: FLOOR + 0.35, z: tz1 + 1.2, tier: 'mid', inside: true })
  }

  // ---------- 6) ТРОННЫЙ ЗАЛ (x 610..634, z 606..622) ----------
  const TX = 622, TZ = 614
  // пол
  slab(root, colliders, MAT.rock, TX, FLOOR - 0.15, TZ, 12, 0.15, 8)
  // стены (восток — глухая, север/юг/запад-портал)
  // v120-2 БАГФИКС «ЗАЛ-РЕШЁТКА»: цикл из 4 слэбов hx=12 строил
  // ПОПЕРЕЧНЫЕ перегородки на cz 606/611.4/616.8/622.2 — зал
  // был разрезан на 3 глухих коридора (камера видела стену в
  // 1 м от лица, depth-тест показал near-plane; трон/голова/
  // факелы не могли попасть в один кадр). Задумывались ДВЕ
  // ПРОДОЛЬНЫЕ стены: север z TZ−8 и юг z TZ+8 длиной по x 24
  slab(root, colliders, MAT.rock, TX, FLOOR + 4.5, TZ - 8, 12, 4.5, 0.8) // север (z 606)
  slab(root, colliders, MAT.rock, TX, FLOOR + 4.5, TZ + 8, 12, 4.5, 0.8) // юг (z 622)
  slab(root, colliders, MAT.rock, TX - 12, FLOOR + 4.5, TZ, 0.8, 4.5, 8) // запад (портал-стена уже в гроте)
  slab(root, colliders, MAT.rock, TX + 12, FLOOR + 4.5, TZ, 0.8, 4.5, 8) // восток
  // портал-архивольт (фиолетовые змеиные элементы — реф)
  slab(root, colliders, MAT.purple, 610.5, FLOOR + 5.2, 612, 0.3, 0.5, 4.6)
  // ПОТОЛОК тронного зала
  slab(root, colliders, MAT.rockDark, TX, FLOOR + 8.2, TZ, 12, 0.35, 8)
  // 6 КОЛОНН (tan с фиолет-кубами капителями — реф палитра)
  for (const [dx, dz] of [[-8, -5.5], [-8, 0], [-8, 5.5], [8, -5.5], [8, 0], [8, 5.5]] as [number, number][]) {
    slab(root, colliders, MAT.tan, TX + dx, FLOOR + 2.8, TZ + dz, 0.45, 2.8, 0.45)
    slab(root, colliders, MAT.purple, TX + dx, FLOOR + 5.6, TZ + dz, 0.6, 0.25, 0.6)
  }
  // ЛИАНЫ на колоннах (реф: «лианы на колоннах»)
  for (const [dx, dz] of [[-8, -5.5], [8, 5.5]] as [number, number][]) {
    vine(root, TX + dx + 0.5, FLOOR, TZ + dz + 0.5, 5.2)
  }
  // ВОЗВЫШЕНИЕ + ТРОН: 2 tan-ступени + каменный трон с ФИОЛЕТ-
  // ВЫМИ деталями (спинка + кристалл-герб фиолет)
  slab(root, colliders, MAT.tan, TX + 7.5, FLOOR + 0.25, TZ, 3.4, 0.25, 3.6)
  slab(root, colliders, MAT.tan, TX + 8.4, FLOOR + 0.55, TZ, 2.2, 0.05, 2.6, true)
  slab(root, colliders, MAT.rock, TX + 10.4, FLOOR + 1.7, TZ, 0.5, 1.4, 1.5) // спинка
  slab(root, colliders, MAT.purple, TX + 10.1, FLOOR + 2.6, TZ, 0.3, 0.45, 0.9) // фиолет-герб
  const gem = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.2, 5), MAT.purple)
  gem.position.set(TX + 9.9, FLOOR + 3.6, TZ)
  root.add(gem)
  // ФИОЛЕТОВЫЕ ЗМЕИНЫЕ «рёбра» на спинке трона
  for (const dz of [-1.0, 1.0]) {
    slab(root, colliders, MAT.purple, TX + 10.4, FLOOR + 2.9, TZ + dz * 1.2, 0.2, 1.2, 0.2)
  }
  // v118 «КАК НА ФОТО»: РЕЛЬЕФ-ГОЛОВА ЗМЕИ над троном (референс:
  // «massive carved snake head relief with red glowing eyes and open
  // mouth set into stone above the dais») — каменный медальон-
  // козырёк на восточной стене за спинкой, из него выступает
  // угловатая голова: череп + морда + КРАСНЫЕ глаза + клыки
  {
    const hx = TX + 11.6, hz = TZ, hy = FLOOR + 5.6
    // v120-4 «СИЛУЭТ ГОЛОВЫ»: стены зала — rock, значит медальон
    // делаем rockDark (тёмный фон-пята), а ВЫСТУПЫ (череп+морда)
    // — светлым rock: голова читается контрастом, а не светом
    slab(root, colliders, MAT.rockDark, hx, hy, hz, 0.35, 2.6, 3.4)
    // череп-выступ
    slab(root, colliders, MAT.rock, hx - 0.85, hy + 0.5, hz, 0.7, 1.1, 1.5)
    // морда-клин вниз (открытая пасть над троном)
    slab(root, colliders, MAT.rock, hx - 1.35, hy - 0.6, hz, 0.55, 0.9, 1.1)
    // КРАСНЫЕ глаза рельефа (свет)
    // v120-3: глаза крупнее (0.3→0.5) и вынесены ПЕРЕД мордой
    // (hx−1.9 — западнее морды, к залу): раньше сидели ЗА мордой
    // (торчали 2 пикселя по краям) — с 17 м глаз не читался
    for (const dz of [-0.75, 0.75]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), MAT.eye)
      eye.position.set(hx - 1.9, hy + 0.7, hz + dz)
      root.add(eye)
    }
    // белые клыки пасти (остриём вниз)
    for (const dz of [-0.5, 0, 0.5]) {
      coneVis(root, MAT.white, hx - 1.75, hy - 0.5, hz + dz * 0.9, 0.14, 0.7, true)
    }
  }
  // v118 КРАСНЫЙ ДИСК-ЭМБЛЕМА в полу перед возвышением (референс:
  // «large circular red serpent emblem disc inlaid in the throne-room
  // floor»): плоское кольцо+диск на полу, чуть выше настила
  {
    const ex = TX + 2.2, ez = TZ
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.7, 18), MAT.emblem)
    disc.rotation.x = -Math.PI / 2
    disc.position.set(ex, FLOOR + 0.28, ez)
    root.add(disc)
    // тёмное кольцо-кант вокруг диска
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.7, 2.15, 18), new THREE.MeshBasicMaterial({ color: 0x27201e, side: THREE.DoubleSide }))
    ring.rotation.x = -Math.PI / 2
    ring.position.set(ex, FLOOR + 0.27, ez)
    root.add(ring)
  }
  // v118 ФИОЛЕТОВЫЕ КРИСТАЛЛЫ на постаментах (референс: «clusters
  // of tall translucent purple crystal shards on pedestals in the
  // throne hall, emissive») — 2 кластера по бокам возвышения
  for (const dz of [-5.5, 5.5]) {
    const px = TX + 7.5, pz = TZ + dz
    slab(root, colliders, MAT.rockDark, px, FLOOR + 0.5, pz, 0.6, 0.5, 0.6)
    // 3 кристалла-клина разной высоты/наклона
    for (const [dx, h, tilt] of [[-0.35, 1.6, 0.16], [0.05, 2.4, -0.06], [0.42, 1.2, 0.22]] as [number, number, number][]) {
      const shard = new THREE.Mesh(new THREE.ConeGeometry(0.26, h, 5), MAT.gemPurple)
      shard.position.set(px + dx, FLOOR + 1.0 + h / 2, pz + dx * 0.5)
      shard.rotation.z = tilt
      root.add(shard)
    }
  }
  // ФАКЕЛЫ: 4 штуки (огонь = свет)
  const fireMat = new THREE.MeshBasicMaterial({ color: 0xff9a20 }) // v124: огонь чаш/факелов в тон лаве (было 0xffb200)
  for (const [dx, dz] of [[-4, -6.5], [-4, 6.5], [3, -6.5], [3, 6.5]] as [number, number][]) {
    slab(root, colliders, MAT.rockDark, TX + dx, FLOOR + 0.9, TZ + dz, 0.16, 0.9, 0.16)
    const fire = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), fireMat)
    fire.position.set(TX + dx, FLOOR + 2.0, TZ + dz)
    root.add(fire)
    // v120: факелы тоже ДАЮТ свет (как чаши входа — см. flamePlinth)
    const torch = new THREE.PointLight(0xffa030, 1.3, 10, 1.6)
    torch.position.set(TX + dx, FLOOR + 2.2, TZ + dz)
    root.add(torch)
  }

  // ---------- 7) СВЕТ: лава + трон + глаза (тьма иначе!) ----------
  // v127: 2.8→120 кд (физ. свет; прецедент — факелы 90 кд, game.ts:2835):
  // раньше стены/свод у лавы получали ~0.05-0.13 — «отсвет лавы» не читался
  const lavaLight = new THREE.PointLight(0xff9500, 120, 45, 1.5) // в тон новой лаве
  lavaLight.position.set(584, FLOOR - 2.5, 632)
  root.add(lavaLight)
  const throneLight = new THREE.PointLight(0x9b59ff, 2.2, 26, 1.5)
  throneLight.position.set(TX + 8, FLOOR + 3.2, TZ)
  root.add(throneLight)
  // v120 «ГОЛОВА В ТЕМНОТЕ» (VLM v119: трон/голова не читались —
  // rockDark-рельеф на 5.6 м освещал только фиолет throneLight с
  // дистанции 4 м): ДВА дополнительных источника — тёплый у пасти
  // рельефа (прорисовывает клыки/морду) + красная подсветка эмблемы
  // (отражённый свет диска на ступенях возвышения).
  // v120-2: reliefLight переносим ПЕРЕД рельефом (x TX+8.6 — свет
  // между троном и головой, светит рельефу В ЛИЦО от камеры),
  // интенсивность 1.6→2.6, дистанция 12→15 — голова-медальон на
  // восточной стене теперь освещена со стороны зала
  const reliefLight = new THREE.PointLight(0xffc07a, 2.6, 15, 1.4)
  reliefLight.position.set(TX + 8.6, FLOOR + 5.2, TZ)
  root.add(reliefLight)
  const emblemLight = new THREE.PointLight(0xc22222, 1.3, 10, 1.5)
  emblemLight.position.set(TX + 2.2, FLOOR + 1.6, TZ)
  root.add(emblemLight)
  const mawLight = new THREE.PointLight(0xff3311, 2.6, 26, 1.4)
  mawLight.position.set(mx - 2, FLOOR + 7.2, mz)
  root.add(mawLight)
  // v125 «ВХОД НЕ ВИДЕН В ТУМАНЕ»: маяк-глаза не пробивают туман с
  // 140 м (Fog от 140 до 620/950/1150 — на дистанции 300+ м всё
  // тонет). Глаза-сферы — MeshBasic с fog:true, свет чаши радиусом
  // 11 м. Прецедент — маяк/солнце (sunGroup, world.ts): ВИДИМЫЕ
  // квады с fog:false пробивают туман. Ставим 2 огненных квада у
  // глаз + тёплый столб света над входом, видимые издалека
  {
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xff5a20, fog: false, transparent: true, opacity: 0.9, depthWrite: false })
    for (const dz of [-2.2, 2.2]) {
      const quad = new THREE.Mesh(new THREE.CircleGeometry(1.6, 12), glowMat)
      quad.position.set(mx - 5.0, FLOOR + 7.2, mz + dz)
      quad.lookAt(mx - 60, FLOOR + 7.2, mz + dz) // лицом на запад, к подходу
      root.add(quad)
    }
    // тёплый ореол-гало над пастью (виден с флангов/сверху)
    const halo = new THREE.Mesh(
      new THREE.CircleGeometry(6, 16),
      new THREE.MeshBasicMaterial({ color: 0xff6a30, fog: false, transparent: true, opacity: 0.35, depthWrite: false }),
    )
    halo.position.set(mx - 2, FLOOR + 16, mz)
    halo.lookAt(mx - 2, FLOOR + 60, mz - 40)
    root.add(halo)
  }

  // ---------- 8) СНАРУЖИ острова: пальмы + скалы-монолиты ----------
  // пальмы по кольцу пляжа (реф: «зелёные пальмовые листья по краям»)
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.3
    const px = 560 + Math.cos(a) * 105
    const pz = 620 + Math.sin(a) * 105
    palm(root, colliders, px, pz, groundY(px, pz) - 0.2, 1.1 + (i % 3) * 0.12)
  }
  // 5 огромных скал-монолитов по периметру плато
  for (const [bx, bz, bh, bw] of [
    [470, 620, 16, 8], [620, 545, 14, 7], [545, 715, 15, 8],
    [655, 680, 17, 9], [505, 545, 13, 6],
  ] as [number, number, number, number][]) {
    boulder(root, colliders, bx, bz, groundY(bx, bz) - 0.5, bh, bw)
  }

  // ---------- 9) ЛУТ (без ботов!) ----------
  loot.push(
    { x: TX + 8.4, y: FLOOR + 0.6, z: TZ, tier: 'military', inside: true }, // у трона
    { x: 583, y: FLOOR + 0.3, z: 628, tier: 'military', inside: true }, // центр моста
    { x: 570, y: FLOOR + 0.3, z: 610, tier: 'mid', inside: true }, // грот
    { x: mx - 1, y: FLOOR + 0.3, z: mz - 1.5, tier: 'mid', inside: true }, // у входа
  )

  // v179 «ОПТИМИЗАЦИЯ»: 481 меш острова → склейка по материалу
  // (статика: ни один меш не анимируется после сборки)
  {
    const merged = mergeStaticGroup(root)
    // v115-2 страховка: весь остров на СЛОЕ 0 (основной мировой
    // проход; слой 1 = вьюмодель, и никаких исключений)
    for (const m of merged) { m.layers.set(0); scene.add(m) }
  }
  return { colliders, lootSpots: loot }
}
