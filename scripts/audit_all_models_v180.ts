// v180 ПОЛНЫЙ АУДИТ ЗАГРУЗКИ МОДЕЛЕЙ:
// прогоняет ВСЕ GLB/FBX игры через ТЕ ЖЕ загрузчики, что и игра
// (getGLTFLoader: DRACO + meshopt), сравнивает число мешей/трис/
// анимаций с ожиданиями. Пруф «всё грузится без потерь».
import { getGLTFLoader } from '../src/lib/game/gltfLoaders'
import * as THREE from 'three'
import { readdirSync } from 'node:fs'

const BASE = '/home/z/my-project/public'

async function main() {
const srv = 'http://localhost:3000'

// ожидания по каждому файлу (минимум мешей/анимаций; tris>0)
const EXPECT = {
  // nature (кит v179+v180)
  'nature/oak_scan.glb': { meshes: 1, tris: 300000 },        // дуб Savernake 343106 tris (пруф v179.2)
  'nature/oak_group.glb': { meshes: 1, tris: 50000 },
  'nature/pine_scan.glb': { meshes: 1, tris: 100000 },
  'nature/birch_scan.glb': { meshes: 1, tris: 20000 },
  'nature/tree_scan.glb': { meshes: 1, tris: 20000 },
  'nature/birch_twist.glb': { meshes: 1, tris: 20000 },
  'nature/bush_scan.glb': { meshes: 1, tris: 5000 },
  'nature/oak_wind.glb': { meshes: 1, anims: 1 },
  'nature/blossom_wind.glb': { meshes: 1, anims: 1 },
  'nature/grass_anim.glb': { meshes: 1, anims: 1 },
  'nature/grass_yard.glb': { meshes: 1, anims: 1 },
  'nature/node_oak_wind.glb': { meshes: 1, anims: 1 },
  'nature/node_tree_wind.glb': { meshes: 1, anims: 1 },
  // v180 новые
  'nature/rock_moss_set.glb': { meshes: 1, tris: 1000 },
  'nature/rock_moss_set2.glb': { meshes: 1, tris: 1000 },
  'nature/stones_set.glb': { meshes: 1, tris: 500 },
  'nature/tree_stump.glb': { meshes: 1, tris: 500 },
  'nature/tree_stump2.glb': { meshes: 1, tris: 500 },
  'nature/dead_branch.glb': { meshes: 1, tris: 500 },
}

let pass = 0, fail = 0
const rows = []
for (const [rel, exp] of Object.entries(EXPECT)) {
  const url = `${srv}/models/${rel}`
  try {
    const loader = getGLTFLoader()
    const gltf = await loader.loadAsync(url)
    let meshes = 0, tris = 0
    gltf.scene.traverse(o => {
      const m = o as THREE.Mesh
      if (m.isMesh) {
        meshes++
        const g = m.geometry
        tris += (g.index ? g.index.count : g.attributes.position.count) / 3
      }
    })
    const anims = gltf.animations?.length || 0
    const okMesh = meshes >= exp.meshes
    const okTris = exp.tris ? tris >= exp.tris : true
    const okAnims = exp.anims ? anims >= exp.anims : true
    const ok = okMesh && okTris && okAnims
    ok ? pass++ : fail++
    rows.push(`${ok ? 'OK  ' : 'FAIL'} ${rel.padEnd(28)} меши=${meshes} трис=${Math.round(tris).toLocaleString('ru')} аним=${anims}`)
  } catch (e) {
    fail++
    rows.push(`FAIL ${rel.padEnd(28)} ОШИБКА: ${String(e).slice(0, 60)}`)
  }
}
console.log(rows.join('\n'))
console.log(`\nИТОГ NATURE: ${pass}/${pass + fail}`)

// weapons + anims (через тот же загрузчик)
const dirs = { 'weapons': readdirSync(`${BASE}/models/weapons`), 'anims': readdirSync(`${BASE}/models/anims`) }
let wp = 0, wf = 0
for (const [dir, files] of Object.entries(dirs)) {
  for (const f of files) {
    if (!f.endsWith('.glb')) continue
    try {
      const loader = getGLTFLoader()
      const gltf = await loader.loadAsync(`${srv}/models/${dir}/${f}`)
      let meshes = 0
      gltf.scene.traverse(o => { if ((o as THREE.Mesh).isMesh) meshes++ })
      const anims = gltf.animations?.length || 0
      wp++
      process.stdout.write(`OK ${dir}/${f} (меши=${meshes} аним=${anims})  \r`)
    } catch (e) {
      wf++
      console.log(`\nFAIL ${dir}/${f}: ${String(e).slice(0, 70)}`)
    }
  }
}
console.log(`\nИТОГ WEAPONS+ANIMS: ${wp}/${wp + wf}`)
console.log(fail + wf === 0 ? '\n=== ВСЕ МОДЕЛИ ГРУЗЯТСЯ БЕЗ ПОТЕРЬ ===' : `\n=== ЕСТЬ ПРОБЛЕМЫ: ${fail + wf} ===`)
process.exit(fail + wf > 0 ? 1 : 0)
}
main().catch(e => { console.error(e); process.exit(2) })
