// v174: сверка скачанных GLB с манифестами VEH_FIX (колёса/длина/масштаб)
// грузим GLB через three.js GLTFLoader в node, применяем orient+scale,
// ищем колёса и меряем — совпадает ли с манифестом
// GLTFLoader требует браузерное окружение → полифиллим self/window
globalThis.self = globalThis
globalThis.window = globalThis
globalThis.document = { createElement: () => ({}), createElementNS: () => ({}), createTextNode: () => ({}) }
globalThis.navigator = { userAgent: 'node' }
const fs = require('fs')
const path = require('path')
const THREE = require('three')
// GLTFLoader из node_modules проекта
const { GLTFLoader } = require('/home/z/my-project/node_modules/three/examples/jsm/loaders/GLTFLoader.js')

const FIX = {
  jeep: { orient: [-0.999434, 0.033537, 0.002622, 0, 0.033574, 0.999312, 0.01578, 0, -0.002091, 0.015859, -0.999872, 0, 0, 0, 0, 1], targetL: 4.5, wheelsByName: true },
  buggy: { orient: [0.999987, -0.004676, 0.001959, 0, 0.004761, 0.998951, -0.045553, 0, -0.001744, 0.045561, 0.99896, 0, 0, 0, 0, 1], targetL: 3.4, wheelsByName: true },
  moto: { orient: [-0.999698, -0.024417, -0.002743, 0, -0.024563, 0.990321, 0.136606, 0, -0.000619, 0.136632, -0.990622, 0, 0, 0, 0, 1], targetL: 2.2, drop: /pPlane1|Floor/i, rawWheels: [[-0.9586, 45.4981, -110.203, 35.5237], [1.9619, 43.4848, 78.7392, 33.8553]] },
  bike: { orient: [-0.9997, -0.0228, 0.0029, 0.0, -0.0228, 0.9997, -0.0039, 0.0, -0.0028, -0.004, -1.0, 0.0, 0.0, 0.0, 0.0, 1.0], targetL: 2.05, rawWheels: [[0.0, -2.625, -6.015, 3.625], [0.0, -2.625, 5.691, 3.625]] },
  truck: { orient: [0.860569, 0, 0.509333, 0, -0.002274, 0.99999, 0.003842, 0, -0.509328, -0.004465, 0.860561, 0, 0, 0, 0, 1], targetL: 8.2, orientedWheels: [[10.0, 4.96, 28.19, 5.02], [-10.0, 4.96, 28.19, 5.02], [8.1, 4.96, -28.91, 5.02], [11.7, 4.96, -28.91, 5.02], [-8.1, 4.96, -28.91, 5.02], [-11.7, 4.96, -28.91, 5.02]], rawR: 5.02 },
  pickup: { orient: [0.005905, 0.0072, 0.999957, 0, 0.002887, 0.99997, -0.007217, 0, -0.999978, 0.002929, 0.005884, 0, 0, 0, 0, 1], targetL: 5.2, finalWheels: [[0.716, 0.35, 1.755, 0.354], [-0.731, 0.375, 1.78, 0.354], [0.716, 0.335, -1.61, 0.355], [-0.733, 0.34, -1.575, 0.354]] },
}

function parseGLB(file) {
  const data = fs.readFileSync(file)
  return new Promise((res, rej) => {
    // three GLTFLoader.parse(arrayBuffer, path, onLoad, onError)
    new GLTFLoader().parse(data.buffer, '', res, rej)
  })
}

async function main() {
  const dir = '/tmp/veh_dl'
  for (const kind of Object.keys(FIX)) {
    const f = path.join(dir, kind + '.glb')
    if (!fs.existsSync(f)) { console.log(`-- ${kind}: НЕТ ФАЙЛА`); continue }
    try {
      const gltf = await parseGLB(f)
      const root = gltf.scene
      // bbox СЫРОЙ сцены
      const box = new THREE.Box3().setFromObject(root)
      const size = box.getSize(new THREE.Vector3())
      // число мешей
      let meshes = 0
      root.traverse(o => { if (o.isMesh) meshes++ })
      // имена нод с wheel/tire (для wheelsByName)
      const wheelNames = new Set()
      root.traverse(o => { if (/rc_wheel|wheel|tire/i.test(o.name)) wheelNames.add(o.name) })
      console.log(`-- ${kind}: meshes=${meshes} rawSize=${size.x.toFixed(2)}x${size.y.toFixed(2)}x${size.z.toFixed(2)} wheelNames=[${[...wheelNames].slice(0, 6).join(', ')}]`)
    } catch (e) { console.log(`-- ${kind}: PARSE FAIL ${String(e).slice(0, 80)}`) }
  }
  // пикапы: какой из 4 совпадает с манифестом колёс (final: x±0.72, z ±1.6/1.75, r 0.354)
  console.log('\n== ПИКАПЫ: проверка манифеста')
  for (const p of ['pickup_1985', 'pickup_2002', 'pickup_2013', 'pickup_2019']) {
    const f = path.join(dir, p + '.glb')
    try {
      const gltf = await parseGLB(f)
      const root = gltf.scene
      const fix = FIX.pickup
      // применяем orient
      const m = new THREE.Matrix4().fromArray(fix.orient)
      root.matrixAutoUpdate = false
      root.matrix.copy(m)
      root.updateMatrixWorld(true)
      // bbox после ориентации
      const boxO = new THREE.Box3().setFromObject(root)
      const szO = boxO.getSize(new THREE.Vector3())
      // масштаб до targetL по Z
      const scale = fix.targetL / szO.z
      root.matrix.copy(m).scale(new THREE.Vector3(scale, scale, scale))
      root.updateMatrixWorld(true)
      // кластеры колёс: ищем по плотности вершин вокруг центров манифеста
      const verts = []
      root.traverse(o => {
        if (o.isMesh && o.geometry) {
          const pos = o.geometry.attributes.position
          for (let i = 0; i < pos.count; i += 7) {
            const v = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld)
            verts.push(v)
          }
        }
      })
      let ok = 0
      for (const [cx, cy, cz, cr] of fix.finalWheels) {
        // доля вершин в сфере r*0.9 вокруг центра
        let n = 0
        for (const v of verts) if (Math.hypot(v.x - cx, v.y - cy, v.z - cz) < cr * 0.9) n++
        const density = n / verts.length
        if (density > 0.01) ok++
        process.stdout.write(`  ${p} wheel(${cx},${cz}): ${(density * 100).toFixed(1)}% | `)
      }
      console.log(`→ ok=${ok}/4`)
    } catch (e) { console.log(`${p}: FAIL ${String(e).slice(0, 60)}`) }
  }
}
main().catch(e => { console.error(e); process.exit(1) })
