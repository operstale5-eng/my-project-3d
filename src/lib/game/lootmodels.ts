// ============================================================
// lootmodels.ts — v234 «ЛУТ КАК В БОЛЬШИХ BR»: массовый лут
// больше НЕ цветной бокс. Принцип (PUBG/APEX): узнаваемый
// силуэт + цветовой код калибра + читаемый масштаб предмета.
// Бинт — рулон, аптечка — кейс с крестом, патроны — пачка с
// торчащими пулями, жилет — разгрузка с пластинами, шлем —
// каска с ремешком, энергетик — банка, дым — цилиндр с полосой.
// Процедурные (без GLB) — грузятся мгновенно, не зависят от
// сети, draw call один на предмет (Lambert, без текстур).
// ============================================================

import * as THREE from 'three'
import type { AmmoType } from './constants'

// материалы кэшируются (матч = сотни предметов)
const matCache = new Map<number, THREE.MeshLambertMaterial>()
export function lm(color: number): THREE.MeshLambertMaterial {
  let m = matCache.get(color)
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color, emissive: new THREE.Color(color).multiplyScalar(0.16) })
    matCache.set(color, m)
  }
  return m
}
function bx(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
  b.position.set(x, y, z)
  return b
}
function cy(rT: number, rB: number, h: number, mat: THREE.Material, seg = 10, x = 0, y = 0, z = 0): THREE.Mesh {
  const c = new THREE.Mesh(new THREE.CylinderGeometry(rT, rB, h, seg), mat)
  c.position.set(x, y, z)
  return c
}

// ---------- ПАТРОНЫ: пачка с торчащими пулями ----------
// калибр → (ширина пачки, цвет пачки, цвет носика, патронов видно)
const AMMO_PACK_STYLE: Record<string, { w: number; pack: number; tip: number; n: number; r: number; len: number }> = {
  '9mm':   { w: 0.16, pack: 0x6a6252, tip: 0xc9a227, n: 4, r: 0.007, len: 0.03 },
  '45acp': { w: 0.18, pack: 0x7a6a4a, tip: 0xc9a227, n: 3, r: 0.009, len: 0.032 },
  '556':   { w: 0.17, pack: 0x4f6b4a, tip: 0xc98247, n: 4, r: 0.006, len: 0.05 },
  '545':   { w: 0.17, pack: 0x5a6b3f, tip: 0xc98247, n: 4, r: 0.006, len: 0.05 },
  '762':   { w: 0.19, pack: 0x6b4f3f, tip: 0xc98247, n: 3, r: 0.007, len: 0.054 },
  '939':   { w: 0.17, pack: 0x3f4f6b, tip: 0x8a9ac0, n: 4, r: 0.007, len: 0.05 },
  '12g':   { w: 0.2,  pack: 0x7a3a3a, tip: 0xb87333, n: 3, r: 0.0095, len: 0.05 },
  '300mag':{ w: 0.2,  pack: 0x8a4f4f, tip: 0xd06060, n: 2, r: 0.008, len: 0.06 },
  'bolt':  { w: 0.22, pack: 0x8a7a5a, tip: 0x9a7a4a, n: 3, r: 0.005, len: 0.07 },
  'flare': { w: 0.12, pack: 0xa04030, tip: 0xff5a30, n: 2, r: 0.008, len: 0.04 },
  'rocket':{ w: 0.3,  pack: 0x5a6252, tip: 0xd85818, n: 1, r: 0.02,  len: 0.1 },
}

