// ============================================================
// Лут-система: спавн, подбор, ящики смерти, аирдроп
// ============================================================

import * as THREE from 'three'
import { WEAPONS, VESTS, HELMETS, HEALS, LOOT_TABLES, AMMO_PACKS, AMMO_COLORS, WEAPON_COLORS, RARITY_COLORS, ATTACHMENTS } from './constants'
import type { AmmoType, LootTier, LootEntry, AttachId } from './constants'
import type { LootSpot } from './world'
import { buildWeaponModel, buildGroundGun, onRealGunsLoaded } from './weapons3d'
// v230 «28 ПРЕДМЕТОВ»: новые предметы из каталога v229 —
// GLB с HF-Objaverse / процедурные копии
// v231: GLB с Sketchfab в исходном качестве + подмена фолбэков
import { ITEMS3D, buildItem3d, onItemsLoaded, refreshItemLoot } from './items3d'
// v234 «ЛУТ КАК В БОЛЬШИХ BR»: массовый лут (патроны/бинты/жилет/
// шлем/энергетик/гранаты/дымы) — узнаваемые процедурные модели,
// больше НЕ цветной бокс (принцип PUBG: силуэт+цвет+масштаб)
import {
  buildAmmoPack, buildBandage, buildFirstaid, buildMedkit,
  buildEnergy, buildPainkiller, buildVest, buildHelmet,
  buildGrenadeLoot, buildSmokeLoot,
} from './lootmodels'
// v235 «МАССОВЫЙ ЛУТ В ИСХОДНОМ КАЧЕСТВЕ»: GLB-оригиналы
// (SF v231 + Summer Engine v235) с фолбэком на процедурные v234
import { lootGlbModel, lootGlbKey, refreshLootGlb, onLootGlbsLoaded } from './lootglb'
import { resolveCollisions } from './physics'
// v193 «ФОТО-ПРЕДМЕТЫ»: ящики лута/смерти/аирдропа были плоским
// цветом («пиксельные» рядом с ГЛБ-моделями) — множим цвет
// фото-текстурами (PolyHaven CC0, /assets/v191): дерево/рифлёный
// металл. Лениво: первый спавн строит материал, дальше шарится.
import { applyWorldTexture, loadPhotoTexture, makePlankTexture, makeMetalTexture } from './textures'

let woodCrateMat: THREE.Material | null = null
export function crateWoodMat(): THREE.Material {
  if (!woodCrateMat) woodCrateMat = applyWorldTexture(
    new THREE.MeshLambertMaterial({ color: 0x9a7a50 }),
    loadPhotoTexture('planks_oak_diff.webp', makePlankTexture, 4), 2.2, 0.55)
  return woodCrateMat
}
let dropCrateMat: THREE.Material | null = null
function crateDropMat(): THREE.Material {
  if (!dropCrateMat) dropCrateMat = applyWorldTexture(
    new THREE.MeshLambertMaterial({ color: 0xb03a2e }),
    loadPhotoTexture('diamond_plate_diff.webp', makeMetalTexture, 4), 2.0, 0.5)
  return dropCrateMat
}

export type LootKind = 'weapon' | 'ammo' | 'vest' | 'helmet' | 'heal' | 'grenade' | 'smoke' | 'molotov' | 'flash' | 'mine' | 'pnv' | 'attach' | 'drone' | 'fuelcan' | 'prop'

export interface LootItem {
  kind: LootKind
  id: string
  amount: number      // для патронов/хилок
  weaponDef?: ReturnType<() => (typeof WEAPONS)[string]>
  /** v15 БАГФИКС «бесконечные магазины»: патроны в стволе
   *  выброшенного оружия — переносятся в лут и обратно */
  mag?: number
}

export interface LootEntity {
  item: LootItem
  pos: THREE.Vector3
  mesh: THREE.Object3D
  alive: boolean
  tier: LootTier
}

// ------------------------------------------------------------
// v236 «ОРУЖИЕ НА ЗЕМЛЕ В ИСХОДНОМ КАЧЕСТВЕ» (репорт: «сделай так с
// оружиями — исходное качество на земле, как с предметами»): лут
// оружия получает ТЕКСТУРНЫЕ комплекты — те же меши с картами, что
// вьюмодель игрока (weapons/anim/*.glb), без рук и вспышки. Раньше на
// земле лежал только слитый меш с цветами материалов (у стволов из
// models/weapons/*.glb текстур нет) — рядом с текстурными предметами
// v235 он читался «пластиковым». У комплекта 4-10 драв-коллов против
// одного у слитого меша, поэтому оба облика живут в одном держателе:
// ближе GUN_HQ_DIST м — текстурный, дальше — слитый меш (переключение
// в update() по дистанции). Система координат одна (дуло −Z, длина
// weaponLength, центр в 0) — кольцо, подбор и позиция не меняются.
// ------------------------------------------------------------
// v285: 40 → 60 — слитый VC-меш с 40+ м читался «пиксельным», текстурный
// комплект теперь есть у всех китовых стволов (см. weapons3d v285).
// Расход: 4-10 draw calls на ствол × типичные 10-15 стволов в кадре
// = +30-60 calls — приемлемо против качества (цензус сцены ~1000)
export const GUN_HQ_DIST = 60

interface GunLod { hq: THREE.Object3D; flat: THREE.Object3D; near: boolean }

/** слитый меш ствола в системе держателя: на боку (как v80) */
function flatGunModel(id: string): THREE.Group {
  const wm = buildWeaponModel(id)
  wm.rotation.z = Math.PI / 2
  wm.position.y = 0.14
  // вспышка луту не нужна — прячем (минус draw call с каждого)
  const fl = wm.getObjectByName('flash') as THREE.Mesh | null
  if (fl) fl.visible = false
  const scale = ['p92', 'uzi', 'mk23'].includes(id) ? 1.15 : 1.0
  wm.scale.setScalar(scale)
  return wm
}

/** держатель оружия-лута: слитый меш + текстурный комплект (если загружен) */
export function buildWeaponLootHolder(id: string, yaw: number): THREE.Group {
  const g = new THREE.Group()
  refreshWeaponLootHolder(g, id)
  g.rotation.y = yaw
  return g
}

/** заменить слитый меш (настоящий арсенал загрузился) и перевесить
 *  текстурный комплект; кольцо и прочие дети держателя не трогает */
