// ============================================================
// Детализированные 3D-модели оружия (процедурные, низкополигональные)
// Ориентация: дуло смотрит в -Z, приклад в +Z (как у viewmodel)
// Используются: viewmodel игрока, лут на земле, оружие ботов
// ============================================================

import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// ------------------------------------------------------------
// Общие материалы (PBR: металл/шероховатость + окружение)
// ------------------------------------------------------------
const matCache = new Map<number, THREE.MeshStandardMaterial>()
function M(color: number, metalness = 0.15, roughness = 0.72): THREE.MeshStandardMaterial {
  const key = color * 1000 + Math.round(metalness * 100) + Math.round(roughness * 100) * 100000
  let m = matCache.get(key)
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, metalness, roughness })
    matCache.set(key, m)
  }
  return m
}

const MAT = {
  gunmetal: M(0x2a2c2e, 0.55, 0.42),   // воронёная сталь
  steel: M(0x43464a, 0.6, 0.38),       // светлый металл
  polymer: M(0x303336, 0.06, 0.82),    // полимер чёрный
  polymerTan: M(0x8a7a5c, 0.06, 0.8),  // полимер песочный
  wood: M(0x7a4a26, 0.03, 0.58),       // дерево светлое
  woodDark: M(0x5c3a1e, 0.03, 0.58),   // дерево тёмное
  brass: M(0x9a7c3a, 0.7, 0.35),       // латунь/патроны
  glass: M(0x1a3a5c, 0.5, 0.18),       // оптика
  rubber: M(0x1c1c1c, 0.0, 0.9),       // резина
  olive: M(0x4a5240, 0.12, 0.7),       // оливковый полимер
  oliveDark: M(0x39402f, 0.12, 0.72),  // тёмный олива
}

function box(parent: THREE.Object3D, mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, rot?: [number?, number?, number?]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
  m.position.set(x, y, z)
  if (rot) { m.rotation.set(rot[0] ?? 0, rot[1] ?? 0, rot[2] ?? 0) }
  parent.add(m)
  return m
}

function cyl(parent: THREE.Object3D, mat: THREE.Material, r: number, len: number, x: number, y: number, z: number, axis: 'z' | 'y' | 'x' = 'z', seg = 8) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat)
  if (axis === 'z') m.rotation.x = Math.PI / 2
  else if (axis === 'x') m.rotation.z = Math.PI / 2
  m.position.set(x, y, z)
  parent.add(m)
  return m
}

// Вспышка на дуле
function addFlash(g: THREE.Group, z: number) {
  const fm = new THREE.MeshBasicMaterial({ color: 0xffcc55, transparent: true, opacity: 0, depthWrite: false })
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), fm)
  flash.position.set(0, 0, z)
  flash.name = 'flash'
  g.add(flash)
  return flash
}

// ------------------------------------------------------------
// М-416 — автомат, полимер + сталь
// ------------------------------------------------------------
function buildM416(): THREE.Group {
  const g = new THREE.Group()
  // ствольная коробка (верхняя)
  box(g, MAT.gunmetal, 0.058, 0.062, 0.30, 0, 0.02, 0.02)
  // нижняя ресивер-часть
  box(g, MAT.polymer, 0.054, 0.045, 0.17, 0, -0.032, 0.05)
  // планка пикатини сверху
  for (let i = 0; i < 7; i++) box(g, MAT.steel, 0.03, 0.012, 0.02, 0, 0.058, -0.10 + i * 0.045)
  // цевьё с рейками
  box(g, MAT.polymer, 0.05, 0.056, 0.30, 0, 0.02, -0.26)
  for (let i = 0; i < 6; i++) box(g, MAT.polymer, 0.052, 0.01, 0.02, 0, 0.05, -0.36 + i * 0.05)
  // ствол
  cyl(g, MAT.steel, 0.011, 0.26, 0, 0.02, -0.52)
  // пламегаситель
  cyl(g, MAT.gunmetal, 0.016, 0.07, 0, 0.02, -0.66)
  // мушка
  box(g, MAT.gunmetal, 0.012, 0.045, 0.012, 0, 0.055, -0.60)
  box(g, MAT.gunmetal, 0.03, 0.01, 0.012, 0, 0.075, -0.60)
  // рукоять
  box(g, MAT.polymer, 0.042, 0.11, 0.055, 0, -0.085, 0.115, [0.28, 0, 0])
  // магазин (слегка изогнутый — 2 сегмента)
  box(g, MAT.polymerTan, 0.038, 0.10, 0.062, 0, -0.09, -0.02, [0.08, 0, 0])
  box(g, MAT.polymerTan, 0.038, 0.08, 0.055, 0, -0.155, -0.005, [0.25, 0, 0])
  // спусковая скоба
  box(g, MAT.polymer, 0.03, 0.008, 0.07, 0, -0.055, 0.03)
  box(g, MAT.polymer, 0.008, 0.04, 0.008, 0, -0.038, 0.06)
  // приклад: труба + плечевой упор
  cyl(g, MAT.polymer, 0.021, 0.16, 0, 0.005, 0.22, 'z')
  box(g, MAT.polymer, 0.05, 0.09, 0.06, 0, -0.01, 0.31)
  box(g, MAT.rubber, 0.052, 0.095, 0.015, 0, -0.01, 0.345)
  // ручка взведения
  box(g, MAT.steel, 0.02, 0.015, 0.04, 0.035, 0.045, 0.15)
  // простенький коллиматор
  cyl(g, MAT.gunmetal, 0.02, 0.05, 0, 0.085, -0.02, 'z')
  box(g, MAT.gunmetal, 0.012, 0.03, 0.012, 0, 0.065, -0.02)
  addFlash(g, -0.70)
  return g
}

// ------------------------------------------------------------
// АК-М — автомат с деревом
// ------------------------------------------------------------
function buildAKM(): THREE.Group {
  const g = new THREE.Group()
  // ствольная коробка
  box(g, MAT.gunmetal, 0.055, 0.06, 0.26, 0, 0.02, 0.03)
  box(g, MAT.steel, 0.05, 0.02, 0.26, 0, 0.055, 0.03) // крышка
  // деревянное цевьё
  box(g, MAT.wood, 0.05, 0.055, 0.16, 0, 0.015, -0.17)
  // газовая камераa над стволом
  cyl(g, MAT.steel, 0.012, 0.16, 0, 0.05, -0.17)
  // ствол
  cyl(g, MAT.steel, 0.011, 0.22, 0, 0.02, -0.38)
  // дульный тормоз
  cyl(g, MAT.gunmetal, 0.015, 0.05, 0, 0.02, -0.50)
  box(g, MAT.gunmetal, 0.032, 0.032, 0.02, 0, 0.02, -0.50)
  // мушка с «ушами»
  box(g, MAT.gunmetal, 0.012, 0.04, 0.012, 0, 0.05, -0.44)
  box(g, MAT.gunmetal, 0.034, 0.012, 0.012, 0, 0.07, -0.44)
  // секторный магазин (изогнутый — 3 сегмента)
  box(g, MAT.steel, 0.036, 0.07, 0.055, 0, -0.075, -0.03, [0.12, 0, 0])
  box(g, MAT.steel, 0.036, 0.065, 0.05, 0, -0.125, -0.012, [0.34, 0, 0])
  box(g, MAT.steel, 0.036, 0.05, 0.045, 0, -0.16, 0.015, [0.55, 0, 0])
  // деревянная рукоять
  box(g, MAT.woodDark, 0.04, 0.1, 0.05, 0, -0.075, 0.09, [0.3, 0, 0])
  // спусковая скоба
  box(g, MAT.gunmetal, 0.028, 0.008, 0.07, 0, -0.05, 0.02)
  box(g, MAT.gunmetal, 0.008, 0.038, 0.008, 0, -0.032, 0.05)
  // деревянный приклад (наклонный)
  box(g, MAT.wood, 0.045, 0.085, 0.24, 0, -0.03, 0.26, [0.14, 0, 0])
  box(g, MAT.rubber, 0.05, 0.09, 0.02, 0, -0.045, 0.375)
  addFlash(g, -0.54)
  return g
}

