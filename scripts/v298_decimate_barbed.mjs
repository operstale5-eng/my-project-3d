// v298_decimate_barbed.mjs — децимация бухты егозы (barbed_spool.glb).
// Модель: 2 меша, Object_1 (спираль) = 9 396 трис; в игре секция
// ставится ~6 540 раз → 63 млн трис только на проволоку.
// gltf-transform simplify (с учётом UV-швов) не пробивает пол ~3 852,
// поэтому децимация идёт НАПРЯМУЮ MeshoptSimplifier по позициям
// (текстур у модели нет — images: 0, так что UV не нужны).
// Запуск: node scripts/v298_decimate_barbed.mjs [target=900] [error=2]
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptSimplifier } from 'meshoptimizer'
import draco3d from 'draco3dgltf'
import { mkdirSync, writeFileSync } from 'node:fs'

const target = +(process.argv[2] || 900)
const err = +(process.argv[3] || 2)
await MeshoptSimplifier.ready
await draco3d.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.decoder': await draco3d.createDecoderModule(),
  'draco3d.encoder': await draco3d.createEncoderModule(),
})
const doc = await io.read('public/models/props/barbed_spool.glb')
const root = doc.getRoot()

for (const mesh of root.listMeshes()) {
  for (const prim of mesh.listPrimitives()) {
    const posAcc = prim.getAttribute('POSITION')
    const idxAcc = prim.getIndices()
    if (!posAcc || !idxAcc) continue
    const pos = posAcc.getArray()
    const idx = idxAcc.getArray()
    const trisBefore = idx.length / 3
    if (trisBefore < 1000) continue
    const [newIdx, errOut] = MeshoptSimplifier.simplify(
      idx, pos, 3, target * 3, err,
    )
    console.log('меш', mesh.getName(), ':', trisBefore, '→', newIdx.length / 3, 'трис; ошибка', errOut.toFixed(3))
    prim.setIndices(newIdx)
  }
}
mkdirSync('public/models/props', { recursive: true })
const out = 'public/models/props/barbed_spool_lod.glb'
await io.write(out, doc)
console.log('записан', out)
