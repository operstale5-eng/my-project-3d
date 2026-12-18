// ============================================================
// lootglb.ts — v235 «МАССОВЫЙ ЛУТ В ИСХОДНОМ КАЧЕСТВЕ»:
// патроны/аптечки/жилеты/шлемы/энергетики/таблетки/медпакеты —
// GLB-оригиналы (Sketchfab v231 + Summer Engine v235), как
// машины/колесо обозрения. Паттерн = items3d.ts:
//  - lootGlbModel(key): клон из кэша | null (грузится лениво)
//  - фолбэк: процедурные lootmodels.ts v234 (видны сразу)
//  - onLootGlbsLoaded → LootSystem.refreshMassLoot() заменяет
//    фолбэки в УЖЕ ЛЕЖАЩЕМ луте (как onRealGunsLoaded у оружия)
// Внимание к ориентации: модели разных авторов лежат по-разному
// (жилет SE стоит вертикально), для каждого ключа — свой поворот.
//
// v235.1 ИСПРАВЛЕНИЯ (дефекты v235, найдены при сборке релиза):
//  1) lootGlbModel возвращал ОБЩИЙ узел из кэша: все предметы одного
//     вида делили один Object3D — последний «перетаскивал» его на
//     себя, остальные исчезали. Теперь каждый предмет получает клон
//     (как buildItem3d в items3d.ts).
//  2) сигнал «готово» срабатывал один раз — после ПЕРВОГО GLB;
//     модели, загрузившиеся позже, не подменяли фолбэки. Теперь
//     слушатели вызываются после КАЖДОЙ загрузки (пересборка
//     идемпотентна: предмет уже с GLB не трогается).
//  3) замена шла наложением: фолбэк был самим мешем предмета, а не
//     ребёнком. Теперь держатель предмета — Group, модель — ребёнок
//     с именем lootglb_<ключ> | lootfb; замена удаляет фолбэк.
// ============================================================

import * as THREE from 'three'
import { getGLTFLoader } from './gltfLoaders'

// ключ → файл в /models/items/ + подгонка (масштаб к высоте, повороты, подъём)
interface LootGlbDef {
  file: string
  /** итоговый размер модели в мире (наибольшая сторона), м */
  h: number
  /** поворот после загрузки (радианы): кладём плашмя/на бок */
  rot?: [number, number, number]
  /** поднять низ модели над опорной точкой, м */
  lift?: number
}

export const LOOT_GLBS: Record<string, LootGlbDef> = {
  // --- патроны (SF, исходное качество v231) ---
  ammo_9mm:   { file: 'ammo9.glb',        h: 0.24 },
  ammo_45:    { file: 'ammo40.glb',       h: 0.24 },
  ammo_rifle: { file: 'ammo_stack.glb',   h: 0.22 },   // 5.56/5.45/7.62/9х39/.300
  ammo_old:   { file: 'ammo_old.glb',     h: 0.28, rot: [0, 0.4, 0] }, // 12к — дерев. ящик
  // --- медицина (SF) ---
  firstaid:   { file: 'first_aid_box.glb', h: 0.3 },
  // v249.2 «ДОПОЛНЕНИЕ, НЕ НА ЗАМЕНУ» (репорт: 65.1 не на замену):
  // аптечка Molle — второй вид аптечки в мире (редкая, +больше HP)
  firstaid_molle: { file: 'firstaid_molle.glb', h: 0.3 },
  medkit:     { file: 'aid_kit_ai.glb',    h: 0.3 },
  pills:      { file: 'pill_bottle.glb',   h: 0.22 },
  energy:     { file: 'hexaberry_soda.glb', h: 0.26 },
  // --- броня (Summer Engine v235, Draco+WebP ~200КБ) ---
  // v235.1: шлем оставлен в исходной ориентации модели — поворот на 90°
  // из v235 показывал его сверху «тёмным шаром» (проверка VLM вслепую:
  // исходная — «тактический шлем, очки/ремешок», 85–90 из 100)
  // v235.2: жилет лежит плашмя на спине (-90° по X, без наклона по Z):
  // наклон -90/0/30 сверху читался «тёмным кольцом» (VLM вслепую 20 из 100),
  // плашмя — «бронежилет с подсумками» 88 и 85 из 100 с двух сторон
  // (в игре держатель повёрнут по вертикали на случайный угол)
  vest:       { file: 'vest.glb',   h: 0.38, rot: [-Math.PI / 2, 0, 0], lift: 0.02 },
  helmet:     { file: 'helmet.glb', h: 0.3 },
  // --- гранаты (SF РГД-5) ---
  grenade:    { file: 'grenade_rgd_5.glb', h: 0.22 },
  // --- v248 «ЛУТ ПОЛЬЗОВАТЕЛЯ» (PolyHaven CC0: выбор 61.3 + 66.3) ---
  // армейский ящик-припас — военные точки лута (ключ 'milcrate'
  // использует loot.ts в spawnLoot для military-tier ящиков)
  milcrate:   { file: 'old_military_crate_ph.glb', h: 0.55, rot: [0, 0.4, 0] },
  // «долгие припасы» (банки/галеты) — гроздь рядом с военными
  // ящиками и у костровых мест лагерей («дополнения к нашим»)
  foodpack:   { file: 'long_life_food_ph.glb', h: 0.22 },
  // v249.3 «ЛУТ ПОЛЬЗОВАТЕЛЯ» (докачанное, Sketchfab): визуалы
  // мины «ЛЕПЕСТОК» (диск ~34 см) и дрона «ФИЛИН» (квадрокоптер 50 см)
  mine:       { file: 'landmine.glb', h: 0.34 },
  drone:      { file: 'drone.glb', h: 0.5 },
}

