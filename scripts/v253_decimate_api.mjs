// v253_decimate_api.mjs — агрессивное упрощение через API gltf-transform:
// weld с допуском (CLI-вариант без опций не сливает вершины скан-сеток),
// затем simplify с ratio. Использование:
//   node scripts/v253_decimate_api.mjs in.glb out.glb ratio [weldTol] [err]
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { weld, simplify, dedup } from '@gltf-transform/functions'
import draco3d from 'draco3dgltf'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import path from 'path'
import fs from 'fs'

const [, , inPath, outPath, ratioArg, tolArg, errArg] = process.argv
const ratio = parseFloat(ratioArg ?? '0.1')
const tolerance = parseFloat(tolArg ?? '0.0005')
const error = parseFloat(errArg ?? '0.001')

// ключи зависимостей — как в рабочем v253_decompress.mjs
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.decoder': await draco3d.createDecoderModule(),
  'draco3d.encoder': await draco3d.createEncoderModule(),
  'meshopt.decoder': MeshoptDecoder,
  'meshopt.encoder': MeshoptEncoder,
})

const doc = await io.read(inPath)
const before = doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0)

await doc.transform(
  weld({ tolerance }),
  simplify({ simplifier: MeshoptSimplifier, ratio, error }),
  dedup(),
)

const after = doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0)
await io.write(outPath, doc)
console.log(`${path.basename(inPath)}: ${Math.round(before).toLocaleString('en')} → ${Math.round(after).toLocaleString('en')} трис (${Math.round(after / before * 100)}%), ${Math.round(fs.statSync(inPath).size / 1024)}КБ → ${Math.round(fs.statSync(outPath).size / 1024)}КБ`)