export function buildAmmoPack(ammo: AmmoType): THREE.Group {
  const s = AMMO_PACK_STYLE[ammo] ?? AMMO_PACK_STYLE['9mm']
  const g = new THREE.Group()
  // картонная пачка (лежит плашмя)
  const packH = ammo === '12g' ? 0.07 : 0.055
  const pack = bx(s.w, packH, s.w * 0.62, lm(s.pack), 0, packH / 2, 0)
  g.add(pack)
  // верхний клапан темнее — читается как упаковка
  g.add(bx(s.w + 0.004, 0.012, s.w * 0.62 + 0.004, lm(0x3a352a), 0, packH - 0.004, 0))
  // торчащие носики: цилиндрики в ряд (узнаваемость «патроны»)
  const rowN = s.n
  for (let i = 0; i < rowN; i++) {
    const off = (i - (rowN - 1) / 2) * (s.r * 2 + 0.004)
    const cart = cy(s.r, s.r, s.len, lm(0xb8912f), 6, off, packH + s.len / 2 - 0.008, s.w * 0.12)
    g.add(cart)
    const tip = cy(s.r * 0.7, s.r, 0.012, lm(s.tip), 6, off, packH + s.len - 0.006, s.w * 0.12)
    g.add(tip)
  }
  // цветовая метка калибра на боку пачки (цвет как на минимапе)
  const stripe = bx(s.w + 0.005, 0.016, 0.008, lm(s.tip), 0, packH * 0.55, s.w * 0.315)
  g.add(stripe)
  g.rotation.z = 0.06 // лёгкий наклон — «выронили», не по линеечке
  return g
}

// ---------- БИНТ: рулон белого бинта ----------
export function buildBandage(): THREE.Group {
  const g = new THREE.Group()
  const white = lm(0xe8e2d2)
  // сам рулон (лежит на боку)
  const roll = cy(0.052, 0.052, 0.1, white, 14)
  roll.rotation.z = Math.PI / 2
  roll.position.y = 0.052
  g.add(roll)
  // отверстие рулона
  const hole = cy(0.02, 0.02, 0.104, lm(0xb8b2a2), 10)
  hole.rotation.z = Math.PI / 2
  hole.position.y = 0.052
  g.add(hole)
  // свободный конец бинта — «хвост» вдоль земли
  const tail = bx(0.13, 0.008, 0.05, white, 0.1, 0.004, 0.02)
  tail.rotation.y = -0.35
  g.add(tail)
  // v234-4: КРУПНАЯ красная метка-крест на торце (мелкая не
  // читалась — «туалетная бумага»); плюс вторая на боку
  g.add(bx(0.006, 0.052, 0.018, lm(0xc23a30), -0.052, 0.052, 0))
  g.add(bx(0.006, 0.018, 0.052, lm(0xc23a30), -0.052, 0.052, 0))
  g.add(bx(0.09, 0.014, 0.006, lm(0xc23a30), 0, 0.052, 0.054))
  return g
}

// ---------- АПТЕЧКА: кейс с красным крестом ----------
export function buildFirstaid(color = 0xd05050): THREE.Group {
  const g = new THREE.Group()
  const shell = lm(color)
  const white = lm(0xe8e4dc)
  const red = lm(0xe83030)
  // корпус-кейс (полукруглый верх)
  g.add(bx(0.3, 0.12, 0.2, shell, 0, 0.06, 0))
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.3, 12, 1, false, 0, Math.PI), shell)
  dome.rotation.z = Math.PI / 2
  dome.scale.set(1, 0.45, 1)
  dome.position.y = 0.12
  g.add(dome)
  // белая крышка-полоса
  g.add(bx(0.306, 0.02, 0.206, white, 0, 0.1, 0))
  // v234-2: КРУПНЫЙ белый круг-медальон с красным крестом —
  // читается с расстояния (VLM: «креста не видно»)
  g.add(cy(0.055, 0.055, 0.006, white, 14, 0, 0.121, 0.09))
  g.add(bx(0.075, 0.007, 0.022, red, 0, 0.125, 0.092))
  g.add(bx(0.022, 0.007, 0.075, red, 0, 0.125, 0.092))
  // и на боку — второй крест поменьше
  g.add(bx(0.06, 0.007, 0.02, red, 0, 0.07, 0.103))
  g.add(bx(0.02, 0.007, 0.06, red, 0, 0.07, 0.103))
  // защёлки по бокам
  g.add(bx(0.024, 0.03, 0.03, lm(0x8a8f94), 0.1, 0.08, 0.105))
  g.add(bx(0.024, 0.03, 0.03, lm(0x8a8f94), -0.1, 0.08, 0.105))
  return g
}

