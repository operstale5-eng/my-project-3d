// ============================================================
// items3d.ts — v230 «28 ПРЕДМЕТОВ»: выбранные юзером модели
// из каталога v229 (репорт: «скачай все кроме Volcanic Axe
// и Jerry Cans Model Free»).
//
// ДВА ИСТОЧНИКА:
//  1) GLB-оригиналы (14) — HF-Objaverse зеркалит Sketchfab CC-BY,
//     скачано в public/models/items/ (токен SF был утрачен ещё
//     в v225 — сессии восстановления не дают: регистрация только
//     через соцкнопки, curl за AWS-WAF; потому доступные на HF
//     взяты оттуда, файл в файл как у автора)
//  2) Процедурные копии (14) — тех же габаритов/материалов, что
//     модели-оригиналы (метод «КОЛЬЦО» из v225: юзеру тогда
//     не был доступен GLB башни — построили процедурно, одобрено)
//
// Использование: buildItemMesh(id) → THREE.Group для лута;
// подмена бокса в LootManager.spawn() (ветка kind:'prop').
// ============================================================

import * as THREE from 'three'
import { getGLTFLoader } from './gltfLoaders'

// ----------------GLB-предметы (14, оригиналы с HF)----------------
// слаг = имя файла в public/models/items/
export const ITEM_GLBS: Record<string, string> = {
  rgd5: 'grenade_rgd_5.glb',
  backpack: 'backpack.glb',
  flashlight: 'flashlight.glb',
  baofeng: 'walkie_talkie_baofeng_maxradio.glb',
  radio2: 'handheld_portable_radio.glb',
  ammo_wood: 'ammo_box.glb',           // «AMMO BOX» деревянный армейский
  zippo2: 'zippo_vietnam.glb',         // зиппо-2
  compass1: 'antique_military_compass.glb',
  compass2: 'compass.glb',
  jerrycan1: 'jerry_can.glb',          // канистра-1 (Jerry Can)
  soda1: 'hexaberry_soda_cans.glb',
  soda2: 'soda_cans.glb',
  can1: 'canned_food.glb',             // консерва-1 (Canned+Food)
  pills1: 'pill_bottle.glb',           // банка таблеток
}

// ----------процедурные копии (14, по выбранным моделям)----------
// Каждая — размер 0.2-0.6 м, стоит в луте как предметы из каталога.

function m(color: number): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color, emissive: new THREE.Color(color).multiplyScalar(0.22) })
}
function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
  b.position.set(x, y, z)
  return b
}
function cyl(rT: number, rB: number, h: number, mat: THREE.Material, seg = 10): THREE.Mesh {
  return new THREE.Mesh(new THREE.CylinderGeometry(rT, rB, h, seg), mat)
}

/** Ф-1 «ЛИМОНКА»: ребристый корпус-«ананас», запал с чекой
 *  (оригинал: Russian F1 grenade, 6.8К вершин, CC-BY) */
function buildF1(): THREE.Group {
  const g = new THREE.Group()
  const green = m(0x4a5d3a)
  const steel = m(0x8a8f94)
  // корпус: сегментированная сфера — «лимонка»
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), green)
  body.scale.set(1, 1.15, 1)
  body.position.y = 0.13
  g.add(body)
  // рёбра: 8 вертикальных «долек» — тонкие бокс-пояса вокруг
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const rib = box(0.012, 0.2, 0.024, green, Math.cos(a) * 0.1, 0.13, Math.sin(a) * 0.1)
    rib.lookAt(new THREE.Vector3(0, 0.13, 0))
    g.add(rib)
  }
  // запал: трубка + collar
  const tube = cyl(0.028, 0.028, 0.07, steel, 8)
  tube.position.y = 0.27
  g.add(tube)
  const collar = cyl(0.034, 0.034, 0.018, steel, 8)
  collar.position.y = 0.235
  g.add(collar)
  // кольцо-чекка: тор
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.007, 8, 14), m(0xd8b23a))
  ring.position.set(0.045, 0.3, 0)
  ring.rotation.y = Math.PI / 2
  g.add(ring)
  return g
}

/** Светошумовая: цилиндр с рукояткой-ребристой скобой
 *  (оригинал: Stun Grenade, 6.4К вершин) */