// ------------------------------------------------------------
// КАР-98 — болтовая снайперка с оптикой
// ------------------------------------------------------------
function buildKar98(): THREE.Group {
  const g = new THREE.Group()
  // ложа (дерево, единая)
  box(g, MAT.wood, 0.05, 0.075, 0.55, 0, -0.01, 0.16)
  // приклад
  box(g, MAT.wood, 0.048, 0.11, 0.16, 0, -0.045, 0.46, [0.1, 0, 0])
  box(g, MAT.rubber, 0.05, 0.115, 0.018, 0, -0.05, 0.545)
  // ствол длинный
  cyl(g, MAT.gunmetal, 0.012, 0.62, 0, 0.015, -0.30)
  // дуло
  cyl(g, MAT.gunmetal, 0.014, 0.03, 0, 0.015, -0.60)
  // затвор
  cyl(g, MAT.steel, 0.016, 0.09, 0.035, 0.02, 0.14, 'z')
  const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.06, 6), MAT.steel)
  bolt.rotation.z = Math.PI / 2.6
  bolt.position.set(0.055, 0.01, 0.12)
  g.add(bolt)
  // магазин
  box(g, MAT.gunmetal, 0.035, 0.05, 0.07, 0, -0.055, 0.03)
  // оптика: труба + кольца + линза
  cyl(g, MAT.gunmetal, 0.021, 0.22, 0, 0.085, 0.10, 'z')
  cyl(g, MAT.gunmetal, 0.026, 0.03, 0, 0.085, 0.005, 'z')
  cyl(g, MAT.gunmetal, 0.026, 0.03, 0, 0.085, 0.19, 'z')
  cyl(g, MAT.glass, 0.019, 0.008, 0, 0.085, -0.008, 'z')
  cyl(g, MAT.glass, 0.024, 0.008, 0, 0.085, 0.205, 'z')
  box(g, MAT.gunmetal, 0.012, 0.03, 0.012, 0, 0.055, 0.06)
  box(g, MAT.gunmetal, 0.012, 0.03, 0.012, 0, 0.055, 0.15)
  // мушка
  box(g, MAT.gunmetal, 0.012, 0.035, 0.012, 0, 0.05, -0.545)
  addFlash(g, -0.63)
  return g
}

// ------------------------------------------------------------
// СКС-10 — самозарядный карабин
// ------------------------------------------------------------
function buildSKS(): THREE.Group {
  const g = new THREE.Group()
  box(g, MAT.wood, 0.05, 0.07, 0.5, 0, -0.005, 0.14)
  box(g, MAT.wood, 0.048, 0.11, 0.15, 0, -0.04, 0.43, [0.1, 0, 0])
  box(g, MAT.gunmetal, 0.05, 0.05, 0.12, 0, 0.02, -0.05)
  cyl(g, MAT.steel, 0.011, 0.5, 0, 0.012, -0.32)
  // штык сложенный под стволом
  box(g, MAT.steel, 0.012, 0.02, 0.22, 0, -0.015, -0.42, [0, 0, 0])
  // газовый поршень
  cyl(g, MAT.steel, 0.011, 0.14, 0, 0.045, -0.16)
  // магазин-отгиб
  box(g, MAT.gunmetal, 0.035, 0.055, 0.06, 0, -0.06, 0.02)
  // рукоять-ложа
  box(g, MAT.woodDark, 0.04, 0.09, 0.05, 0, -0.07, 0.24, [0.25, 0, 0])
  addFlash(g, -0.58)
  return g
}

// ------------------------------------------------------------
// УМП-45 — пистолет-пулемёт
// ------------------------------------------------------------
function buildUMP(): THREE.Group {
  const g = new THREE.Group()
  box(g, MAT.polymer, 0.055, 0.075, 0.34, 0, 0.01, -0.02)
  box(g, MAT.polymer, 0.05, 0.02, 0.30, 0, 0.052, -0.03)
  // ствол короткий
  cyl(g, MAT.gunmetal, 0.012, 0.10, 0, 0.01, -0.24)
  // складной приклад (рамка)
  cyl(g, MAT.steel, 0.008, 0.18, -0.028, 0.03, 0.20, 'z')
  cyl(g, MAT.steel, 0.008, 0.18, 0.028, 0.03, 0.20, 'z')
  box(g, MAT.polymer, 0.07, 0.075, 0.03, 0, 0.005, 0.30)
  // магазин прямой
  box(g, MAT.polymer, 0.032, 0.12, 0.05, 0, -0.075, -0.03)
  // рукоять
  box(g, MAT.polymer, 0.04, 0.10, 0.05, 0, -0.08, 0.10, [0.25, 0, 0])
  // мушка-кольцо
  box(g, MAT.gunmetal, 0.01, 0.04, 0.01, 0, 0.06, -0.18)
  box(g, MAT.gunmetal, 0.03, 0.01, 0.01, 0, 0.075, -0.18)
  addFlash(g, -0.30)
  return g
}

// ------------------------------------------------------------
// УЗИ-9 — компактный ПП
// ------------------------------------------------------------
function buildUzi(): THREE.Group {
  const g = new THREE.Group()
  box(g, MAT.steel, 0.05, 0.08, 0.26, 0, 0.01, 0.02)
  // ствол очень короткий
  cyl(g, MAT.gunmetal, 0.013, 0.07, 0, 0.015, -0.16)
  // магазин в рукояти (вниз)
  box(g, MAT.steel, 0.03, 0.16, 0.045, 0, -0.12, 0.05)
  // рукоять
  box(g, MAT.polymer, 0.042, 0.09, 0.05, 0, -0.07, 0.05, [0.1, 0, 0])
  // взводная рукоять сверху
  box(g, MAT.steel, 0.02, 0.02, 0.09, 0, 0.058, -0.02)
  // складной проволочный приклад
  cyl(g, MAT.steel, 0.007, 0.16, -0.02, 0.04, 0.19, 'z')
  cyl(g, MAT.steel, 0.007, 0.16, 0.02, 0.04, 0.19, 'z')
  box(g, MAT.steel, 0.06, 0.05, 0.015, 0, 0.02, 0.27)
  addFlash(g, -0.21)
  return g
}

