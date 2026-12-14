// ============================================================
// lootglb.ts — v235 «МАССОВЫЙ ЛУТ В ИСХОДНОМ КАЧЕСТВЕ»:
// патроны/аптечки/жилеты/шлемы/энергетики/таблетки/медпакеты —
// GLB-оригиналы (Sketchfab v231 + Summer Engine v235), как
// машины/колесо обозрения. Паттерн = items3d.ts:
//  - lootGlbModel(key): клон из кэша | null (грузится лениво)
//  - фолбэк: процедурные lootmodels.ts v234 (видны сразу)
//  - onLootGlbsLoaded → LootSystem.refreshGlbLoot() заменяет
//    фолбэки в УЖЕ ЛЕЖАЩЕМ луте (как onRealGunsLoaded у оружия)
// Внимание к ориентации: модели разных авторов лежат по-разному
// (жилет SE стоит вертикально), для каждого ключа — свой поворот.
// ============================================================

import * as THREE from 'three'
import { getGLTFLoader } from './gltfLoaders'

// ключ → файл в /models/items/ + подгонка (масштаб к высоте, повороты, подъём)
interface LootGlbDef {
  file: string
  /** итоговая высота модели в мире, м */
  h: number
  /** поворот после загрузки (радианы): кладём плашмя/на бок */
  rot?: [number, number, number]
  /** опустить/поднять после нормировки, м */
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
  medkit:     { file: 'aid_kit_ai.glb',    h: 0.3 },
  pills:      { file: 'pill_bottle.glb',   h: 0.22 },
  morphine:   { file: 'morphine.glb',      h: 0.22 },
  energy:     { file: 'hexaberry_soda.glb', h: 0.26 },
  // --- броня (Summer Engine v235, Draco+WebP ~200КБ) ---
  vest:       { file: 'vest.glb',   h: 0.38, rot: [-Math.PI / 2, 0, 0.3], lift: 0.02 },
  helmet:     { file: 'helmet.glb', h: 0.3,  rot: [Math.PI / 2, 0.3, 0] },
  // --- гранаты (SF РГД-5; SE-граната как запасной вариант) ---
  grenade:    { file: 'grenade_rgd_5.glb', h: 0.22 },
  grenade_se: { file: 'frag_se.glb',       h: 0.22 },
}

// ----------------кэш + ленивая загрузка (как items3d)----------------
const glbCache = new Map<string, THREE.Group>()
const requested = new Set<string>()

/** модель по ключу; пока GLB не пришёл — null (звавший рисует фолбэк) */
export function lootGlbModel(key: string): THREE.Group | null {
  const def = LOOT_GLBS[key]
  if (!def) return null
  const hit = glbCache.get(key)
  if (hit) return hit
  if (!requested.has(key)) {
    requested.add(key)
    getGLTFLoader().load(`/models/items/${def.file}`, gltf => {
      const root = gltf.scene
      // нормировка к целевой высоте, низ на y=0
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
let fired = false
export function onLootGlbsLoaded(fn: () => void) {
  loadedFns.push(fn)
  if (fired) fn()
}
function fireLoaded() {
  if (fired) return
  fired = true
  for (const fn of loadedFns) { try { fn() } catch { /* soft */ } }
}

/** заменить фолбэк GLB-ом в лежащем предмете.
 *  Возвращает готовый узел или null. Фолбэк-узел помечен
 *  именем lootfb_* и удаляется. */
export function refreshLootGlb(key: string, mesh: THREE.Object3D): THREE.Object3D | null {
  const cached = glbCache.get(key)
  if (!cached) return null
  const old = mesh.children.find(c => (c.name || '').startsWith('lootfb'))
  if (old) mesh.remove(old)
  const nm = cached.clone(true)
  nm.name = `lootglb_${key}`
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
        case 'medkit': return 'medkit'
        case 'painkiller': return 'pills'
        case 'energy': return 'energy'
        case 'bandage': return null     // бинт — процедурный рулон v234
        default: return null            // мясо/рыба/грибы — свои модели
      }
    case 'vest': return 'vest'
    case 'helmet': return 'helmet'
    case 'grenade': return 'grenade'
    default: return null                // дым/мины/молотов/флэш — v234
  }
}
