// sfview/main.ts — лёгкая страница проверки расстановки мировых моделей:
// только buildWorld + кит мировых моделей + дословный код расстановки из
// game.ts (block.ts, автогенератор scripts/v249_3_sfview_build.py).
// ?winter=1 — зимняя расстановка. window.__sf — API для зонда:
//   phase ('world'|'props'|'ready'), list — паспорт, groups() — поставленные
//   модели с bbox, shot(i, mode) — JPEG dataURL ('iso' | 'eye' | 'far')
import * as THREE from 'three'
import { buildWorld, waterSurfaceAt, ROAD_AXES, distToSeg2D, collidersNear, type WorldData } from '../../src/lib/game/world'
import { setWinter } from '../../src/lib/game/winter'
import { loadWorldProps } from '../../src/lib/game/props'
import { placeAll, type Host } from './block'

const q = new URLSearchParams(location.search)
setWinter(q.get('winter') === '1')
const W = 480, H = 270   // v249.3: меньше кадр — снимки не роняют браузер по памяти
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true })
renderer.setSize(W, H)
renderer.setPixelRatio(1)
renderer.outputColorSpace = THREE.SRGBColorSpace
document.body.appendChild(renderer.domElement)
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x9fb6c9)
scene.add(new THREE.HemisphereLight(0xdfe8f5, 0x3a3428, 1.5))
const sun = new THREE.DirectionalLight(0xfff2dd, 2.2)
sun.position.set(320, 520, 180)
scene.add(sun)
const camera = new THREE.PerspectiveCamera(55, W / H, 0.3, 3000)

const sf: Record<string, unknown> = { phase: 'world' }
;(window as unknown as { __sf: Record<string, unknown> }).__sf = sf
const host: Host = { scene, world: null as unknown as WorldData, xmasTrees: [], pumpjackMixer: null, sfMixers: [], sfFlyers: [], sfT: 0, rand: Math.random }

type Item = { key: string; x: number; z: number; g: THREE.Object3D; box: THREE.Box3 }
const items: Item[] = []

try {
  host.world = buildWorld(scene, 'low')
  sf.phase = 'props'
  loadWorldProps().then(() => {
    const list = placeAll(host)
    const byPos = new Map<string, THREE.Object3D>()
    for (const o of scene.children) {
      const n = String(o.name)
      if (n.startsWith('worldprop:')) byPos.set(n.slice(10) + '|' + o.position.x.toFixed(2) + '|' + o.position.z.toFixed(2), o)
    }
    for (const s of list as { key: string; x: number; z: number }[]) {
      const g = byPos.get(s.key + '|' + s.x.toFixed(2) + '|' + s.z.toFixed(2))
      if (g) items.push({ key: s.key, x: s.x, z: s.z, g, box: new THREE.Box3().setFromObject(g) })
    }
    sf.list = list
    sf.phase = 'ready'
  }).catch((e: unknown) => { sf.phase = 'error props: ' + String(e) })
} catch (e) {
  sf.phase = 'error world: ' + String(e)
}

function render(cx: number, cy: number, cz: number, dist: number, elev: number, azim: number): string {
  camera.position.set(cx + Math.cos(azim) * Math.cos(elev) * dist, cy + Math.sin(elev) * dist, cz + Math.sin(azim) * Math.cos(elev) * dist)
  camera.lookAt(cx, cy, cz)
  renderer.render(scene, camera)
  return renderer.domElement.toDataURL('image/jpeg', 0.8)
}

sf.groups = () => items.map((it, i) => ({ i, key: it.key, x: +it.x.toFixed(1), z: +it.z.toFixed(1), y0: +it.box.min.y.toFixed(2), y1: +it.box.max.y.toFixed(2),
  sx: +it.box.getSize(new THREE.Vector3()).x.toFixed(1), sy: +it.box.getSize(new THREE.Vector3()).y.toFixed(1), sz: +it.box.getSize(new THREE.Vector3()).z.toFixed(1) }))
