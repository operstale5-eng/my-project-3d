// v246_glb_via_gltf.mjs — вставка текстур в небесные GLB САМИМ
// gltf-transform (как у всех моделей игры): он пишет images в
// bufferView корректно, проверено версиями v179-v244.
// Входы: /tmp/w246/{moon,milky} — draco-gltf + jpg; выход в public/models/sky.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import draco3d from 'draco3dgltf'
import fs from 'node:fs'
import path from 'node:path'

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() })

async function embed(gltfIn, jpgIn, out) {
  const doc = await io.read(gltfIn)
  const root = doc.getRoot()
  const jpg = fs.readFileSync(jpgIn)
  // единственная текстура документа получает JPEG-байты
  const tex = root.listTextures()[0]
  tex.setImage(new Uint8Array(jpg))
  tex.setMimeType('image/jpeg')
  await io.write(out)
  const st = fs.statSync(out)
  console.log(path.basename(out), st.size, 'байт | текстур:', root.listTextures().length, '| mimeType:', tex.getMimeType())
}

await embed('/tmp/w246/moon_cur.glb', '/tmp/w246/moon_2k.jpg', '/home/z/my-project/public/models/sky/moon.glb')
await embed('/tmp/w246/milky_cur.glb', '/tmp/w246/milky_2k.jpg', '/home/z/my-project/public/models/sky/milkyway.glb')
