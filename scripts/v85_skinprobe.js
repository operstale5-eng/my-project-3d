// v85_skinprobe.js — проверить: скелетный ли меш у анимированных FBX-пушек,
// какие кости, как клипы двигают части (магазин/затвор/пуля)
const THREE = require('/home/z/my-project/node_modules/three')
const { FBXLoader } = require('/home/z/my-project/node_modules/three/examples/jsm/loaders/FBXLoader.js')

for (const f of process.argv.slice(2)) {
  console.log('\n=== ' + f.split('/').pop() + ' ===')
  const loader = new FBXLoader()
  const root = loader.parse(new Uint8Array(require('fs').readFileSync(f)).buffer, '')
  root.updateMatrixWorld(true)
  root.traverse(o => {
    if (o.isMesh) {
      const g = o.geometry
      console.log('MESH:', o.name, 'skinned=', !!o.isSkinnedMesh,
        'bones=', o.skeleton ? o.skeleton.bones.length : 0,
        'groups=', g.groups ? g.groups.length : 0,
        'skinIndex=', !!g.attributes.skinIndex)
    }
    if (o.isBone) console.log('BONE:', o.name)
  })
  for (const a of root.animations) {
    console.log('CLIP:', a.name)
    for (const t of a.tracks) {
      const vals = t.values
      let range = ''
      if (t.name.endsWith('.position')) {
        let mn = 1e9, mx = -1e9
        for (let i = 0; i < vals.length; i++) { mn = Math.min(mn, vals[i]); mx = Math.max(mx, vals[i]) }
        range = `pos[0]=${vals[0].toFixed(2)},${vals[1].toFixed(2)},${vals[2].toFixed(2)} range=${mn.toFixed(1)}..${mx.toFixed(1)}`
      } else if (t.name.endsWith('.quaternion')) {
        range = `quat[0]=${vals.slice(0,4).map(v=>v.toFixed(3)).join(',')}`
      }
      console.log(`   ${t.name} — ${range}`)
    }
  }
}