export function refreshWeaponLootHolder(g: THREE.Object3D, id: string): void {
  const old = g.children.find(c => (c.name || '').startsWith('weapon_'))
  if (old) g.remove(old)
  const flat = flatGunModel(id)
  g.add(flat)
  const prev = g.userData.gunhq as GunLod | undefined
  if (prev) prev.hq.removeFromParent()
  const hq = buildGroundGun(id)
  if (!hq) {
    g.userData.gunhq = null
    return
  }
  // поза «плашмя на боку» уже в повороте комплекта (buildGroundGun:
  // главные оси геометрии), держателю остаётся высота парения
  hq.position.y = 0.14
  hq.scale.copy(flat.scale)
  hq.visible = false
  g.add(hq)
  g.userData.gunhq = { hq, flat, near: false } satisfies GunLod
}

/** вид оружия по квадрату дистанции до игрока (каждый кадр, без аллокаций) */
export function updateGunLod(g: THREE.Object3D, d2: number): void {
  const gl = g.userData.gunhq as GunLod | null | undefined
  if (!gl) return
  const near = d2 < GUN_HQ_DIST * GUN_HQ_DIST
  if (near === gl.near) return
  gl.near = near
  gl.hq.visible = near
  gl.flat.visible = !near
}

function rollTable(tier: LootTier, rand: () => number): LootEntry {
  const table = LOOT_TABLES[tier]
  let total = 0
  for (const e of table) total += e.weight
  let r = rand() * total
  for (const e of table) {
    r -= e.weight
    if (r <= 0) return e
  }
  return table[table.length - 1]
}

export function makeLootItem(tier: LootTier, rand: () => number): LootItem {
  const e = rollTable(tier, rand)
  switch (e.kind) {
    case 'weapon': {
      const w = WEAPONS[e.id!]
      return { kind: 'weapon', id: e.id!, amount: 0, weaponDef: w }
    }
    case 'ammo': {
      const packs = AMMO_PACKS[e.id as AmmoType]
      const amount = Math.round(packs[0] + rand() * (packs[1] - packs[0]))
      return { kind: 'ammo', id: e.id!, amount }
    }
    case 'vest': return { kind: 'vest', id: e.id!, amount: 0 }
    case 'helmet': return { kind: 'helmet', id: e.id!, amount: 0 }
    case 'heal': return { kind: 'heal', id: e.id!, amount: rand() < 0.5 ? 1 : 2 }
    case 'grenade': return { kind: 'grenade', id: 'grenade', amount: rand() < 0.6 ? 1 : 2 }
    case 'smoke': return { kind: 'smoke', id: 'smoke', amount: rand() < 0.6 ? 1 : 2 }
    case 'molotov': return { kind: 'molotov', id: 'molotov', amount: rand() < 0.5 ? 1 : 2 }
    case 'flash': return { kind: 'flash', id: 'flash', amount: rand() < 0.6 ? 1 : 2 }
    // v37 «ЗАПАДНЯ»: мина — ОДНА в пачке (не стакается в горсть):
    // ловушка требует осмысленной постановки, а не «засева» поля
    case 'mine': return { kind: 'mine', id: 'mine', amount: 1 }
    // v38 «СОВА»: ПНВ — экипировка (как броня/шлем): единственный,
    // не стакается; вторая пара на земле не нужна
    case 'pnv': return { kind: 'pnv', id: 'pnv', amount: 0 }
    // v63 «ФИЛИН»: разведдрон — один борт в упаковке
    case 'drone': return { kind: 'drone', id: 'drone', amount: 1 }
    // v178 «ТОПЛИВО»: канистра — 20 л бензина, одна за подбор
    case 'fuelcan': return { kind: 'fuelcan', id: 'fuelcan', amount: 20 }
    case 'attach': return { kind: 'attach', id: e.id!, amount: 0 }
    // v230 «28 ПРЕДМЕТОВ»: один предмет за спавн (не стакается)
    case 'prop': return { kind: 'prop', id: e.id!, amount: 1 }
  }
}

export function lootLabel(item: LootItem): string {
  switch (item.kind) {
    case 'weapon': return WEAPONS[item.id]?.name ?? item.id
    case 'ammo': return `${({ '9mm': '9мм', '45acp': '.45', '556': '5.56', '545': '5.45', '762': '7.62', '12g': '12к', '300mag': '.300', '939': '9х39' } as Record<string, string>)[item.id]} ×${item.amount}` // v25: + '545'
    case 'vest': return VESTS.find(v => v.id === item.id)?.name ?? item.id
    case 'helmet': return HELMETS.find(h => h.id === item.id)?.name ?? item.id
    case 'heal': return HEALS[item.id]?.name ?? item.id
    case 'grenade': return 'Граната'
    case 'smoke': return 'Дымовая граната'
    case 'molotov': return 'Коктейль Молотова'
    case 'flash': return 'Светошумовая «ЗАРЯ»'
    case 'mine': return 'Осколочная мина «ЛЕПЕСТОК»' // v37 «ЗАПАДНЯ»
    case 'pnv': return 'ПНВ «СОВА»' // v38 «СОВА»
    case 'drone': return 'Дрон-разведчик «ФИЛИН»' // v63 «ФИЛИН»
    case 'attach': return ATTACHMENTS[item.id as keyof typeof ATTACHMENTS]?.name ?? 'Модуль'
    case 'fuelcan': return 'Канистра бензина 20 л' // v178 «ТОПЛИВО»
    // v230 «28 ПРЕДМЕТОВ»: выбраны из каталога v229 (оригинал GLB
    // с HF-Objaverse либо точная процедурная копия)
    case 'prop': return itemPropName(item.id)
  }
}

function itemPropName(id: string): string {
  return (ITEMS3D as Record<string, { name: string }>)[id]?.name ?? id
}

// ------------------------------------------------------------
// Визуал лута: оружие — слитые модели из кэша, прочее — боксы.
// ОПТИМИЗАЦИЯ: геометрия кольца-подсветки — общая на весь лут,
// вспышка на дуле скрыта, дальний лут не рисуется.
// ------------------------------------------------------------
const lootGeo = new THREE.BoxGeometry(0.55, 0.35, 0.3)
const lootRingGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.02, 14)

