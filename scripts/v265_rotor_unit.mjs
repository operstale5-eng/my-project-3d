// ЮНИТ-ПРУФ вращения винтов v265: та же структура, что в игре:
// heli.group → holder → root(s≈0.07) → нода-винт(blade_spin) + мои лопасти.
// Анимация: rotor.quaternion = base ⊗ spin(Y, rotorT) — как в update().
// Проверяем: 1) кватернион меняется 2) КОНЧИК лопасти (геометрия!)
//    вращается вокруг оси ноды в мире 3) мировая длина лопасти ≈ 4.6 м.
import * as THREE from 'three'

const group = new THREE.Group()
const holder = new THREE.Group()
holder.rotation.y = -Math.PI / 2
const root = new THREE.Group()
root.scale.setScalar(0.07)   // ~18 м модель
const rotor = new THREE.Object3D()
rotor.name = 'TomMesh_hind_blade_spin'
rotor.position.y = 2.5
root.add(rotor)
holder.add(root)
group.add(holder)
group.updateMatrixWorld(true)

// v265: лопасти — как в helicopter.ts
const bladeMat = new THREE.MeshLambertMaterial({ color: 0x23262b })
const _ws = new THREE.Vector3()
const addBlades = (spin, lenM, widM, n, axis) => {
  group.updateMatrixWorld(true)
  spin.getWorldScale(_ws)
  const k = 1 / Math.max(1e-6, Math.max(_ws.x, Math.max(_ws.y, _ws.z)))
  const len = lenM * k, wid = widM * k, th = Math.max(0.05, 0.09 * k)
  for (let i = 0; i < n; i++) {
    const bg = axis === 'y' ? new THREE.BoxGeometry(wid, th, len) : new THREE.BoxGeometry(th, len, wid)
    if (axis === 'y') bg.translate(0, 0, len / 2)
    else bg.translate(0, len / 2, 0)
    const bm = new THREE.Mesh(bg, bladeMat)
    const piv = new THREE.Object3D()
    if (axis === 'y') piv.rotation.y = (i / n) * Math.PI * 2
    else piv.rotation.x = (i / n) * Math.PI * 2
    piv.add(bm)
    spin.add(piv)
  }
}
addBlades(rotor, 4.6, 0.34, 5, 'y')
console.log('лопастей у ноды:', rotor.children.length, '(ожидалось 5)')

// мировая ДЛИНА лопасти: bbox меша в мире
const b1 = new THREE.Box3().setFromObject(rotor.children[0].children[0])
const sz = b1.getSize(new THREE.Vector3())
console.log('мировой размер лопасти: длина по Z (в локале радиаль) =', sz.z.toFixed(2), 'м (ожидалось ~4.6)')

// анимация как в update()
const rotorQ = rotor.quaternion.clone()
let rotorT = 0
const _qSpin = new THREE.Quaternion()
const _axisY = new THREE.Vector3(0, 1, 0)
const nodePos = new THREE.Vector3()
rotor.getWorldPosition(nodePos)
// кончик = геометрическая точка (0,0,len/2) ЛОКАЛИ меша
const tipMesh = rotor.children[0].children[0]
const tipLocal = new THREE.Vector3(0, 0, tipMesh.geometry.parameters.depth / 2)
const worldBefore = tipLocal.clone().applyMatrix4(tipMesh.matrixWorld)
const angBefore = Math.atan2(worldBefore.x - nodePos.x, worldBefore.z - nodePos.z)
for (let i = 0; i < 90; i++) {   // 3 с мотора
  rotorT += (1 / 30) * (14 + 48 * 0.5)
  rotor.quaternion.copy(rotorQ).multiply(_qSpin.setFromAxisAngle(_axisY, rotorT))
  group.updateMatrixWorld(true)   // движок делает это в кадре
}
const worldAfter = tipLocal.clone().applyMatrix4(tipMesh.matrixWorld)
const angAfter = Math.atan2(worldAfter.x - nodePos.x, worldAfter.z - nodePos.z)
let d = Math.abs(angAfter - angBefore)
if (d > Math.PI) d = 2 * Math.PI - d
console.log('угловое смещение КОНЧИКА лопасти за 3 с:', (d * 180 / Math.PI).toFixed(1) + '°', '(ожидалось ~140–200°)')
console.log('радиус кончика от оси:', Math.hypot(worldAfter.x - nodePos.x, worldAfter.z - nodePos.z).toFixed(2), 'м')
console.log('кватернион винта меняется:', rotor.quaternion.y !== rotorQ.y, `(${rotorQ.y.toFixed(3)} → ${rotor.quaternion.y.toFixed(3)})`)