function buildStun(): THREE.Group {
  const g = new THREE.Group()
  const alu = m(0x9aa0a6)
  const dark = m(0x2c3238)
  const body = cyl(0.055, 0.055, 0.24, alu, 12)
  body.position.y = 0.14
  g.add(body)
  // нижняя юбка
  const skirt = cyl(0.06, 0.045, 0.05, dark, 12)
  skirt.position.y = 0.025
  g.add(skirt)
  // верхняя заглушка с отверстиями (бокс-насечка)
  const top = cyl(0.05, 0.05, 0.03, dark, 12)
  top.position.y = 0.275
  g.add(top)
  // боковая скоба
  const lever = box(0.02, 0.2, 0.012, dark, 0.06, 0.14, 0)
  g.add(lever)
  // кольцо
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.006, 8, 12), m(0xd8b23a))
  ring.position.set(0, 0.31, 0)
  ring.rotation.x = Math.PI / 2
  g.add(ring)
  return g
}

/** Цинк патронов 9мм (оригинал: Ammo Box 9MM —
 *  металлический цинк с языком-открывашкой) */
function buildAmmoCrate9(): THREE.Group {
  const g = new THREE.Group()
  const olive = m(0x55663f)
  const steel = m(0x6d747a)
  // корпус-цинк
  const body = box(0.5, 0.16, 0.26, olive)
  body.position.y = 0.09
  g.add(body)
  // крышка-срез с языком
  const lid = box(0.5, 0.02, 0.26, steel)
  lid.position.y = 0.18
  g.add(lid)
  // язык-открывашка
  const tab = box(0.09, 0.012, 0.05, steel, 0.16, 0.19, 0)
  g.add(tab)
  // швы-углы
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const seam = box(0.02, 0.17, 0.02, steel, sx * 0.24, 0.09, sz * 0.12)
    g.add(seam)
  }
  return g
}

/** Деревянный армейский ящик .40 (оригинал: Ammo box .40) */
function buildAmmo40(): THREE.Group {
  const g = new THREE.Group()
  const wood = m(0x8a6a42)
  const dark = m(0x3a4048)
  const body = box(0.46, 0.2, 0.28, wood)
  body.position.y = 0.11
  g.add(body)
  // крышка-выступ
  const lid = box(0.48, 0.035, 0.3, wood)
  lid.position.y = 0.225
  g.add(lid)
  // металлические защёлки
  for (const sx of [-0.14, 0.14]) {
    const latch = box(0.05, 0.05, 0.03, dark, sx, 0.2, 0.15)
    g.add(latch)
  }
  // ручка
  const handle = box(0.16, 0.025, 0.035, dark, 0, 0.25, 0)
  g.add(handle)
  // диагональные планки
  for (const s of [-1, 1]) {
    const plank = box(0.62, 0.05, 0.015, wood, 0, 0.12, s * 0.145)
    plank.rotation.y = s * 0.5
    g.add(plank)
  }
  return g
}

/** Старый военный цинк (оригинал: Old Military Crate) */
function buildOldCrate(): THREE.Group {
  const g = new THREE.Group()
  const wood = m(0x6d5a3e)
  const steel = m(0x4d545a)
  const body = box(0.55, 0.24, 0.34, wood)
  body.position.y = 0.13
  g.add(body)
  // окантовка-углы металл
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const corner = box(0.05, 0.26, 0.05, steel, sx * 0.26, 0.13, sz * 0.16)
    g.add(corner)
  }
  // крышка
  const lid = box(0.57, 0.04, 0.36, wood)
  lid.position.y = 0.27
  g.add(lid)
  // табличка
  const plate = box(0.2, 0.08, 0.012, m(0x8a8f94), 0, 0.16, 0.175)
  g.add(plate)
  // ручки по бокам
  for (const sx of [-1, 1]) {
    const h = box(0.03, 0.02, 0.14, steel, sx * 0.29, 0.18, 0)
    g.add(h)
  }
  return g
}

/** Стопка цинков (оригинал: Stacked Vintage Military Ammunition
 *  Crates — 2 ящика друг на друге, декор для локаций/укрытий) */
function buildStack(): THREE.Group {
  const g = new THREE.Group()
  const wood = m(0x7a6444)
  const b1 = buildOldCrate()
  b1.scale.setScalar(1.05)
  g.add(b1)
  const b2 = buildOldCrate()
  b2.scale.setScalar(0.92)
  b2.position.y = 0.3
  b2.rotation.y = 0.18
  g.add(b2)
  // ремни-стяжки
  const strap = box(0.6, 0.03, 0.03, m(0x3a2e22), 0, 0.16, 0)
  g.add(strap)
  const strap2 = box(0.03, 0.03, 0.4, m(0x3a2e22), 0, 0.16, 0)
  g.add(strap2)
  void wood
  return g
}