export class LootManager {
  entities: LootEntity[] = []
  scene: THREE.Scene
  // v256 «КОЛЬЦА В ОДИН ВЫЗОВ»: все кольца-подсветки редкости —
  // ОДИН InstancedMesh (instanceColor = цвет tier). Больше не
  // рисуем по мешу на предмет: аудит показал 400-600 вызовов/кадр
  // только кольцами из 2624. Поле _ringIM ленивое (создаётся при
  // первом спавне), счётчик растёт с запасом ×2 (кратен 512)
  private ringIM: THREE.InstancedMesh | null = null
  private ringN = 0
  private _m4 = new THREE.Matrix4()
  private _c3 = new THREE.Color()
  private rand: () => number
  private mats = new Map<number, THREE.MeshLambertMaterial>()
  private ringMats = new Map<string, THREE.MeshBasicMaterial>()

  constructor(scene: THREE.Scene, rand: () => number) {
    this.scene = scene
    this.rand = rand
    // v80 «СТВОЛЫ КАК В РЕАЛЕ»: лут раскладывается на старте матча
    // (процедурными моделями, если GLB ещё грузятся) — по готовности
    // настоящего арсенала лежащие на земле стволы пересобрать
    onRealGunsLoaded(() => this.refreshWeaponLoot())
    // v231 «ИСХОДНОЕ КАЧЕСТВО»: то же для предметов — фолбэк-боксы
    // в лежащем луте заменяются GLB-оригиналами (в v230 вызова НЕ
    // БЫЛО — отсюда «пиксельные» предметы в мире)
    onItemsLoaded(() => this.refreshPropLoot())
    // v235 «МАССОВЫЙ ЛУТ В ИСХОДНОМ КАЧЕСТВЕ»: патроны/медицина/
    // броня/гранаты — GLB как у машин и колеса обозрения; по
    // готовности заменить процедурные v234 в лежащем луте
    onLootGlbsLoaded(() => this.refreshMassLoot())
    // прогрев: первые ключи грузим сразу (лут виден с 1-го кадра
    // процедурным, GLB подменит его через секунды)
    // v279: vest/helmet → поуровневые vest1-3/helm1-3 (equipment/)
    for (const k of ['ammo_9mm', 'ammo_rifle', 'firstaid', 'firstaid_molle', 'vest1', 'vest2', 'vest3', 'helm1', 'helm2', 'helm3', 'milcrate', 'foodpack']) lootGlbModel(k)
  }

  /** v235.1: держатель массового лута — Group (в нём позиция предмета
   *  и кольцо редкости) с моделью-ребёнком: GLB-клон lootglb_* либо
   *  процедурный фолбэк lootfb. В v235 меш предмета был САМ GLB из
   *  общего кэша — предметы одного вида делили один узел. */
  private massModel(glb: THREE.Object3D | null, fallback: () => THREE.Object3D): THREE.Group {
    const holder = new THREE.Group()
    if (glb) {
      holder.add(glb)
    } else {
      const fb = fallback()
      fb.name = 'lootfb'
      holder.add(fb)
    }
    holder.rotation.y = this.rand() * Math.PI * 2
    return holder
  }

  /** v235: заменить процедурные модели массового лута GLB-оригиналами.
   *  Вызывается после загрузки КАЖДОЙ модели (см. onLootGlbsLoaded) */
  private refreshMassLoot() {
    for (const e of this.entities) {
      if (!e.alive) continue
      const key = lootGlbKey(e.item.kind, e.item.id)
      if (!key) continue
      const nm = refreshLootGlb(key, e.mesh)
      if (nm) e.mesh.add(nm)
    }
  }

  /** v231: заменить фолбэки предметов на GLB-оригиналы в лежащем луте */
  private refreshPropLoot() {
    for (const e of this.entities) {
      if (e.item.kind !== 'prop') continue
      const nm = refreshItemLoot(e)
      if (nm) e.mesh.add(nm)
    }
  }

  /** v80: заменить модели оружия в лежащем луте настоящими
   *  (позиции/кольца/повороты точек остаются как были).
   *  v236: заодно подвешивается текстурный комплект (buildGroundGun) */
  private refreshWeaponLoot() {
    for (const e of this.entities) {
      if (e.item.kind !== 'weapon') continue
      refreshWeaponLootHolder(e.mesh, e.item.id)
    }
  }

  private mat(color: number): THREE.MeshLambertMaterial {
    let m = this.mats.get(color)
    if (!m) {
      m = new THREE.MeshLambertMaterial({ color, emissive: new THREE.Color(color).multiplyScalar(0.25) })
      this.mats.set(color, m)
    }
    return m
  }

  private ringMat(tier: LootTier): THREE.MeshBasicMaterial {
    let m = this.ringMats.get(tier)
    if (!m) {
      m = new THREE.MeshBasicMaterial({ color: new THREE.Color(RARITY_COLORS[tier]), transparent: true, opacity: 0.30, depthWrite: false })
      this.ringMats.set(tier, m)
    }
    return m
  }

  colorOf(item: LootItem): number {
    switch (item.kind) {
      case 'weapon': return WEAPON_COLORS[item.id] ?? 0x777777
      case 'ammo': return AMMO_COLORS[item.id as AmmoType] ?? 0xcccc66
      case 'vest': return 0x777777
      case 'helmet': return 0x888899
      case 'heal': return HEALS[item.id]?.color ?? 0xffffff
      case 'grenade': return 0x4a5d3a
      case 'smoke': return 0x8a97a5
      case 'molotov': return 0xa86820
      case 'flash': return 0xd8b02a
      case 'mine': return 0x4a5a3a // v37 «ЗАПАДНЯ»: армейская зелень с тёмным крапом
      case 'pnv': return 0x1f3a2a // v38 «СОВА»: тёмная зелень оптики
      case 'drone': return 0x2a3a4a // v63 «ФИЛИН»: тёмный авиационный пластик
      case 'attach': return 0x3a6a8a
      case 'fuelcan': return 0xb03020 // v178 «ТОПЛИВО»: красная армейская канистра
      // v230 «28 ПРЕДМЕТОВ»: цвет кольца редкости у новых предметов
      // (фолбэк-бокс не используется — у prop всегда своя модель,
      // но цвет нужен для HUD/минимап-подсветки)
      case 'prop': return 0x9aa88a
      default: return 0x777777
    }
  }

