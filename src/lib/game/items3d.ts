// ============================================================
// items3d.ts — v231 «ИСХОДНОЕ КАЧЕСТВО»: все 28 предметов из
// каталога v229 теперь — GLB-оригиналы, скачанные с Sketchfab
// download-API (токен юзера) в ИСХОДНОМ качестве: gltf-архивы
// с текстурами 2048-4096 (v230 брал с HF-Objaverse пережатые
// 512-1024 — отсюда «пиксельность»).
//
// Механика (как у оружия v80 «СТВОЛЫ КАК В РЕАЛЕ»):
//  - buildItem3d(id): GLB из кэша; пока не загрузился — быстрый
//    процедурный фолбэк (лут виден сразу, потом «проявляется»)
//  - refreshItemLoot(): подмена фолбэка на GLB в УЖЕ ЛЕЖАЩЕМ луте
//    (v230 этого вызова НЕ БЫЛО — потому в мире оставались
//    «пиксельные» боксы, GLB виден был только новым спавнам)
// ============================================================

import * as THREE from 'three'
import { getGLTFLoader } from './gltfLoaders'

// id → GLB-файл в public/models/items/ (28 оригиналов, SF gltf,
// текстуры без перекодирования, только webp-контейнер)
export const ITEM_GLBS: Record<string, string> = {
  f1: 'f1.glb',
  rgd5: 'grenade_rgd_5.glb',
  stun: 'stun.glb',
  ammo9: 'ammo9.glb',
  ammo40: 'ammo40.glb',
  ammoOld: 'ammo_old.glb',
  ammoStack: 'ammo_stack.glb',
  ammoWood: 'ammo_box.glb',
  medBottle: 'med_bottle.glb',
  morphine: 'morphine.glb',
  firstAidBox: 'first_aid_box.glb',
  aidKitAI: 'aid_kit_ai.glb',
  pills1: 'pill_bottle.glb',
  pacans: 'pacans.glb',
  can1: 'canned_food.glb',
  soda1: 'hexaberry_soda.glb',
  soda2: 'soda_cans.glb',
  knife1: 'knife1.glb',
  knife2: 'knife2.glb',
  jerrycan1: 'jerry_can.glb',
  backpack: 'backpack.glb',
  flashlight: 'flashlight.glb',
  baofeng: 'walkie_talkie_baofeng.glb',
  radio2: 'handheld_portable_radio.glb',
  compass1: 'antique_military_compass.glb',
  compass2: 'compass.glb',
  zippo1: 'zippo1.glb',
  zippo2: 'zippo_vietnam.glb',
  // v248 «ЛУТ ПОЛЬЗОВАТЕЛЯ» (PolyHaven CC0, выбор 61.3 + 66.3)
  milcrate: 'old_military_crate_ph.glb',
  foodpack: 'long_life_food_ph.glb',
  // v249 «ЛУТ ПОЛЬЗОВАТЕЛЯ» (Sketchfab CC-BY, выбор из каталога)
  firstaidMolle: 'firstaid_molle.glb',   // 65.1 аптечка Molle
  binocB8: 'binoculars_b8.glb',          // 67.1 бинокль Б-8 СССР
  cartridgesSF: 'cartridges.glb',        // 72.1 патроны россыпью
  tentMil: 'tent_military.glb',          // 75.1 военная палатка
  oilBarrelSF: 'oil_barrel.glb',         // 60.2 взрывная бочка
  // v249.3 «ЛУТ ПОЛЬЗОВАТЕЛЯ» (докачанное, Sketchfab CC-BY)
  backpack2: 'backpack_soviet.glb',      // 51.1 отдельный советский рюкзак
  flashlight2: 'flashlight_soviet.glb',  // 50.1 фонарь советский
  knife3: 'knife_hunting.glb',           // 57.0 охотничий нож
}

// ----------процедурные фолбэки (v230; на время загрузки GLB)----------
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

