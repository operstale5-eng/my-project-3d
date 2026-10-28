// ============================================================
// Мир: остров, рельеф, города, здания, дороги, деревья, скалы
// Процедурная генерация (оригинальная), фиксированный seed
// ============================================================

import * as THREE from 'three'
import { createNoise2D } from 'simplex-noise'
import { MAP_SIZE, ISLAND_RADIUS, type LootTier } from './constants'

export interface Collider {
  kind: 'box' | 'cylinder'
  // box: центр + полуразмеры; cylinder: центр + радиус
  cx: number; cz: number; y0: number; y1: number
  hx?: number; hz?: number
  r?: number
}

export interface LootSpot {
  x: number; z: number; y: number
  tier: LootTier
  inside: boolean       // внутри здания
}

export interface Town {
  name: string
  x: number; z: number
  radius: number
  tier: LootTier
  buildings: Building[]
}

export interface Building {
  cx: number; cz: number
  w: number; d: number; h: number
  rot: number
  doorSide: 0 | 1 | 2 | 3
  twoStory: boolean
}

// ------------------------------------------------------------
// Пространственная сетка коллайдеров (для быстрых запросов)
// ------------------------------------------------------------
const CELL = 40
let colliderGrid: Map<number, Collider[]> = new Map()

function buildGrid(colliders: Collider[]) {
  colliderGrid = new Map()
  for (const c of colliders) {
    const ext = (c.hx ?? c.r ?? 0.5) + 2
    const gx0 = Math.floor((c.cx - ext) / CELL), gx1 = Math.floor((c.cx + ext) / CELL)
    const gz0 = Math.floor((c.cz - ext) / CELL), gz1 = Math.floor((c.cz + ext) / CELL)
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const key = (gx + 50) * 1000 + (gz + 50)
        let arr = colliderGrid.get(key)
        if (!arr) { arr = []; colliderGrid.set(key, arr) }
        arr.push(c)
      }
    }
  }
}

export function collidersNear(x: number, z: number): Collider[] {
  const key = (Math.floor(x / CELL) + 50) * 1000 + (Math.floor(z / CELL) + 50)
  return colliderGrid.get(key) ?? []
}

// ------------------------------------------------------------
// Рельеф
// ------------------------------------------------------------
const noise2D = createNoise2D(() => 999)

export function terrainHeight(x: number, z: number): number {
  const dist = Math.sqrt(x * x + z * z)
  // падение к воде за границей острова
  const falloff = Math.max(0, 1 - Math.pow(dist / ISLAND_RADIUS, 3))
  let h = 0
  h += noise2D(x * 0.0016, z * 0.0016) * 26
  h += noise2D(x * 0.006 + 100, z * 0.006 + 100) * 7
  h += noise2D(x * 0.02 + 500, z * 0.02 + 500) * 1.6
  h = h * falloff
  h += falloff * 6 // базовая высота суши
  // плоские пляжи у воды
  if (h < 2.2 && h > 0) h = Math.min(h, 2.2 * Math.max(0, h / 2.2 + 0.15))
  // сглаживание города — флейт зоны
  for (const t of TOWNS_LAYOUT) {
    const d = Math.sqrt((x - t.x) ** 2 + (z - t.z) ** 2)
    if (d < t.flat) {
      const k = Math.min(1, (t.flat - d) / (t.flat * 0.45))
      h = h * (1 - k) + t.baseH * k
    }
  }
  return Math.max(0, h)
}

export interface TownLayout {
  name: string; x: number; z: number; flat: number; baseH: number
  tier: LootTier; buildingCount: number; radius: number
}

export const TOWNS_LAYOUT: TownLayout[] = [
  { name: 'КАМЕНКА', x: -520, z: 480, flat: 130, baseH: 8, tier: 'common', buildingCount: 8, radius: 85 },
  { name: 'ПРИМОРСК', x: -430, z: -380, flat: 150, baseH: 10, tier: 'mid', buildingCount: 12, radius: 105 },
  { name: 'ДУБКИ', x: 430, z: -430, flat: 130, baseH: 14, tier: 'common', buildingCount: 9, radius: 90 },
  { name: 'ЖЕЛЕЗНОГОРСК', x: 350, z: 380, flat: 160, baseH: 12, tier: 'mid', buildingCount: 13, radius: 110 },
  { name: 'ЦЕНТРАЛЬНЫЙ', x: 0, z: 0, flat: 170, baseH: 22, tier: 'mid', buildingCount: 11, radius: 115 },
  { name: 'ФЕРМА ЗАРЕЧЬЕ', x: 40, z: 180, flat: 100, baseH: 18, tier: 'common', buildingCount: 6, radius: 70 },
  { name: 'ВОЕННАЯ БАЗА «ЩИТ»', x: 60, z: -140, flat: 190, baseH: 26, tier: 'military', buildingCount: 8, radius: 120 },
]

