// v85_fbxprobe.js — инспекция анимированных FBX пака quaternius (CC0):
// клипы, длительности, дерево, материалы, габариты (м/с конвенция FBX)
const path = require('path')
const THREE = require('/home/z/my-project/node_modules/three')
const { FBXLoader } = require('/home/z/my-project/node_modules/three/examples/jsm/loaders/FBXLoader.js')

const files = process.argv.slice(2)
for (const f of files) {
  console.log('\n=== ' + path.basename(f) + ' ===')
  try {
    const loader = new FBXLoader()
    const root = loader.parse(new Uint8Array(require('fs').readFileSync(f)).buffer, '')
    console.log('animations:', root.animations.length)
    for (const a of root.animations) {
      const tracks = a.tracks.length
      const pos = a.tracks.filter(t => t.name.endsWith('.position')).length
      const rot = a.tracks.filter(t => t.name.endsWith('.quaternion')).length
      console.log(`  clip "${a.name}" dur=${a.duration.toFixed(2)}s tracks=${tracks} (pos=${pos} rot=${rot})`)
    }
    let meshes = 0, mats = new Set(), tris = 0
    root.traverse(o => {
      const m = o
      if (m.isMesh) {
        meshes++
        const g = m.geometry
        tris += (g.index ? g.index.count : g.attributes.position.count) / 3
        const mm = Array.isArray(m.material) ? m.material : [m.material]
        mm.forEach(x => mats.add(x.name + ':' + (x.type || '?')))
      }
    })
    const box = new THREE.Box3().setFromObject(root)
    const size = box.getSize(new THREE.Vector3())
    console.log(`meshes=${meshes} tris=${Math.round(tris)} mats=[${[...mats].join(', ')}]`)
    console.log(`bbox size (native units): x=${size.x.toFixed(2)} y=${size.y.toFixed(2)} z=${size.z.toFixed(2)}`)
    const names = []
    root.traverse(o => { names.push(o.name + (o.isMesh ? '[M]' : '')) })
    console.log('tree:', names.slice(0, 24).join(' | '))
  } catch (e) {
    console.log('ERROR:', e.message)
  }
}
