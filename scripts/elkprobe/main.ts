// elkprobe/main.ts — лёгкая страница проверки ЛОСЯ отдельным видом:
// только FaunaSystem (без мира/городов — рельеф через terrainHeight).
// window.__elk — API зонда: phase, animals() — список {kind, hq, clips,
// y, scale, pos}. Запускается тем же esbuild-бандлом, что sfview.
import * as THREE from 'three'
import { terrainHeight } from '../../src/lib/game/world'
import { setWinter } from '../../src/lib/game/winter'
import { FaunaSystem } from '../../src/lib/game/fauna'

const q = new URLSearchParams(location.search)
setWinter(q.get('winter') === '1')
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true })
renderer.setSize(480, 270)
renderer.setPixelRatio(1)
document.body.appendChild(renderer.domElement)
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x9fb6c9)
scene.add(new THREE.HemisphereLight(0xdfe8f5, 0x3a3428, 1.5))
const sun = new THREE.DirectionalLight(0xfff2dd, 2.2)
sun.position.set(320, 520, 180)
scene.add(sun)

const api: Record<string, unknown> = { phase: 'spawn' }
;(window as unknown as { __elk: Record<string, unknown> }).__elk = api

// рандом с фиксированным сидом — стада детерминированы
let seed = 20261218
const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff }

const fauna = new FaunaSystem(scene, rand)
fauna.requestHQ()   // грузим elk_hq (лося) — на игре вызывается из game.ts
api.animals = () => fauna.animals.map(a => ({
  kind: a.kind,
  hq: !!a.mixer,
  clips: Object.keys(a.clips ?? {}),
  meshes: a.group.children.length,
  torso: a.group.children[0]?.children?.length ?? 0,
  y: +a.pos.y.toFixed(2),
  scale: +a.scale.toFixed(2),
  pos: [Math.round(a.pos.x), Math.round(a.pos.z)],
  alive: a.alive,
}))

// HQ-модели грузятся асинхронно — ждём 16 тиков по 500 мс
let ticks = 0
const clock = new THREE.Clock()
const playerPos = new THREE.Vector3(0, 0, 0)
const iv = setInterval(() => {
  fauna.update(Math.min(clock.getDelta() * 4, 0.5), playerPos, true, false)
  renderer.render(scene, camera_of())
  ticks++
  api.ticks = ticks
  if (ticks >= 16) { api.phase = 'ready'; clearInterval(iv) }
}, 500)

function camera_of() {
  // камера над северо-западным стадом лосей (-520,-140), выше рельефа
  const cam = new THREE.PerspectiveCamera(55, 480 / 270, 0.3, 3000)
  cam.position.set(-508, 24, -125)
  cam.lookAt(-524, 10, -138)
  return cam
}
