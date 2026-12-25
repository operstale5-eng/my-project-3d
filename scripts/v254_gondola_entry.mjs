// v254_gondola_entry.mjs — разведка модели станции канатки
// (ski_gondola_station.glb): габариты, «срезы» заполнения по высоте и
// вдоль длинной оси (где стены/проёмы/пол), 4 вида + вид сверху в PNG.
import * as THREE from 'three'
import { getGLTFLoader } from '../src/lib/game/gltfLoaders.ts'

const f = (n) => Number.isFinite(n) ? n.toFixed(2) : String(n)

async function run() {
  const out = []
  const gltf = await getGLTFLoader().loadAsync('/models/buildings/ski_gondola_station.glb')
  const root = gltf.scene.getObjectByName('GLTF_SceneRootNode') ?? gltf.scene
  const wrap = new THREE.Group()
  wrap.add(root)
  wrap.updateMatrixWorld(true)
  const bb = new THREE.Box3().setFromObject(wrap)
  const c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3())
  out.push(`сырой bbox: x ${f(bb.min.x)}..${f(bb.max.x)} y ${f(bb.min.y)}..${f(bb.max.y)} z ${f(bb.min.z)}..${f(bb.max.z)} | размер ${f(sz.x)} × ${f(sz.y)} × ${f(sz.z)}`)
  // репивот как в props.ts + нормировка к высоте 10 м
  root.position.sub(c); root.position.y += sz.y / 2
  wrap.updateMatrixWorld(true)
  const k = 10 / sz.y
  root.scale.setScalar(k)
  wrap.updateMatrixWorld(true)
  const b2 = new THREE.Box3().setFromObject(wrap)
  const s2 = b2.getSize(new THREE.Vector3())
  out.push(`после репивота и масштаба к высоте 10 м: размер ${f(s2.x)} × ${f(s2.y)} × ${f(s2.z)} (x ${f(b2.min.x)}..${f(b2.max.x)}, z ${f(b2.min.z)}..${f(b2.max.z)})`)

  // треугольники в мировых координатах (после масштаба)
  const tris = []
  const names = []
  wrap.updateMatrixWorld(true)
  wrap.traverse(o => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return
    const pa = o.geometry.attributes.position
    const ia = o.geometry.index
    const v = new THREE.Vector3()
    const n = ia ? ia.count : pa.count
    for (let i = 0; i + 2 < n; i += 3) {
      const t = []
      for (let j = 0; j < 3; j++) { v.fromBufferAttribute(pa, ia ? ia.getX(i + j) : i + j).applyMatrix4(o.matrixWorld); t.push(v.clone()) }
      tris.push(t); names.push(o.name)
    }
  })
  out.push(`треугольников: ${tris.length}`)
  // сетка заполнения: ячейки 1×1 м по XZ × 10 уровней по высоте
  const NX = Math.ceil(s2.x) + 1, NZ = Math.ceil(s2.z) + 1, NY = 10
  const occ = new Uint8Array(NX * NZ * NY)
  const cellOf = (p) => [Math.floor(p.x - b2.min.x), Math.floor(p.y - b2.min.y), Math.floor(p.z - b2.min.z)]
  for (const t of tris) {
    // барицентрическая выборка по треугольнику (шаг ~0.5 м)
    const e1 = t[1].clone().sub(t[0]), e2 = t[2].clone().sub(t[0])
    const n = Math.max(1, Math.ceil(Math.max(e1.length(), e2.length()) / 0.5))
    const p = new THREE.Vector3()
    for (let a = 0; a <= n; a++) for (let b = 0; b <= n - a; b++) {
      p.copy(t[0]).addScaledVector(e1, a / n).addScaledVector(e2, b / n)
      const [ix, iy, iz] = cellOf(p)
      if (ix < 0 || iz < 0 || ix >= NX || iz >= NZ) continue
      const yy = Math.min(NY - 1, Math.max(0, iy))
      occ[(yy * NZ + iz) * NX + ix] = 1
    }
  }
  const y0 = b2.min.y
  out.push('\nЗаполнение по высоте (доля ячеек XZ 1×1 м с геометрией) и карты планов (X горизонталь →, Z вертикаль ↓; # — ячейка занята):')
  for (let yy = NY - 1; yy >= 0; yy--) {
    let cnt = 0
    const rows = []
    for (let iz = 0; iz < NZ; iz++) {
      let r = ''
      for (let ix = 0; ix < NX; ix++) { const v = occ[(yy * NZ + iz) * NX + ix]; if (v) cnt++; r += v ? '#' : '.' }
      rows.push(r)
    }
    out.push(`\nуровень y ${f(y0 + yy)}..${f(y0 + yy + 1)} м: занято ${cnt}/${NX * NZ} (${(100 * cnt / (NX * NZ)).toFixed(0)}%)`)
    if (yy === 0 || yy === 1 || yy === 4 || yy === 7 || yy === 9) out.push(...rows)
  }
  // «прозрачность» вдоль оси Z (трасса проходит вдоль Z?): для каждого X-столбца — есть ли сквозной проход по Z на уровне 1..3 м
  out.push('\nПроёмы: столбцы по X (1 м), в которых на уровнях y=1..3 м занято < 30% ячеек по Z (сквозной проход вдоль Z):')
  const openX = []
  for (let ix = 0; ix < NX; ix++) {
    let cnt = 0, tot = 0
    for (let iz = 0; iz < NZ; iz++) for (let yy = 1; yy <= 3; yy++) { tot++; if (occ[(yy * NZ + iz) * NX + ix]) cnt++ }
    if (cnt / tot < 0.3) openX.push(f(b2.min.x + ix))
  }
  out.push('  ' + openX.join(', '))
  const openZ = []
  for (let iz = 0; iz < NZ; iz++) {
    let cnt = 0, tot = 0
    for (let ix = 0; ix < NX; ix++) for (let yy = 1; yy <= 3; yy++) { tot++; if (occ[(yy * NZ + iz) * NX + ix]) cnt++ }
    if (cnt / tot < 0.3) openZ.push(f(b2.min.z + iz))
  }
  out.push('Проёмы: строки по Z, в которых на уровнях y=1..3 м занято < 30% ячеек по X (сквозной проход вдоль X):')
  out.push('  ' + openZ.join(', '))

  // --- рендер 4 видов + сверху ---
  const W = 420, H = 320
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  renderer.setSize(W, H); renderer.setPixelRatio(1)
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xcfdbe6)
  scene.add(new THREE.HemisphereLight(0xffffff, 0x556655, 1.5))
  const sun = new THREE.DirectionalLight(0xffffff, 2.0); sun.position.set(30, 40, 20); scene.add(sun)
  scene.add(wrap)
  const grid = new THREE.GridHelper(Math.max(s2.x, s2.z) * 1.4, 20, 0x4466aa, 0x8899aa); grid.position.y = 0; scene.add(grid)
  const cam = new THREE.PerspectiveCamera(40, W / H, 0.1, 500)
  const ctr = b2.getCenter(new THREE.Vector3())
  const R = Math.max(s2.x, s2.z) * 0.95
  const views = [['front+z', [ctr.x, 6, ctr.z + R]], ['side+x', [ctr.x + R, 6, ctr.z]], ['iso', [ctr.x + R * 0.7, R * 0.6, ctr.z + R * 0.7]], ['top', [ctr.x, R * 2.2, ctr.z + 0.01]]]
  window.__shots = {}
  for (const [name, pos] of views) {
    cam.position.set(...pos); cam.lookAt(ctr.x, name === 'top' ? 0 : s2.y * 0.4, ctr.z)
    renderer.render(scene, cam)
    window.__shots[name] = renderer.domElement.toDataURL('image/png')
  }
  window.__probeOut = out.join('\n')
}
run().catch((e) => { window.__probeOut = 'ERROR ' + ((e && e.stack) || e) })