// ------------------------------------------------------------
// С-686 — двустволка
// ------------------------------------------------------------
function buildS686(): THREE.Group {
  const g = new THREE.Group()
  // два ствола рядом
  cyl(g, MAT.gunmetal, 0.013, 0.5, -0.014, 0.03, -0.2)
  cyl(g, MAT.gunmetal, 0.013, 0.5, 0.014, 0.03, -0.2)
  // соединительная планка
  box(g, MAT.steel, 0.006, 0.008, 0.4, 0, 0.017, -0.2)
  // колодка
  box(g, MAT.steel, 0.05, 0.055, 0.10, 0, 0.005, 0.08)
  // деревянное цевьё под стволами
  box(g, MAT.wood, 0.045, 0.035, 0.22, 0, -0.012, -0.18)
  // ложа и приклад
  box(g, MAT.wood, 0.046, 0.075, 0.30, 0, -0.02, 0.28, [0.12, 0, 0])
  box(g, MAT.rubber, 0.05, 0.09, 0.018, 0, -0.04, 0.43)
  // спуск
  box(g, MAT.steel, 0.03, 0.008, 0.05, 0, -0.032, 0.10)
  addFlash(g, -0.46)
  return g
}

// ------------------------------------------------------------
// П-92 — пистолет
// ------------------------------------------------------------
function buildP92(): THREE.Group {
  const g = new THREE.Group()
  // затвор
  box(g, MAT.steel, 0.04, 0.045, 0.20, 0, 0.03, -0.03)
  // окно выброса
  box(g, MAT.gunmetal, 0.042, 0.02, 0.045, 0.021, 0.035, -0.02)
  // рамка
  box(g, MAT.polymer, 0.037, 0.035, 0.15, 0, 0.0, -0.01)
  // стволик
  cyl(g, MAT.gunmetal, 0.009, 0.02, 0, 0.035, -0.135)
  // рукоять
  box(g, MAT.polymer, 0.036, 0.10, 0.05, 0, -0.06, 0.06, [0.22, 0, 0])
  // скоба спусковая
  box(g, MAT.polymer, 0.026, 0.006, 0.045, 0, -0.028, 0.005)
  box(g, MAT.polymer, 0.006, 0.028, 0.006, 0, -0.015, 0.028)
  // курок
  box(g, MAT.steel, 0.012, 0.02, 0.012, 0, 0.045, 0.075, [0.5, 0, 0])
  // прицелы
  box(g, MAT.steel, 0.008, 0.012, 0.008, 0, 0.058, -0.115)
  box(g, MAT.steel, 0.02, 0.01, 0.008, 0, 0.056, 0.055)
  addFlash(g, -0.15)
  return g
}

// ------------------------------------------------------------
// С-1897 «ПОЛЕВОЙ» — помповый дробовик (v13)
// ------------------------------------------------------------
function buildS1897(): THREE.Group {
  const g = new THREE.Group()
  // ствол + подствольный трубчатый магазин
  cyl(g, MAT.gunmetal, 0.014, 0.56, 0, 0.035, -0.22)
  cyl(g, MAT.gunmetal, 0.011, 0.44, 0, 0.035 - 0.03, -0.18)
  // окно магазина-трубы снизу
  cyl(g, MAT.steel, 0.013, 0.06, 0, 0.003, -0.02)
  // колодка + ствольная коробка
  box(g, MAT.gunmetal, 0.05, 0.06, 0.14, 0, 0.02, 0.05)
  box(g, MAT.steel, 0.052, 0.03, 0.13, 0, 0.055, 0.05)
  // цевьё-помпа на магазине (рифлёное)
  box(g, MAT.wood, 0.052, 0.04, 0.16, 0, 0.005, -0.2)
  for (let i = 0; i < 4; i++) box(g, MAT.woodDark, 0.055, 0.012, 0.02, 0, 0.005, -0.27 + i * 0.045)
  // ложа + приклад
  box(g, MAT.wood, 0.045, 0.055, 0.16, 0, 0.01, 0.16)
  box(g, MAT.wood, 0.046, 0.08, 0.26, 0, -0.015, 0.32, [0.1, 0, 0])
  box(g, MAT.rubber, 0.05, 0.095, 0.018, 0, -0.035, 0.46)
  // спусковая скоба и курок
  box(g, MAT.steel, 0.03, 0.007, 0.055, 0, -0.025, 0.07)
  box(g, MAT.steel, 0.03, 0.012, 0.012, 0, 0.05, 0.11, [0.5, 0, 0])
  // прицельная планка + мушка
  box(g, MAT.steel, 0.006, 0.01, 0.5, 0, 0.052, -0.2)
  box(g, MAT.steel, 0.008, 0.014, 0.008, 0, 0.058, -0.48)
  addFlash(g, -0.52)
  return g
}

// ------------------------------------------------------------
// «ВОРОН» .45 — тяжёлый пистолет (v13)
// ------------------------------------------------------------
function buildVoron(): THREE.Group {
  const g = new THREE.Group()
  // массивный затвор
  box(g, MAT.gunmetal, 0.046, 0.052, 0.24, 0, 0.035, -0.04)
  // окна выброса с рёбрами
  box(g, MAT.steel, 0.048, 0.02, 0.05, 0.024, 0.038, -0.03)
  for (let i = 0; i < 5; i++) box(g, MAT.steel, 0.05, 0.006, 0.012, 0, 0.062, 0.02 + i * 0.035)
  // рамка (полимер + стальной направляющий)
  box(g, MAT.polymer, 0.042, 0.038, 0.17, 0, 0.0, -0.02)
  // толстый ствол с дульными срезами-компенсатором
  cyl(g, MAT.gunmetal, 0.011, 0.03, 0, 0.038, -0.165)
  box(g, MAT.gunmetal, 0.03, 0.012, 0.03, 0, 0.05, -0.16)
  box(g, MAT.gunmetal, 0.03, 0.012, 0.03, 0, 0.05, -0.125)
  // широкая рукоять с накладками
  box(g, MAT.polymer, 0.04, 0.115, 0.056, 0, -0.065, 0.07, [0.24, 0, 0])
  box(g, MAT.polymerTan, 0.043, 0.09, 0.03, 0.022, -0.065, 0.075, [0.24, 0, 0])
  box(g, MAT.polymerTan, 0.043, 0.09, 0.03, -0.022, -0.065, 0.075, [0.24, 0, 0])
  // магазин в рукояти (пятка)
  box(g, MAT.steel, 0.036, 0.02, 0.04, 0, -0.125, 0.085)
  // скоба спусковая
  box(g, MAT.polymer, 0.03, 0.006, 0.05, 0, -0.028, 0.0)
  box(g, MAT.polymer, 0.006, 0.03, 0.006, 0, -0.014, 0.025)
  // прицельные: мушка с боковыми лапками + целик
  box(g, MAT.steel, 0.009, 0.014, 0.01, 0, 0.066, -0.15)
  box(g, MAT.steel, 0.003, 0.01, 0.01, 0.011, 0.065, -0.15)
  box(g, MAT.steel, 0.003, 0.01, 0.01, -0.011, 0.065, -0.15)
  box(g, MAT.steel, 0.022, 0.012, 0.008, 0, 0.064, 0.065)
  addFlash(g, -0.19)
  return g
}

