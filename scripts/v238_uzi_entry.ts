// v238_uzi_entry.ts — зонд «оторванный магазин UZI»: НАСТОЯЩИЙ
// bakeFpsGun-путь weapons3d.ts (тот же, что в игре: вьюмодель/земля/руки),
// печать покомпонентных bbox в системе fpsInner + рендер с 4 сторон.
// Бандлится в /tmp/uziroot/_uzi.js, страница _uzi.html.
import * as THREE from 'three'
import { loadRealGuns, fpsGunProto, weaponLength } from '../src/lib/game/weapons3d'

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x8fb3d9)
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.01, 50)
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setSize(innerWidth, innerHeight)
renderer.setPixelRatio(1)
document.body.appendChild(renderer.domElement)
scene.add(new THREE.HemisphereLight(0xffffff, 0x445533, 1.2))
const sun = new THREE.DirectionalLight(0xfff1d6, 1.8)
sun.position.set(2, 4, 3)
scene.add(sun)

const g = {
  report: () => g.rep,
  rep: 'ещё грузится',
  vis: null as THREE.Group | null,
  /** вид: iso/left/right/top/front — дуло влево/вправо/сверху/спереди */
  view(dir: string) {
    const all = new THREE.Box3().setFromObject(scene)
    const c = all.getCenter(new THREE.Vector3())
    const r = Math.max(all.getSize(new THREE.Vector3()).length() * 0.65, 0.3)
    const d = 2.2 * r
    if (dir === 'left') camera.position.set(c.x - d, c.y, 0)
    else if (dir === 'right') camera.position.set(c.x + d, c.y, 0)
    else if (dir === 'top') camera.position.set(0.001, c.y + d, 0)
    else if (dir === 'front') camera.position.set(0, c.y, c.z + d)
    else camera.position.set(c.x - d * 0.8, c.y + r * 0.6, d * 0.5)
    camera.lookAt(c)
  },
  shot() {
    renderer.render(scene, camera)
    return renderer.domElement.toDataURL('image/jpeg', 0.9)
  },
}
;(window as unknown as Record<string, unknown>).__uzi = g
let report = 'ещё грузится'
;(window as unknown as Record<string, unknown>).__stripLog = []
loadRealGuns().then(async ok => {
  // v238-АУДИТ: по каждому комплекту — габарит и доля выброшенных
  // фильтром вершин (ожидалось: только uzi теряет патроны)
  const audit: string[] = []
  for (const id of ['akm', 'm416', 'm16a2', 'aug', 'l1a1', 'scarh', 'awm', 'uzi', 's1897', 'romero', 'mk23', 'p92', 'g17', 'p250', 'colt']) {
    const pr = fpsGunProto(id)
    if (!pr) { audit.push(`${id}: НЕТ прототипа`); continue }
    const inn = pr.getObjectByName('fpsInner')
    if (!inn) { audit.push(`${id}: нет fpsInner`); continue }
    let verts = 0
    const bb = new THREE.Box3()
    inn.traverse(o => { const m = o as unknown as THREE.Mesh; if (m.isMesh && m.name !== 'flash') { verts += m.geometry.attributes.position.count; bb.expandByObject(m) } })
    const sz = bb.getSize(new THREE.Vector3())
    audit.push(`${id}: мешей-вершин ${verts}, габарит ${sz.x.toFixed(2)}x${sz.y.toFixed(2)}x${sz.z.toFixed(2)}`)
  }
  report = audit.join('\n') + '\n--- uzi подробно: ---\n'
  const proto = fpsGunProto('uzi')
  if (!proto) { report = 'прототип uzi НЕ загрузился (ok=' + ok + ')'; return }
  const inner = proto.getObjectByName('fpsInner')
  if (!inner) { report = 'нет fpsInner'; return }
  // компоненты в системе оружия: печатаем каждый меш с материалом
  const parts: { name: string; mat: string; bb: THREE.Box3 }[] = []
  inner.updateMatrixWorld(true)
  inner.traverse(o => {
    const m = o as unknown as THREE.Mesh
    if (!m.isMesh || m.name === 'flash') return
    m.geometry.computeBoundingBox()
    const bb = m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld)
    const mat = (Array.isArray(m.material) ? m.material[0] : m.material)?.name || ''
    parts.push({ name: m.name, mat, bb })
  })
  // клон для рендера (сам прототип не трогаем)
  const vis = inner.clone(true)
  ;(vis.getObjectByName('flash') as THREE.Mesh | undefined)?.parent?.remove(vis.getObjectByName('flash')!)
  scene.add(vis)
  // мир-центрирование: bbox всего
  const all = new THREE.Box3()
  for (const p of parts) all.union(p.bb)
  const c = all.getCenter(new THREE.Vector3())
  vis.position.sub(c)
  const sz = all.getSize(new THREE.Vector3())
  report = `uzi fpsInner: мешей ${parts.length}, габарит ${sz.x.toFixed(3)}x${sz.y.toFixed(3)}x${sz.z.toFixed(3)} (L=${weaponLength('uzi')})\n`
  for (const p of parts) {
    const s = p.bb.getSize(new THREE.Vector3())
    report += `  ${p.name} [${p.mat}]: min(${p.bb.min.x.toFixed(3)},${p.bb.min.y.toFixed(3)},${p.bb.min.z.toFixed(3)}) max(${p.bb.max.x.toFixed(3)},${p.bb.max.y.toFixed(3)},${p.bb.max.z.toFixed(3)}) размер ${s.x.toFixed(3)}x${s.y.toFixed(3)}x${s.z.toFixed(3)}\n`
  }
  ;(window as unknown as Record<string, unknown>).__audit = audit.join('\n')
  // v238-диагностика: все объекты рендер-сцены (что за третий объект на кадрах?)
  const scn: string[] = []
  scene.traverse(o => { const m = o as unknown as THREE.Mesh; if (m.isMesh) scn.push(`${m.name} [${m.parent?.name ?? '?'}] верш=${m.geometry?.attributes?.position?.count ?? 0} центр=${m.getWorldPosition(new THREE.Vector3()).toArray().map(v => v.toFixed(2))}`) })
  ;(window as unknown as Record<string, unknown>).__scn = scn.join('\n')
  // зазор по осям между мешами: сортировка по центрам
  const byZ = [...parts].sort((a, b) => (a.bb.min.z + a.bb.max.z) - (b.bb.min.z + b.bb.max.z))
  report += '\nпорядок по Z (дуло −Z):\n'
  for (const p of byZ) report += `  ${p.name} [${p.mat}] центр z=${((p.bb.min.z + p.bb.max.z) / 2).toFixed(3)}\n`
  // связные компоненты каждого меша (патрон = отдельный остров вершин)
  report += '\nкомпоненты связности:\n'
  for (const m of inner.children) {
    const mm = m as unknown as THREE.Mesh
    if (!mm.isMesh || mm.name === 'flash') continue
    const geo = mm.geometry as THREE.BufferGeometry
    if (!geo.index) {
      // неиндексированная геометрия: связность через хэш позиций (округляем
      // до 1e-5 — вершины дублируются между треугольниками точно)
      const pos = geo.attributes.position as THREE.BufferAttribute
      const key = (i: number) => `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`
      const idOf = new Map<string, number>()
      const parent: number[] = []
      for (let i = 0; i < pos.count; i++) {
        const k = key(i)
        const ex = idOf.get(k)
        if (ex === undefined) { idOf.set(k, i); parent[i] = i }
        else parent[i] = ex
      }
      const find = (x: number): number => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x] } return x }
      // треугольники через последовательные тройки
      for (let t = 0; t + 2 < pos.count; t += 3) {
        const a = find(t), b = find(t + 1), c = find(t + 2)
        if (a !== b) parent[a] = b
        if (b !== c) parent[b] = c
      }
      const comp = new Map<number, { cnt: number; bb: THREE.Box3 }>()
      for (let i = 0; i < pos.count; i++) {
        const r = find(i)
        const v = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mm.matrixWorld)
        let e = comp.get(r)
        if (!e) { e = { cnt: 0, bb: new THREE.Box3() }; e.bb.setFromPoints([v]); comp.set(r, e) }
        else e.bb.expandByPoint(v)
        e.cnt++
      }
      const sorted = [...comp.entries()].sort((a, b) => b[1].cnt - a[1].cnt)
      report += `  ${mm.name} [неиндекс.]: ${sorted.length} компонент(ов)\n`
      for (const [root, e] of sorted) {
        const sz = e.bb.getSize(new THREE.Vector3())
        report += `    #${root}: ${e.cnt} верш., ${sz.x.toFixed(3)}x${sz.y.toFixed(3)}x${sz.z.toFixed(3)} @ (${((e.bb.min.x + e.bb.max.x) / 2).toFixed(3)},${((e.bb.min.y + e.bb.max.y) / 2).toFixed(3)},${((e.bb.min.z + e.bb.max.z) / 2).toFixed(3)})\n`
      }
      continue
    }
    const pos = geo.attributes.position as THREE.BufferAttribute
    const idx = geo.index.array as ArrayLike<number>
    const n = pos.count
    const parent = new Int32Array(n)
    for (let i = 0; i < n; i++) parent[i] = i
    const find = (x: number): number => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x] } return x }
    for (let t = 0; t < idx.length; t += 3) {
      const a = find(idx[t]), b = find(idx[t + 1]), c = find(idx[t + 2])
      if (a !== b) parent[a] = b
      if (b !== c) parent[b] = c
    }
    const comp = new Map<number, { cnt: number; bb: THREE.Box3 }>()
    for (let i = 0; i < n; i++) {
      const r = find(i)
      const v = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mm.matrixWorld)
      let e = comp.get(r)
      if (!e) { e = { cnt: 0, bb: new THREE.Box3() }; e.bb.setFromPoints([v]); comp.set(r, e) }
      else e.bb.expandByPoint(v)
      e.cnt++
    }
    const sorted = [...comp.entries()].sort((a, b) => b[1].cnt - a[1].cnt)
    report += `  ${mm.name}: ${sorted.length} компонент(ов)\n`
    for (const [root, e] of sorted) {
      const s = e.bb.getSize(new THREE.Vector3())
      report += `    #${root}: ${e.cnt} верш., ${s.x.toFixed(3)}x${s.y.toFixed(3)}x${s.z.toFixed(3)} @ (${((e.bb.min.x + e.bb.max.x) / 2).toFixed(3)},${((e.bb.min.y + e.bb.max.y) / 2).toFixed(3)},${((e.bb.min.z + e.bb.max.z) / 2).toFixed(3)})\n`
    }
  }
  g.rep = report
  g.vis = vis
})

;(function loop() {
  requestAnimationFrame(loop)
  renderer.render(scene, camera)
})()
