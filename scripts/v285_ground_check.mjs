// v285-проверка ЛУТА HQ: для КАЖДОГО кита FPS_GUN_FILES собирается
// запечённый прототип (fpsInner) и groundGun. Импортирует РОВНО
// игровой код (esbuild-бандл weapons3d.ts, как v284_anim_check).
//
// Node-ограничение (важно): в Node нет createImageBitmap/Image →
// GLTFLoader НЕ назначает material.map (blob:nodedata не грузится),
// хотя текстуры в GLB есть. Поэтому «текстурность» проверяем по
// JSON GLB (baseColorTexture/diffuseTexture у материалов + images),
// а сборку прототипа/groundGun — по игровому коду.
globalThis.self = globalThis
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { mkdirSync } from 'node:fs'
const ROOT = '/home/z/my-project'
mkdirSync(`${ROOT}/scripts/.build`, { recursive: true })
execFileSync('npx', ['esbuild', `${ROOT}/src/lib/game/weapons3d.ts`,
  '--bundle', '--format=esm', '--outfile=/home/z/my-project/scripts/.build/w3d_v285.mjs', '--external:three',
  '--log-level=error'], { cwd: ROOT, stdio: 'inherit' })
const w3d = await import(`${ROOT}/scripts/.build/w3d_v285.mjs`)
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

const { FPS_GUN_FILES, buildFpsGunFromData, buildGroundGun, installFpsGun, trimGlbJsonTail } = w3d
const loader = new GLTFLoader()
loader.setMeshoptDecoder(MeshoptDecoder)

let fails = 0
const rows = []
for (const [id, file] of Object.entries(FPS_GUN_FILES)) {
  const buf = readFileSync(`${ROOT}/public/models/weapons/${file}`).buffer.slice(0)
  const proto = await buildFpsGunFromData(id, buf)
  if (!proto) { rows.push(`FAIL ${id.padEnd(8)} прототип не собрался`); fails++; continue }
  installFpsGun(id, proto)   // как loadRealGuns в браузере

  // текстуры: JSON GLB (в браузере map назначится автоматически).
  // ВАЖНО: буфер С JSON-хвостом Sketchfab (g17/p250/colt/scarh/
  // romero) — trimGlbJsonTail ДО parse, как это делает игра
  let texMats = 0
  try {
    const g = await new Promise((res, rej) =>
      loader.parse(trimGlbJsonTail(buf), '', res, rej))
    g.parser.json.materials?.forEach(m => {
      const has = m.pbrMetallicRoughness?.baseColorTexture
        || m.extensions?.KHR_materials_pbrSpecularGlossiness?.diffuseTexture
      if (has) texMats++
    })
  } catch { /* JSON уже проверен v284_anim_check */ }

  // groundGun: собирается и содержит меши (без рук — их скрывает
  // visible=false при клонировании, матчер v285)
  const ground = buildGroundGun(id)
  let groundMeshes = 0
  ground?.traverse(o => { if (o.isMesh) groundMeshes++ })
  const ok = texMats > 0 && !!ground && groundMeshes > 0
  if (!ok) fails++
  rows.push(`${ok ? 'OK ' : 'FAIL'} ${id.padEnd(8)} текстур-мат=${texMats} groundGun=${ground ? groundMeshes + ' мешей' : 'null'}`)
}
console.log(rows.join('\n'))
console.log(`\nv285_ground_check: fails=${fails} (текстуры по JSON GLB — в браузере map назначается; Node Image не имеет)`)
process.exit(fails === 0 ? 0 : 1)