export function isWater(x: number, z: number): boolean {
  return terrainHeight(x, z) <= 0.15
}

// ------------------------------------------------------------
// Города: детерминированная раскладка зданий
// ------------------------------------------------------------
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function generateTowns(): Town[] {
  const towns: Town[] = []
  let seed = 1234
  for (const layout of TOWNS_LAYOUT) {
    const rand = mulberry32(seed++)
    const buildings: Building[] = []
    const placed: { x: number; z: number; r: number }[] = []
    let attempts = 0
    while (buildings.length < layout.buildingCount && attempts < 300) {
      attempts++
      const ang = rand() * Math.PI * 2
      const dist = 18 + rand() * (layout.radius - 20)
      const bx = layout.x + Math.cos(ang) * dist
      const bz = layout.z + Math.sin(ang) * dist
      const w = 7 + rand() * 6
      const d = 6 + rand() * 5
      const h = 3.4 + rand() * 1.4
      // не пересекается ли
      let ok = true
      for (const p of placed) {
        if (Math.hypot(p.x - bx, p.z - bz) < p.r + Math.max(w, d) + 4) { ok = false; break }
      }
      if (!ok) continue
      placed.push({ x: bx, z: bz, r: Math.max(w, d) })
      buildings.push({
        cx: bx, cz: bz, w, d, h,
        rot: 0,
        doorSide: Math.floor(rand() * 4) as 0 | 1 | 2 | 3,
        twoStory: false,
      })
    }
    towns.push({ name: layout.name, x: layout.x, z: layout.z, radius: layout.radius, tier: layout.tier, buildings })
  }
  return towns
}

// ------------------------------------------------------------
// Построение сцены
// ------------------------------------------------------------
export interface WorldData {
  colliders: Collider[]
  lootSpots: LootSpot[]
  towns: Town[]
  minimapImage: HTMLCanvasElement
  terrainMesh: THREE.Mesh
  waterMesh: THREE.Mesh
  roads: THREE.Group
}