/** Зажигалка Zippo (оригинал: Zippo lighter — латунный корпус) */
function buildZippo1(): THREE.Group {
  const g = new THREE.Group()
  const brass = m(0xb8935a)
  const dark = m(0x23282e)
  const body = box(0.09, 0.13, 0.062, brass)
  body.position.y = 0.07
  g.add(body)
  // крышка
  const lid = box(0.09, 0.045, 0.062, brass)
  lid.position.y = 0.155
  g.add(lid)
  // линия открывания
  const seam = box(0.092, 0.008, 0.064, dark)
  seam.position.y = 0.135
  g.add(seam)
  // камин-отверстие (чёрная точка сверху)
  const wick = box(0.02, 0.006, 0.02, dark, 0, 0.18, 0)
  g.add(wick)
  return g
}

/** Охотничий нож (оригинал: Hunting Knife — клинок + рукоять) */
function buildKnife1(): THREE.Group {
  const g = new THREE.Group()
  const steel = m(0xb8bec4)
  const bone = m(0xd8cbb0)
  // рукоять
  const grip = box(0.05, 0.16, 0.032, bone)
  grip.position.y = 0.085
  g.add(grip)
  // гарда
  const guard = box(0.11, 0.02, 0.045, steel)
  guard.position.y = 0.175
  g.add(guard)
  // клинок — сужающийся: бокс + скос к острию
  const blade = box(0.028, 0.2, 0.01, steel, 0, 0.28, 0)
  blade.rotation.z = 0.06
  g.add(blade)
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.06, 4), steel)
  tip.rotation.z = -Math.PI / 2 + 0.06
  tip.position.set(0.013, 0.4, 0)
  g.add(tip)
  return g
}

/** Охотничий нож-2 (оригинал: Hunting Knife v2 — рукоять
 *  тёмная с латунными заклёпками) */
function buildKnife2(): THREE.Group {
  const g = new THREE.Group()
  const steel = m(0xa8aeb4)
  const wood = m(0x5a3e28)
  const brass = m(0xb8935a)
  const grip = cyl(0.026, 0.03, 0.15, wood, 8)
  grip.position.y = 0.08
  g.add(grip)
  // заклёпки
  for (const sy of [0.05, 0.11]) {
    const rivet = box(0.055, 0.012, 0.055, brass, 0, sy, 0)
    g.add(rivet)
  }
  // гарда
  const guard = box(0.1, 0.018, 0.04, brass)
  guard.position.y = 0.165
  g.add(guard)
  // клинок с подъёмом (скиннер)
  const blade = box(0.026, 0.18, 0.009, steel, 0, 0.26, 0.02)
  blade.rotation.x = 0.08
  g.add(blade)
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.05, 4), steel)
  tip.rotation.z = -Math.PI / 2
  tip.position.set(0.006, 0.37, 0.035)
  g.add(tip)
  return g
}

/** Аптечка-коробка (оригинал: First Aid Kit Box) */
function buildFirstAidBox(): THREE.Group {
  const g = new THREE.Group()
  const white = m(0xe8e4dc)
  const red = m(0xc23a30)
  const body = box(0.42, 0.15, 0.3, white)
  body.position.y = 0.08
  g.add(body)
  // красный крест
  const c1 = box(0.1, 0.03, 0.02, red, 0, 0.14, 0.155)
  g.add(c1)
  const c2 = box(0.03, 0.1, 0.02, red, 0, 0.14, 0.155)
  g.add(c2)
  // защёлка
  const latch = box(0.06, 0.035, 0.02, m(0x9aa0a6), 0, 0.1, 0.16)
  g.add(latch)
  // ручка
  const h = box(0.12, 0.02, 0.03, m(0x9aa0a6), 0, 0.17, 0)
  g.add(h)
  return g
}

/** Советская аптечка АИ (оригинал: Russian first aid kit v3 —
 *  кожаный сундучок с выпуклой крышкой) */
