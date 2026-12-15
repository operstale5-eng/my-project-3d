// v236_gungallery_entry.ts — галерея оружия-лута для проверки v236
// «ОРУЖИЕ НА ЗЕМЛЕ В ИСХОДНОМ КАЧЕСТВЕ»: НАСТОЯЩИЕ weapons3d.ts и
// loot.ts (buildWeaponLootHolder / refreshWeaponLootHolder / updateGunLod),
// настоящие комплекты weapons/anim/*.glb. Два ряда: ближний (текстурный
// комплект) и дальний (слитый меш — как было в v235) для сравнения.
// Бандлится скриптом v236_gunproof.mjs в desktop-web/_gun.js.
import * as THREE from 'three'
import { getGLTFLoader } from '../src/lib/game/gltfLoaders'
import { loadRealGuns, realGunsReady, weaponLength, buildFpsGunFromData, fpsGunProto, pca3 } from '../src/lib/game/weapons3d'
import { buildWeaponLootHolder, refreshWeaponLootHolder, updateGunLod } from '../src/lib/game/loot'

const q = new URLSearchParams(location.search)
const IDS = (q.get('ids') || 'akm,m416,m16a2,aug,l1a1,scarh,awm,uzi,s1897,romero,mk23,p92,g17,p250,colt').split(',')

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x8fb3d9)
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 60)
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setSize(innerWidth, innerHeight)
renderer.setPixelRatio(1)
document.body.appendChild(renderer.domElement)
scene.add(new THREE.HemisphereLight(0xd6e8ff, 0x5f7048, 1.25))
const sun = new THREE.DirectionalLight(0xfff1d6, 1.9)
sun.position.set(2.5, 5, 1.5)
scene.add(sun)
const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshLambertMaterial({ color: 0x5b7740 }))
ground.rotation.x = -Math.PI / 2
scene.add(ground)
// кольцо редкости — как у лута в игре (держатель стоит на y+0.18)
const ringGeo = new THREE.RingGeometry(0.26, 0.36, 24)
const ringMat = new THREE.MeshBasicMaterial({ color: 0x4fa3ff, transparent: true, opacity: 0.30, depthWrite: false, side: THREE.DoubleSide })

const STEP = 1.0
const holders: THREE.Group[] = []
const xOf = (i: number) => (i - (IDS.length - 1) / 2) * STEP
IDS.forEach((id, i) => {
  // ближний ряд z=0: текстурный комплект; дальний z=1.1: слитый меш
  for (const [z, near] of [[0, true], [1.1, false]] as [number, boolean][]) {
    const h = buildWeaponLootHolder(id, near ? 0.35 : -0.5)
    const ring = new THREE.Mesh(ringGeo, ringMat)
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.03
    h.add(ring)
    h.position.set(xOf(i), 0.18, z)
    h.userData.gunId = id
    scene.add(h)
    updateGunLod(h, near ? 0 : 1e6)
    if (near) holders[i] = h
  }
})
loadRealGuns().then(() => { refresh(); (window as unknown as Record<string, unknown>).__gunLoaded = true })
function refresh() {
  // пере-собрать держатели так же, как LootSystem.refreshWeaponLoot()
  for (const h of scene.children.filter(o => o.userData.gunId)) {
    refreshWeaponLootHolder(h, h.userData.gunId as string)
    updateGunLod(h, h.position.z === 0 ? 0 : 1e6)
  }
}

/** числовая проверка: меши/материалы/карты + габариты держателя в мире */
function stats() {
  return IDS.map((id, i) => {
    const h = holders[i]
    const gl = h.userData.gunhq as { hq: THREE.Object3D; flat: THREE.Object3D; near: boolean } | null
    const box = (o: THREE.Object3D) => {
      o.updateMatrixWorld(true)
      const b = new THREE.Box3().setFromObject(o, true)
      const s = b.getSize(new THREE.Vector3())
      return { minY: +b.min.y.toFixed(3), maxY: +b.max.y.toFixed(3), len: +Math.max(s.x, s.z).toFixed(3), h: +s.y.toFixed(3) }
    }
    let meshes = 0
    const mats = new Set<string>()
    let withMap = 0
    gl?.hq.traverse(o => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      meshes++
      for (const mt of Array.isArray(m.material) ? m.material : [m.material]) {
        mats.add(mt.uuid)
        if ((mt as THREE.MeshPhongMaterial).map) withMap++
      }
    })
    return {
      id, L: weaponLength(id), hq: !!gl, meshes, materials: mats.size, withMap,
      visible: gl ? (gl.near ? 'hq' : 'flat') : 'flat-only',
      hqBox: gl ? box(gl.hq) : null, flatBox: box(gl ? gl.flat : h),
    }
  })
}