function buildF1(): THREE.Group {
  const g = new THREE.Group()
  const green = m(0x4a5d3a)
  const steel = m(0x8a8f94)
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), green)
  body.scale.set(1, 1.15, 1); body.position.y = 0.13; g.add(body)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const rib = box(0.012, 0.2, 0.024, green, Math.cos(a) * 0.1, 0.13, Math.sin(a) * 0.1)
    rib.lookAt(new THREE.Vector3(0, 0.13, 0)); g.add(rib)
  }
  const tube = cyl(0.028, 0.028, 0.07, steel, 8); tube.position.y = 0.27; g.add(tube)
  const collar = cyl(0.034, 0.034, 0.018, steel, 8); collar.position.y = 0.235; g.add(collar)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.007, 8, 14), m(0xd8b23a))
  ring.position.set(0.045, 0.3, 0); ring.rotation.y = Math.PI / 2; g.add(ring)
  return g
}
function buildStun(): THREE.Group {
  const g = new THREE.Group()
  const alu = m(0x9aa0a6); const dark = m(0x2c3238)
  const body = cyl(0.055, 0.055, 0.24, alu, 12); body.position.y = 0.14; g.add(body)
  const skirt = cyl(0.06, 0.045, 0.05, dark, 12); skirt.position.y = 0.025; g.add(skirt)
  const top = cyl(0.05, 0.05, 0.03, dark, 12); top.position.y = 0.275; g.add(top)
  g.add(box(0.02, 0.2, 0.012, dark, 0.06, 0.14, 0))
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.006, 8, 12), m(0xd8b23a))
  ring.position.set(0, 0.31, 0); ring.rotation.x = Math.PI / 2; g.add(ring)
  return g
}
function buildAmmoCrate(): THREE.Group {
  const g = new THREE.Group()
  const olive = m(0x55663f); const steel = m(0x6d747a)
  g.add(box(0.5, 0.16, 0.26, olive, 0, 0.09, 0))
  g.add(box(0.5, 0.02, 0.26, steel, 0, 0.18, 0))
  g.add(box(0.09, 0.012, 0.05, steel, 0.16, 0.19, 0))
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.02, 0.17, 0.02, steel, sx * 0.24, 0.09, sz * 0.12))
  return g
}
function buildAmmo40(): THREE.Group {
  const g = new THREE.Group()
  const wood = m(0x8a6a42); const dark = m(0x3a4048)
  g.add(box(0.46, 0.2, 0.28, wood, 0, 0.11, 0))
  g.add(box(0.48, 0.035, 0.3, wood, 0, 0.225, 0))
  for (const sx of [-0.14, 0.14]) g.add(box(0.05, 0.05, 0.03, dark, sx, 0.2, 0.15))
  g.add(box(0.16, 0.025, 0.035, dark, 0, 0.25, 0))
  for (const s of [-1, 1]) { const p = box(0.62, 0.05, 0.015, wood, 0, 0.12, s * 0.145); p.rotation.y = s * 0.5; g.add(p) }
  return g
}
function buildOldCrate(): THREE.Group {
  const g = new THREE.Group()
  const wood = m(0x6d5a3e); const steel = m(0x4d545a)
  g.add(box(0.55, 0.24, 0.34, wood, 0, 0.13, 0))
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.05, 0.26, 0.05, steel, sx * 0.26, 0.13, sz * 0.16))
  g.add(box(0.57, 0.04, 0.36, wood, 0, 0.27, 0))
  g.add(box(0.2, 0.08, 0.012, m(0x8a8f94), 0, 0.16, 0.175))
  for (const sx of [-1, 1]) g.add(box(0.03, 0.02, 0.14, steel, sx * 0.29, 0.18, 0))
  return g
}
function buildStack(): THREE.Group {
  const g = new THREE.Group()
  const b1 = buildOldCrate(); b1.scale.setScalar(1.05); g.add(b1)
  const b2 = buildOldCrate(); b2.scale.setScalar(0.92); b2.position.y = 0.3; b2.rotation.y = 0.18; g.add(b2)
  g.add(box(0.6, 0.03, 0.03, m(0x3a2e22), 0, 0.16, 0))
  g.add(box(0.03, 0.03, 0.4, m(0x3a2e22), 0, 0.16, 0))
  return g
}
function buildZippo(): THREE.Group {
  const g = new THREE.Group()
  const brass = m(0xb8935a); const dark = m(0x23282e)
  g.add(box(0.09, 0.13, 0.062, brass, 0, 0.07, 0))
  g.add(box(0.09, 0.045, 0.062, brass, 0, 0.155, 0))
  g.add(box(0.092, 0.008, 0.064, dark, 0, 0.135, 0))
  g.add(box(0.02, 0.006, 0.02, dark, 0, 0.18, 0))
  return g
}
function buildKnife(): THREE.Group {
  const g = new THREE.Group()
  const steel = m(0xb8bec4); const bone = m(0xd8cbb0)
  g.add(box(0.05, 0.16, 0.032, bone, 0, 0.085, 0))
  g.add(box(0.11, 0.02, 0.045, steel, 0, 0.175, 0))
  const blade = box(0.028, 0.2, 0.01, steel, 0, 0.28, 0); blade.rotation.z = 0.06; g.add(blade)
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.06, 4), steel)
  tip.rotation.z = -Math.PI / 2 + 0.06; tip.position.set(0.013, 0.4, 0); g.add(tip)
  return g
}
function buildFirstAidBox(): THREE.Group {
  const g = new THREE.Group()
  const white = m(0xe8e4dc); const red = m(0xc23a30)
  g.add(box(0.42, 0.15, 0.3, white, 0, 0.08, 0))
  g.add(box(0.1, 0.03, 0.02, red, 0, 0.14, 0.155))
  g.add(box(0.03, 0.1, 0.02, red, 0, 0.14, 0.155))
  g.add(box(0.06, 0.035, 0.02, m(0x9aa0a6), 0, 0.1, 0.16))
  g.add(box(0.12, 0.02, 0.03, m(0x9aa0a6), 0, 0.17, 0))
  return g
}
function buildAidKitAI(): THREE.Group {
  const g = new THREE.Group()
  const leather = m(0x8a6a4a); const brass = m(0xb8935a)
  g.add(box(0.36, 0.13, 0.24, leather, 0, 0.07, 0))
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 8), leather)
  dome.scale.set(1, 0.32, 0.66); dome.position.y = 0.135; g.add(dome)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.04, 0.05, 0.04, brass, sx * 0.17, 0.06, sz * 0.11))
  g.add(box(0.05, 0.04, 0.02, brass, 0, 0.09, 0.125))
  const h = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.009, 8, 12, Math.PI), brass)
  h.position.y = 0.17; h.rotation.y = Math.PI / 2; g.add(h)
  return g
}
function buildMedBottle(): THREE.Group {
  const g = new THREE.Group()
  const white = m(0xe8e4dc); const amber = m(0xc09040)
  const body = cyl(0.075, 0.08, 0.17, white, 14); body.position.y = 0.09; g.add(body)
  const sh = cyl(0.055, 0.075, 0.05, white, 14); sh.position.y = 0.2; g.add(sh)
  const cap = cyl(0.052, 0.052, 0.035, amber, 14); cap.position.y = 0.24; g.add(cap)
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.081, 0.081, 0.08, 14, 1, true), m(0xd0ccc4))
  label.position.y = 0.09; g.add(label)
  return g
}
function buildMorphine(): THREE.Group {
  const g = new THREE.Group()
  const blue = m(0x2a4a8a); const white = m(0xe8e4dc)
  const jar = cyl(0.07, 0.075, 0.15, blue, 12); jar.position.y = 0.08; g.add(jar)
  const cap = cyl(0.05, 0.05, 0.03, white, 12); cap.position.y = 0.17; g.add(cap)
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.076, 0.09, 12, 1, true), white)
  label.position.y = 0.08; g.add(label)
  const amp = cyl(0.018, 0.018, 0.09, white, 8); amp.position.set(0.12, 0.045, 0.03); g.add(amp)
  const ampCap = cyl(0.008, 0.018, 0.02, blue, 8); ampCap.position.set(0.12, 0.1, 0.03); g.add(ampCap)
  return g
}
function buildPacans(): THREE.Group {
  const g = new THREE.Group()
  const tin = m(0xb8bec4); const rust = m(0x8a5a3a)
  const cols: [number, number][] = [[0, 0], [0.16, -0.06], [-0.15, -0.08], [0.1, 0.12], [-0.12, 0.1], [0.02, -0.16]]
  for (let i = 0; i < cols.length; i++) {
    const [x, z] = cols[i]
    const c = cyl(0.06 - i * 0.004, 0.06 - i * 0.004, 0.13, i % 2 ? rust : tin, 12)
    c.position.set(x, 0.07, z); c.rotation.y = i * 0.7; g.add(c)
    g.add(box(0.05, 0.015, 0.02, tin, x + 0.05, 0.145, z))
  }
  return g
}

