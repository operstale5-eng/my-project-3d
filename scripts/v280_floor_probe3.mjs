// v280_floor_probe3.mjs — замер полов через @gltf-transform/core
// (распаковывает Draco сам через зависимости проекта).
// Запуск: node scripts/v280_floor_probe3.mjs
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'draco3d.decoder': await import('draco3dgltf').then(m => m.createDecoderModule()),
    'draco3d.encoder': await import('draco3dgltf').then(m => m.createEncoderModule()),
  })

const MODELS = [
  ['buildings/log_cabin.glb', 'logcabin_sf', 6.5],
  ['buildings/soviet_dacha.glb', 'dacha_sf', 7],
  ['buildings/shop_soviet.glb', 'shop_sf', 4.5],
  ['buildings/rural_house.glb', 'rural_house_sf', 4.2],
]

for (const [rel, key, heightM] of MODELS) {
  try {
    const doc = await io.read('/home/z/my-project/public/models/' + rel)
    const root = doc.getRoot()
    // глобальный bbox
    let gMinY = Infinity, gMaxY = -Infinity, gMinX = Infinity, gMaxX = -Infinity, gMinZ = Infinity, gMaxZ = -Infinity
    const boxes = []
    for (const mesh of root.listMeshes()) {
      let mnY = Infinity, mxY = -Infinity, mnX = Infinity, mxX = -Infinity, mnZ = Infinity, mxZ = -Infinity
      for (const prim of mesh.listPrimitives()) {
        const pos = prim.getAttribute('POSITION')
        if (!pos) continue
        const arr = pos.getArray()          // Float32Array [x,y,z, ...]
        for (let i = 0; i < arr.length; i += 3) {
          const x = arr[i], y = arr[i + 1], z = arr[i + 2]
          if (y < mnY) mnY = y; if (y > mxY) mxY = y
          if (x < mnX) mnX = x; if (x > mxX) mxX = x
          if (z < mnZ) mnZ = z; if (z > mxZ) mxZ = z
        }
      }
      if (mnY === Infinity) continue
      // узел с этим мешом: масштаб
      let s = 1
      for (const nd of root.listNodes()) if (nd.getMesh() === mesh) {
        const sc = nd.getScale?.() || [1, 1, 1]
        s = Math.max(Math.abs(sc[0]), Math.abs(sc[1]), Math.abs(sc[2]))
        break
      }
      const b = { name: mesh.getName() || '?', mnX: mnX * s, mxX: mxX * s, mnY: mnY * s, mxY: mxY * s, mnZ: mnZ * s, mxZ: mxZ * s }
      boxes.push(b)
      gMinY = Math.min(gMinY, b.mnY); gMaxY = Math.max(gMaxY, b.mxY)
      gMinX = Math.min(gMinX, b.mnX); gMaxX = Math.max(gMaxX, b.mxX)
      gMinZ = Math.min(gMinZ, b.mnZ); gMaxZ = Math.max(gMaxZ, b.mxZ)
    }
    const H = gMaxY - gMinY || 1
    const k = heightM / H
    console.log(`\n=== ${key}: ${((gMaxX - gMinX) * k).toFixed(1)}x${(H * k).toFixed(1)}x${((gMaxZ - gMinZ) * k).toFixed(1)} м, мешей ${boxes.length}`)
    const floors = boxes
      .map(b => ({ ...b, y0: (b.mnY - gMinY) * k, y1: (b.mxY - gMinY) * k,
                   sx: (b.mxX - b.mnX) * k, sz: (b.mxZ - b.mnZ) * k, sy: (b.mxY - b.mnY) * k }))
      .filter(b => b.sy < 0.6 && b.y0 < heightM * 0.6 && Math.max(b.sx, b.sz) > 2.5)
      .sort((a, b) => b.sx * b.sz - a.sx * a.sz).slice(0, 8)
    for (const f of floors) console.log(`  ПОЛ? ${f.name}: ${f.sx.toFixed(1)}x${f.sz.toFixed(1)} м, низ +${f.y0.toFixed(2)}, верх +${f.y1.toFixed(2)} м`)
    // все меши в нижних 30% (вдруг пол — часть общего меша)
    const low = boxes.map(b => ({ ...b, y0: (b.mnY - gMinY) * k, y1: (b.mxY - gMinY) * k,
                                  sx: (b.mxX - b.mnX) * k, sz: (b.mxZ - b.mnZ) * k, sy: (b.mxY - b.mnY) * k }))
    console.log('  --- все меши (низ/верх над подошвой, м):')
    for (const b of low.sort((a, b) => a.y0 - b.y0).slice(0, 10)) {
      console.log(`    ${b.name}: ${b.sx.toFixed(1)}x${b.sz.toFixed(1)}x${b.sy.toFixed(1)} м, ${b.y0.toFixed(2)}..${b.y1.toFixed(2)}`)
    }
  } catch (e) {
    console.log(`\n=== ${key}: ОШИБКА ${e.message}`)
  }
}
process.exit(0)
