// v280_floor_probe2.mjs — замер полов ENTERABLE-домов: распаковываем
// Draco напрямую через draco3dgltf (без DRACOLoader/URL), читаем
// позиции мешей из glTF JSON и считаем реальные высоты «пола».
// Запуск: node scripts/v280_floor_probe2.mjs
import { readFileSync } from 'node:fs'
import draco3d from 'draco3dgltf'

const decoderModule = await draco3d.createDecoderModule({ type: 'js' })

function readGLB(path) {
  const buf = readFileSync(path)
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  let off = 12
  const jlen = dv.getUint32(off, true); off += 8
  const js = JSON.parse(buf.subarray(off, off + jlen).toString('utf-8'))
  off += jlen
  // выравнивание до 4
  if (off % 4) off += 4 - (off % 4)
  const binLen = dv.getUint32(off, true); off += 8
  const bin = buf.subarray(off, off + binLen)
  return { js, bin }
}

// Draco-декодирование буфера примитива → Float32Array позиций
function decodeDraco(js, bin, viewIdx) {
  const v = js.bufferViews[viewIdx]
  const data = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)
  const ab = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
  const dec = new decoderModule.Decoder()
  const buf = new decoderModule.DecoderBuffer()
  buf.Init(new Int8Array(ab), ab.byteLength)
  const geometry = new decoderModule.Mesh()
  const status = dec.DecodeBufferToMesh(buf, geometry)
  if (!status.ok()) throw new Error('draco: ' + status.error_msg())
  const n = geometry.num_points()
  const attr = decoderModule.POINT ? geometry.GetAttribute(dec, 'POSITION') : null
  const pos = new Float32Array(n * 3)
  if (!dec.GetAttributeFloatForAllPoints(geometry, attr ?? geometry.GetAttributeByUniqueId(geometry, 0), pos)) {
    throw new Error('draco: позиции не читаются')
  }
  decoderModule.destroy(dec); decoderModule.destroy(buf); decoderModule.destroy(geometry)
  return pos
}

const MODELS = [
  ['buildings/log_cabin.glb', 'logcabin_sf', 6.5],
  ['buildings/soviet_dacha.glb', 'dacha_sf', 7],
  ['buildings/shop_soviet.glb', 'shop_sf', 4.5],
  ['buildings/rural_house.glb', 'rural_house_sf', 4.2],
]

for (const [rel, key, heightM] of MODELS) {
  const { js, bin } = readGLB('/home/z/my-project/public/models/' + rel)
  const nodes = js.nodes || []
  // глобальный bbox и bbox каждого меша (с учётом TRS узлов)
  const meshBoxes = []
  let gMinY = Infinity, gMaxY = -Infinity, gMinX = Infinity, gMaxX = -Infinity, gMinZ = Infinity, gMaxZ = -Infinity
  const nodeMatrix = (ni) => {
    const nd = nodes[ni]
    // достаточно TRS без иерархии (модели плоские, сцена на месте)
    const m = { x: nd.translation?.[0] ?? 0, y: nd.translation?.[1] ?? 0, z: nd.translation?.[2] ?? 0,
                sx: nd.scale?.[0] ?? 1, sy: nd.scale?.[1] ?? 1, sz: nd.scale?.[2] ?? 1 }
    return m
  }
  const visit = (ni, parent) => {
    const nd = nodes[ni]
    if (nd.mesh !== undefined) {
      const mesh = js.meshes[nd.mesh]
      for (const prim of mesh.primitives) {
        try {
          const posAccIdx = prim.attributes.POSITION
          let pos
          const acc = js.accessors[posAccIdx]
          if (prim.extensions?.KHR_draco_mesh_compression) {
            const dv = prim.extensions.KHR_draco_mesh_compression.bufferView
            pos = decodeDraco(js, bin, dv)
          } else {
            const v = js.bufferViews[acc.bufferView]
            const start = (v.byteOffset ?? 0) + (acc.byteOffset ?? 0)
            const arr = new Float32Array(bin.buffer, bin.byteOffset + start, acc.count * 3)
            pos = arr
          }
          const t = nodeMatrix(ni)
          let mnY = Infinity, mxY = -Infinity, mnX = Infinity, mxX = -Infinity, mnZ = Infinity, mxZ = -Infinity
          for (let i = 0; i < pos.length; i += 3) {
            const x = pos[i] * t.sx + t.x, y = pos[i + 1] * t.sy + t.y, z = pos[i + 2] * t.sz + t.z
            if (y < mnY) mnY = y; if (y > mxY) mxY = y
            if (x < mnX) mnX = x; if (x > mxX) mxX = x
            if (z < mnZ) mnZ = z; if (z > mxZ) mxZ = z
          }
          if (mnY === Infinity) continue
          meshBoxes.push({ name: nd.name || mesh.name || '?', mnX, mxX, mnY, mxY, mnZ, mxZ })
          gMinY = Math.min(gMinY, mnY); gMaxY = Math.max(gMaxY, mxY)
          gMinX = Math.min(gMinX, mnX); gMaxX = Math.max(gMaxX, mxX)
          gMinZ = Math.min(gMinZ, mnZ); gMaxZ = Math.max(gMaxZ, mxZ)
        } catch { /* пропускаем битый примитив */ }
      }
    }
    for (const c of nd.children ?? []) visit(c, ni)
  }
  for (let i = 0; i < nodes.length; i++) {
    // только корневые (не чьи-то дети)
    const isChild = nodes.some(nd => (nd.children ?? []).includes(i))
    if (!isChild) visit(i, null)
  }
  const H = gMaxY - gMinY || 1
  const k = heightM / H
  console.log(`\n=== ${key}: глобально ${((gMaxX - gMinX) * k).toFixed(1)}x${(H * k).toFixed(1)}x${((gMaxZ - gMinZ) * k).toFixed(1)} м (масштаб к ${heightM} м), мешей ${meshBoxes.length}`)
  // кандидаты пола: плоские по Y (<0.5 м) и широкие, низ в нижней половине
  const floors = meshBoxes
    .map(b => ({ ...b, y0: (b.mnY - gMinY) * k, y1: (b.mxY - gMinY) * k,
                 sx: (b.mxX - b.mnX) * k, sz: (b.mxZ - b.mnZ) * k, sy: (b.mxY - b.mnY) * k }))
    .filter(b => b.sy < 0.5 && b.y0 < heightM * 0.55 && Math.max(b.sx, b.sz) > 2.5)
    .sort((a, b) => b.sx * b.sz - a.sx * a.sz).slice(0, 8)
  for (const f of floors) {
    console.log(`  ПОЛ? ${f.name}: ${f.sx.toFixed(1)}x${f.sz.toFixed(1)} м, низ +${f.y0.toFixed(2)}, верх +${f.y1.toFixed(2)} м`)
  }
  if (floors.length) {
    const best = floors[0]
    console.log(`  >>> КОЛЛАЙДЕР ПОЛА: y1 ≈ +${best.y1.toFixed(2)} м над подошвой (верх самого широкого настила ${best.name})`)
  } else {
    console.log('  >>> плоских широких мешей не найдено — пол на подошве (0)')
  }
}
process.exit(0)