  spawnAll(spots: LootSpot[]) {
    for (const s of spots) {
      // v25 «ЗЕНИТ»: «фирменный» предмет локации — без рандома
      // (бинокль «ЗЕНИТ-10» на галерее обсерватории).
      // v26 «СОСНА»: + медикаменты — фирменный МЕДПАКЕТ санатория
      if (s.forceId) {
        // v61 «ЗАРНИЦА»: forceKind='ammo' — фирменные ПАТРОНЫ под
        // фирменное оружие: id 'flare' есть и в WEAPONS, и в AMMO_PACKS,
        // без явного указания ветка оружия «съедала» бы патроны
        // (так уже сделано для болтов арбалета — их id уникален)
        if (s.forceKind === 'ammo') {
          const fadef = AMMO_PACKS[s.forceId as AmmoType]
          if (fadef) this.spawn({ kind: 'ammo', id: s.forceId, amount: fadef[1] } as LootItem, s.x, s.y, s.z, s.tier)
          continue
        }
        const wdef = WEAPONS[s.forceId]
        if (wdef) {
          this.spawn({ kind: 'weapon', id: s.forceId, amount: 0, weaponDef: wdef, mag: wdef.magSize } as LootItem, s.x, s.y, s.z, s.tier)
        } else {
          const hdef = HEALS[s.forceId]
          if (hdef) {
            this.spawn({ kind: 'heal', id: s.forceId, amount: 1 } as LootItem, s.x, s.y, s.z, s.tier)
          } else {
            // v31 «ЗАСОВ»: фирменные ПАТРОНЫ (болты арбалета в арсенале
            // тюрьмы — пачка максимального размера, без рандома)
            const adef = AMMO_PACKS[s.forceId as AmmoType]
            if (adef) this.spawn({ kind: 'ammo', id: s.forceId, amount: adef[1] } as LootItem, s.x, s.y, s.z, s.tier)
            // v38 «СОВА»: фирменный ПНВ (схрон беглых в подземном
            // ходе — ночной побег: ИТК-9 выдают фонарь, беглецы берут оптику)
            else if (s.forceId === 'pnv') this.spawn({ kind: 'pnv', id: 'pnv', amount: 0 } as LootItem, s.x, s.y, s.z, s.tier)
            // v63 «ФИЛИН»: фирменный дрон (кружок юных техников
            // пионерлагеря «ВЁСНА» — борт на столе вожатого)
            else if (s.forceId === 'drone') this.spawn({ kind: 'drone', id: 'drone', amount: 1 } as LootItem, s.x, s.y, s.z, s.tier)
            // v178 «ТОПЛИВО»: фирменная канистра (у колонок АЗС
            // «Галоген» — бензин на заправке есть всегда)
            else if (s.forceId === 'fuelcan') this.spawn({ kind: 'fuelcan', id: 'fuelcan', amount: 20 } as LootItem, s.x, s.y, s.z, s.tier)
          }
        }
        continue
      }
      // не каждый спот используется (кроме гарантированных — v24:
      // фирменные точки локаций, например баржа-земснаряд в карьере)
      if (!s.guaranteed && this.rand() < 0.22) continue
      // v248 «ЛУТ ПОЛЬЗОВАТЕЛЯ»: военные споты в 1 случае из 3 —
      // декоративный ящик-припас PH (61.3) + рядом «долгие припасы»
      // (66.3) — не вместо лута, а декорацией военных точек
      if (s.tier === 'military' && this.rand() < 0.33) {
        this.spawn({ kind: 'prop', id: 'milcrate', amount: 1 } as LootItem, s.x, s.y, s.z, s.tier)
        if (this.rand() < 0.6) {
          const fa = this.rand() * Math.PI * 2
          this.spawn({ kind: 'prop', id: 'foodpack', amount: 1 } as LootItem,
            s.x + Math.cos(fa) * 0.8, s.y, s.z + Math.sin(fa) * 0.8, s.tier)
        }
        continue
      }
      const item = makeLootItem(s.tier, this.rand)
      this.spawn(item, s.x, s.y, s.z, s.tier)
    }
  }