// ---------- МЕДПАКЕТ: армейская сумка ----------
export function buildMedkit(): THREE.Group {
  const g = new THREE.Group()
  const olive = lm(0x5a6647)
  g.add(bx(0.26, 0.1, 0.18, olive, 0, 0.05, 0))
  // клапан сверху
  g.add(bx(0.27, 0.03, 0.19, lm(0x49543a), 0, 0.11, 0))
  // ручка
  const h = cy(0.012, 0.012, 0.09, lm(0x3a4230), 8)
  h.rotation.z = Math.PI / 2
  h.position.y = 0.14
  g.add(h)
  // белый крест на клапане
  g.add(bx(0.07, 0.008, 0.02, lm(0xe8e4dc), 0, 0.127, 0.06))
  g.add(bx(0.02, 0.008, 0.07, lm(0xe8e4dc), 0, 0.127, 0.06))
  // пряжка спереди
  g.add(bx(0.05, 0.025, 0.015, lm(0x2a2f24), 0, 0.08, 0.095))
  return g
}

// ---------- ЭНЕРГЕТИК: банка с полосой ----------
// v234-3: ярче контраст (VLM: «серо-синяя мусорная банка»):
// насыщенный синий + широкая жёлтая полоса + заметное дно
export function buildEnergy(): THREE.Group {
  const g = new THREE.Group()
  const canM = lm(0x1430a8)   // насыщенный синий
  const body = cy(0.034, 0.034, 0.16, canM, 14)
  body.position.y = 0.08
  g.add(body)
  // широкая жёлтая полоса-бренд (2/3 банки)
  const band = cy(0.035, 0.035, 0.1, lm(0xf8c818), 14)
  band.position.y = 0.082
  g.add(band)
  // сужение сверху (форма энергетика)
  const shoulder = cy(0.028, 0.034, 0.02, canM, 14)
  shoulder.position.y = 0.163
  g.add(shoulder)
  // серебристые торцы
  g.add(cy(0.03, 0.03, 0.012, lm(0xb8bec4), 14, 0, 0.176, 0))
  g.add(cy(0.035, 0.035, 0.01, lm(0x9aa0a6), 14, 0, 0.005, 0))
  // колечко
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0035, 6, 10), lm(0xb8bec4))
  ring.rotation.x = Math.PI / 2
  ring.position.y = 0.183
  g.add(ring)
  g.rotation.z = 0.14 // банка «облокотилась»
  return g
}

// ---------- ОБЕЗБОЛИВАЮЩЕЕ: пачка таблеток ----------
export function buildPainkiller(): THREE.Group {
  const g = new THREE.Group()
  const pack = lm(0xd8b840)
  // плоская пачка (лежит)
  g.add(bx(0.14, 0.035, 0.1, pack, 0, 0.018, 0))
  // блистер сверху — сетка «пузырьков»
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 3; j++) {
      const pill = cy(0.011, 0.011, 0.006, lm(0xf0e8d0), 8, (i - 0.5) * 0.04, 0.038, (j - 1) * 0.026)
      g.add(pill)
    }
  // полоска-«рецепт»
  g.add(bx(0.142, 0.012, 0.02, lm(0xe8e4dc), 0, 0.012, 0.042))
  return g
}