// ----------------реестр: 28 предметов----------------
export interface Item3dDef {
  id: string
  name: string
  cat: string
  glb: string
  fallback: () => THREE.Group   // процедурная копия (на время загрузки GLB)
  scale: number                  // нормировка: max-габарит ≈ scale×0.5 м
  ground: number                 // зазор низа GLB над землёй
}
const D = (id: string, name: string, cat: string, scale: number, ground: number, fallback: () => THREE.Group): Item3dDef =>
  ({ id, name, cat, glb: ITEM_GLBS[id], fallback, scale, ground })

export const ITEMS3D: Record<string, Item3dDef> = {
  f1:          D('f1', 'Граната Ф-1', 'Гранаты', 0.6, 0.02, buildF1),
  rgd5:        D('rgd5', 'Граната РГД-5', 'Гранаты', 0.7, 0.02, buildStun),
  stun:        D('stun', 'Светошумовая', 'Гранаты', 0.8, 0.02, buildStun),
  ammo9:       D('ammo9', 'Цинк 9×19', 'Боеприпасы', 1.0, 0, buildAmmoCrate),
  ammo40:      D('ammo40', 'Ящик .40 (дер.)', 'Боеприпасы', 1.0, 0, buildAmmo40),
  ammoOld:     D('ammoOld', 'Старый военный цинк', 'Боеприпасы', 1.1, 0, buildOldCrate),
  ammoStack:   D('ammoStack', 'Стопка цинков (укрытие)', 'Боеприпасы', 1.1, 0, buildStack),
  ammoWood:    D('ammoWood', 'Армейский ящик', 'Боеприпасы', 1.0, 0, buildAmmo40),
  medBottle:   D('medBottle', 'Банка лекарств', 'Медикаменты', 0.9, 0, buildMedBottle),
  morphine:    D('morphine', 'Морфин', 'Медикаменты', 0.85, 0, buildMorphine),
  firstAidBox: D('firstAidBox', 'Аптечка (коробка)', 'Медикаменты', 1.0, 0, buildFirstAidBox),
  aidKitAI:    D('aidKitAI', 'Аптечка АИ (кожаная)', 'Медикаменты', 1.0, 0, buildAidKitAI),
  pills1:      D('pills1', 'Банка таблеток', 'Медикаменты', 0.8, 0, buildMedBottle),
  pacans:      D('pacans', 'Консервы (набор)', 'Еда и напитки', 1.0, 0, buildPacans),
  can1:        D('can1', 'Консерва', 'Еда и напитки', 0.8, 0, buildPacans),
  soda1:       D('soda1', 'Газировка (6 банок)', 'Еда и напитки', 0.8, 0, buildPacans),
  soda2:       D('soda2', 'Банки газировки', 'Еда и напитки', 0.75, 0, buildPacans),
  knife1:      D('knife1', 'Охотничий нож', 'Инструменты', 0.9, 0, buildKnife),
  knife2:      D('knife2', 'Нож-скиннер', 'Инструменты', 0.9, 0, buildKnife),
  jerrycan1:   D('jerrycan1', 'Канистра (20 л)', 'Инструменты', 0.95, 0, buildAmmoCrate),
  backpack:    D('backpack', 'Походный рюкзак', 'Снаряжение', 1.0, 0, buildAmmo40),
  flashlight:  D('flashlight', 'Фонарь', 'Снаряжение', 0.9, 0.02, buildStun),
  baofeng:     D('baofeng', 'Рация «Баофэн»', 'Снаряжение', 0.8, 0.02, buildStun),
  radio2:      D('radio2', 'Портативная рация', 'Снаряжение', 0.8, 0.02, buildStun),
  compass1:    D('compass1', 'Военный компас', 'Снаряжение', 0.6, 0.02, buildStun),
  compass2:    D('compass2', 'Компас', 'Снаряжение', 0.6, 0.02, buildStun),
  zippo1:      D('zippo1', 'Зажигалка «Зиппо»', 'Разное', 0.5, 0.02, buildZippo),
  zippo2:      D('zippo2', 'Зажигалка «Зиппо» (Вьетнам)', 'Разное', 0.5, 0.02, buildZippo),
  // v248 «ЛУТ ПОЛЬЗОВАТЕЛЯ» (PolyHaven CC0): ящик-припас 61.3 и
  // «долгие припасы» 66.3 — декор военных точек лута
  milcrate:    D('milcrate', 'Армейский ящик-припас', 'Боеприпасы', 1.15, 0, buildAmmo40),
  foodpack:    D('foodpack', 'Припасы (банки/галеты)', 'Еда и напитки', 0.45, 0, buildPacans),
  // v249 «ЛУТ ПОЛЬЗОВАТЕЛЯ» (SF CC-BY): 65.1/67.1/72.1/75.1/60.2
  firstaidMolle: D('firstaidMolle', 'Аптечка Molle', 'Медикаменты', 0.9, 0.02, buildFirstAidBox),
  binocB8:     D('binocB8', 'Бинокль «Б-8»', 'Снаряжение', 0.7, 0.02, buildStun),
  cartridgesSF: D('cartridgesSF', 'Патроны (россыпь)', 'Боеприпасы', 0.6, 0, buildAmmoCrate),
  tentMil:     D('tentMil', 'Военная палатка', 'Снаряжение', 1.6, 0, buildAmmo40),
  oilBarrelSF: D('oilBarrelSF', 'Бочка (взрывная)', 'Разное', 1.7, 0, buildAmmoCrate),
  // v249.3 «ЛУТ ПОЛЬЗОВАТЕЛЯ» (докачанное): 51.1 рюкзак — ОТДЕЛЬНЫЙ
  // предмет (не замена backpack), 50.1 фонарь, 57.0 охотничий нож
  backpack2:   D('backpack2', 'Советский рюкзак', 'Снаряжение', 1.0, 0, buildAmmo40),
  flashlight2: D('flashlight2', 'Фонарь советский', 'Снаряжение', 0.7, 0.02, buildStun),
  knife3:      D('knife3', 'Нож охотничий', 'Инструменты', 0.9, 0, buildKnife),
}

