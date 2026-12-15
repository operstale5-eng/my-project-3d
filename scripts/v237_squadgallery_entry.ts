// v237_squadgallery_entry.ts — галерея «оружие в руках стрелков»:
// НАСТОЯЩИЕ soldier.ts (loadSoldierKit/createSoldierVisual/
// updateSoldierAnim) + weapons3d.ts (buildShooterGun). Солдаты стоят
// с разными классами стволов (винтовка/снайперка/дробовик/ПП/пистолет),
// рядом — тот же ствол СЛИТЫМ мешом (как было до v237) для сравнения.
// Бандлится скриптом v237_squadgallery.mjs в desktop-web/_squad.js.
import * as THREE from 'three'
import { loadRealGuns } from '../src/lib/game/weapons3d'
import { loadSoldierKit, createSoldierVisual, updateSoldierAnim, type SoldierAnim } from '../src/lib/game/soldier'
import { buildWeaponModel, buildShooterGun, weaponLength } from '../src/lib/game/weapons3d'

// классы: винтовка, снайперка, дробовик, ПП, пистолет (все с FPS-китом)
const IDS = ['akm', 'awm', 's1897', 'uzi', 'p92']
// стволы БЕЗ FPS-кита — фолбэк на слитой меш должен работать как раньше
const FALLBACK = ['rpk', 'vss', 'kar98']

const ids = [...IDS, ...FALLBACK]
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

const soldRow: THREE.Group[] = []
const flatRow: THREE.Group[] = []
const anims: { anim: SoldierAnim; bot: Record<string, unknown> }[] = []
let t = 0

function place() {
  const all = [...IDS, ...FALLBACK]
  all.forEach((id, i) => {
    const x = (i - (all.length - 1) / 2) * 1.3
    // солдат с этим стволом (как боты после swapAllToSoldiers)
    const vis = createSoldierVisual(kit!, id, () => 0.5)
    vis.position.set(x, 0, 0)
    vis.rotation.y = Math.PI * 0.5 // боком к камере — виден и ствол, и хват
    scene.add(vis)
    soldRow.push(vis)
    const anim = vis.userData.soldier as SoldierAnim
    anims.push({ anim, bot: { state: 'ground', speedNow: 0, alive: true, fireT: 0, id: i, fwd: 0, side: 0 } })
    // рядом (дальний ряд) — старый слитой меш этого ствола, как было
    const flat = buildWeaponModel(id)
    flat.rotation.y = Math.PI * 0.5
    flat.position.set(x, 1.6, -1.2)
    scene.add(flat)
    flatRow.push(flat)
  })
}

let kit: Awaited<ReturnType<typeof loadSoldierKit>> = null
Promise.all([loadSoldierKit(), loadRealGuns()]).then(([k]) => {
  kit = k
  place()
  ;(window as unknown as Record<string, unknown>).__squadLoaded = true
})

function step(dt: number) {
  t += dt
  for (const { anim, bot } of anims) updateSoldierAnim(bot as never, anim, dt)
}