function buildAidKitAI(): THREE.Group {
  const g = new THREE.Group()
  const leather = m(0x8a6a4a)
  const brass = m(0xb8935a)
  // корпус
  const body = box(0.36, 0.13, 0.24, leather)
  body.position.y = 0.07
  g.add(body)
  // выпуклая крышка: сплюснутый цилиндр-полу
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 8), leather)
  dome.scale.set(1, 0.32, 0.66)
  dome.position.y = 0.135
  g.add(dome)
  // латунные уголки
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const c = box(0.04, 0.05, 0.04, brass, sx * 0.17, 0.06, sz * 0.11)
    g.add(c)
  }
  // замочек спереди
  const lock = box(0.05, 0.04, 0.02, brass, 0, 0.09, 0.125)
  g.add(lock)
  // ручка сверху
  const h = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.009, 8, 12, Math.PI), brass)
  h.position.y = 0.17
  h.rotation.y = Math.PI / 2
  g.add(h)
  return g
}

/** Пузырёк лекарств (оригинал: Medicine bottle — белая
 *  аптечная банка с крышкой) */
function buildMedBottle(): THREE.Group {
  const g = new THREE.Group()
  const white = m(0xe8e4dc)
  const amber = m(0xc09040)
  // корпус-банка
  const body = cyl(0.075, 0.08, 0.17, white, 14)
  body.position.y = 0.09
  g.add(body)
  // плечики
  const sh = cyl(0.055, 0.075, 0.05, white, 14)
  sh.position.y = 0.2
  g.add(sh)
  // крышка
  const cap = cyl(0.052, 0.052, 0.035, amber, 14)
  cap.position.y = 0.24
  g.add(cap)
  // этикетка-полоса
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.081, 0.081, 0.08, 14, 1, true), m(0xd0ccc4))
  label.position.y = 0.09
  g.add(label)
  return g
}

/** Морфин (оригинал: Pill Bottle Morphine — синяя банка
 *  с белой этикеткой, ампула рядом) */
function buildMorphine(): THREE.Group {
  const g = new THREE.Group()
  const blue = m(0x2a4a8a)
  const white = m(0xe8e4dc)
  // банка
  const jar = cyl(0.07, 0.075, 0.15, blue, 12)
  jar.position.y = 0.08
  g.add(jar)
  // крышка
  const cap = cyl(0.05, 0.05, 0.03, white, 12)
  cap.position.y = 0.17
  g.add(cap)
  // этикетка
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.076, 0.09, 12, 1, true), white)
  label.position.y = 0.08
  g.add(label)
  // ампула рядом
  const amp = cyl(0.018, 0.018, 0.09, white, 8)
  amp.position.set(0.12, 0.045, 0.03)
  g.add(amp)
  const ampCap = cyl(0.008, 0.018, 0.02, blue, 8)
  ampCap.position.set(0.12, 0.1, 0.03)
  g.add(ampCap)
  return g
}

/** Пост-апокалиптические консервы (оригинал: Post-Apocalyptic
 *  Canned Foods — 6 банок с рваными крышками-ключами) */
function buildPacans(): THREE.Group {
  const g = new THREE.Group()
  const tin = m(0xb8bec4)
  const rust = m(0x8a5a3a)
  const cols: [number, number][] = [[0, 0], [0.16, -0.06], [-0.15, -0.08], [0.1, 0.12], [-0.12, 0.1], [0.02, -0.16]]
  for (let i = 0; i < cols.length; i++) {
    const [x, z] = cols[i]
    const c = cyl(0.06 - i * 0.004, 0.06 - i * 0.004, 0.13, i % 2 ? rust : tin, 12)
    c.position.set(x, 0.07, z)
    c.rotation.y = i * 0.7
    g.add(c)
    // ключ-язычок
    const key = box(0.05, 0.015, 0.02, tin, x + 0.05, 0.145, z)
    g.add(key)
  }
  return g
}

// ----------------реестр: id → построитель/GLB----------------
type ItemBuilder = (() => THREE.Group) | null

export interface Item3dDef {
  id: string
  name: string           // имя для HUD/инвентаря
  cat: string            // категория каталога
  glb: string | null     // файл GLB (оригинал) или null (процедурная)
  build: ItemBuilder     // процедурная копия (если glb=null; для GLB — фолбэк на время загрузки)
  scale: number          // масштаб GLB к миру
  ground: number         // высота подвеса над землёй в луте
}