// ----------------GLB-кэш и ленивая загрузка----------------
const glbCache = new Map<string, THREE.Group>()
const requested = new Set<string>()

export function buildItem3d(id: string): THREE.Group | null {
  const def = ITEMS3D[id]
  if (!def) return null
  const hit = glbCache.get(id)
  if (hit) return hit.clone(true)
  if (def.glb && !requested.has(id)) {
    requested.add(id)
    getGLTFLoader().load(`/models/items/${def.glb}`, gltf => {
      // нормировка: вписать в габарит scale×0.5 м, низ на ground
      const root = gltf.scene
      const b1 = new THREE.Box3().setFromObject(root)
      const sz = new THREE.Vector3(); b1.getSize(sz)
      const k = (def.scale * 0.5) / (Math.max(sz.x, sz.y, sz.z) || 1)
      root.scale.setScalar(k)
      const b2 = new THREE.Box3().setFromObject(root)
      root.position.y -= b2.min.y - def.ground
      glbCache.set(id, root)
      onItemsLoadedFire()
    }, undefined, () => { requested.delete(id) })
  }
  // фолбэк: процедурная копия (видна сразу, заменится GLB)
  return def.fallback()
}

// ----------------«GLB готов» → лут пересобирает меши----------------
// v272 БАГФИКС (аудит «ПРОКАЧАЙ ИГРУ»): флаг fired срабатывал ОДИН
// раз за сессию — подписчики, повешенные раньше, звались при первой
// загрузке, но предметы, чей GLB прилетел ПОЗЖЕ, навсегда оставались
// с процедурным фолбэком (в лежащем луте так и не появлялся GLB).
// Идентичный баг в lootglb.ts чинился в v235.1 — фикс не перенесли
// сюда. Теперь: раз зарегистрированные — звать при КАЖДОЙ загрузке
// (подписчик сам проверяет свой кэш через refreshItemLoot — он
// вернёт null, если GLB ещё не готов).
const loadedFns: (() => void)[] = []
let fired = false
export function onItemsLoaded(fn: () => void) {
  loadedFns.push(fn)
  if (fired) fn()
}
function onItemsLoadedFire() {
  // v272: вызывать ВСЕГДА по факту загрузки (см. комментарий выше);
  // fired остаётся только для onItemsLoaded-«догоняющих» вызовов
  fired = true
  for (const fn of loadedFns) { try { fn() } catch { /* soft */ } }
}

/** v231: лежащий в мире предмет — заменить фолбэк загруженным GLB.
 *  В v230 этого вызова НЕ было: в луте навсегда оставались
 *  «пиксельные» процедурные боксы, GLB показывался только новым
 *  спавнам. Возвращает новый меш или null (GLB ещё нет). */
export function refreshItemLoot(entity: { item: { id: string }; mesh: THREE.Object3D }): THREE.Object3D | null {
  const cached = glbCache.get(entity.item.id)
  if (!cached) return null
  const old = entity.mesh.children.find(c => (c.name || '').startsWith('item3d_'))
  if (old) entity.mesh.remove(old)
  const nm = cached.clone(true)
  nm.name = `item3d_${entity.item.id}`
  return nm
}
