// v254_view_entry.mjs — отрисовка пропа игры (props.ts → buildWorldProp)
// с четырёх сторон в JPEG: визуальная проверка масштаба/ориентации
// перед интеграцией. Параметры — в window.__view = { key, height }.
import * as THREE from 'three'
import * as P from '../src/lib/game/props.ts'

async function run() {
  const cfg = window.__view || { key: 'pumpjack_sf', height: 7 }
  await P.loadWorldProps()
  const b = P.buildWorldProp(cfg.key, cfg.height || 0)
  const g = b.group
  g.updateMatrixWorld(true)
  const bb = new THREE.Box3().setFromObject(g)
  const sz = bb.getSize(new THREE.Vector3())
  const ctr = bb.getCenter(new THREE.Vector3())
  const W = 480, H = 360
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  renderer.setSize(W, H); renderer.setPixelRatio(1)
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xcfdbe6)
  scene.add(new THREE.HemisphereLight(0xffffff, 0x556655, 1.5))
  const sun = new THREE.DirectionalLight(0xffffff, 2.0); sun.position.set(30, 40, 20); scene.add(sun)
  scene.add(g)
  const grid = new THREE.GridHelper(Math.max(sz.x, sz.z) * 1.6, Math.round(Math.max(sz.x, sz.z) * 1.6), 0x4466aa, 0x8899aa); scene.add(grid)
  const cam = new THREE.PerspectiveCamera(40, W / H, 0.1, 800)
  const R = Math.max(sz.x, sz.z, sz.y * 1.4) * 1.25
  const views = [['iso', [ctr.x + R * 0.7, ctr.y + R * 0.5, ctr.z + R * 0.7]], ['front+z', [ctr.x, ctr.y, ctr.z + R]], ['side+x', [ctr.x + R, ctr.y, ctr.z]], ['top', [ctr.x, R * 2.2, ctr.z + 0.01]]]
  window.__shots = {}
  for (const [name, pos] of views) {
    cam.position.set(...pos); cam.lookAt(name === 'top' ? ctr.x : ctr.x, name === 'top' ? 0 : ctr.y, name === 'top' ? ctr.z : ctr.z)
    renderer.render(scene, cam)
    window.__shots[name] = renderer.domElement.toDataURL('image/png')
  }
  window.__probeOut = `${cfg.key} h=${cfg.height}: размер ${sz.x.toFixed(2)} × ${sz.y.toFixed(2)} × ${sz.z.toFixed(2)}`
}
run().catch((e) => { window.__probeOut = 'ERROR ' + ((e && e.stack) || e) })