export const ITEMS3D: Record<string, Item3dDef> = {
  // ---- гранаты (юзер: «Гранаты: Ф-1, РГД-5, светошум») ----
  f1:        { id: 'f1', name: 'Граната Ф-1', cat: 'Гранаты', glb: null, build: buildF1, scale: 1, ground: 0.02 },
  rgd5:      { id: 'rgd5', name: 'Граната РГД-5', cat: 'Гранаты', glb: ITEM_GLBS.rgd5, build: buildStun, scale: 1.35, ground: 0.02 },
  stun:      { id: 'stun', name: 'Светошумовая', cat: 'Гранаты', glb: null, build: buildStun, scale: 1, ground: 0.02 },
  // ---- боеприпасы (5: цинк 9мм, деревянный .40, старый, стопка, AMMO BOX=HF) ----
  ammo9:     { id: 'ammo9', name: 'Цинк 9×19', cat: 'Боеприпасы', glb: null, build: buildAmmoCrate9, scale: 1, ground: 0 },
  ammo40:    { id: 'ammo40', name: 'Ящик .40 (дер.)', cat: 'Боеприпасы', glb: null, build: buildAmmo40, scale: 1, ground: 0 },
  ammoOld:   { id: 'ammoOld', name: 'Старый военный цинк', cat: 'Боеприпасы', glb: null, build: buildOldCrate, scale: 1, ground: 0 },
  ammoStack: { id: 'ammoStack', name: 'Стопка цинков (укрытие)', cat: 'Боеприпасы', glb: null, build: buildStack, scale: 1, ground: 0 },
  ammoWood:  { id: 'ammoWood', name: 'Армейский ящик', cat: 'Боеприпасы', glb: ITEM_GLBS.ammo_wood, build: buildAmmo40, scale: 0.9, ground: 0 },
  // ---- медикаменты (5: пузырёк, морфин, аптечка-коробка, АИ-кожаная, таблетки=HF) ----
  medBottle: { id: 'medBottle', name: 'Банка лекарств', cat: 'Медикаменты', glb: null, build: buildMedBottle, scale: 1, ground: 0 },
  morphine:  { id: 'morphine', name: 'Морфин', cat: 'Медикаменты', glb: null, build: buildMorphine, scale: 1, ground: 0 },
  firstAidBox: { id: 'firstAidBox', name: 'Аптечка (коробка)', cat: 'Медикаменты', glb: null, build: buildFirstAidBox, scale: 1, ground: 0 },
  aidKitAI:  { id: 'aidKitAI', name: 'Аптечка АИ (кожаная)', cat: 'Медикаменты', glb: null, build: buildAidKitAI, scale: 1, ground: 0 },
  pills1:    { id: 'pills1', name: 'Банка таблеток', cat: 'Медикаменты', glb: ITEM_GLBS.pills1, build: buildMedBottle, scale: 2.6, ground: 0 },
  // ---- еда (4: консервы-2 GLB, банки-2 GLB) ----
  pacans:    { id: 'pacans', name: 'Консервы (набор)', cat: 'Еда и напитки', glb: null, build: buildPacans, scale: 1, ground: 0 },
  can1:      { id: 'can1', name: 'Консерва', cat: 'Еда и напитки', glb: ITEM_GLBS.can1, build: buildPacans, scale: 1.5, ground: 0 },
  soda1:     { id: 'soda1', name: 'Газировка (6 банок)', cat: 'Еда и напитки', glb: ITEM_GLBS.soda1, build: buildPacans, scale: 1.4, ground: 0 },
  soda2:     { id: 'soda2', name: 'Банки газировки', cat: 'Еда и напитки', glb: ITEM_GLBS.soda2, build: buildPacans, scale: 1.3, ground: 0 },
  // ---- инструменты (4: нож-1, нож-2, канистра-1 GLB; Volcanic Axe и Jerry Cans Model Free исключены юзером) ----
  knife1:    { id: 'knife1', name: 'Охотничий нож', cat: 'Инструменты', glb: null, build: buildKnife1, scale: 1, ground: 0 },
  knife2:    { id: 'knife2', name: 'Нож-скиннер', cat: 'Инструменты', glb: null, build: buildKnife2, scale: 1, ground: 0 },
  jerrycan1: { id: 'jerrycan1', name: 'Канистра (20 л)', cat: 'Инструменты', glb: ITEM_GLBS.jerrycan1, build: buildAmmoCrate9, scale: 0.9, ground: 0 },
  // ---- снаряжение (5: рюкзак, фонарь, 2 рации, компас-1 GLB; компас-2 GLB) ----
  backpack:  { id: 'backpack', name: 'Походный рюкзак', cat: 'Снаряжение', glb: ITEM_GLBS.backpack, build: buildAmmo40, scale: 1.1, ground: 0 },
  flashlight: { id: 'flashlight', name: 'Фонарь', cat: 'Снаряжение', glb: ITEM_GLBS.flashlight, build: buildStun, scale: 1.2, ground: 0.02 },
  baofeng:   { id: 'baofeng', name: 'Рация «Баофэн»', cat: 'Снаряжение', glb: ITEM_GLBS.baofeng, build: buildStun, scale: 1.1, ground: 0.02 },
  radio2:    { id: 'radio2', name: 'Портативная рация', cat: 'Снаряжение', glb: ITEM_GLBS.radio2, build: buildStun, scale: 1.1, ground: 0.02 },
  compass1:  { id: 'compass1', name: 'Военный компас', cat: 'Снаряжение', glb: ITEM_GLBS.compass1, build: buildStun, scale: 1.6, ground: 0.02 },
  compass2:  { id: 'compass2', name: 'Компас', cat: 'Снаряжение', glb: ITEM_GLBS.compass2, build: buildStun, scale: 1.5, ground: 0.02 },
  // ---- разное (2: зиппо-1 процедурно, зиппо-2 GLB) ----
  zippo1:    { id: 'zippo1', name: 'Зажигалка «Зиппо»', cat: 'Разное', glb: null, build: buildZippo1, scale: 1, ground: 0.02 },
  zippo2:    { id: 'zippo2', name: 'Зажигалка «Зиппо» (Вьетнам)', cat: 'Разное', glb: ITEM_GLBS.zippo2, build: buildZippo1, scale: 2.2, ground: 0.02 },
}