export function buildWorld(scene: THREE.Scene, quality: 'low' | 'high'): WorldData {
  const colliders: Collider[] = []
  const lootSpots: LootSpot[] = []
  const towns = generateTowns()

  // ---------- Рельеф ----------
  const SEG = quality === 'high' ? 144 : 96
  const geo = new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE, SEG, SEG)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const colors = new Float32Array(pos.count * 3)
  const cSand = new THREE.Color(0xc2b280)
  const cGrass = new THREE.Color(0x5d7a44)
  const cGrass2 = new THREE.Color(0x6d8a4e)
  const cDirt = new THREE.Color(0x8a7355)
  const cRock = new THREE.Color(0x8d8d8d)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i)
    const h = terrainHeight(x, z)
    pos.setY(i, h)
    let c: THREE.Color
    if (h < 2.4) c = cSand
    else if (h > 30) c = cRock
    else {
      const n = noise2D(x * 0.01, z * 0.01)
      c = n > 0.25 ? cGrass2 : n < -0.45 ? cDirt : cGrass
      if (h > 24) c = c.clone().lerp(cRock, (h - 24) / 8)
    }
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  const terrainMat = new THREE.MeshLambertMaterial({ vertexColors: true })
  const terrainMesh = new THREE.Mesh(geo, terrainMat)
  terrainMesh.receiveShadow = quality === 'high'
  scene.add(terrainMesh)

  // ---------- Вода ----------
  const waterGeo = new THREE.PlaneGeometry(MAP_SIZE * 3, MAP_SIZE * 3)
  waterGeo.rotateX(-Math.PI / 2)
  const waterMesh = new THREE.Mesh(waterGeo, new THREE.MeshLambertMaterial({ color: 0x3a6b8c, transparent: true, opacity: 0.92 }))
  waterMesh.position.y = 0.0
  scene.add(waterMesh)

  // ---------- Дороги (полоса между городами) ----------
  const roads = new THREE.Group()
  const roadMat = new THREE.MeshLambertMaterial({ color: 0x55503f })
  const roadLinks: [TownLayout, TownLayout][] = [
    [TOWNS_LAYOUT[0], TOWNS_LAYOUT[4]],
    [TOWNS_LAYOUT[1], TOWNS_LAYOUT[4]],
    [TOWNS_LAYOUT[2], TOWNS_LAYOUT[4]],
    [TOWNS_LAYOUT[3], TOWNS_LAYOUT[4]],
    [TOWNS_LAYOUT[6], TOWNS_LAYOUT[4]],
    [TOWNS_LAYOUT[5], TOWNS_LAYOUT[4]],
  ]
  for (const [a, b] of roadLinks) {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 14)
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps, t1 = (i + 1) / steps
      const x0 = a.x + (b.x - a.x) * t0, z0 = a.z + (b.z - a.z) * t0
      const x1 = a.x + (b.x - a.x) * t1, z1 = a.z + (b.z - a.z) * t1
      const segGeo = new THREE.PlaneGeometry(Math.hypot(x1 - x0, z1 - z0) + 1.5, 7)
      segGeo.rotateX(-Math.PI / 2)
      const mid = new THREE.Mesh(segGeo, roadMat)
      mid.position.set((x0 + x1) / 2, terrainHeight((x0 + x1) / 2, (z0 + z1) / 2) + 0.06, (z0 + z1) / 2)
      mid.rotation.y = -Math.atan2(z1 - z0, x1 - x0)
      roads.add(mid)
    }
  }
  scene.add(roads)

  // ---------- Здания ----------
  const wallMat = new THREE.MeshLambertMaterial({ color: 0x9c917d })
  const wallMat2 = new THREE.MeshLambertMaterial({ color: 0x8c8168 })
  const roofMat = new THREE.MeshLambertMaterial({ color: 0x6b5b4a })
  const boxGeo = new THREE.BoxGeometry(1, 1, 1)

  function addWall(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, rotY: number, mat: THREE.Material) {
    const m = new THREE.Mesh(boxGeo, mat)
    m.scale.set(sx, sy, sz)
    m.position.set(cx, cy, cz)
    m.rotation.y = rotY
    m.castShadow = quality === 'high'
    m.receiveShadow = quality === 'high'
    scene.add(m)
    // AABB коллайдер (по оси, rot кратен 90°)
    const swap = Math.abs(Math.sin(rotY)) > 0.5
    const hx = swap ? sz / 2 : sx / 2
    const hz = swap ? sx / 2 : sz / 2
    colliders.push({ kind: 'box', cx, cz, y0: cy - sy / 2, y1: cy + sy / 2, hx, hz })
  }

  function buildHouse(b: Building, baseY: number) {
    const { cx, cz, w, d, h, rot, doorSide } = b
    const T = 0.35 // толщина стен
    const y0 = baseY
    // 4 стены, одна с проёмом двери (два сегмента + перемычка)
    const sides = [
      { dx: 0, dz: -d / 2, sx: w, sz: T }, // север
      { dx: w / 2, dz: 0, sx: T, sz: d },  // восток
      { dx: 0, dz: d / 2, sx: w, sz: T },  // юг
      { dx: -w / 2, dz: 0, sx: T, sz: d }, // запад
    ]
    sides.forEach((sd, idx) => {
      const isDoor = idx === doorSide
      const wx = cx + sd.dx, wz = cz + sd.dz
      if (isDoor) {
        const doorW = 1.6
        if (sd.sx > sd.sz) { // горизонтальная стена
          const segW = (sd.sx - doorW) / 2
          addWall(wx - (doorW / 2 + segW / 2), y0 + h / 2, wz, segW, h, T, rot, wallMat)
          addWall(wx + (doorW / 2 + segW / 2), y0 + h / 2, wz, segW, h, T, rot, wallMat)
          addWall(wx, y0 + h - 0.45, wz, doorW, 0.9, T, rot, wallMat)
        } else {
          const segW = (sd.sz - doorW) / 2
          addWall(wx, y0 + h / 2, wz - (doorW / 2 + segW / 2), T, h, segW, rot, wallMat)
          addWall(wx, y0 + h / 2, wz + (doorW / 2 + segW / 2), T, h, segW, rot, wallMat)
          addWall(wx, y0 + h - 0.45, wz, T, 0.9, doorW, rot, wallMat)
        }
      } else {
        addWall(wx, y0 + h / 2, wz, sd.sx, h, sd.sz, rot, wallMat)
      }
    })
    // крыша
    const floor = new THREE.Mesh(boxGeo, roofMat)
    floor.scale.set(w + 0.6, 0.3, d + 0.6)
    floor.position.set(cx, y0 + h, cz)
    floor.rotation.y = rot
    floor.castShadow = quality === 'high'
    floor.receiveShadow = quality === 'high'
    scene.add(floor)
    colliders.push({ kind: 'box', cx, cz, y0: y0 + h - 0.15, y1: y0 + h + 0.15, hx: (w + 0.6) / 2, hz: (d + 0.6) / 2 })
    // лут внутри
    const innerCount = b.twoStory ? 4 : 2 + Math.floor(Math.random() * 2)
    for (let i = 0; i < innerCount; i++) {
      const rx = cx + (Math.random() - 0.5) * (w - 2)
      const rz = cz + (Math.random() - 0.5) * (d - 2)
      lootSpots.push({ x: rx, z: rz, y: baseY + 0.25, tier: tierOf(townTierOf(b)), inside: true })
    }
  }

  function townTierOf(b: Building): LootTier {
    for (const t of towns) {
      if (Math.hypot(t.x - b.cx, t.z - b.cz) < t.radius + 30) return t.tier
    }
    return 'common'
  }
  function tierOf(t: LootTier): LootTier { return t }

  for (const t of towns) {
    for (const b of t.buildings) {
      const baseY = terrainHeight(b.cx, b.cz)
      buildHouse(b, baseY)
      // лут во дворе
      if (Math.random() < 0.5) {
        const ang = Math.random() * Math.PI * 2
        lootSpots.push({
          x: b.cx + Math.cos(ang) * (b.w + 3), z: b.cz + Math.sin(ang) * (b.d + 3),
          y: terrainHeight(b.cx + Math.cos(ang) * (b.w + 3), b.cz + Math.sin(ang) * (b.d + 3)) + 0.25,
          tier: t.tier, inside: false,
        })
      }
    }
  }

  // Военная база — забор
  const mil = towns[6]
  if (mil && mil.tier === 'military') {
    const R = 95
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 24) {
      const fx = mil.x + Math.cos(a) * R
      const fz = mil.z + Math.sin(a) * R
      const fy = terrainHeight(fx, fz)
      if (fy < 1) continue
      const fence = new THREE.Mesh(boxGeo, wallMat2)
      fence.scale.set(6, 2.2, 0.25)
      fence.position.set(fx, fy + 1.1, fz)
      fence.rotation.y = -a + Math.PI / 2
      scene.add(fence)
    }
  }

  // ---------- Деревья (инстансинг) ----------
  const treeCount = quality === 'high' ? 700 : 420
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.4, 4.2, 5)
  const crownGeo = new THREE.ConeGeometry(2.4, 6, 6)
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2f })
  const crownMat = new THREE.MeshLambertMaterial({ color: 0x3d5c2e })
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount)
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount)
  const m4 = new THREE.Matrix4()
  let placedTrees = 0
  let guard = 0
  while (placedTrees < treeCount && guard < treeCount * 8) {
    guard++
    const x = (Math.random() - 0.5) * MAP_SIZE * 0.92
    const z = (Math.random() - 0.5) * MAP_SIZE * 0.92
    const h = terrainHeight(x, z)
    if (h < 3 || h > 34) continue
    // не в городе
    let inTown = false
    for (const t of towns) {
      if (Math.hypot(x - t.x, z - t.z) < t.radius + 12) { inTown = true; break }
    }
    if (inTown) continue
    // не на дороге
    let onRoad = false
    for (const [a, b] of roadLinks) {
      const abx = b.x - a.x, abz = b.z - a.z
      const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz)))
      if (Math.hypot(x - (a.x + abx * t), z - (a.z + abz * t)) < 7) { onRoad = true; break }
    }
    if (onRoad) continue
    const s = 0.8 + Math.random() * 0.6
    m4.makeScale(s, s, s).setPosition(x, h + 2.1 * s, z)
    trunks.setMatrixAt(placedTrees, m4)
    m4.makeScale(s, s, s).setPosition(x, h + 4.2 * s + 2.4 * s, z)
    crowns.setMatrixAt(placedTrees, m4)
    colliders.push({ kind: 'cylinder', cx: x, cz: z, y0: h, y1: h + 5, r: 0.45 * s + 0.15 })
    placedTrees++
  }
  trunks.count = placedTrees
  crowns.count = placedTrees
  trunks.castShadow = quality === 'high'
  crowns.castShadow = quality === 'high'
  scene.add(trunks); scene.add(crowns)

  // ---------- Камни ----------
  const rockCount = quality === 'high' ? 140 : 80
  const rockGeo = new THREE.DodecahedronGeometry(1.4, 0)
  const rockMat = new THREE.MeshLambertMaterial({ color: 0x7d7d7d })
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount)
  let placedRocks = 0
  guard = 0
  while (placedRocks < rockCount && guard < rockCount * 8) {
    guard++
    const x = (Math.random() - 0.5) * MAP_SIZE * 0.95
    const z = (Math.random() - 0.5) * MAP_SIZE * 0.95
    const h = terrainHeight(x, z)
    if (h < 2.5) continue
    let inTown = false
    for (const t of towns) {
      if (Math.hypot(x - t.x, z - t.z) < t.radius) { inTown = true; break }
    }
    if (inTown) continue
    const s = 0.7 + Math.random() * 1.8
    m4.makeScale(s, s * 0.7, s).setPosition(x, h + 0.4 * s, z)
    rocks.setMatrixAt(placedRocks, m4)
    if (s > 1.6) colliders.push({ kind: 'cylinder', cx: x, cz: z, y0: h, y1: h + s, r: s * 0.9 })
    placedRocks++
  }
  rocks.count = placedRocks
  rocks.castShadow = quality === 'high'
  scene.add(rocks)

  // ---------- Дополнительный лут вокруг ----------
  const extraSpots = 130
  let placedExtra = 0
  guard = 0
  while (placedExtra < extraSpots && guard < extraSpots * 10) {
    guard++
    const x = (Math.random() - 0.5) * MAP_SIZE * 0.9
    const z = (Math.random() - 0.5) * MAP_SIZE * 0.9
    const h = terrainHeight(x, z)
    if (h < 2.5) continue
    let inTown = false
    for (const t of towns) {
      if (Math.hypot(x - t.x, z - t.z) < t.radius + 10) { inTown = true; break }
    }
    if (inTown) continue
    lootSpots.push({ x, z, y: h + 0.25, tier: 'common', inside: false })
    placedExtra++
  }

  // ---------- Сетка коллайдеров ----------
  buildGrid(colliders)

  // ---------- Карта (миникарта изображение) ----------
  const minimapImage = renderMinimap(512)

  return { colliders, lootSpots, towns, minimapImage, terrainMesh, waterMesh, roads }
}