// ------------------------------------------------------------
// АВМ-М «АРКТИКА» — тяжёлая снайперка .300 (аирдроп)
// ------------------------------------------------------------
function buildAWM(): THREE.Group {
  const g = new THREE.Group()
  // ствольная коробка
  box(g, MAT.oliveDark, 0.06, 0.075, 0.34, 0, 0.02, 0.06)
  // длинный ствол
  cyl(g, MAT.gunmetal, 0.013, 0.72, 0, 0.02, -0.44)
  // массивный дульный тормоз
  cyl(g, MAT.gunmetal, 0.022, 0.09, 0, 0.02, -0.83)
  box(g, MAT.gunmetal, 0.05, 0.03, 0.05, 0, 0.02, -0.85)
  // цевьё-труба с прорезями
  cyl(g, MAT.olive, 0.026, 0.5, 0, 0.02, -0.28)
  for (let i = 0; i < 5; i++) box(g, MAT.oliveDark, 0.056, 0.008, 0.05, 0, 0.02, -0.14 - i * 0.09)
  // рукоять
  box(g, MAT.olive, 0.042, 0.115, 0.055, 0, -0.09, 0.16, [0.26, 0, 0])
  // магазин
  box(g, MAT.oliveDark, 0.04, 0.11, 0.07, 0, -0.085, 0.03)
  // спусковая скоба
  box(g, MAT.gunmetal, 0.03, 0.008, 0.07, 0, -0.062, 0.08)
  // приклад с щекой и затыльником
  box(g, MAT.olive, 0.05, 0.095, 0.3, 0, -0.015, 0.4, [0.06, 0, 0])
  box(g, MAT.oliveDark, 0.046, 0.045, 0.16, 0, 0.045, 0.36)
  box(g, MAT.rubber, 0.054, 0.115, 0.02, 0, -0.02, 0.56)
  // ручка затвора
  const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 6), MAT.steel)
  bolt.rotation.z = Math.PI / 2.4
  bolt.position.set(0.055, 0.03, 0.14)
  g.add(bolt)
  // большая оптика: труба + объектив + окуляр + кольца
  cyl(g, MAT.gunmetal, 0.026, 0.3, 0, 0.1, 0.05, 'z')
  cyl(g, MAT.gunmetal, 0.032, 0.045, 0, 0.1, -0.11, 'z')
  cyl(g, MAT.gunmetal, 0.027, 0.04, 0, 0.1, 0.21, 'z')
  cyl(g, MAT.glass, 0.028, 0.008, 0, 0.1, -0.135, 'z')
  cyl(g, MAT.glass, 0.023, 0.008, 0, 0.1, 0.232, 'z')
  box(g, MAT.gunmetal, 0.014, 0.045, 0.014, 0, 0.065, -0.02)
  box(g, MAT.gunmetal, 0.014, 0.045, 0.014, 0, 0.065, 0.12)
  // барабан параллакса сбоку
  cyl(g, MAT.gunmetal, 0.014, 0.02, 0.026, 0.1, 0.05, 'x')
  // сложенные сошки
  box(g, MAT.gunmetal, 0.012, 0.02, 0.24, -0.022, -0.028, -0.3, [0, 0.35, 0.12])
  box(g, MAT.gunmetal, 0.012, 0.02, 0.24, 0.022, -0.028, -0.3, [0, -0.35, -0.12])
  addFlash(g, -0.89)
  return g
}

// ------------------------------------------------------------
// РПК-16 — ручной пулемёт с барабанным магазином
// ------------------------------------------------------------
function buildRPK(): THREE.Group {
  const g = new THREE.Group()
  // ствольная коробка (удлинённая)
  box(g, MAT.gunmetal, 0.055, 0.06, 0.30, 0, 0.02, 0.06)
  box(g, MAT.steel, 0.05, 0.02, 0.30, 0, 0.055, 0.06)
  // планка сверху
  for (let i = 0; i < 5; i++) box(g, MAT.steel, 0.03, 0.012, 0.02, 0, 0.068, -0.04 + i * 0.045)
  // длинный тяжёлый ствол
  cyl(g, MAT.steel, 0.013, 0.55, 0, 0.02, -0.45)
  // кожух газового поршня
  cyl(g, MAT.steel, 0.016, 0.28, 0, 0.05, -0.25)
  // длинный пламегаситель
  cyl(g, MAT.gunmetal, 0.017, 0.09, 0, 0.02, -0.75)
  // барабанный магазин на 96 патронов
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.075, 14), MAT.polymerTan)
  drum.rotation.x = Math.PI / 2
  drum.position.set(0, -0.105, -0.02)
  g.add(drum)
  // горловина барабана
  box(g, MAT.gunmetal, 0.04, 0.04, 0.05, 0, -0.075, -0.02)
  // рукоять
  box(g, MAT.polymer, 0.04, 0.1, 0.05, 0, -0.075, 0.12, [0.3, 0, 0])
  // сложенные сошки вдоль ствола
  box(g, MAT.gunmetal, 0.012, 0.018, 0.26, -0.022, -0.012, -0.42)
  box(g, MAT.gunmetal, 0.012, 0.018, 0.26, 0.022, -0.012, -0.42)
  // рамочный приклад
  box(g, MAT.polymer, 0.045, 0.08, 0.26, 0, -0.02, 0.33, [0.08, 0, 0])
  box(g, MAT.rubber, 0.05, 0.09, 0.02, 0, -0.03, 0.47)
  // мушка
  box(g, MAT.gunmetal, 0.012, 0.04, 0.012, 0, 0.05, -0.68)
  box(g, MAT.gunmetal, 0.034, 0.012, 0.012, 0, 0.065, -0.68)
  addFlash(g, -0.80)
  return g
}

// ------------------------------------------------------------
// ВСС «ВИНТОРЕЗ» — бесшумная снайперская с ПСО-1
// ------------------------------------------------------------
function buildVSS(): THREE.Group {
  const g = new THREE.Group()
  // ствольная коробка
  box(g, MAT.gunmetal, 0.05, 0.06, 0.30, 0, 0.02, 0.0)
  // деревянные накладки цевья
  box(g, MAT.wood, 0.05, 0.05, 0.16, 0, 0.012, -0.15)
  // интегрированный глушитель — толстый цилиндр
  cyl(g, MAT.gunmetal, 0.024, 0.30, 0, 0.02, -0.38)
  // кольца-хомуты глушителя
  for (let i = 0; i < 4; i++) box(g, MAT.steel, 0.052, 0.008, 0.03, 0, 0.02, -0.28 - i * 0.06)
  // магазин
  box(g, MAT.polymer, 0.034, 0.1, 0.06, 0, -0.08, -0.01)
  // рукоять
  box(g, MAT.woodDark, 0.04, 0.09, 0.05, 0, -0.07, 0.1, [0.3, 0, 0])
  // скелетный приклад
  box(g, MAT.wood, 0.04, 0.07, 0.24, 0, -0.01, 0.30)
  box(g, MAT.wood, 0.04, 0.05, 0.06, 0, -0.06, 0.36)
  box(g, MAT.rubber, 0.045, 0.08, 0.018, 0, -0.02, 0.42)
  // прицел ПСО-1 (4x)
  cyl(g, MAT.gunmetal, 0.018, 0.16, 0, 0.075, 0.05, 'z')
  cyl(g, MAT.gunmetal, 0.022, 0.03, 0, 0.075, -0.045, 'z')
  cyl(g, MAT.glass, 0.016, 0.008, 0, 0.075, -0.062, 'z')
  cyl(g, MAT.glass, 0.014, 0.008, 0, 0.075, 0.132, 'z')
  box(g, MAT.gunmetal, 0.012, 0.028, 0.012, 0, 0.052, 0.02)
  box(g, MAT.gunmetal, 0.012, 0.028, 0.012, 0, 0.052, 0.09)
  addFlash(g, -0.55)
  return g
}