sf.ground = (x: number, z: number) => host.world.meshHeight(x, z)
sf.shot = (i: number, mode = 'iso') => {
  const it = items[i]
  if (!it) return ''
  const s = it.box.getSize(new THREE.Vector3())
  const c = it.box.getCenter(new THREE.Vector3())
  const size = Math.max(s.x, s.y, s.z)
  if (mode === 'iso') return render(c.x, c.y, c.z, size * 1.5 + 4, 0.42, 0.75)
  if (mode === 'far') return render(c.x, c.y, c.z, size * 3.2 + 30, 0.3, 0.9)
  // eye — с высоты глаз игрока, чтобы видеть висит/проваливается ли модель
  const d = Math.max(7, size * 0.9 + 5)
  return render(it.box.min.x + s.x / 2, it.box.max.y * 0.45, it.box.min.z + s.z / 2, d, 0.12, 0.75)
}

// flat() — поиск ровной сухой площадки под подошву hx×hz вокруг (x0,z0):
// те же проверки, что в паспорте putW (вода/уклон/дорога/статика/коллайдер)
let staticXZ: number[] | null = null
sf.flat = (x0: number, z0: number, hx: number, hz: number, R = 60, step = 2, avoid: [number, number, number, number][] = []) => {
  const meshY = host.world.meshHeight
  if (!staticXZ) {
    staticXZ = []
    const v = new THREE.Vector3()
    for (const m of host.world.staticMeshes) { const p = m.getWorldPosition(v); staticXZ.push(p.x, p.z) }
  }
  const out: { x: number; z: number; slope: number; y: number; d: number; road: number }[] = []
  const pts = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]
  for (let dx = -R; dx <= R; dx += step) for (let dz = -R; dz <= R; dz += step) {
    const x = x0 + dx, z = z0 + dz
    let lo = Infinity, hi = -Infinity, wet = 0, bad = false
    for (const [sx, sz] of pts) {
      const h = meshY(x + sx * hx, z + sz * hz)
      if (!isFinite(h)) { bad = true; break }
      lo = Math.min(lo, h); hi = Math.max(hi, h)
      if (waterSurfaceAt(x + sx * hx, z + sz * hz) !== null) wet++
    }
    if (bad || wet) continue
    let road = Infinity
    for (const r of ROAD_AXES) road = Math.min(road, distToSeg2D(x, z, r.ax, r.az, r.bx, r.bz))
    const rr = Math.max(hx, hz)
    if (road < rr + 3.5) continue
    let over = 0
    for (let i = 0; i < staticXZ.length; i += 2) {
      const ddx = staticXZ[i] - x, ddz = staticXZ[i + 1] - z
      if (ddx * ddx + ddz * ddz < rr * rr && Math.abs(ddx) < hx + 1 && Math.abs(ddz) < hz + 1) over++
    }
    if (over > 0) continue
    let own = 0
    for (const c of collidersNear(x, z) as { cx: number; cz: number; hx?: number; hz?: number; r?: number }[]) {
      const ex = c.hx ?? c.r ?? 0, ez = c.hz ?? c.r ?? 0
      if (Math.abs(c.cx - x) < ex + hx + 1 && Math.abs(c.cz - z) < ez + hz + 1) own++
    }
    if (own) continue
    // avoid — уже выбранные площадки [x, z, hx, hz] (ряд контейнеров и т. п.)
    let clash = false
    for (const [ax, az, ahx, ahz] of avoid) if (Math.abs(ax - x) < ahx + hx + 1 && Math.abs(az - z) < ahz + hz + 1) { clash = true; break }
    if (clash) continue
    out.push({ x, z, slope: +(hi - lo).toFixed(2), y: +meshY(x, z).toFixed(2), d: Math.round(Math.hypot(dx, dz)), road: Math.round(road) })
  }
  out.sort((a, b) => (a.slope * 3 + a.d * 0.05) - (b.slope * 3 + b.d * 0.05))
  return { n: out.length, best: out.slice(0, 6) }
}
