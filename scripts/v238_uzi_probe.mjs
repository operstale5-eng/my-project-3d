// v238_uzi_probe.mjs — измерить оторванный магазин uzi_fps.glb:
// мировые bbox мешей корпуса («UZI_UZI_0») и магазина («…Magazine and Bullet…»),
// зазор между ними по осям. Запуск: node scripts/v238_uzi_probe.mjs
import * as THREE from 'three'
import { readFileSync } from 'node:fs'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

// Node без DOM: GLTFLoader ждёт self/document для текстур — даём заглушки
if (typeof self === 'undefined') (globalThis).self = globalThis
if (typeof document === 'undefined') (globalThis).document = { createElementNS: () => ({ getContext: () => null }) }
const raw = readFileSync('/home/z/my-project/public/models/weapons/anim/uzi_fps.glb')
const loader = new GLTFLoader()
loader.setMeshoptDecoder(MeshoptDecoder)
const gltf = await loader.parseAsync(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), '')
const scene = gltf.scene
scene.updateMatrixWorld(true)

const boxes = {}
const names = []
scene.traverse(o => {
  const m = o
  if (!m.isMesh || !m.geometry?.attributes?.position) return
  // имена несут СЮЖЕТЫ узлов-родителей (Aim_Aim_0 и т.п.) — реальные
  // имена мешей из JSON: сопоставляем по данным geometry+материалу
  const matName = (Array.isArray(m.material) ? m.material[0] : m.material)?.name || ''
  names.push(`${m.name || m.parent?.name} [${m.parent?.name}] mat=${matName}`)
  m.geometry.computeBoundingBox()
  const bb = m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)
  // корпус = материал material_7 (узел 28) — см. JSON-разбор узлов
  const label = /magaz/i.test(m.name + ' ' + matName) ? 'mag'
    : (matName === 'material_7' ? 'body' : null)
  if (label) { boxes[label] = bb; console.log(`→ ${label}: узел «${m.name}» материал «${matName}»`) }
})
console.log('меши в файле:', names.length)
console.log(names.join('\n'))

const body = boxes.body, mag = boxes.mag
if (!body || !mag) { console.log('body/mag bbox:', boxes); process.exit(1) }
const size = b => b.getSize(new THREE.Vector3()).toArray().map(v => v.toFixed(3))
console.log('\nкорпус bbox min', body.min.toArray().map(v => v.toFixed(3)), 'max', body.max.toArray().map(v => v.toFixed(3)), 'размер', size(body))
console.log('магазин bbox min', mag.min.toArray().map(v => v.toFixed(3)), 'max', mag.max.toArray().map(v => v.toFixed(3)), 'размер', size(mag))
// пересечение по осям
const gap = ['x', 'y', 'z'].map(ax => {
  const ovl = Math.min(body.max[ax], mag.max[ax]) - Math.max(body.min[ax], mag.min[ax])
  return `${ax}: перекрытие ${ovl.toFixed(3)} ${ovl > 0 ? '(стык есть)' : '(РАЗРЫВ ' + (-ovl).toFixed(3) + ')'}`
})
console.log('\n' + gap.join('\n'))
// ближайшие точки по Y (магазин обычно снизу): где верх магазина vs низ корпуса
console.log('верх магазина y=', mag.max.y.toFixed(3), '| низ корпуса y=', body.min.y.toFixed(3),
  '| зазор по Y =', (body.min.y - mag.max.y).toFixed(3))