// ------------------------------------------------------------
// Рендер карты (высот → цвета), для миникарты и большой карты
// ------------------------------------------------------------
export function renderMinimap(size: number): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = size; cv.height = size
  const g = cv.getContext('2d')!
  const img = g.createImageData(size, size)
  const scale = MAP_SIZE / size
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (px - size / 2) * scale
      const z = (py - size / 2) * scale
      const h = terrainHeight(x, z)
      let r: number, gg: number, b: number
      if (h <= 0.15) {
        const deep = Math.min(1, Math.hypot(x, z) / ISLAND_RADIUS - 0.95)
        r = 46 + deep * 10; gg = 94 - deep * 20; b = 128 - deep * 30
      } else if (h < 2.4) { r = 186; gg = 168; b = 122 }
      else if (h > 30) { r = 132; gg = 132; b = 132 }
      else {
        const t = h / 30
        r = 88 + t * 40; gg = 118 - t * 20; b = 66
        const n = noise2D(x * 0.01, z * 0.01)
        if (n < -0.45) { r = 138; gg = 115; b = 85 }
      }
      const idx = (py * size + px) * 4
      img.data[idx] = r; img.data[idx + 1] = gg; img.data[idx + 2] = b; img.data[idx + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  // города — подписи и точки
  g.fillStyle = 'rgba(255,255,255,0.9)'
  g.strokeStyle = 'rgba(255,255,255,0.5)'
  g.lineWidth = 1
  for (const t of TOWNS_LAYOUT) {
    const px = t.x / MAP_SIZE * size + size / 2
    const py = t.z / MAP_SIZE * size + size / 2
    g.fillStyle = t.tier === 'military' ? '#e0b040' : 'rgba(255,255,255,0.85)'
    g.beginPath(); g.arc(px, py, t.tier === 'military' ? 5 : 3.5, 0, Math.PI * 2); g.fill()
    g.font = `${t.tier === 'military' ? 'bold ' : ''}${Math.max(8, size / 56)}px Arial`
    g.fillStyle = 'rgba(255,255,255,0.95)'
    g.textAlign = 'center'
    g.fillText(t.name, px, py - 7)
  }
  // дороги
  g.strokeStyle = 'rgba(200,190,170,0.55)'
  g.lineWidth = Math.max(1.5, size / 256)
  for (const [a, b] of [
    [TOWNS_LAYOUT[0], TOWNS_LAYOUT[4]], [TOWNS_LAYOUT[1], TOWNS_LAYOUT[4]],
    [TOWNS_LAYOUT[2], TOWNS_LAYOUT[4]], [TOWNS_LAYOUT[3], TOWNS_LAYOUT[4]],
    [TOWNS_LAYOUT[6], TOWNS_LAYOUT[4]], [TOWNS_LAYOUT[5], TOWNS_LAYOUT[4]],
  ] as [TownLayout, TownLayout][]) {
    g.beginPath()
    g.moveTo(a.x / MAP_SIZE * size + size / 2, a.z / MAP_SIZE * size + size / 2)
    g.lineTo(b.x / MAP_SIZE * size + size / 2, b.z / MAP_SIZE * size + size / 2)
    g.stroke()
  }
  return cv
}