  spawn(item: LootItem, x: number, y: number, z: number, tier: LootTier = 'common'): LootEntity {
    let mesh: THREE.Object3D
    if (item.kind === 'weapon') {
      // v236: слитый меш (вдали) + текстурный комплект (вблизи) —
      // см. buildWeaponLootHolder; поворот держателя случайный, как раньше
      mesh = buildWeaponLootHolder(item.id, this.rand() * Math.PI * 2)
    } else if (item.kind === 'attach') {
      // модули — узнаваемые мелкие формы
      mesh = this.buildAttachMesh(item.id)
      mesh.rotation.y = this.rand() * Math.PI * 2
    } else if (item.kind === 'mine') {
      // v37 «ЗАПАДНЯ»: диск-мина с усиками-датчиками (лежащий
      // в луте вариант: заметен, но без LED — LED только у
      // поставленной в мире мины)
      // v249.3: GLB-мина (landmine, SF); фолбэк — диск v37
      mesh = this.massModel(lootGlbModel('mine'), () => {
      const g = new THREE.Group()
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.07, 10), this.mat(0x4a5a3a))
      disc.position.y = 0.045
      g.add(disc)
      for (let w = 0; w < 3; w++) {
        const ang = (w / 3) * Math.PI * 2 + 0.5
        const whisker = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 4), this.mat(0x8a8a7a))
        whisker.position.set(Math.cos(ang) * 0.1, 0.12, Math.sin(ang) * 0.1)
        whisker.rotation.set(Math.sin(ang) * 0.5, 0, Math.cos(ang) * 0.5)
        g.add(whisker)
      }
      return g
      })
    } else if (item.kind === 'heal' && item.id === 'mushroom') {
      // v50 «ГРИБ»: семейка трёх грибов (белый/подберёзовик/лисичка)
      // растёт ИЗ ЗЕМЛИ (не бокс на 0.18 м): кольцо — у самой земли
      const g = new THREE.Group()
      const stemMat = this.mat(0xefe6cf)
      const kinds: [number, number][] = [[0.088, 0xf1e8d2], [0.1, 0x8a6a42], [0.066, 0xe8a030]]
      for (let m = 0; m < 3; m++) {
        const [capR, capC] = kinds[m]
        const mg = new THREE.Group()
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.032, 0.11, 6), stemMat)
        stem.position.y = 0.055
        mg.add(stem)
        const cap = new THREE.Mesh(new THREE.SphereGeometry(capR, 8, 6), this.mat(capC))
        cap.scale.y = 0.62
        cap.position.y = 0.115
        mg.add(cap)
        mg.position.set((m - 1) * 0.095, 0, m % 2 ? 0.06 : -0.045)
        mg.rotation.y = this.rand() * Math.PI * 2
        mg.rotation.z = (this.rand() - 0.5) * 0.28
        g.add(mg)
      }
      mesh = g
      mesh.rotation.y = this.rand() * Math.PI * 2
    } else if (item.kind === 'drone') {
      // v63 «ФИЛИН»: компактный квадрокоптер в луте — корпус,
      // 4 руки с дисками-винтами, объектив, LED
      // v249.3: GLB-дрон (drone, SF); фолбэк — квадрокоптер v63
      mesh = this.massModel(lootGlbModel('drone'), () => {
      const g = new THREE.Group()
      const dark = this.mat(0x23282e)
      const grey = this.mat(0x3a4048)
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.36), dark)
      body.position.y = 0.1
      g.add(body)
      const cam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.08, 10), this.mat(0x101318))
      cam.rotation.x = Math.PI / 2
      cam.position.set(0, 0.12, -0.19)
      g.add(cam)
      const rotM = new THREE.MeshBasicMaterial({ color: 0x9aa8b8, transparent: true, opacity: 0.42, depthWrite: false })
      const corners: [number, number][] = [[1, 1], [-1, 1], [1, -1], [-1, -1]]
      for (const [sx, sz] of corners) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.3), grey)
        arm.position.set(sx * 0.13, 0.12, sz * 0.13)
        arm.rotation.y = Math.atan2(sx, sz) + (sx * sz > 0 ? 0 : Math.PI)
        g.add(arm)
        const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.014, 16), rotM)
        rotor.position.set(sx * 0.235, 0.175, sz * 0.235)
        g.add(rotor)
      }
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), this.mat(0x30ff60))
      led.position.set(0, 0.06, 0.17)
      g.add(led)
      return g
      })
    } else if (item.kind === 'pnv') {
      // v38 «СОВА»: очки-прибор — два тубуса с объективами
      // и мостиком (лежит, как бинокль — сосед по оптике)
      const g = new THREE.Group()
      const rubber = this.mat(0x27402c)
      for (const sx of [-0.075, 0.075]) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 10), rubber)
        tube.rotation.z = Math.PI / 2
        tube.position.set(0, 0.09, sx)
        g.add(tube)
        // передняя линза крупнее корпуса (объектив ЭОП)
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.03, 10), this.mat(0x0d1c12))
        lens.rotation.z = Math.PI / 2
        lens.position.set(-0.115, 0.09, sx)
        g.add(lens)
        // окуляр сзади — тёмная резинка
        const oc = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.035, 8), this.mat(0x11150f))
        oc.rotation.z = Math.PI / 2
        oc.position.set(0.115, 0.09, sx)
        g.add(oc)
      }
      // мостик и наголовная дуга
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.02, 0.1), this.mat(0x1c2a1e))
      bridge.position.set(0, 0.145, 0)
      g.add(bridge)
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.2, 0.16), this.mat(0x141710))
      strap.position.set(0.06, 0.16, 0)
      g.add(strap)
      mesh = g
      mesh.rotation.y = this.rand() * Math.PI * 2
    } else if (item.kind === 'fuelcan') {
      // v178 «ТОПЛИВО»: 20-л канистра — плоский корпус с рёбрами,
      // ручка-переноска, носик с крышкой (красная, армейская)
      const g = new THREE.Group()
      const red = this.mat(0xb03020)
      const dark = this.mat(0x6a1810)
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.19), red)
      body.position.y = 0.22
      g.add(body)
      // рёбра жёсткости (три горизонтальные полосы)
      for (const ry of [0.12, 0.24, 0.36]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.345, 0.035, 0.2), dark)
        rib.position.y = ry
        g.add(rib)
      }
      // ручка сверху
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.07), dark)
      handle.position.y = 0.475
      g.add(handle)
      // носик сбоку с крышкой
      const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.13, 8), red)
      spout.rotation.z = Math.PI / 2
      spout.position.set(0.22, 0.4, 0)
      g.add(spout)
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 8), dark)
      cap.rotation.z = Math.PI / 2
      cap.position.set(0.29, 0.4, 0)
      g.add(cap)
      mesh = g
      mesh.rotation.y = this.rand() * Math.PI * 2
    } else if (item.kind === 'flash') {
      // v13: жестяная банка «ЗАРЯ» с жёлтой полосой
      const g = new THREE.Group()
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.2, 10), this.mat(0x9aa2ac))
      can.position.y = 0.1
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.057, 0.057, 0.045, 10), this.mat(0xd8b02a))
      band.position.y = 0.12
      g.add(can, band)
      mesh = g
    } else if (item.kind === 'molotov') {
      // бутылка с тряпкой
      const g = new THREE.Group()
      const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.24, 8), this.mat(0x8a6a30))
      bottle.position.y = 0.12
      const rag = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), new THREE.MeshLambertMaterial({ color: 0xd85020, emissive: new THREE.Color(0x601808) }))
      rag.position.y = 0.26
      g.add(bottle, rag)
      mesh = g
    } else if (item.kind === 'ammo') {
      // v235 «ИСХОДНОЕ КАЧЕСТВО»: пачка патронов — GLB-оригинал
      // (SF); пока грузится — процедурная v234 с цветовой меткой
      const gkey = lootGlbKey('ammo', item.id)
      mesh = this.massModel(gkey ? lootGlbModel(gkey) : null,
        () => buildAmmoPack(item.id as AmmoType))
    } else if (item.kind === 'heal') {
      // v235: аптечка/медпакет/таблетки/энергетик — GLB (SF);
      // бинт и прочее — процедурные v234 (рулон с крестом)
      const gkey = lootGlbKey('heal', item.id)
      mesh = this.massModel(gkey ? lootGlbModel(gkey) : null, () => {
        switch (item.id) {
          case 'bandage': return buildBandage()
          case 'firstaid': return buildFirstaid()
          case 'firstaid_molle': return buildFirstaid(0x5a6b4a)   // v249.2 (65.1) армейская
          case 'medkit': return buildMedkit()
          case 'energy': return buildEnergy()
          case 'painkiller': return buildPainkiller()
          default: return buildBandage()
        }
      })
    } else if (item.kind === 'vest') {
      // v279: жилет — GLB по уровню (equipment/ v274: ур.1 армейский,
      // ур.2 6Б5, ур.3 Combat, те же файлы что на персонаже);
      // фолбэк — процедурная разгрузка v234
      mesh = this.massModel(lootGlbModel(lootGlbKey('vest', item.id) ?? 'vest1'), () => {
        const v = VESTS.find(a => a.id === item.id)
        return buildVest((v?.tier as 'common' | 'mid' | 'military') ?? 'mid')
      })
    } else if (item.kind === 'helmet') {
      // v279: шлем — GLB по уровню (equipment/ v274: MICH-2001 /
      // К6-3 / CVC); фолбэк — процедурная каска v234
      mesh = this.massModel(lootGlbModel(lootGlbKey('helmet', item.id) ?? 'helm1'), () => {
        const h = HELMETS.find(a => a.id === item.id)
        return buildHelmet((h?.tier as 'common' | 'mid' | 'military') ?? 'mid')
      })
    } else if (item.kind === 'grenade') {
      // v235: граната — GLB РГД-5 (SF); фолбэк — «лимон» v234
      mesh = this.massModel(lootGlbModel('grenade'), () => buildGrenadeLoot())
    } else if (item.kind === 'smoke') {
      // v234: дымовой цилиндр с зелёной полосой состава
      // (GLB-дыма в источниках нет — узнаваемость подтверждена VLM)
      mesh = buildSmokeLoot()
      mesh.rotation.y = this.rand() * Math.PI * 2
    } else if (item.kind === 'prop') {
      // v230 «28 ПРЕДМЕТОВ»: предмет из каталога v229 — узнаваемая
      // 3D-модель (GLB-оригинал или процедурная копия), лежит как
      // вещь, а не анонимный бокс
      const g = new THREE.Group()
      const im = buildItem3d(item.id)
      if (im) {
        im.name = `item3d_${item.id}`
        g.add(im)
      }
      mesh = g
      mesh.rotation.y = this.rand() * Math.PI * 2
    } else {
      const color = this.colorOf(item)
      const box = new THREE.Mesh(lootGeo, this.mat(color))
      box.rotation.y = this.rand() * Math.PI * 2
      mesh = box
    }
    // v256: кольцо-подсветка редкости — СЛОТ в общем InstancedMesh
    // (см. updateRingPool): рисуется всеми сущностями одним вызовом.
    // v50 «ГРИБ»: гриб «растёт из земли» — кольцо у самой земли
    const isShroom = item.kind === 'heal' && item.id === 'mushroom'
    ;(mesh.userData as { ringY?: number; ringTier?: LootTier }).ringY = isShroom ? 0.02 : 0.03
    ;(mesh.userData as { ringTier?: LootTier }).ringTier = tier
    this.ringN++
    // v48 БАГФИКС «ЛУТ В СТЕНЕ»: точка спавна не проверялась против
    // коллайдеров — ящик смерти у стены/в углу раскладывал предметы
    // ВНУТРЬ геометрии, выброс оружия у стены — в стену. Выталкиваем
    // горизонтально (радиус 0.3) тем же резолвером, что и игрока
    const p = new THREE.Vector3(x, y, z)
    resolveCollisions(p, 0.3, 0.35, y)
    mesh.position.set(p.x, y + (isShroom ? 0 : 0.18), p.z)
    this.scene.add(mesh)
    const e: LootEntity = { item, pos: mesh.position.clone(), mesh, alive: true, tier }
    this.entities.push(e)
    return e
  }

  // узнаваемый меш модуля: глушитель/оптика/магазин/компенсатор/коллиматор
  private buildAttachMesh(id: string): THREE.Object3D {
    const g = new THREE.Group()
    const dark = this.mat(0x2c3238)
    const steel = this.mat(0x555c64)
    switch (id) {
      case 'suppressor': {
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.34, 10), dark)
        body.rotation.z = Math.PI / 2
        body.position.y = 0.07
        g.add(body)
        break
      }
      case 'scope4x': {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 10), dark)
        tube.rotation.z = Math.PI / 2
        tube.position.y = 0.08
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.04, 10), this.mat(0x1a3a5c))
        lens.rotation.z = Math.PI / 2
        lens.position.set(-0.16, 0.08, 0)
        g.add(tube, lens)
        break
      }
      case 'reddot': {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.06), dark)
        frame.position.y = 0.08
        const dot = new THREE.Mesh(new THREE.CircleGeometry(0.014, 8), new THREE.MeshBasicMaterial({ color: 0xff3020 }))
        dot.position.set(-0.031, 0.08, 0)
        dot.rotation.y = -Math.PI / 2
        g.add(frame, dot)
        break
      }
      case 'extmag': {
        const mag = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.26, 0.12), this.mat(0x8a7a5c))
        mag.position.y = 0.13
        mag.rotation.x = 0.12
        g.add(mag)
        break
      }
      default: {
        // компенсатор
        const comp = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.12, 8), steel)
        comp.rotation.z = Math.PI / 2
        comp.position.y = 0.06
        g.add(comp)
        const cut = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.015, 0.05), dark)
        cut.position.y = 0.06
        g.add(cut)
        break
      }
    }
    return g
  }

  // ОПТИМИЗАЦИЯ: дальний лут не рисуем — на дистанции он всё равно
  // неразличим, а каждый предмет = draw calls (модель + кольцо)
  update(playerPos: THREE.Vector3) {
    const maxD2 = 270 * 270
    // v256 «КОЛЬЦА В ОДИН ВЫЗОВ»: счётчик живых видимых колец —
    // потом count= у InstancedMesh (лишние слоты прячем scale 0)
    let rc = 0
    for (const e of this.entities) {
      if (!e.alive) continue
      const dx = e.pos.x - playerPos.x
      const dz = e.pos.z - playerPos.z
      const d2 = dx * dx + dz * dz
      e.mesh.visible = d2 < maxD2
      // v236: ближнее оружие — текстурный комплект, дальнее — слитый меш
      updateGunLod(e.mesh, d2)
      // v256 «ТЕНИ ДАЛЬНЕГО ЛУТА»: ближе 60 м — тень честная (заметна
      // на грунте), дальше — off: каждый castShadow ×2 вызова при
      // 60fps, а тень ящика 30 см с 60 м неразличима (аудит v256:
      // 3634 castShadow на 12479 мешей)
      // v272 БАГФИКС (аудит «ПРОКАЧАЙ ИГРУ»): e.mesh — Group-держатель,
      // castShadow на Group НЕ распространяется на детей-мешей —
      // «тени лута» были no-op и в близи, и в дали (ни один предмет
      // вообще не отбрасывал тень). Ставим флаг на КАЖДОГО ребёнка
      // (обход линеен по дереву и дешевле одного лишнего draw call).
      const near = d2 < 3600
      e.mesh.traverse((o: THREE.Object3D) => {
        const m = o as THREE.Mesh
        if (m.isMesh && m.castShadow !== near) m.castShadow = near
      })
      // кольцо: слот в пуле
      const ud = e.mesh.userData as { ringY?: number; ringTier?: LootTier }
      if (ud.ringTier !== undefined && e.mesh.visible) {
        if (!this.ringIM) this.mkRingPool()
        // v257 БАГФИКС «КОЛЬЦА ПРОПАЛИ»: guard был «rc < this.ringIM.count»,
        // а пул создаётся с count=0 → ни одно кольцо не записывалось НИКОГДА
        // (v256-регресс: подсветка редкости исчезла). Теперь ёмкость —
        // instanceMatrix.count (конструкторная capacity), а не текущий count
        if (this.ringIM && rc < this.ringIM.instanceMatrix.count) {
          const yaw = e.mesh.rotation.y
          this._m4.makeRotationY(yaw)
          this._m4.setPosition(e.pos.x, e.pos.y + (ud.ringY ?? 0.03), e.pos.z)
          this.ringIM.setMatrixAt(rc, this._m4)
          this._c3.set(RARITY_COLORS[ud.ringTier])
          this.ringIM.setColorAt(rc, this._c3)
          rc++
        }
      }
    }
    if (this.ringIM) {
      this.ringIM.count = rc
      this.ringIM.instanceMatrix.needsUpdate = true
      if (this.ringIM.instanceColor) this.ringIM.instanceColor.needsUpdate = true
    }
  }

  /** v256: создать/пересоздать пул колец (ёмкость ≥ ringN×2) */
  private mkRingPool() {
    if (this.ringIM) this.scene.remove(this.ringIM)
    const cap = Math.max(256, Math.ceil(this.ringN * 2 / 256) * 256)
    const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.30, depthWrite: false })
    const im = new THREE.InstancedMesh(lootRingGeo, mat, cap)
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    im.count = 0
    im.frustumCulled = false
    im.renderOrder = 2
    this.scene.add(im)
    this.ringIM = im
  }

  // Содержимое ящика смерти
  deathCrateContents(weaponIds: string[], heals: number): LootItem[] {
    const items: LootItem[] = []
    for (const wid of weaponIds) {
      const w = WEAPONS[wid]
      if (!w || w.cls === 'melee') continue
      items.push({ kind: 'weapon', id: wid, amount: 0, weaponDef: w })
      if (w.ammo) items.push({ kind: 'ammo', id: w.ammo, amount: 15 + Math.floor(this.rand() * 20) })
    }
    const healPool: string[] = ['bandage', 'firstaid', 'energy', 'painkiller']
    for (let i = 0; i < heals; i++) {
      const hid = healPool[Math.floor(this.rand() * healPool.length)]
      items.push({ kind: 'heal', id: hid, amount: 1 })
    }
    // редкий бонус: модуль или молотов
    if (this.rand() < 0.55) {
      const attPool = ['reddot', 'compensator', 'extmag', 'suppressor', 'scope4x']
      items.push({ kind: 'attach', id: attPool[Math.floor(this.rand() * attPool.length)], amount: 0 })
    }
    if (this.rand() < 0.4) items.push({ kind: 'molotov', id: 'molotov', amount: 1 })
    // v37 «ЗАПАДНЯ»: с трети бойцов при себе мина — укомплектованы
    // «по уставу» (подбирается и ставится уже игроком)
    if (this.rand() < 0.35) items.push({ kind: 'mine', id: 'mine', amount: 1 })
    return items
  }

  spawnDeathCrate(x: number, y: number, z: number, contents: LootItem[]) {
    // коричневый ящик + предметы рядом
    const crateGeo = new THREE.BoxGeometry(1.1, 0.8, 0.7)
    const crateMat = crateWoodMat() // v193: фото-дерево вместо плоского цвета
    const crate = new THREE.Mesh(crateGeo, crateMat)
    crate.position.set(x, y + 0.4, z)
    crate.rotation.y = this.rand() * Math.PI
    this.scene.add(crate)
    let i = 0
    for (const item of contents) {
      const ang = (i / Math.max(1, contents.length)) * Math.PI * 2 + this.rand()
      const r = 0.9
      // v54 БАГФИКС «кольцо тира врало»: все предметы ящика смерти
      // получали СИНИЙ (mid) круг — АВМ/жилет ур.3 с военного тира
      // выглядели «серыми», игрок приучен к цветам редкости. Кольцо —
      // по реальному тиру предмета, дефолт 'mid' только для расходников
      this.spawn(item, x + Math.cos(ang) * r, y, z + Math.sin(ang) * r, this.itemTier(item))
      i++
    }
  }

  /** v54: фактический тир предмета — для честного кольца редкости */
  private itemTier(item: LootItem): LootTier {
    if (item.kind === 'weapon') return item.weaponDef?.tier ?? WEAPONS[item.id]?.tier ?? 'mid'
    if (item.kind === 'vest') return VESTS.find(a => a.id === item.id)?.tier ?? 'mid'
    if (item.kind === 'helmet') return HELMETS.find(a => a.id === item.id)?.tier ?? 'mid'
    if (item.kind === 'attach') return ATTACHMENTS[item.id as AttachId]?.tier ?? 'mid'
    if (item.kind === 'pnv') return 'military'
    if (item.kind === 'heal') return 'common'
    return 'mid'
  }

  remove(e: LootEntity) {
    e.alive = false
    this.scene.remove(e.mesh)
    // v256: кольцо слота умирает вместе с сущностью — pool.count
    // пересчитается в update() (ringN не уменьшаем: ёмкость с запасом)
  }

  // Ближайший лут к точке
  nearest(x: number, z: number, maxDist: number, y: number): LootEntity | null {
    let best: LootEntity | null = null
    let bestD = maxDist * maxDist
    for (const e of this.entities) {
      if (!e.alive) continue
      const dx = e.pos.x - x, dz = e.pos.z - z
      const dy = Math.abs(e.pos.y - y)
      // v48 БАГФИКС «ЛУТ СКВОЗЬ ПОТОЛОК»: порог 3.5 м пропускал
      // подбор предмета с этажа выше (высота перекрытия ~3 м —
      // dy≈2.2 < 3.5): стоя внизу, лутал чужой ящик через бетон.
      // Теперь — только свой этаж
      // v51 БАГФИКС «гриб на склоне»: v50 посадил гриб в землю (без
      // подъёма 0.18), но порог не расширил — запас «стоя выше гриба»
      // всего 0.2 м (референс y = ноги+1): поляна с уклоном 1.2 м/4 м —
      // гриб склона НЕ подбирался (ни F, ни промпта). Грибы растут
      // ТОЛЬКО на рельефе (крыш/потолков нет) — для них вертикаль
      // мягкая (2.4 м), «сквозь потолок» невозможно по построению
      const isShroom = e.item.kind === 'heal' && e.item.id === 'mushroom'
      if (dy > (isShroom ? 2.4 : 1.2)) continue
      const d = dx * dx + dz * dz
      if (d < bestD) { bestD = d; best = e }
    }
    return best
  }

  /** v48: материалы лута — dispose при смене матча (по образцу
   * Airdrop; геометрию снимает общий traverse в game.dispose) */
  dispose() {
    for (const m of this.mats.values()) m.dispose()
    this.mats.clear()
    for (const m of this.ringMats.values()) m.dispose()
    this.ringMats.clear()
  }
}