// ------------------------------------------------------------
// v16 «ЗАПРАВКА»: ПП-19 «БИЗОН» — ПП с барабанным магазином
// ------------------------------------------------------------
function buildBizon(): THREE.Group {
  const g = new THREE.Group()
  // ствольная коробка
  box(g, MAT.gunmetal, 0.05, 0.07, 0.30, 0, 0.02, 0.04)
  // полимерное цевьё-кожух
  box(g, MAT.olive, 0.048, 0.056, 0.24, 0, 0.018, -0.18)
  // ствол + дульная гайка
  cyl(g, MAT.steel, 0.011, 0.14, 0, 0.02, -0.35)
  cyl(g, MAT.gunmetal, 0.016, 0.05, 0, 0.02, -0.43)
  // БАРАБАН-магазин под стволом (визитная карточка «Бизона»)
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.17, 14), MAT.oliveDark)
  drum.rotation.z = Math.PI / 2
  drum.position.set(0, -0.055, -0.16)
  drum.castShadow = true
  g.add(drum)
  // окно магазина-горловины
  box(g, MAT.oliveDark, 0.05, 0.05, 0.06, 0, -0.02, -0.07)
  // мушка/планка сверху
  box(g, MAT.gunmetal, 0.012, 0.04, 0.012, 0, 0.06, -0.30)
  for (let i = 0; i < 5; i++) box(g, MAT.steel, 0.028, 0.01, 0.018, 0, 0.062, -0.05 + i * 0.04)
  // рукоять + скоба
  box(g, MAT.olive, 0.04, 0.10, 0.05, 0, -0.075, 0.11, [0.28, 0, 0])
  box(g, MAT.gunmetal, 0.028, 0.008, 0.07, 0, -0.05, 0.03)
  box(g, MAT.gunmetal, 0.008, 0.038, 0.008, 0, -0.032, 0.05)
  // складной приклад (сложен направо — компактность)
  box(g, MAT.steel, 0.055, 0.05, 0.015, 0.033, 0.045, 0.25)
  box(g, MAT.olive, 0.05, 0.09, 0.05, 0.03, -0.005, 0.29)
  box(g, MAT.rubber, 0.05, 0.08, 0.015, 0.03, -0.005, 0.32)
  // рукоятка взведения сверху
  box(g, MAT.steel, 0.018, 0.014, 0.035, 0.032, 0.055, 0.1)
  addFlash(g, -0.47)
  return g
}

// ------------------------------------------------------------
// v16 «ЗАПРАВКА»: Р-317 «НАГАД» — револьвер .45
// ------------------------------------------------------------
function buildNagant(): THREE.Group {
  const g = new THREE.Group()
  // рама
  box(g, MAT.steel, 0.03, 0.05, 0.13, 0, 0.03, 0.02)
  // ствол с рёбрами (утолщение у дула)
  cyl(g, MAT.steel, 0.013, 0.16, 0, 0.035, -0.10)
  cyl(g, MAT.steel, 0.016, 0.035, 0, 0.035, -0.175)
  // вентилируемая планка над стволом
  box(g, MAT.steel, 0.008, 0.01, 0.15, 0, 0.058, -0.09)
  for (let i = 0; i < 4; i++) box(g, MAT.steel, 0.014, 0.008, 0.012, 0, 0.062, -0.16 + i * 0.036)
  // БАРАБАН — 7 камор
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.055, 12), MAT.gunmetal)
  drum.rotation.z = Math.PI / 2
  drum.position.set(0, 0.03, -0.02)
  drum.castShadow = true
  g.add(drum)
  // фаски барабана
  for (const zz of [-0.043, 0.003]) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.0275, 0.0275, 0.008, 12), MAT.steel)
    ring.rotation.z = Math.PI / 2
    ring.position.set(0, 0.03, zz)
    g.add(ring)
  }
  // курок сзади
  box(g, MAT.gunmetal, 0.012, 0.025, 0.02, 0, 0.055, 0.055, [0.5, 0, 0])
  // мушка
  box(g, MAT.gunmetal, 0.008, 0.018, 0.01, 0, 0.052, -0.185)
  // рукоять — дерево с наклоном
  box(g, MAT.wood, 0.034, 0.095, 0.05, 0, -0.05, 0.065, [0.38, 0, 0])
  box(g, MAT.woodDark, 0.036, 0.02, 0.052, 0, -0.09, 0.05, [0.38, 0, 0])
  // спусковая скоба
  box(g, MAT.steel, 0.024, 0.006, 0.05, 0, -0.012, 0.02)
  box(g, MAT.steel, 0.006, 0.028, 0.006, 0, -0.025, 0.045)
  addFlash(g, -0.20)
  return g
}

