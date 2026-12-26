class FakeProgressEvent extends Event { constructor(t, o={}) { super(t); this.lengthComputable=!!o.lengthComputable; this.loaded=o.loaded||0; this.total=o.total||0 } }
globalThis.ProgressEvent = FakeProgressEvent;
globalThis.self = globalThis;
globalThis.self = globalThis;
// v249.2: замер мирового bbox SOLID-моделей как их видит игра
import { execSync } from 'child_process'
const THREE_VER = execSync('node -e "console.log(require(\'/home/z/my-project/node_modules/three/package.json\').version)"').toString().trim()
const THREE = '/home/z/my-project/node_modules/three'
const { GLTFLoader } = await import(THREE + '/examples/jsm/loaders/GLTFLoader.js')
const { MeshoptDecoder } = await import(THREE + '/examples/jsm/libs/meshopt_decoder.module.js')
const { DRACOLoader } = await import(THREE + '/examples/jsm/loaders/DRACOLoader.js')
const path = await import('path')
const { readFileSync } = await import('fs')

const loader = new GLTFLoader()
const draco = new DRACOLoader()
draco.setDecoderConfig({ type: 'js' })
draco.setDecoderPath('http://localhost:8123/models/draco/gltf/')
loader.setDRACOLoader(draco)
loader.setMeshoptDecoder(MeshoptDecoder)

const SOLID = [
  ['lighthouse_sf','buildings/lighthouse.glb',19],
  ['watertower_sf','buildings/water_tower.glb',16],
  ['radiotower_sf','buildings/radio_tower.glb',38],
  ['watchtower_sf','buildings/watch_tower.glb',10],
  ['crane_sf','buildings/harbor_crane.glb',22],
  ['excavator_sf','vehicles/excavator.glb',5.5],
  ['hangar_sf','buildings/hangar.glb',11],
  ['logcabin_sf','buildings/log_cabin.glb',6.5],
  ['dacha_sf','buildings/soviet_dacha.glb',7],
  ['container_sf','props/container.glb',5.9],
  ['snowmobile_sf','vehicles/snowmobile.glb',2.5],
  ['handcar_sf','vehicles/handcar.glb',3.2],
  ['pumpjack_sf','buildings/pumpjack.glb',12],
  ['oil_barrel_sf','props/oil_barrel.glb',1.2],
  ['tent_military_sf','props/tent_military.glb',3],
  ['beach_kit_sf','props/beach_kit.glb',4.2],
  ['fence_po2_sf','props/fence_po2.glb',2.5],
]
// как в props.ts: buildWorldProp нормализует по высоте? проверить его код отдельно
for (const [key, file, h] of SOLID) {
  try {
    const buf = readFileSync('/home/z/my-project/public/models/' + file)
    const gltf = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
    const g = gltf.scene
    g.updateMatrixWorld(true)
    const bb = new (await import(THREE)).Box3().setFromObject(g)
    const sz = bb.getSize(new (await import(THREE)).Vector3())
    const cx = bb.getCenter(new (await import(THREE)).Vector3())
    console.log(`${key}: file=${file} scale_h=${h} RAW bbox size=(${sz.x.toFixed(2)}, ${sz.y.toFixed(2)}, ${sz.z.toFixed(2)}) min.y=${bb.min.y.toFixed(2)} max.y=${bb.max.y.toFixed(2)} center=(${cx.x.toFixed(2)},${cx.y.toFixed(2)},${cx.z.toFixed(2)})`)
  } catch (e) { console.log(`${key}: FAIL ${e.message.slice(0,60)}`) }
}
process.exit(0)