// ---------- ЖИЛЕТ: разгрузка, разложенная на земле ----------
// v234-2: правка после VLM-пруфа — плоский бокс читался «кубами».
// Теперь силуэт жилета: передняя+задняя панель с промежутком
// (видно «объём на теле»), вырез ворота, подсумки-ряд на груди,
// боковые стяжки с пряжками
export function buildVest(tier: 'common' | 'mid' | 'military' = 'mid'): THREE.Group {
  const g = new THREE.Group()
  const cloth = lm(tier === 'military' ? 0x3f4a35 : tier === 'mid' ? 0x4a5440 : 0x5a5f4d)
  const plate = lm(tier === 'military' ? 0x2e3529 : 0x353d2f)
  const dark = lm(0x2a2f24)
  // две панели (перед/спина) с воздушным промежутком — читается
  // как надетый жилет, а не сплошной блок
  g.add(bx(0.32, 0.36, 0.05, cloth, 0, 0.18, 0.045))
  g.add(bx(0.32, 0.36, 0.05, cloth, 0, 0.18, -0.045))
  // плечевые лямки соединяют панели сверху (виден «ворот»)
  for (const sx of [-0.09, 0.09]) {
    g.add(bx(0.07, 0.02, 0.14, cloth, sx, 0.37, 0))
  }
  // передняя бронепластина в кармане (чуть светлее кромка)
  g.add(bx(0.2, 0.24, 0.028, plate, 0, 0.2, 0.075))
  g.add(bx(0.21, 0.02, 0.03, dark, 0, 0.32, 0.078))
  // ряд подсумков снизу передней панели (магазинные)
  for (let i = 0; i < 3; i++) {
    g.add(bx(0.07, 0.1, 0.03, dark, -0.09 + i * 0.09, 0.09, 0.072))
  }
  // боковые стяжки с пряжками (соединяют панели по бокам)
  for (const sz of [0.1, 0.26]) {
    g.add(bx(0.42, 0.03, 0.045, dark, 0, sz, 0))
    g.add(bx(0.03, 0.035, 0.05, lm(0x8a8f94), 0.17, sz, 0))
  }
  // v234-3: ОБЪЁМНЫЕ подсумки-мешки (bx-плоские не читались):
  // выпуклые короба с крышками-клапанами, чуть под углом
  for (let i = 0; i < 3; i++) {
    const px = -0.09 + i * 0.09
    const pouch = bx(0.075, 0.11, 0.055, dark, px, 0.1, 0.075)
    g.add(pouch)
    // выпуклая крышка-клапан сверху подсумка
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.037, 0.078, 10, 1, false, 0, Math.PI), cloth)
    lid.rotation.z = Math.PI / 2
    lid.rotation.y = Math.PI / 2
    lid.scale.set(1, 1, 0.72)
    lid.position.set(px, 0.152, 0.075)
    g.add(lid)
    // липучка-полоска на клапане
    g.add(bx(0.05, 0.012, 0.004, lm(0x6a7358), px, 0.152, 0.104))
  }
  // v234-3: плечевые лямки — явные толстые ремни с пряжками
  for (const sx of [-0.1, 0.1]) {
    const strap = bx(0.06, 0.03, 0.16, dark, sx, 0.375, 0)
    g.add(strap)
    g.add(bx(0.03, 0.036, 0.03, lm(0x8a8f94), sx, 0.375, 0.06))
  }
  g.rotation.y = 0.5
  g.rotation.z = 0.04
  return g
}

// ---------- ШЛЕМ: каска ----------
export function buildHelmet(tier: 'common' | 'mid' | 'military' = 'mid'): THREE.Group {
  const g = new THREE.Group()
  const color = tier === 'military' ? 0x3a4432 : tier === 'mid' ? 0x4a5240 : 0x5c6350
  const shellM = lm(color)
  // купол (лежит набок — сразу видно «шлем», не мяч)
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), shellM)
  dome.rotation.z = Math.PI / 2.2
  dome.position.y = 0.1
  g.add(dome)
  // кромка
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.012, 8, 16), shellM)
  rim.rotation.x = Math.PI / 2
  rim.rotation.z = Math.PI / 2.2
  rim.position.y = 0.1
  g.add(rim)
  // ремешок
  const strap = bx(0.02, 0.1, 0.012, lm(0x3a3026), -0.1, 0.05, 0.03)
  strap.rotation.z = 0.5
  g.add(strap)
  // военному — крепление ночника спереди
  if (tier === 'military') g.add(bx(0.04, 0.03, 0.03, lm(0x22281e), 0.12, 0.12, 0))
  return g
}

