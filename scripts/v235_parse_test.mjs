// v235_parse_test.mjs — проверить парсинг всех 16 GLB лоадером
// three из node_modules проекта (тем же, что в игре).
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import fs from 'fs'

const loader = new GLTFLoader()
const files = ['REAL_vest', 'REAL_helmet', 'REAL_soda', 'REAL_frag', 'ammo9', 'ammo40', 'ammo_stack', 'ammo_old', 'first_aid_box', 'aid_kit_ai', 'pill_bottle', 'hexaberry_soda', 'grenade_rgd_5', 'f1', 'med_bottle', 'morphine']
let ok = 0
const fail = []
for (const f of files) {
  const buf = fs.readFileSync('public/v235test/' + f + '.glb')
  await new Promise(res => {
    loader.parse(buf.buffer, '', gltf => {
      const meshes = []
      gltf.scene.traverse(o => { if (o.isMesh) meshes.push(o) })
      ok++
      console.log(f + ': OK мешей=' + meshes.length)
      res()
    }, err => { fail.push(f); console.log(f + ': FAIL ' + String(err).slice(0, 70)); res() })
  })
}
console.log('итог: ' + ok + '/' + files.length + ' ок; падения: ' + (fail.join(',') || 'нет'))