// ------------------------------------------------------------
// v22 «ПОЛДЕНЬ»: СВД-63 «ТАЙГА» — самозарядная снайперка:
// скелетная ствольная коробка, деревянная ложа с отверстием под
// большой палец, длинный ствол с щелевым пламегасителем,
// ПСО-1 с характерным блоком батареи, изогнутый магазин
// ------------------------------------------------------------
function buildSVD(): THREE.Group {
  const g = new THREE.Group()
  // ствольная коробка (сталь)
  box(g, MAT.gunmetal, 0.052, 0.065, 0.24, 0, 0.02, 0.06)
  // крышка ствольной коробки (полукруг — визуально)
  box(g, MAT.steel, 0.048, 0.02, 0.24, 0, 0.062, 0.06)
  // деревянное цевьё с вентиляционными прорезями
  box(g, MAT.wood, 0.048, 0.055, 0.30, 0, 0.012, -0.19)
  for (let i = 0; i < 3; i++) box(g, MAT.woodDark, 0.05, 0.012, 0.05, 0, 0.012, -0.28 + i * 0.09)
  // газовый поршень над стволом (светлая труба)
  cyl(g, MAT.steel, 0.012, 0.24, 0, 0.048, -0.22)
  // длинный ствол
  cyl(g, MAT.gunmetal, 0.011, 0.40, 0, 0.012, -0.50)
  // щелевой пламегаситель
  cyl(g, MAT.gunmetal, 0.016, 0.075, 0, 0.012, -0.72)
  for (let i = 0; i < 3; i++) box(g, MAT.steel, 0.036, 0.008, 0.012, 0, 0.012 + (i - 1) * 0.014, -0.72)
  // мушка на газовой камере
  box(g, MAT.gunmetal, 0.012, 0.045, 0.012, 0, 0.062, -0.35)
  // рукоять с отверстием под палец — деревянная, наклонная
  box(g, MAT.wood, 0.04, 0.10, 0.055, 0, -0.075, 0.145, [0.35, 0, 0])
  box(g, MAT.woodDark, 0.03, 0.05, 0.02, 0, -0.045, 0.125)
  // изогнутый магазин (2 сегмента)
  box(g, MAT.steel, 0.036, 0.075, 0.058, 0, -0.075, -0.025, [0.15, 0, 0])
  box(g, MAT.steel, 0.036, 0.065, 0.05, 0, -0.135, -0.005, [0.42, 0, 0])
  // спусковая скоба
  box(g, MAT.gunmetal, 0.028, 0.008, 0.075, 0, -0.05, 0.045)
  box(g, MAT.gunmetal, 0.008, 0.04, 0.008, 0, -0.032, 0.075)
  // деревянный приклад «скелет» с прорезью (2 щеки + затыльник)
  box(g, MAT.wood, 0.045, 0.075, 0.30, 0, 0.01, 0.34)
  box(g, MAT.wood, 0.045, 0.055, 0.30, 0, -0.055, 0.34)
  box(g, MAT.rubber, 0.052, 0.115, 0.025, 0, -0.015, 0.50)
  // щека приклада (резиновая накладка)
  box(g, MAT.rubber, 0.02, 0.03, 0.14, -0.033, 0.045, 0.40)
  // ПСО-1: труба + окуляр с подсветкой (блок батареи сбоку)
  cyl(g, MAT.gunmetal, 0.019, 0.20, 0, 0.082, 0.09, 'z')
  cyl(g, MAT.gunmetal, 0.024, 0.035, 0, 0.082, -0.005, 'z')
  cyl(g, MAT.gunmetal, 0.021, 0.03, 0, 0.082, 0.185, 'z')
  cyl(g, MAT.glass, 0.017, 0.008, 0, 0.082, -0.020, 'z')
  cyl(g, MAT.glass, 0.018, 0.008, 0, 0.082, 0.198, 'z')
  // блок батареи подсветки (характерный признак ПСО-1)
  box(g, MAT.gunmetal, 0.022, 0.022, 0.05, 0.028, 0.082, 0.13)
  // кронштейны опики
  box(g, MAT.gunmetal, 0.012, 0.032, 0.012, 0, 0.052, 0.05)
  box(g, MAT.gunmetal, 0.012, 0.032, 0.012, 0, 0.052, 0.14)
  // ручка перезаряжания (справа, назад)
  box(g, MAT.steel, 0.02, 0.014, 0.045, 0.034, 0.045, 0.13)
  addFlash(g, -0.77)
  return g
}

// ------------------------------------------------------------
// v24 «ГЛУБИНА»: АС «ВАЛ» — автомат под спецпатрон 9х39.
// Стальная коробка, интегрированный глушитель (чуть короче
// винторезовского), прямой магазин на 20, скелетный МЕТАЛЛИЧЕСКИЙ
// приклад (сложен — компактный спецавтомат), открытый прицел,
// боковая планка под оптику
// ------------------------------------------------------------
function buildVAL(): THREE.Group {
  const g = new THREE.Group()
  // ствольная коробка (штампованная сталь)
  box(g, MAT.gunmetal, 0.05, 0.062, 0.26, 0, 0.02, 0.05)
  // горловина магазина + расширение снизу
  box(g, MAT.gunmetal, 0.052, 0.03, 0.08, 0, -0.012, -0.02)
  // интегрированный глушитель — толстый цилиндр (короче ВСС)
  cyl(g, MAT.gunmetal, 0.023, 0.24, 0, 0.02, -0.29)
  // кольца-хомуты глушителя
  for (let i = 0; i < 3; i++) box(g, MAT.steel, 0.05, 0.008, 0.028, 0, 0.02, -0.21 - i * 0.055)
  // основание мушки на глушителе
  box(g, MAT.gunmetal, 0.014, 0.042, 0.02, 0, 0.052, -0.38)
  box(g, MAT.gunmetal, 0.008, 0.02, 0.008, 0, 0.08, -0.38)
  // цельная рукоять передняя (перед магазином)
  box(g, MAT.polymer, 0.04, 0.07, 0.05, 0, -0.05, -0.13, [0.35, 0, 0])
  // магазин: прямой, длинный (20 патронов 9х39)
  box(g, MAT.polymer, 0.036, 0.13, 0.062, 0, -0.105, 0.0, [0.1, 0, 0])
  box(g, MAT.polymerTan, 0.038, 0.025, 0.065, 0, -0.175, 0.008)
  // рукоять управления (передний изгиб)
  box(g, MAT.polymer, 0.042, 0.1, 0.05, 0, -0.075, 0.115, [0.3, 0, 0])
  // спусковая скоба
  box(g, MAT.gunmetal, 0.028, 0.008, 0.08, 0, -0.032, 0.04)
  box(g, MAT.gunmetal, 0.008, 0.036, 0.008, 0, -0.016, 0.07)
  // СКЕЛЕТНЫЙ приклад из стали (труба + рамка + затыльник)
  cyl(g, MAT.steel, 0.016, 0.18, 0, 0.015, 0.26, 'z')
  box(g, MAT.steel, 0.012, 0.045, 0.012, 0, 0.03, 0.30)
  box(g, MAT.steel, 0.012, 0.045, 0.012, 0, -0.02, 0.30)
  box(g, MAT.steel, 0.014, 0.09, 0.014, 0, 0.005, 0.36)
  box(g, MAT.rubber, 0.045, 0.095, 0.02, 0, 0.0, 0.375)
  // боковая планка (слева) — кронштейн под коллиматор/ПСО
  box(g, MAT.steel, 0.01, 0.03, 0.16, -0.032, 0.02, 0.10)
  // ручка взведения (справа, зуб)
  box(g, MAT.steel, 0.02, 0.014, 0.04, 0.034, 0.045, 0.10)
  addFlash(g, -0.43)
  return g
}