const g = {
  ids: IDS,
  fallback: FALLBACK,
  /** вид: спереди-сбоку на весь отряд */
  wide() {
    camera.position.set(0.5, 1.1, 4.6)
    camera.lookAt(0.5, 0.9, 0)
  },
  /** крупно: солдат номер i (0..7) */
  close(i: number) {
    const x = soldRow[i]?.position.x ?? 0
    camera.position.set(x + 0.55, 1.15, 1.5)
    camera.lookAt(x, 1.05, 0)
  },
  /** крупно с другой стороны (хват левой руки) */
  closeL(i: number) {
    const x = soldRow[i]?.position.x ?? 0
    camera.position.set(x - 0.55, 1.15, 1.5)
    camera.lookAt(x, 1.05, 0)
  },
  /** числа: солдат i — оружие в руках: имя узла, видим ли, мировые
   *  габариты, дистанция дула от кистей, позиция относительно плеча */
  check(i: number) {
    const vis = soldRow[i]
    const anim = vis.userData.soldier as SoldierAnim
    const gun = anim.gun
    if (!gun) return 'нет gun'
    vis.updateMatrixWorld(true)
    const bb = new THREE.Box3().setFromObject(gun, true)
    const sz = bb.getSize(new THREE.Vector3())
    const rh = anim.hands.rHand?.getWorldPosition(new THREE.Vector3())
    const lh = anim.hands.lHand?.getWorldPosition(new THREE.Vector3())
    const sh = anim.shoulder?.getWorldPosition(new THREE.Vector3())
    const muzzle = new THREE.Vector3(0, 0, -weaponLength(ids[i]) / 2).applyMatrix4(gun.matrixWorld)
    const stock = new THREE.Vector3(0, 0, weaponLength(ids[i]) / 2).applyMatrix4(gun.matrixWorld)
    const d = (a: THREE.Vector3 | undefined, b: THREE.Vector3) => (a ? +a.distanceTo(b).toFixed(3) : -1)
    const meshes: string[] = []
    gun.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) meshes.push(`${m.name}${(m.material as THREE.MeshPhongMaterial)?.map ? '+map' : ''}`) })
    return `ствол '${ids[i]}': узел '${gun.name}' видим=${gun.visible} габарит ${sz.x.toFixed(2)}x${sz.y.toFixed(2)}x${sz.z.toFixed(2)} | дуло-праваяКисть ${d(rh, muzzle)} дуло-леваяКисть ${d(lh, muzzle)} | приклад-плечо ${d(sh, stock)} (меньше ~0.1 = уперт) | приклад ${stock.toArray().map(v => v.toFixed(2))} плечо ${sh?.toArray().map(v => v.toFixed(2))} | меши: ${meshes.join(',')}`
  },
  /** сравнение облика: солдат i с комплектом vs слитой меш —
   *  дистанции те же, чтобы поймать разницу нормировки */
  cmp(i: number) {
    const a = soldRow[i]
    const animA = a.userData.soldier as SoldierAnim
    // слитой меш в тот же узел, тот же хват-алгоритм
    const flat = buildWeaponModel(ids[i])
    flat.name = 'gun'
    const holder = new THREE.Group()
    holder.position.copy(a.position)
    holder.rotation.copy(a.rotation)
    holder.add(flat)
    scene.add(holder)
    const animB: SoldierAnim = { ...animA, root: holder, gun: flat, gunPos0: false, gunRetargetT: 0 }
    // один шаг алгоритма хвата для обоих
    step(1 / 30); step(1 / 30)
    const box = (g: THREE.Object3D) => { const b = new THREE.Box3().setFromObject(g, true); return b.getSize(new THREE.Vector3()) }
    const sa = box(animA.gun!)
    const sb = box(flat)
    const out = `комплект ${sa.toArray().map(v => v.toFixed(2))} vs слитой ${sb.toArray().map(v => v.toFixed(2))}`
    scene.remove(holder)
    return out
  },
  /** расстояние между кистями и высота кистей у солдата i —
   *  чтобы понять, где ХОДЯТ кисти в этой позе */
  hands(i: number) {
    const anim = (soldRow[i].userData.soldier as SoldierAnim)
    soldRow[i].updateMatrixWorld(true)
    const rh = anim.hands.rHand?.getWorldPosition(new THREE.Vector3())
    const lh = anim.hands.lHand?.getWorldPosition(new THREE.Vector3())
    const sh = anim.shoulder?.getWorldPosition(new THREE.Vector3())
    return `правая ${rh?.toArray().map(v => v.toFixed(2))} левая ${lh?.toArray().map(v => v.toFixed(2))} меж-кистями ${rh && lh ? rh.distanceTo(lh).toFixed(2) : '—'} плечо ${sh?.toArray().map(v => v.toFixed(2))} | клип ${anim.current} время ${(anim.actions.aim?.time ?? 0).toFixed(2)}`
  },
  /** где ДУЛО (узел flash) относительно центра ствола и курса солдата:
   *  вперед по курсу (+) или назад к телу (−). i — солдат, второй
   *  аргумент подменяет узел (для сравнения) */
  muzzleDir(i: number) {
    const vis = soldRow[i]
    const anim = vis.userData.soldier as SoldierAnim
    const gun = anim.gun
    if (!gun) return 'нет gun'
    vis.updateMatrixWorld(true)
    const fl = gun.getObjectByName('flash')
    const c = new THREE.Vector3()
    gun.getWorldPosition(c)
    const course = new THREE.Vector3()
    vis.getWorldDirection(course)
    const flp = fl ? fl.getWorldPosition(new THREE.Vector3()) : null
    const along = flp ? flp.clone().sub(c).dot(course) : 0
    return `${ids[i]}: flash ${flp ? flp.toArray().map(v => v.toFixed(2)) : 'нет'} центр ${c.toArray().map(v => v.toFixed(2))} курс ${course.toArray().map(v => v.toFixed(2))} → дуло ${along >= 0 ? 'ВПЕРЁД' : 'НАЗАД'} (${along.toFixed(2)} м)`
  },
  /** ось узла gun в мире: куда смотрит −Z (дуло) узла после хвата */
  gunAxis(i: number) {
    const vis = soldRow[i]
    const anim = vis.userData.soldier as SoldierAnim
    const gun = anim.gun
    if (!gun) return 'нет gun'
    vis.updateMatrixWorld(true)
    const axis = new THREE.Vector3(0, 0, -1).applyQuaternion(gun.getWorldQuaternion(new THREE.Quaternion()))
    const course = new THREE.Vector3()
    vis.getWorldDirection(course)
    return `${ids[i]}: ось дула (мир) ${axis.toArray().map(v => v.toFixed(2))}, курс ${course.toArray().map(v => v.toFixed(2))}, совпадение ${axis.dot(course).toFixed(2)} (1 = вперёд)`
  },
  /** показать/скрыть дальний ряд слитых мешей (сравнение) */
  flat(v: boolean) {
    for (const f of flatRow) f.visible = v
  },
  shot() {
    renderer.render(scene, camera)
    return renderer.domElement.toDataURL('image/jpeg', 0.88)
  },
}
;(window as unknown as Record<string, unknown>).__squad = g
g.wide()
;(function loop() {
  requestAnimationFrame(loop)
  step(1 / 30)
  renderer.render(scene, camera)
})()
