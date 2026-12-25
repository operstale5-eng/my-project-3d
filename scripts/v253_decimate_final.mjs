// v253_decimate_final.mjs — полный цикл: дедуп → MeshoptSimplifier →
// Draco-сжатие. Пайплайн из v253_decimate2.mjs + повторное сжатие.
// Использование: node scripts/v253_decimate_final.mjs in.glb out.glb targetIdx [err]
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, KHRDracoMeshCompression } from '@gltf-transform/extensions'
import draco3d from 'draco3dgltf'
import { MeshoptSimplifier } from 'meshoptimizer'
import path from 'path'
import fs from 'fs'

const [, , inPath, outPath, targetArg, errArg] = process.argv
const target = parseInt(targetArg ?? '60000')
const errMax = parseFloat(errArg ?? '0.03')

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.decoder': await draco3d.createDecoderModule(),
  'draco3d.encoder': await draco3d.createEncoderModule(),
})
const doc = await io.read(inPath)
const root = doc.getRoot()

let before = 0, after = 0
for (const mesh of root.listMeshes()) {
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION')
    const idx = prim.getIndices()
    if (!pos) continue
    const uvAttr = prim.getAttribute('TEXCOORD_0')
    const parr = pos.getArray()
    const vc = pos.getCount()
    before += Math.round((idx ? idx.getCount() : vc) / 3)

    const map = new Map()
    const uniq = []
    const remap = new Uint32Array(vc)
    for (let v = 0; v < vc; v++) {
      const x = parr[v * 3], y = parr[v * 3 + 1], z = parr[v * 3 + 2]
      const k = x.toFixed(4) + ',' + y.toFixed(4) + ',' + z.toFixed(4)
      let id = map.get(k)
      if (id === undefined) { id = uniq.length / 3; map.set(k, id); uniq.push(x, y, z) }
      remap[v] = id
    }
    let indices
    if (idx) {
      const iarr = idx.getArray()
      indices = new Uint32Array(iarr.length)
      for (let i = 0; i < iarr.length; i++) indices[i] = remap[iarr[i]]
    } else {
      indices = new Uint32Array(vc)
      for (let i = 0; i < vc; i++) indices[i] = remap[i]
    }

    await MeshoptSimplifier.ready
    // цель не больше текущего числа индексов (иначе assertion в meshopt)
    const t = Math.floor(Math.min(target, indices.length) / 3) * 3
    if (t >= indices.length * 0.95) {
      after += Math.round(indices.length / 3)
      continue   // меш уже легче цели — не трогаем
    }
    const [outIdx, err] = MeshoptSimplifier.simplify(indices, new Float32Array(uniq), 3, t, errMax, [])
    const used = new Uint32Array(uniq.length / 3).fill(0xffffffff)
    for (const i of outIdx) used[i] = 1
    let nv = 0
    for (let i = 0; i < used.length; i++) if (used[i] !== 0xffffffff) used[i] = nv++
    const npos = new Float32Array(nv * 3)
    const nuv = new Float32Array(nv * 2)
    const hasUV = !!uvAttr
    const uvarr = hasUV ? uvAttr.getArray() : null
    // для UV: уникальные позиции могли иметь разные UV — берём первую
    const uvOfPos = new Map()
    if (hasUV) for (let v = 0; v < vc; v++) {
      const k = remap[v]
      if (!uvOfPos.has(k)) uvOfPos.set(k, [uvarr[v * 2], uvarr[v * 2 + 1]])
    }
    for (let i = 0; i < used.length; i++) {
      const nid = used[i]
      if (nid === 0xffffffff) continue
      npos[nid * 3] = uniq[i * 3]; npos[nid * 3 + 1] = uniq[i * 3 + 1]; npos[nid * 3 + 2] = uniq[i * 3 + 2]
      if (hasUV) {
        const uv = uvOfPos.get(i)
        nuv[nid * 2] = uv[0]; nuv[nid * 2 + 1] = uv[1]
      }
    }
    const nidx = new Uint32Array(outIdx.length)
    for (let i = 0; i < outIdx.length; i++) nidx[i] = used[outIdx[i]]
    after += Math.round(outIdx.length / 3)

    const doomed = [pos, idx, ...(hasUV ? [uvAttr] : [])]
    for (const [, a2] of prim.listSemantics()) if (a2 && !doomed.includes(a2)) doomed.push(a2)
    // нормали: пересчитать по новой геометрии (плоские — как у сканов)
    const nnorm = new Float32Array(nv * 3)
    const acc = new Float32Array(nv * 3)
    for (let i = 0; i < nidx.length; i += 3) {
      const a = nidx[i] * 3, b = nidx[i + 1] * 3, c = nidx[i + 2] * 3
      const e1x = npos[b] - npos[a], e1y = npos[b + 1] - npos[a + 1], e1z = npos[b + 2] - npos[a + 2]
      const e2x = npos[c] - npos[a], e2y = npos[c + 1] - npos[a + 1], e2z = npos[c + 2] - npos[a + 2]
      const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x
      for (const o of [a, b, c]) { acc[o] += nx; acc[o + 1] += ny; acc[o + 2] += nz }
    }
    for (let i = 0; i < nv; i++) {
      const x = acc[i * 3], y = acc[i * 3 + 1], z = acc[i * 3 + 2]
      const l = Math.hypot(x, y, z) || 1
      nnorm[i * 3] = x / l; nnorm[i * 3 + 1] = y / l; nnorm[i * 3 + 2] = z / l
    }
    const hasNorm = !!prim.getAttribute('NORMAL')
    const PArray = doc.createAccessor().setType('VEC3').setArray(npos)
    const IArray = doc.createAccessor().setType('SCALAR').setArray(nidx)
    prim.setAttribute('POSITION', PArray)
    if (hasUV) prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(nuv))
    if (hasNorm) prim.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(nnorm))
    for (const [name] of prim.listSemantics()) {
      if (name !== 'POSITION' && name !== 'TEXCOORD_0' && name !== 'NORMAL') prim.setAttribute(name, null)
    }
    prim.setIndices(IArray)
    for (const d of doomed) { try { d.dispose() } catch { try { d.detach() } catch { } } }
  }
}
// повторное Draco-сжатие (если было в исходнике)
const hadDraco = root.listExtensionsUsed().some(e => e.extensionName === 'KHR_draco_mesh_compression')
if (hadDraco) {
  const dracoExt = doc.createExtension(KHRDracoMeshCompression)
  dracoExt.setRequired(true)
    .setEncoderOptions({ method: 1, encodeSpeed: 3, decodeSpeed: 2, quantizationBits: { POSITION: 14, TEXCOORD: 12, GENERIC: 12 } })
}
await io.write(outPath, doc)
console.log(`${path.basename(inPath)}: ${before.toLocaleString('en')} → ${after.toLocaleString('en')} трис (${Math.round(after / before * 100)}%), ${Math.round(fs.statSync(inPath).size / 1024)}КБ → ${Math.round(fs.statSync(outPath).size / 1024)}КБ`)
