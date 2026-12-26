// v253_decimate2.mjs — упрощение фотосканов: дедуп вершин → MeshoptSimplifier
// → сборка нового GLB (позиции+UV+индексы) → Draco. Пишет и «сколько было».
// Использование: node scripts/v253_decimate2.mjs in.glb out.glb targetIdx [err]
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import draco3d from 'draco3dgltf'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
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
    const parr = pos.getArray(), iarr = idx ? idx.getArray() : null
    const vc = pos.getCount()
    before += Math.round((iarr ? iarr.length : vc) / 3)

    // дедуп вершин по позиции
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
    if (iarr) {
      indices = new Uint32Array(iarr.length)
      for (let i = 0; i < iarr.length; i++) indices[i] = remap[iarr[i]]
    } else {
      indices = new Uint32Array(vc)
      for (let i = 0; i < vc; i++) indices[i] = remap[i]
    }

    await MeshoptSimplifier.ready
    const [outIdx, err] = MeshoptSimplifier.simplify(indices, new Float32Array(uniq), 3, target, errMax, [])
    // новые вершины: только используемые
    const used = new Uint32Array(uniq.length / 3).fill(0xffffffff)
    for (const i of outIdx) used[i] = 1
    let nv = 0
    for (let i = 0; i < used.length; i++) if (used[i] !== 0xffffffff) used[i] = nv++
    const npos = new Float32Array(nv * 3)
    const nuv = new Float32Array(nv * 2)
    const hasUV = !!uvAttr
    const uvarr = hasUV ? uvAttr.getArray() : null
    for (let i = 0; i < used.length; i++) {
      const nid = used[i]
      if (nid === 0xffffffff) continue
      npos[nid * 3] = uniq[i * 3]; npos[nid * 3 + 1] = uniq[i * 3 + 1]; npos[nid * 3 + 2] = uniq[i * 3 + 2]
      if (hasUV) {
        // UV первой вершины с этой позицией (после дедупа — приемлемо для сканов)
        nuv[nid * 2] = uvarr[i * 2]; nuv[nid * 2 + 1] = uvarr[i * 2 + 1]
      }
    }
    const nidx = new Uint32Array(outIdx.length)
    for (let i = 0; i < outIdx.length; i++) nidx[i] = used[outIdx[i]]
    after += Math.round(outIdx.length / 3)

    // запоминаем старые accessors и удаляем их ПОСЛЕ отвязки примитива
    const doomed = [pos, idx, ...(hasUV ? [uvAttr] : [])]
    for (const [, a2] of prim.listSemantics()) if (a2 && !doomed.includes(a2)) doomed.push(a2)
    const PArray = doc.createAccessor().setType('VEC3').setArray(new Float32Array(npos))
    const IArray = doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(nidx))
    prim.setAttribute('POSITION', PArray)
    if (hasUV) {
      const UArray = doc.createAccessor().setType('VEC2').setArray(new Float32Array(nuv))
      prim.setAttribute('TEXCOORD_0', UArray)
    }
    for (const [name] of prim.listSemantics()) {
      if (name !== 'POSITION' && name !== 'TEXCOORD_0') prim.setAttribute(name, null)
    }
    prim.setIndices(IArray)
    for (const d of doomed) { try { d.dispose() } catch { try { d.detach() } catch { } } }
  }
}
await io.write(outPath, doc)
console.log(`${path.basename(inPath)}: ${before.toLocaleString('en')} → ${after.toLocaleString('en')} трис (${Math.round(after / before * 100)}%), ${Math.round(fs.statSync(inPath).size / 1024)}КБ → ${Math.round(fs.statSync(outPath).size / 1024)}КБ`)