// ------------------------------------------------------------
// Коллизии: выталкивание из AABB / цилиндров (через сетку)
// ------------------------------------------------------------
export function resolveCollisions(
  pos: THREE.Vector3, radius: number, height: number,
  feetY: number,
): { hit: boolean; groundY: number } {
  let hit = false
  const groundY = terrainHeight(pos.x, pos.z)
  for (const c of collidersNear(pos.x, pos.z)) {
    if (c.kind === 'box') {
      const hx = c.hx!, hz = c.hz!
      const px = pos.x - c.cx, pz = pos.z - c.cz
      // пересечение по вертикали с телом (ноги..голова)
      if (feetY + height < c.y0 || feetY > c.y1 - 0.05) {
        // можем стоять на крыше
        continue
      }
      const dx = px - Math.max(-hx, Math.min(hx, px))
      const dz = pz - Math.max(-hz, Math.min(hz, pz))
      const distSq = dx * dx + dz * dz
      if (distSq < radius * radius) {
        // стоит на крыше?
        if (c.y1 <= feetY + 0.45 && c.y1 > groundY) {
          // стоим сверху — не выталкиваем (обработает groundY ниже)
          continue
        }
        hit = true
        if (distSq > 0.000001) {
          const dist = Math.sqrt(distSq)
          const push = (radius - dist) / dist
          pos.x += dx * push
          pos.z += dz * push
        } else {
          // внутри — толкаем к ближайшей грани
          const ox = hx - Math.abs(px), oz = hz - Math.abs(pz)
          if (ox < oz) pos.x += Math.sign(px || 1) * (ox + radius)
          else pos.z += Math.sign(pz || 1) * (oz + radius)
        }
      }
    } else {
      const r = c.r! + radius
      const dx = pos.x - c.cx, dz = pos.z - c.cz
      const distSq = dx * dx + dz * dz
      if (distSq < r * r && feetY < c.y1 && feetY + height > c.y0) {
        hit = true
        const dist = Math.max(0.001, Math.sqrt(distSq))
        pos.x += dx / dist * (r - dist)
        pos.z += dz / dist * (r - dist)
      }
    }
  }
  return { hit, groundY }
}

// Высота "пола" с учётом крыш
export function floorHeight(x: number, z: number, feetY: number): number {
  let best = terrainHeight(x, z)
  for (const c of collidersNear(x, z)) {
    if (c.kind !== 'box') continue
    const hx = c.hx!, hz = c.hz!
    if (Math.abs(x - c.cx) < hx && Math.abs(z - c.cz) < hz) {
      if (c.y1 <= feetY + 0.55 && c.y1 > best) best = c.y1
    }
  }
  return best
}
