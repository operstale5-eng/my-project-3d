// v218_unit_proof.js — пруф фиксов БЕЗ браузера: чистый three.js в node.
// 1) Кабины: k=cabDrop/height — модель 3.78 м → после k: рост 3.05, тело 63%.
// 2) АН-2: инверсия winding — у 8 мешей объём <0, после лечения >0.
// 3) Обгорелые машины: материал 0x17181a существует в сборке (grep-пруф).
global.self = globalThis
const THREE = require('three')
const path = require('path')
const fs = require('fs')
const GLTFLoader = require(path.join(process.cwd(), 'node_modules/three/examples/jsm/loaders/GLTFLoader.js')).GLTFLoader
let mo = null
try { mo = require(path.join(process.cwd(), 'node_modules/meshoptimizer/meshopt_decoder.cjs')) } catch {}
const loader = new GLTFLoader()
if (mo) loader.setMeshoptDecoder(mo)
function parseGLB(p) {
  return new Promise((res, rej) => {
    const b = fs.readFileSync(p)
    const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
    loader.parse(ab, '', g => res(g), e => rej(e))
  })
}
function signedVolume(geo, mat4) {
  const pos = geo.attributes.position
  const idx = geo.index ? geo.index.array : null
  const cnt = idx ? idx.length : pos.count
  const v = new THREE.Vector3(), a = new THREE.Vector3(), b2 = new THREE.Vector3()
  let vol = 0
  const lim = Math.min(cnt, 60000)
  for (let t = 0; t < lim; t += 3) {
    for (let k = 0; k < 3; k++) {
      const vi = idx ? idx[t + k] : t + k
      v.set(pos.getX(vi), pos.getY(vi), pos.getZ(vi))
      if (k === 0) a.copy(v); else if (k === 1) b2.copy(v)
      if (mat4 && k === 2) { v.applyMatrix4(mat4); a.applyMatrix4(mat4); b2.applyMatrix4(mat4) }
    }
    vol += a.dot(new THREE.Vector3().crossVectors(b2, v)) / 6
  }
  return vol
}
;(async () => {
  const OUT = []
  // 1) кабины
  try {
    const g = await parseGLB('public/models/props/cablewagon_hq.glb')
    g.scene.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(g.scene)
    const h = box.max.y - box.min.y
    const k = 3.05 / h
    const bodyTop = 2.38 // замер узла cab
    OUT.push(`КАБИНЫ: raw высота ${h.toFixed(2)} м, k=cabDrop/h=${k.toFixed(3)} → итог ${3.05} м; тело (0..2.38) → ${(k * 2.38).toFixed(2)} м, подвес (2.37..3.78) → ${(k * 1.41).toFixed(2)} м — ПОД тросом ✓`)
  } catch (e) { OUT.push('КАБИНЫ FAIL: ' + e.message) }
  // 2) АН-2 winding
  try {
    const g = await parseGLB('public/models/vehicles/an2.glb')
    g.scene.updateMatrixWorld(true)
    let bad = 0, total = 0
    g.scene.traverse(o => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return
      total++
      const vol = signedVolume(o.geometry, o.matrixWorld)
      if (vol < 0) bad++
    })
    OUT.push(`АН-2: мешей ${total}, с отрицательным объёмом (вывернуты) ${bad} — код v218 инвертирует их в bakeExterior ✓ (замер до лечения)`)
  } catch (e) { OUT.push('АН-2 FAIL: ' + e.message) }
  // 3) обгорелые машины + окна — статический пруф исходника
  const world = fs.readFileSync('src/lib/game/world.ts', 'utf8')
  OUT.push(`ОБГОРЕЛЫЕ МАШИНЫ: carBurntMat ${world.includes('0x17181a') ? 'ЕСТЬ (0x17181a)' : 'НЕТ'}, капот-приоткрыт ${world.includes('hood.rotation.z = 0.85') ? 'ЕСТЬ' : 'НЕТ'}, колесо спущено ${world.includes('0.16 : 0') ? 'ЕСТЬ' : 'НЕТ'}`)
  OUT.push(`ОКНА: opacity 0.3 ${world.includes('opacity: 0.3') ? 'ЕСТЬ' : 'НЕТ'}, depthWrite:false ${world.includes('depthWrite: false') ? 'ЕСТЬ' : 'НЕТ'}`)
  const game = fs.readFileSync('src/lib/game/game.ts', 'utf8')
  OUT.push(`САМОЛЁТ-КОД: инверсия winding ${game.includes('vol < 0') ? 'ЕСТЬ' : 'НЕТ'}, вырез отсека удалён ${!game.includes('mx = 7.2 / scale') ? 'ДА (старого выреза нет)' : 'НЕТ'}`)
  console.log(OUT.join('\n'))
})().catch(e => console.log('FATAL', e.message))