// ----------------кэш + ленивая загрузка (как items3d)----------------
const glbCache = new Map<string, THREE.Group>()
const requested = new Set<string>()

/** клон загруженной модели со служебным именем; null — ещё не готова */
function takeClone(key: string): THREE.Group | null {
  const cached = glbCache.get(key)
  if (!cached) return null
  const m = cached.clone(true)
  m.name = `lootglb_${key}`
  return m
}

/** модель по ключу; пока GLB не пришёл — null (звавший рисует фолбэк) */
export function lootGlbModel(key: string): THREE.Group | null {
  const def = LOOT_GLBS[key]
  if (!def) return null
  const ready = takeClone(key)
  if (ready) return ready
  if (!requested.has(key)) {
    requested.add(key)
    getGLTFLoader().load(`/models/items/${def.file}`, gltf => {
      const root = gltf.scene
      // нормировка к целевому размеру, низ на y=0 (+lift)
      const b1 = new THREE.Box3().setFromObject(root)
      const sz = new THREE.Vector3(); b1.getSize(sz)
      const k = def.h / (Math.max(sz.x, sz.y, sz.z) || 1)
      root.scale.setScalar(k)
      if (def.rot) root.rotation.set(def.rot[0], def.rot[1], def.rot[2])
      root.updateMatrixWorld(true)
      const b2 = new THREE.Box3().setFromObject(root)
      root.position.y -= b2.min.y - (def.lift ?? 0)
      glbCache.set(key, root)
      fireLoaded()
    }, undefined, () => { requested.delete(key) })
  }
  return null
}

// ----------------«готово» → лут обновляет лежащие предметы----------------
const loadedFns: (() => void)[] = []
let loadedAny = false
export function onLootGlbsLoaded(fn: () => void) {
  loadedFns.push(fn)
  if (loadedAny) fn()
}
// после КАЖДОЙ загрузки: слушатели — пересборка лута, она идемпотентна
function fireLoaded() {
  loadedAny = true
  for (const fn of loadedFns) { try { fn() } catch { /* soft */ } }
}

/** заменить процедурную модель (ребёнок lootfb) GLB-клоном в держателе
 *  предмета. Возвращает готовый узел (фолбэк уже удалён — вызывающему
 *  осталось add) или null: GLB ещё не загружен либо предмет уже с GLB. */
export function refreshLootGlb(key: string, holder: THREE.Object3D): THREE.Object3D | null {
  if (holder.children.some(c => (c.name || '').startsWith('lootglb'))) return null
  const nm = takeClone(key)
  if (!nm) return null
  const old = holder.children.find(c => (c.name || '').startsWith('lootfb'))
  if (old) holder.remove(old)
  return nm
}

/** ключ лут-предмета для GLB (по kind+id; null — GLB-пути нет,
 *  рисуем процедурные v234: бинт/дым/болты/сигнальные…) */
export function lootGlbKey(kind: string, id: string): string | null {
  switch (kind) {
    case 'ammo':
      switch (id) {
        case '9mm': return 'ammo_9mm'
        case '45acp': return 'ammo_45'
        case '12g': return 'ammo_old'
        case 'bolt': return null        // болты — процедурные v234
        case 'flare': return null       // сигнальные — процедурные
        case 'rocket': return null      // РПГ — своя модель в weapons3d
        default: return 'ammo_rifle'    // 556/545/762/939/300mag
      }
    case 'heal':
      switch (id) {
        case 'firstaid': return 'firstaid'
        case 'firstaid_molle': return 'firstaid_molle'   // v249.2 (65.1)
        case 'medkit': return 'medkit'
        case 'painkiller': return 'pills'
        case 'energy': return 'energy'
        case 'bandage': return null     // бинт — процедурный рулон v234
        default: return null            // мясо/рыба/грибы — свои модели
      }
    case 'vest': return 'vest'
    case 'helmet': return 'helmet'
    case 'grenade': return 'grenade'
    case 'mine': return 'mine'       // v249.3: GLB «Лепесток»
    case 'drone': return 'drone'     // v249.3: GLB «Филин»
    default: return null                // дым/мины/молотов/флэш — v234
  }
}