// ----------------загрузка GLB и кэш----------------
const glbCache = new Map<string, THREE.Group>()
const glbPending = new Map<string, ((g: THREE.Group) => void)[]>()

export function buildItem3d(id: string): THREE.Group | null {
  const def = ITEMS3D[id]
  if (!def) return null
  // уже в кэше?
  const hit = glbCache.get(id)
  if (hit) {
    const g = hit.clone(true)
    return g
  }
  if (def.glb) {
    // стартуем загрузку (один раз), пока грузится — процедурная копия
    loadItemGlb(id)
  }
  // процедурная копия (для GLB — временная подмена)
  if (!def.build) return null
  const g = def.build()
  return g
}

function loadItemGlb(id: string) {
  const def = ITEMS3D[id]
  if (!def || !def.glb || glbCache.has(id) || glbPending.has(id)) return
  glbPending.set(id, [])
  getGLTFLoader().load(`/models/items/${def.glb}`, (gltf) => {
    const root = gltf.scene
    // нормализация: вписать в габарит ~0.5 м и поставить на землю
    const bbox = new THREE.Box3().setFromObject(root)
    const size = new THREE.Vector3()
    bbox.getSize(size)
    const maxDim = Math.max(size.x, size.y, size.z) || 1
    const k = (def.scale * 0.5) / maxDim
    root.scale.setScalar(k)
    // сдвиг: низ bbox → y=def.ground
    const b2 = new THREE.Box3().setFromObject(root)
    root.position.y -= b2.min.y - def.ground
    glbCache.set(id, root)
    // ждать слушателей нечего (лут пересобирается по onItemsLoaded)
    glbPending.delete(id)
    onItemsLoadedFire()
  }, undefined, () => { glbPending.delete(id) })
}

// ----------------коллбек «GLB готов» (для лута)----------------
type ItemsLoadedFn = () => void
const itemsLoadedFns: ItemsLoadedFn[] = []
let itemsLoadedFired = false
export function onItemsLoaded(fn: ItemsLoadedFn) {
  itemsLoadedFns.push(fn)
  if (itemsLoadedFired) fn()
}
function onItemsLoadedFire() {
  if (itemsLoadedFired) return
  // один общий вызов после ПЕРВОЙ загрузки — лут обновит меши
  itemsLoadedFired = true
  for (const fn of itemsLoadedFns) { try { fn() } catch { /* soft */ } }
}

/** пересобрать предмет в луте: процедурная копия → GLB-оригинал */
export function refreshItemLoot(entity: { item: { kind: string; id: string }; mesh: THREE.Object3D }): THREE.Object3D | null {
  if (entity.item.kind !== 'prop') return null
  const cached = glbCache.get(entity.item.id)
  if (!cached) return null
  // найти старую копию и заменить
  const old = entity.mesh.children.find(c => (c.name || '').startsWith('item3d_'))
  if (old) entity.mesh.remove(old)
  const nm = cached.clone(true)
  nm.name = `item3d_${entity.item.id}`
  return nm
}