// ------------------------------------------------------------
// Аирдроп: ящик на парашюте, красный дым
// ------------------------------------------------------------
export class Airdrop {
  crate: THREE.Mesh
  chute: THREE.Mesh
  beam: THREE.Mesh
  pos: THREE.Vector3
  landed = false
  opened = false
  contents: LootItem[] = []

  constructor(scene: THREE.Scene, x: number, z: number, groundY: number, rand: () => number, startY = 300) {
    // v18 «БАРРАЖ»: ящик стартует с высоты пролёта транспортника (240 м)
    this.pos = new THREE.Vector3(x, startY, z)
    const crateGeo = new THREE.BoxGeometry(1.6, 1.3, 1.6)
    const crateMat = crateDropMat() // v193: рифлёный металл (фото) вместо плоского красного
    this.crate = new THREE.Mesh(crateGeo, crateMat)
    this.crate.position.copy(this.pos)
    scene.add(this.crate)

    const chuteGeo = new THREE.SphereGeometry(3.2, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2)
    const chuteMat = new THREE.MeshLambertMaterial({ color: 0xdd5544, side: THREE.DoubleSide })
    this.chute = new THREE.Mesh(chuteGeo, chuteMat)
    this.chute.position.copy(this.pos).add(new THREE.Vector3(0, 5, 0))
    scene.add(this.chute)

    // красный световой столб
    const beamGeo = new THREE.CylinderGeometry(1.2, 1.2, 160, 8, 1, true)
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
    this.beam = new THREE.Mesh(beamGeo, beamMat)
    this.beam.position.set(x, groundY + 80, z)
    scene.add(this.beam)

    // топовый лут: шанс на тяжёлую снайперку «Арктика»
    // v16: + ПП-19 «БИЗОН» в пул призов
    // v22: + СВД-63 «ТАЙГА» — самозарядная снайперка
    // v23 «ГОРН»: 16% — РПГ-7 (ракеты в комплекте). Обычные лут-таблицы
    // его НЕ содержат: гранатомёт — эксклюзив аирдропа
    let wid: string
    if (rand() < 0.16) {
      wid = 'rpg7'
      this.contents.push({ kind: 'weapon', id: wid, amount: 0, weaponDef: WEAPONS[wid] })
      this.contents.push({ kind: 'ammo', id: 'rocket', amount: 3 + Math.floor(rand() * 3) })
    } else {
      const topWeapons = rand() < 0.38 ? ['awm'] : ['kar98', 'sks', 'm416', 'akm', 'rpk', 'vss', 'bizon', 'svd']
      wid = topWeapons[Math.floor(rand() * topWeapons.length)]
      this.contents.push({ kind: 'weapon', id: wid, amount: 0, weaponDef: WEAPONS[wid] })
      const w = WEAPONS[wid]
      if (w.ammo) this.contents.push({ kind: 'ammo', id: w.ammo, amount: w.ammo === '300mag' ? 20 : 40 })
    }
    this.contents.push({ kind: 'vest', id: 'vest3', amount: 0 })
    this.contents.push({ kind: 'helmet', id: 'helm3', amount: 0 })
    this.contents.push({ kind: 'heal', id: 'medkit', amount: 1 })
    // модули военного класса — приятный бонус
    const attPool = ['scope4x', 'extmag', 'suppressor', 'compensator']
    this.contents.push({ kind: 'attach', id: attPool[Math.floor(rand() * attPool.length)], amount: 0 })
    if (rand() < 0.5) this.contents.push({ kind: 'molotov', id: 'molotov', amount: 2 })
    // v37 «ЗАПАДНЯ»: мины — стратегическая начинка аирдропа
    // (охота на тех, кто поедет за ящиком на машине)
    if (rand() < 0.55) this.contents.push({ kind: 'mine', id: 'mine', amount: 2 })
    // v38 «СОВА»: ночная оптика — полувековой шанс в ящике
    // (кто возьмёт — встретит финальные круги во всеоружии)
    if (rand() < 0.5) this.contents.push({ kind: 'pnv', id: 'pnv', amount: 0 })
  }