const g = {
  ids: IDS, holders, stats,
  loaded: () => realGunsReady(),
  /** ЭТАЛОН: тот же id, но файл кита ДО пережатия v234 (desktop-web/_old)
   *  — пофайловые габариты мешей в системе прототипа (дуло −Z, центр 0) */
  async ref(id: string, file: string) {
    const r = await fetch('/_old/' + file)
    if (!r.ok) return 'HTTP ' + r.status
    const proto = await buildFpsGunFromData(id, await r.arrayBuffer())
    if (!proto) return 'прототип null'
    const inner = proto.getObjectByName('fpsInner')!
    const lines: string[] = []
    for (const m of inner.children as THREE.Mesh[]) {
      if (!m.isMesh || m.name === 'flash') continue
      m.geometry.computeBoundingBox()
      const b = m.geometry.boundingBox!
      const mats = Array.isArray(m.material) ? m.material : [m.material]
      lines.push(`${m.name} | ${m.geometry.attributes.position.count}в | ${mats.map(x => x.name || '?').join(',')} | x ${b.min.x.toFixed(2)}..${b.max.x.toFixed(2)} y ${b.min.y.toFixed(2)}..${b.max.y.toFixed(2)} z ${b.min.z.toFixed(2)}..${b.max.z.toFixed(2)}`)
    }
    return lines
  },
  /** показать/скрыть дальний ряд (слитые меши): clean-пруф ближнего ряда */
  far(v: boolean) {
    for (const o of scene.children) if (o.userData.gunId && o.position.z !== 0) o.visible = v
  },
  /** общий вид глазами игрока на оба ряда */
  wide() {
    camera.position.set(0, 1.35, 3.4)
    camera.lookAt(0, 0.2, 0.5)
  },
  /** вид на группу из 5 стволов (n = 0..2) */
  group(n: number) {
    const cx = xOf(n * 5 + 2)
    camera.position.set(cx, 1.0, 1.9)
    camera.lookAt(cx, 0.2, 0.5)
  },
  /** близко: один ствол, текстурный ряд */
  close(i: number) {
    camera.position.set(xOf(i) + 0.28, 0.5, 0.62)
    camera.lookAt(xOf(i), 0.3, 0)
  },
  /** нижний боковой вид */
  side(i: number) {
    camera.position.set(xOf(i) + 0.75, 0.33, 0.42)
    camera.lookAt(xOf(i), 0.3, 0)
  },
  /** один ствол (ближний ряд) без соседей, без поворота держателя:
   *  ортогональные виды + изометрия — что реально внутри комплекта */
  solo(i: number, view: 'x' | 'top' | 'z' | 'iso') {
    for (const o of scene.children) if (o.userData.gunId) o.visible = o === holders[i]
    const h = holders[i]
    h.rotation.y = 0
    const b = new THREE.Box3().setFromObject(h.userData.gunhq.hq, true)
    const c = b.getCenter(new THREE.Vector3())
    const s = b.getSize(new THREE.Vector3())
    const d = Math.max(s.x, s.y, s.z) * 1.25 + 0.25
    if (view === 'x') camera.position.set(c.x + d, c.y, c.z)
    else if (view === 'top') camera.position.set(c.x, c.y + d, c.z + 0.001)
    else if (view === 'z') camera.position.set(c.x, c.y, c.z + d)
    else camera.position.set(c.x + d * 0.75, c.y + d * 0.55, c.z + d * 0.55)
    camera.lookAt(c)
    return { min: b.min.toArray().map(v => +v.toFixed(3)), max: b.max.toArray().map(v => +v.toFixed(3)) }
  },
  /** СЫРОЙ файл кита (без запечки): что показывает рендер для скиннутых
   *  мешей — локальные позиции, мировой bbox через скиннинг, масштаб
   *  костей против inverse-bind (поза = bind?) */
  async raw(file: string) {
    const gltf = await getGLTFLoader().loadAsync('/models/weapons/anim/' + file)
    gltf.scene.updateMatrixWorld(true)
    const out: string[] = []
    gltf.scene.traverse(o => {
      const m = o as THREE.SkinnedMesh
      if (!m.isMesh) return
      const p = m.geometry.attributes.position
      let mn = Infinity, mx = -Infinity
      for (let i = 0; i < p.count; i += 7) { const x = p.getX(i); if (x < mn) mn = x; if (x > mx) mx = x }
      const b = new THREE.Box3().setFromObject(m)
      const s = b.getSize(new THREE.Vector3())
      const mats = Array.isArray(m.material) ? m.material : [m.material]
      let line = `${m.name} [${mats.map(x => x.name).join(',')}] sk=${m.isSkinnedMesh ? 1 : 0} pos.x ${mn.toFixed(2)}..${mx.toFixed(2)} | bbox ${s.x.toFixed(3)}x${s.y.toFixed(3)}x${s.z.toFixed(3)}`
      if (m.isSkinnedMesh) {
        const bones = m.skeleton.bones
        const r = bones[0]
        const sc = (e: number[] | ArrayLike<number>) => Math.hypot(e[0], e[1], e[2]).toFixed(4)
        line += ` | bones ${bones.length}, root '${r.name}' worldScale ${sc(r.matrixWorld.elements)} ibmScale ${sc(m.skeleton.boneInverses[0].elements)} bind '${m.bindMode}' bm0 ${m.bindMatrix.elements[0]} meshScale ${sc(m.matrixWorld.elements)}`
      }
      out.push(line)
    })
    return out
  },
  /** масштаб квантования сетки: P_k = J_k(файл)·IBM'_k; для костей в
   *  bind-позе P_k = S (чистый масштаб). S берём по «чистым» костям и
   *  показываем габарит сетки в bind-позе (S·v, затем matrixWorld) */
  async bindtest(file: string) {
    const gltf = await getGLTFLoader().loadAsync('/models/weapons/anim/' + file)
    gltf.scene.updateMatrixWorld(true)
    const out: string[] = []
    gltf.scene.traverse(o => {
      const m = o as THREE.SkinnedMesh
      if (!m.isSkinnedMesh) return
      const bones = m.skeleton.bones, invs = m.skeleton.boneInverses
      const scales: number[] = []
      let pure = 0
      const impure: string[] = []
      for (let k = 0; k < bones.length; k++) {
        const P = new THREE.Matrix4().multiplyMatrices(bones[k].matrixWorld, invs[k])
        const e = P.elements
        const s = Math.hypot(e[0], e[1], e[2])
        const s2 = Math.hypot(e[4], e[5], e[6]), s3 = Math.hypot(e[8], e[9], e[10])
        const off = Math.abs(e[0] * e[4] + e[1] * e[5] + e[2] * e[6]) + Math.abs(e[0] * e[8] + e[1] * e[9] + e[2] * e[10]) + Math.abs(e[4] * e[8] + e[5] * e[9] + e[6] * e[10])
        const tr = Math.hypot(e[12], e[13], e[14])
        const isPure = Math.abs(s - s2) / s < 0.01 && Math.abs(s - s3) / s < 0.01 && off / (s * s) < 0.01 && tr < 1e-3 * s
        if (isPure) { pure++; scales.push(+s.toFixed(4)) } else if (impure.length < 4) impure.push(`${bones[k].name}: s ${s.toFixed(3)}/${s2.toFixed(3)}/${s3.toFixed(3)} сдвиг ${tr.toFixed(3)}`)
      }
      const p = m.geometry.attributes.position
      const g = m.matrixWorld.elements
      let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]
      if (scales.length) {
        const s = scales.sort((a, b) => a - b)[Math.floor(scales.length / 2)]
        for (let i = 0; i < p.count; i += 3) {
          const x = p.getX(i) * s, y = p.getY(i) * s, z = p.getZ(i) * s
          const wx = g[0] * x + g[4] * y + g[8] * z + g[12], wy = g[1] * x + g[5] * y + g[9] * z + g[13], wz = g[2] * x + g[6] * y + g[10] * z + g[14]
          mn = [Math.min(mn[0], wx), Math.min(mn[1], wy), Math.min(mn[2], wz)]; mx = [Math.max(mx[0], wx), Math.max(mx[1], wy), Math.max(mx[2], wz)]
        }
      }
      const mats = Array.isArray(m.material) ? m.material : [m.material]
      out.push(`${m.name} [${mats.map(x => x.name).join(',')}] костей ${bones.length}, чистых ${pure}, масштабы ${[...new Set(scales)].slice(0, 6).join('/')} | bind-габарит ${scales.length ? mx.map((v, i) => (v - mn[i]).toFixed(3)).join('x') + ' при x ' + mn.map(v => v.toFixed(2)).join('/') : '—'}${impure.length ? ' | НЕ чистые: ' + impure.join('; ') : ''}`)
    })
    return out
  },
  /** вернуть всех на место после solo() */
  /** оси PCA комплекта (система прототипа): оси, дисперсии и размах
   *  вершин вдоль каждой оси — диагностика позы «плашмя» */
  pca(id: string) {
    const inner = fpsGunProto(id)?.getObjectByName('fpsInner')
    if (!inner) return 'нет fpsInner'
    inner.updateMatrixWorld(true)
    const pts: number[] = []
    const per: Record<string, number> = {}
    inner.traverse(o => {
      const m = o as THREE.Mesh
      if (!m.isMesh || m.name === 'flash') return
      const p = m.geometry.attributes.position
      if (!p) return
      per[m.name] = p.count
      const e = m.matrixWorld.elements
      const stride = Math.max(1, Math.floor(p.count / 2500))
      for (let i = 0; i < p.count; i += stride) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
        pts.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14])
      }
    })
    const r = pca3(pts)
    if (!r) return 'pca null'
    const ext = r.axes.map(a => {
      let mn = Infinity, mx = -Infinity
      for (let i = 0; i < pts.length / 3; i++) { const d = (pts[i * 3] - r.c[0]) * a.x + (pts[i * 3 + 1] - r.c[1]) * a.y + (pts[i * 3 + 2] - r.c[2]) * a.z; if (d < mn) mn = d; if (d > mx) mx = d }
      return `${mn.toFixed(2)}..${mx.toFixed(2)}`
    })
    return `вершин выборки ${pts.length / 3}, мешей ${JSON.stringify(per)} | оси: len ${r.axes[0].toArray().map(v => v.toFixed(2))} σ² ${r.vals[0].toFixed(4)} размах ${ext[0]}; mid ${r.axes[1].toArray().map(v => v.toFixed(2))} σ² ${r.vals[1].toFixed(4)} размах ${ext[1]}; thin ${r.axes[2].toArray().map(v => v.toFixed(2))} σ² ${r.vals[2].toFixed(4)} размах ${ext[2]}`
  },
  /** как стоит текстурный комплект в держателе: поворот/масштаб/сдвиг
   *  группы и габарит; + та же поза, посчитанная заново из осей PCA */
  posed(id: string) {
    const h = holders[IDS.indexOf(id)]
    const hq = h.userData.gunhq.hq
    const bb = new THREE.Box3().setFromObject(hq)
    const inner = fpsGunProto(id)?.getObjectByName('fpsInner')
    if (!inner) return 'нет fpsInner'
    inner.updateMatrixWorld(true)
    const pts: number[] = []
    inner.traverse(o => {
      const m = o as THREE.Mesh
      if (!m.isMesh || m.name === 'flash') return
      const p = m.geometry.attributes.position
      const e = m.matrixWorld.elements
      const stride = Math.max(1, Math.floor(p.count / 2500))
      for (let i = 0; i < p.count; i += stride) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
        pts.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14])
      }
    })
    const r = pca3(pts)
    const v = new THREE.Vector3()
    const proj = (a: THREE.Vector3) => { let mn = Infinity, mx = -Infinity; for (let i = 0; i < pts.length / 3; i++) { const d = (pts[i * 3] - r.c[0]) * a.x + (pts[i * 3 + 1] - r.c[1]) * a.y + (pts[i * 3 + 2] - r.c[2]) * a.z; if (d < mn) mn = d; if (d > mx) mx = d } return `${mn.toFixed(2)}..${mx.toFixed(2)}` }
    const q = hq.quaternion
    const axes = r.axes.map((a, i) => `ось${i}(${a.toArray().map(x => x.toFixed(2))}) → в мире ${v.copy(a).applyQuaternion(q).toArray().map(x => x.toFixed(2))}, размах ${proj(a)}`)
    const kids: string[] = []
    inner.traverse(o => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const pa = m.geometry.attributes.position
      kids.push(`${m.name}: loc pos ${m.position.toArray().map(x => x.toFixed(2))} rot ${m.quaternion.toArray().map(x => x.toFixed(2))} scl ${m.scale.toArray().map(x => x.toFixed(3))} | pos ${pa.array.constructor.name}${pa.normalized ? ' norm' : ''} bbox ${m.geometry.boundingBox ? m.geometry.boundingBox.min.toArray().map(x => x.toFixed(2)) + '..' + m.geometry.boundingBox.max.toArray().map(x => x.toFixed(2)) : 'null'}`)
    })
    return `fpsInner pos ${inner.position.toArray().map(x => x.toFixed(2))} rot ${inner.quaternion.toArray().map(x => x.toFixed(3))} scl ${inner.scale.toArray().map(x => x.toFixed(3))} | родитель fpsInner '${inner.parent?.name}' scl ${inner.parent?.scale.toArray().map(x => x.toFixed(3))} | дети: ${kids.join(' ; ')} || hq поворот ${q.toArray().map(x => x.toFixed(3))} масштаб ${hq.scale.toArray().map(x => x.toFixed(3))} сдвиг ${hq.position.toArray().map(x => x.toFixed(3))} | родитель '${hq.parent.name}' поворот ${hq.parent.quaternion.toArray().map(x => x.toFixed(3))} масштаб ${hq.parent.scale.toArray().map(x => x.toFixed(3))} | bbox ${bb.min.toArray().map(x => x.toFixed(2))}..${bb.max.toArray().map(x => x.toFixed(2))} | ${axes.join('; ')}`
  },
  /** текстуры комплекта: размер карты, средний цвет (по 512² пробам),
   *  цвет материала, прозрачность — проверка, что карта не тёмная
   *  пустышка и действительно накладывается */
  texinfo(id: string) {
    const h = holders[IDS.indexOf(id)]
    const out: string[] = []
    h.userData.gunhq.hq.traverse((o: THREE.Object3D) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const mat = Array.isArray(m.material) ? m.material[0] : (m.material as THREE.MeshPhongMaterial)
      const img = mat.map?.image as HTMLImageElement | undefined
      if (!img || !mat.map) { out.push(`${m.name}: нет карты, цвет #${mat.color?.getHexString()}`); return }
      const S = 256
      const cv = document.createElement('canvas'); cv.width = S; cv.height = S
      const ctx = cv.getContext('2d', { willReadFrequently: true })
      ctx.drawImage(img, 0, 0, S, S)
      const px = ctx.getImageData(0, 0, S, S).data
      let r = 0, g = 0, b = 0, mn = 255, mx = 0
      for (let i = 0; i < S * S; i += 7) { r += px[i * 4]; g += px[i * 4 + 1]; b += px[i * 4 + 2]; const l = (px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2]) / 3; if (l < mn) mn = l; if (l > mx) mx = l }
      const n = Math.ceil(S * S / 7)
      out.push(`${m.name} [${mat.name}] карта ${img.width}x${img.height}, средний rgb ${Math.round(r / n)},${Math.round(g / n)},${Math.round(b / n)}, яркость ${mn.toFixed(0)}..${mx.toFixed(0)}, цвет #${mat.color.getHexString()}, map=${mat.map !== null}, uv=${!!m.geometry.attributes.uv}`)
    })
    return out
  },
  unsolo() {
    for (const o of scene.children) if (o.userData.gunId) o.visible = true
    holders.forEach(h => { h.rotation.y = 0.35 })
    g.wide()
  },
  shot() {
    renderer.render(scene, camera)
    return renderer.domElement.toDataURL('image/jpeg', 0.88)
  },
}
;(window as unknown as Record<string, unknown>).__gun = g
g.wide()
;(function loop() { requestAnimationFrame(loop); renderer.render(scene, camera) })()
