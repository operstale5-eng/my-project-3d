// v235_gallery_entry.ts — «галерея» массового лута для визуальной проверки:
// НАСТОЯЩИЕ lootglb.ts + gltfLoaders.ts (Draco) и те же GLB-файлы из бандла,
// раскладка как в loot.ts: держатель на y+0.18, случайный поворот, фолбэк lootfb,
// замена через onLootGlbsLoaded → refreshLootGlb. Без тяжёлого игрового мира.
// Бандлится скриптом v235_gallery.mjs в desktop-web/_gallery.js.
import * as THREE from 'three'
import { LOOT_GLBS, lootGlbModel, onLootGlbsLoaded, refreshLootGlb } from '../src/lib/game/lootglb'

// ?from=N&to=M — показать только часть моделей: если программный рендер
// падает на одной из них, остальные всё равно получится снять.
// ?key=K&rot=x,y,z(градусы)&lift=м — один предмет с подменённым поворотом
// (перебор ориентации скриптом v235_orient.mjs; страница каждый раз новая)
const q = new URLSearchParams(location.search)
const only = q.get('key')
const from = q.has('from') ? +q.get('from')! : 0
const to = q.has('to') ? +q.get('to')! : Object.keys(LOOT_GLBS).length - 1
const keys = only ? [only] : Object.keys(LOOT_GLBS).slice(from, to + 1)
if (only && q.get('rot')) {
  const [x, y, z] = q.get('rot')!.split(',').map(Number)
  LOOT_GLBS[only].rot = [x * Math.PI / 180, y * Math.PI / 180, z * Math.PI / 180]
}
if (only && q.get('lift')) LOOT_GLBS[only].lift = +q.get('lift')!
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x8fb3d9)
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 60)
// preserveDrawingBuffer: снимок читается из самого canvas (toDataURL) —
// CDP-скрины под swiftshader падали «Internal error» на втором кадре
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setSize(innerWidth, innerHeight)
renderer.setPixelRatio(1)
document.body.appendChild(renderer.domElement)

scene.add(new THREE.HemisphereLight(0xd6e8ff, 0x5f7048, 1.25))
const sun = new THREE.DirectionalLight(0xfff1d6, 1.9)
sun.position.set(2.5, 5, 1.5)
scene.add(sun)
const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshLambertMaterial({ color: 0x5b7740 }))
ground.rotation.x = -Math.PI / 2
scene.add(ground)

// предметы в ряд с шагом 0.6 м; держатель — как у лежащего лота (y + 0.18)
const state: Record<string, string> = {}
const holders: Record<string, THREE.Group> = {}
keys.forEach((key, i) => {
  const holder = new THREE.Group()
  const glb = lootGlbModel(key)
  if (glb) {
    holder.add(glb)
    state[key] = 'glb'
  } else {
    const fb = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), new THREE.MeshLambertMaterial({ color: 0x8a8a8a }))
    fb.name = 'lootfb'
    fb.position.y = 0.1
    holder.add(fb)
    state[key] = 'fb'
  }
  holder.position.set((i - (keys.length - 1) / 2) * 0.6, 0.18, 0)
  holder.rotation.y = (i * 1.37) % (Math.PI * 2)
  scene.add(holder)
  holders[key] = holder
})
onLootGlbsLoaded(() => {
  for (const key of keys) {
    const nm = refreshLootGlb(key, holders[key])
    if (nm) { holders[key].add(nm); state[key] = 'glb' }
  }
})

const W = 0.6
const g = {
  keys, state, holders,
  /** вид на группу из 3 предметов: камера глазами игрока (1.45 м), наклон вниз */
  view(n: number) {
    const first = n * 3
    const cx = ((first + Math.min(2, keys.length - 1 - first)) / 2 - (keys.length - 1) / 2) * W
    camera.position.set(cx, 1.45, 1.25)
    camera.lookAt(cx, 0.2, 0)
  },
  /** близкий вид на один предмет: чтобы рассмотреть детали */
  close(i: number) {
    const key = keys[i]
    const h = holders[key]
    camera.position.set(h.position.x + 0.3, 0.52, 0.5)
    camera.lookAt(h.position.x, 0.24, 0)
  },
  /** глазами игрока: камера 1.45 м в 1.25 м от предмета, наклон вниз (как в игре) */
  eye(i: number) {
    const h = holders[keys[i]]
    camera.position.set(h.position.x + 0.75, 1.45, 1.0)
    camera.lookAt(h.position.x, 0.25, 0)
  },
  /** нижний боковой вид: хорошо видно форму и профиль */
  side(i: number) {
    const h = holders[keys[i]]
    camera.position.set(h.position.x + 0.55, 0.5, 0.95)
    camera.lookAt(h.position.x, 0.2, 0)
  },
  /** снимок текущего кадра (JPEG data-URL) — сразу после render */
  shot() {
    renderer.render(scene, camera)
    return renderer.domElement.toDataURL('image/jpeg', 0.86)
  },
}
;(window as unknown as Record<string, unknown>).__gal = g
g.view(0)
;(function loop() { requestAnimationFrame(loop); renderer.render(scene, camera) })()