  update(dt: number, groundY: number): boolean {
    if (this.landed) return false
    // v18: парашют раскрылся — падение 10 м/с (было 8.5: с высоты
    // транспортника ящик шёл бы до земли слишком долго)
    this.pos.y -= dt * 10
    if (this.pos.y <= groundY + 0.65) {
      this.pos.y = groundY + 0.65
      this.landed = true
      this.chute.visible = false
    }
    this.crate.position.copy(this.pos)
    this.chute.position.copy(this.pos).add(new THREE.Vector3(0, 5, 0))
    this.crate.rotation.y += dt * 0.3
    return true
  }

  dispose(scene: THREE.Scene) {
    // v15 БАГФИКС «утечка GPU»: диспозим геометрии/материалы явно —
    // scene.remove не освобождает буферы, а общий traverse в
    // game.dispose() эти меши уже не видит
    const geos = new Set<THREE.BufferGeometry>()
    const mats = new Set<THREE.Material>()
    for (const obj of [this.crate, this.chute, this.beam]) {
      if (!obj) continue
      obj.traverse(o => {
        const m = o as THREE.Mesh
        if (m.geometry) geos.add(m.geometry)
        const mm = m.material as THREE.Material | THREE.Material[] | undefined
        if (Array.isArray(mm)) mm.forEach(x => mats.add(x))
        else if (mm) mats.add(mm)
      })
      scene.remove(obj)
    }
    for (const g of geos) g.dispose()
    for (const m of mats) m.dispose()
  }
}