// ---------- ГРАНАТА (лежащий лут, «лимон» Ф-1-стиль) ----------
// v234-4: сферический корпус-лимон (цилиндр читался «коробкой»),
// рубчики, длинная скоба-ложка, крупная жёлтая чека
export function buildGrenadeLoot(): THREE.Group {
  const g = new THREE.Group()
  const olive = lm(0x4a5d3a)
  const steel = lm(0x8a8f94)
  // корпус-лимон (лежит, чуть сплюснут)
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 10), olive)
  body.scale.set(1, 0.92, 1)
  body.position.y = 0.055
  g.add(body)
  // рубчики-«карандашные» канавки (характерная грань Ф-1)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI
    const rib = bx(0.008, 0.1, 0.014, lm(0x37452d), Math.cos(a) * 0.05, 0.055, Math.sin(a) * 0.05)
    g.add(rib)
  }
  // горловина сверху
  const neck = cy(0.016, 0.016, 0.026, steel, 10, 0, 0.105, 0)
  g.add(neck)
  // СКОБА-ложка: длинная дуга вдоль корпуса (главный силуэт гранаты)
  const lever = bx(0.013, 0.012, 0.1, steel, 0.05, 0.06, -0.03)
  lever.rotation.y = 0.25
  lever.rotation.x = -0.3
  g.add(lever)
  // ЧЕКА: крупное жёлтое кольцо + шплинт
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.005, 8, 14), lm(0xf0c828))
  ring.position.set(0.035, 0.115, 0.03)
  ring.rotation.y = 0.4
  g.add(ring)
  const pin = bx(0.005, 0.045, 0.005, lm(0xf0c828), 0.005, 0.112, 0.022)
  pin.rotation.y = 0.4
  g.add(pin)
  return g
}

// ---------- ДЫМ: цилиндр с цветной полосой ----------
// v234-4: «термос» → дымовая: корпус зелёный армейский, белая
// маркировка-полоса, торцевая крышка с отверстием-соплом
export function buildSmokeLoot(): THREE.Group {
  const g = new THREE.Group()
  const bodyM = lm(0x3f6b3f)      // армейский зелёный
  const body = cy(0.04, 0.04, 0.15, bodyM, 14)
  body.position.y = 0.075
  body.rotation.z = 0.1
  g.add(body)
  // белая широкая маркировка (этикетка состава)
  const label = cy(0.041, 0.041, 0.06, lm(0xe8e4dc), 14)
  label.position.y = 0.085
  label.rotation.z = 0.1
  g.add(label)
  // торцевая крышка СВЕРХУ с соплом-отверстием (откуда дым)
  const cap = cy(0.042, 0.042, 0.016, lm(0x2a3a2a), 14)
  cap.position.set(0, 0.152, 0)
  cap.rotation.z = 0.1
  g.add(cap)
  const nozzle = cy(0.012, 0.016, 0.014, lm(0x1a241a), 10)
  nozzle.position.set(-0.0055, 0.164, 0)
  nozzle.rotation.z = 0.1
  g.add(nozzle)
  // дно
  g.add(cy(0.041, 0.041, 0.008, lm(0x5a636e), 14, 0, 0.004, 0))
  // чека-кольцо
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.015, 0.0035, 6, 10), lm(0xf0c828))
  ring.position.set(0.032, 0.128, 0)
  g.add(ring)
  const pin = bx(0.004, 0.03, 0.004, lm(0xf0c828), 0.028, 0.11, 0)
  g.add(pin)
  return g
}
