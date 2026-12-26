// Проба колеса «Припять»: реальные центр/радиусы/состав нод.
// Грузим GLB, меряем bbox каждого ребёнка корня, сверяем с FERRIS-константами v175.
import { readFileSync } from 'node:fs'
// полифилл браузерного окружения для GLTFLoader (self/URL/createImageBitmap)
if (typeof globalThis.self === 'undefined') globalThis.self = globalThis
if (typeof globalThis.createImageBitmap === 'undefined') {
  globalThis.createImageBitmap = async () => { throw new Error('no image decode in node') }
}
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

const path = process.argv[2] || '/home/z/my-project/public/models/props/ferris_wheel.glb'
const buf = readFileSync(path)
const loader = new GLTFLoader()
const g = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
const root = g.scene.getObjectByName('GLTF_SceneRootNode') ?? g.scene

// полная коробка
const bbAll = new THREE.Box3().setFromObject(root)
console.log('ОБЩИЙ bbox: min', bbAll.min.toArray().map(v => v.toFixed(2)).join(','),
  'max', bbAll.max.toArray().map(v => v.toFixed(2)).join(','))
console.log('размер:', bbAll.getSize(new THREE.Vector3()).toArray().map(v => v.toFixed(2)).join(','))

// группировка детей по имени (русские имена декодируем как есть — покажем hex если не printable)
const groups = {}
for (const o of root.children) {
  const b = new THREE.Box3().setFromObject(o)
  if (b.isEmpty()) continue
  const c = b.getCenter(new THREE.Vector3())
  const s = b.getSize(new THREE.Vector3())
  // базовое имя без .###_#
  let nm = o.name.replace(/\.\d+_\d+$/, '').replace(/_\d+$/, '')
  // русские имена могли прийти кривыми — нормализуем
  const printable = /^[\x20-\x7Eа-яА-ЯёЁ]+$/.test(nm)
  const key = printable ? nm : '<nonascii:' + Array.from(nm).map(ch => ch.codePointAt(0).toString(16)).join('_') + '>'
  if (!groups[key]) groups[key] = { n: 0, cx: 0, cy: 0, cz: 0, rmin: 1e9, rmax: -1e9, maxs: 0 }
  const G = groups[key]
  G.n++
  G.cx += c.x; G.cy += c.y; G.cz += c.z
  G.maxs = Math.max(G.maxs, s.x, s.y, s.z)
  const hub = new THREE.Vector3(0, 0.14, 0) // гипотеза v175
  const dx = c.x - hub.x, dy = c.y - hub.y
  const rr = Math.hypot(dx, dy)
  G.rmin = Math.min(G.rmin, rr); G.rmax = Math.max(G.rmax, rr)
}
console.log('\nГРУППЫ (центр усредн., радиус от гипотетической ступицы (0,0.14,0)):')
for (const [k, G] of Object.entries(groups).sort((a, b) => b[1].n - a[1].n)) {
  console.log(`  ${String(G.n).padStart(3)}× ${k.padEnd(28)} avg=(${(G.cx / G.n).toFixed(2)}, ${(G.cy / G.n).toFixed(2)}, ${(G.cz / G.n).toFixed(2)}) r=[${G.rmin.toFixed(2)}..${G.rmax.toFixed(2)}] maxDim=${G.maxs.toFixed(2)}`)
}

// кабинки: точные центры и радиусы
const cabs = root.children.filter(o => /^cab/.test(o.name))
console.log('\nКАБИНКИ:', cabs.length)
let sumR = 0
for (const cab of cabs) {
  const b = new THREE.Box3().setFromObject(cab)
  const c = b.getCenter(new THREE.Vector3())
  const s = b.getSize(new THREE.Vector3())
  const r = Math.hypot(c.x, c.y - 0.14)
  sumR += r
  if (cabs.indexOf(cab) < 6 || cabs.indexOf(cab) === cabs.length - 1)
    console.log(`  ${cab.name}: центр=(${c.x.toFixed(3)}, ${c.y.toFixed(3)}, ${c.z.toFixed(3)}) r=${r.toFixed(3)} размер=${s.toArray().map(v => v.toFixed(2)).join(',')}`)
}
console.log('  средний r кабинок:', (sumR / cabs.length).toFixed(3))

// спицы/обод: узлы 1_114..6_113 + mojibake группы — что вращается?
console.log('\nУЗЛЫ 1_114/2_117/3_116/4_118/6_113/bolts (гипотеза «спин» v175):')
for (const nm of ['1_114', '2_117', '3_116', '4_118', '6_113', 'bolts1_115', 'bolts2_9', 'bolts2.001_8']) {
  const o = root.children.find(ch => ch.name === nm)
  if (!o) { console.log(`  ${nm}: НЕ НАЙДЕН`); continue }
  const b = new THREE.Box3().setFromObject(o)
  const c = b.getCenter(new THREE.Vector3())
  const s = b.getSize(new THREE.Vector3())
  console.log(`  ${nm}: центр=(${c.x.toFixed(2)}, ${c.y.toFixed(2)}, ${c.z.toFixed(2)}) размер=${s.toArray().map(v => v.toFixed(2)).join(',')} maxY=${b.max.y.toFixed(2)} minY=${b.min.y.toFixed(2)}`)
}