// ------------------------------------------------------------
// v23 «ГОРН»: РПГ-7 «ГОРН» — ручной противотанковый гранатомёт:
// стальная труба с раструбом, тёплая деревянная обмотка,
// прицел ПГО-7 (сетка-ступеньки), коническая кумулятивная
// ракета ПГ-7В с раскрывающимися перьями стабилизатора
// ------------------------------------------------------------
function buildRPG7(): THREE.Group {
  const g = new THREE.Group()
  // труба (сталь, слегка бочковидная — 2 секции)
  cyl(g, MAT.gunmetal, 0.045, 0.72, 0, 0.02, -0.16)
  cyl(g, MAT.gunmetal, 0.048, 0.34, 0, 0.02, 0.28)
  // раструб-сопло сзади (конус, расширяющийся назад)
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.075, 0.16, 12), MAT.gunmetal)
  bell.rotation.x = Math.PI / 2
  bell.position.set(0, 0.02, 0.52)
  g.add(bell)
  // деревянные теплоизолирующие накладки на трубе
  cyl(g, MAT.wood, 0.052, 0.22, 0, 0.02, -0.02)
  cyl(g, MAT.woodDark, 0.053, 0.05, 0, 0.02, -0.15)
  // ракета ПГ-7В в стволе: конус-голова + цилиндр двигателя + перья
  const rocket = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.19, 10), MAT.olive)
  rocket.rotation.x = -Math.PI / 2
  rocket.position.set(0, 0.02, -0.60)
  g.add(rocket)
  cyl(g, MAT.olive, 0.028, 0.16, 0, 0.02, -0.44)
  cyl(g, MAT.oliveDark, 0.03, 0.06, 0, 0.02, -0.34)
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.05, 0.09), MAT.oliveDark)
    const a = i / 4 * Math.PI * 2
    fin.position.set(Math.cos(a) * 0.032, 0.02 + Math.sin(a) * 0.032, -0.37)
    fin.rotation.z = a
    g.add(fin)
  }
  // мушка-кронштейн спереди сверху
  box(g, MAT.gunmetal, 0.014, 0.05, 0.03, 0, 0.075, -0.28)
  // прицел ПГО-7: окуляр + изогнутая стойка (сбоку слева)
  cyl(g, MAT.gunmetal, 0.026, 0.09, 0.028, 0.075, 0.12, 'z')
  cyl(g, MAT.glass, 0.022, 0.008, 0.028, 0.075, 0.075, 'z')
  box(g, MAT.gunmetal, 0.012, 0.09, 0.02, 0.028, 0.03, 0.12)
  // рукоять управления под трубой
  box(g, MAT.woodDark, 0.04, 0.11, 0.055, 0, -0.075, -0.06, [0.2, 0, 0])
  // складная рукоять спереди (наклонная)
  box(g, MAT.wood, 0.038, 0.1, 0.045, 0, -0.07, -0.28, [0.45, 0, 0])
  // плечевой упор-подушка сзади
  box(g, MAT.rubber, 0.09, 0.11, 0.05, 0, 0.02, 0.61)
  // антабка-ремень
  box(g, MAT.steel, 0.02, 0.03, 0.02, 0.05, 0.02, 0.1)
  addFlash(g, -0.55)
  return g
}

// ------------------------------------------------------------
// Кулаки (viewmodel)
// ------------------------------------------------------------
function buildFists(): THREE.Group {
  const g = new THREE.Group()
  const skin = M(0xc8a080)
  const sleeve = M(0x5a6b48)
  // левый кулак
  box(g, skin, 0.09, 0.09, 0.12, -0.16, -0.02, -0.12)
  box(g, sleeve, 0.10, 0.10, 0.16, -0.16, -0.02, 0.04)
  // правый кулак
  box(g, skin, 0.09, 0.09, 0.12, 0.16, -0.04, -0.16)
  box(g, sleeve, 0.10, 0.10, 0.16, 0.16, -0.04, 0.0)
  return g
}

// ------------------------------------------------------------
// Реестр моделей (материалы кэшируются, геометрии создаются
// заново — безопасно при dispose между матчами)
// ------------------------------------------------------------
const BUILDERS: Record<string, () => THREE.Group> = {
  m416: buildM416, akm: buildAKM, kar98: buildKar98, sks: buildSKS,
  ump: buildUMP, uzi: buildUzi, s686: buildS686, p92: buildP92,
  awm: buildAWM, rpk: buildRPK, vss: buildVSS, fists: buildFists,
  s1897: buildS1897, voron: buildVoron,
  bizon: buildBizon, nagant: buildNagant, // v16 «ЗАПРАВКА»
  svd: buildSVD, // v22 «ПОЛДЕНЬ»
  rpg7: buildRPG7, // v23 «ГОРН»
  val: buildVAL, // v24 «ГЛУБИНА»
}

// ------------------------------------------------------------
// ОПТИМИЗАЦИЯ: склейка всех мешей модели (кроме вспышки) в
// ОДИН меш с группами по материалам. Прототип кэшируется —
// клоны делят геометрию и материалы (20 мешей → ~6 draw calls).
// ------------------------------------------------------------
function mergeWeaponMeshes(g: THREE.Group) {
  g.updateMatrixWorld(true)
  const flash = g.getObjectByName('flash') as THREE.Mesh | null
  const parts: THREE.Mesh[] = []
  g.traverse(o => {
    const m = o as THREE.Mesh
    if ((m as unknown as { isMesh?: boolean }).isMesh && m !== flash) parts.push(m)
  })
  if (parts.length <= 1) return
  // группируем геометрии по материалу
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>()
  for (const m of parts) {
    const cg = m.geometry.clone().applyMatrix4(m.matrixWorld)
    if (!cg.index) cg.setIndex(Array.from({ length: cg.attributes.position.count }, (_, i) => i))
    if (!cg.attributes.uv) {
      cg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cg.attributes.position.count * 2), 2))
    }
    const list = byMat.get(m.material as THREE.Material)
    if (list) list.push(cg)
    else byMat.set(m.material as THREE.Material, [cg])
  }
  const mats: THREE.Material[] = []
  const geos: THREE.BufferGeometry[] = []
  for (const [mat, list] of byMat) {
    geos.push(list.length === 1 ? list[0] : mergeGeometries(list, false)!)
    mats.push(mat)
  }
  const mergedGeo = mergeGeometries(geos, true)!
  const mesh = new THREE.Mesh(mergedGeo, mats)
  mesh.name = 'merged'
  g.add(mesh)
  for (const m of parts) {
    m.parent?.remove(m)
    m.geometry.dispose()
  }
}

const weaponProtoCache = new Map<string, THREE.Group>()

/** Построить модель оружия (новый экземпляр). Дуло в -Z. */
export function buildWeaponModel(id: string): THREE.Group {
  let proto = weaponProtoCache.get(id)
  if (!proto) {
    const b = BUILDERS[id]
    proto = b ? b() : buildM416()
    proto.name = `weapon_${id}`
    mergeWeaponMeshes(proto)
    weaponProtoCache.set(id, proto)
  }
  const model = proto.clone()
  model.name = `weapon_${id}`
  // вспышке — собственный материал (opacity анимируется у каждого владельца)
  const fl = model.getObjectByName('flash') as THREE.Mesh | null
  if (fl && fl.material) fl.material = (fl.material as THREE.Material).clone()
  return model
}

/** Длина ствола по Z (для позиционирования вспышки/ручек ботов) */
export function weaponLength(id: string): number {
  switch (id) {
    case 'awm': return 1.55
    case 'rpk': return 1.6
    case 'vss': return 1.1
    case 'kar98': return 1.3
    case 'sks': return 1.2
    case 'm416': return 1.45
    case 'akm': return 1.1
    case 's686': return 1.0
    case 'ump': return 0.75
    case 'uzi': return 0.55
    case 'p92': return 0.35
    case 's1897': return 0.95
    case 'voron': return 0.4
    case 'bizon': return 0.9   // v16
    case 'nagant': return 0.42 // v16
    case 'svd': return 1.30    // v22 «ПОЛДЕНЬ»
    case 'rpg7': return 1.15   // v23 «ГОРН» (труба + ракета)
    case 'val': return 0.90     // v24 «ГЛУБИНА» (глушитель до -0.41)
    default: return 0.8
  }
}

/** Есть ли у оружия вспышка (не кулаки) */
export function hasFlash(id: string): boolean {
  return id !== 'fists'
}

// ------------------------------------------------------------
// ВИЗУАЛ МОДУЛЕЙ: точки крепления по модели оружия
// ------------------------------------------------------------
interface AttAnchor { muzzleZ: number; barrelY: number; railY: number; railZ: number; magY: number; magZ: number }

export const ATT_ANCHORS: Record<string, AttAnchor> = {
  m416: { muzzleZ: -0.66, barrelY: 0.02, railY: 0.058, railZ: -0.05, magY: -0.09, magZ: -0.02 },
  akm: { muzzleZ: -0.50, barrelY: 0.02, railY: 0.055, railZ: 0.02, magY: -0.10, magZ: -0.01 },
  kar98: { muzzleZ: -0.60, barrelY: 0.015, railY: 0.05, railZ: 0.10, magY: -0.055, magZ: 0.03 },
  sks: { muzzleZ: -0.56, barrelY: 0.012, railY: 0.045, railZ: 0.08, magY: -0.06, magZ: 0.02 },
  ump: { muzzleZ: -0.29, barrelY: 0.01, railY: 0.052, railZ: -0.03, magY: -0.075, magZ: -0.03 },
  uzi: { muzzleZ: -0.20, barrelY: 0.015, railY: 0.058, railZ: -0.02, magY: -0.12, magZ: 0.05 },
  s686: { muzzleZ: -0.45, barrelY: 0.03, railY: 0.02, railZ: -0.05, magY: -0.02, magZ: 0.05 },
  p92: { muzzleZ: -0.15, barrelY: 0.035, railY: 0.058, railZ: -0.03, magY: -0.06, magZ: 0.06 },
  awm: { muzzleZ: -0.83, barrelY: 0.02, railY: 0.065, railZ: 0.02, magY: -0.085, magZ: 0.03 },
  rpk: { muzzleZ: -0.75, barrelY: 0.02, railY: 0.055, railZ: 0.02, magY: -0.11, magZ: -0.02 },
  vss: { muzzleZ: -0.53, barrelY: 0.02, railY: 0.06, railZ: 0.03, magY: -0.08, magZ: -0.01 },
  // v16: точки крепления модулей новых стволов
  bizon: { muzzleZ: -0.43, barrelY: 0.02, railY: 0.062, railZ: -0.05, magY: -0.055, magZ: -0.16 },
  nagant: { muzzleZ: -0.175, barrelY: 0.035, railY: 0.052, railZ: -0.02, magY: -0.05, magZ: 0.065 },
  // v22: СВД — оптика уже стоит, точки под глушитель/магазин
  svd: { muzzleZ: -0.76, barrelY: 0.012, railY: 0.062, railZ: 0.09, magY: -0.09, magZ: -0.025 },
  // v23: РПГ — модули несовместимы (кроме запаса ракет — их нет),
  // якорь для единообразия
  rpg7: { muzzleZ: -0.66, barrelY: 0.02, railY: 0.075, railZ: 0.12, magY: -0.07, magZ: -0.06 },
  // v24: ВАЛ — планка слева, но якоря те же (коллиматор/4x, магаз+)
  val: { muzzleZ: -0.41, barrelY: 0.02, railY: 0.06, railZ: 0.08, magY: -0.105, magZ: 0.0 },
}

/** Надеть/снять визуальные модули на модель оружия */
export function applyAttachments(model: THREE.Group, atts: string[]) {
  const old = model.getObjectByName('atts')
  if (old) model.remove(old)
  if (!atts.length) return
  const wid = model.name.replace('weapon_', '')
  const a = ATT_ANCHORS[wid] ?? ATT_ANCHORS.m416
  const grp = new THREE.Group()
  grp.name = 'atts'
  for (const id of atts) {
    switch (id) {
      case 'suppressor': {
        // массивный глушитель на дуло
        cyl(grp, MAT.polymer, 0.021, 0.17, 0, a.barrelY, a.muzzleZ - 0.075)
        cyl(grp, MAT.gunmetal, 0.013, 0.02, 0, a.barrelY, a.muzzleZ - 0.165)
        break
      }
      case 'compensator': {
        // дульный компенсатор с прорезями
        cyl(grp, MAT.steel, 0.018, 0.06, 0, a.barrelY, a.muzzleZ - 0.028)
        box(grp, MAT.gunmetal, 0.045, 0.008, 0.02, 0, a.barrelY + 0.012, a.muzzleZ - 0.03)
        box(grp, MAT.gunmetal, 0.045, 0.008, 0.02, 0, a.barrelY - 0.012, a.muzzleZ - 0.03)
        break
      }
      case 'reddot': {
        // коллиматор: рамка + красная точка
        box(grp, MAT.gunmetal, 0.032, 0.026, 0.045, 0, a.railY + 0.043, a.railZ)
        box(grp, MAT.gunmetal, 0.012, 0.03, 0.012, 0, a.railY + 0.02, a.railZ)
        const dot = new THREE.Mesh(
          new THREE.CircleGeometry(0.004, 8),
          new THREE.MeshBasicMaterial({ color: 0xff2020 }),
        )
        dot.position.set(0, a.railY + 0.043, a.railZ - 0.023)
        grp.add(dot)
        break
      }
      case 'scope4x': {
        // оптика ПСО-4: труба + линзы + кронштейн
        cyl(grp, MAT.gunmetal, 0.017, 0.15, 0, a.railY + 0.052, a.railZ - 0.01)
        cyl(grp, MAT.gunmetal, 0.021, 0.028, 0, a.railY + 0.052, a.railZ - 0.085)
        cyl(grp, MAT.gunmetal, 0.019, 0.025, 0, a.railY + 0.052, a.railZ + 0.065)
        cyl(grp, MAT.glass, 0.016, 0.006, 0, a.railY + 0.052, a.railZ - 0.10)
        cyl(grp, MAT.glass, 0.015, 0.006, 0, a.railY + 0.052, a.railZ + 0.078)
        box(grp, MAT.gunmetal, 0.012, 0.032, 0.012, 0, a.railY + 0.018, a.railZ - 0.02)
        box(grp, MAT.gunmetal, 0.012, 0.032, 0.012, 0, a.railY + 0.018, a.railZ + 0.03)
        break
      }
      case 'extmag': {
        // удлинённый магазин-надставка
        box(grp, MAT.polymerTan, 0.04, 0.09, 0.055, 0, a.magY - 0.055, a.magZ)
        box(grp, MAT.gunmetal, 0.045, 0.012, 0.06, 0, a.magY - 0.012, a.magZ)
        break
      }
      default: break
    }
  }
  model.add(grp)
}
