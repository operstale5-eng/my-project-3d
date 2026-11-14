// v85_verify_glb.js — что реально отрендерит игра из anim/*.glb:
// загрузка GLTFLoader → bind-поза (geometry×matrixWorld) → где тонкий
// конец вдоль Z (дуло по контракту = -Z), где вспышка, габариты.
const fs = require('fs')
const THREE = require('/home/z/my-project/node_modules/three')
const { GLTFLoader } = require('/home/z/my-project/node_modules/three/examples/jsm/loaders/GLTFLoader.js')

const D = '/home/z/my-project/public/models/weapons/anim'
for (const f of fs.readdirSync(D).filter(x => x.endsWith('.glb'))) {
  const buf = fs.readFileSync(`${D}/${f}`)
  new GLTFLoader().parse(new Uint8Array(buf).buffer, '', g => {
    const root = g.scene
    root.updateMatrixWorld(true)
    let mesh = null
    root.traverse(o => { if (!mesh && o.isMesh && o.name !== 'flash') mesh = o })
    const geo = mesh.geometry
    const pos = geo.attributes.position
    const mw = mesh.matrixWorld
    const n = pos.count
    // габариты в мире
    const bb = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }
    const wp = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const x = pos.array[i * 3], y = pos.array[i * 3 + 1], z = pos.array[i * 3 + 2]
      const wx = mw.elements[0] * x + mw.elements[4] * y + mw.elements[8] * z + mw.elements[12]
      const wy = mw.elements[1] * x + mw.elements[5] * y + mw.elements[9] * z + mw.elements[13]
      const wz = mw.elements[2] * x + mw.elements[6] * y + mw.elements[10] * z + mw.elements[14]
      wp[i * 3] = wx; wp[i * 3 + 1] = wy; wp[i * 3 + 2] = wz
      bb.min[0] = Math.min(bb.min[0], wx); bb.max[0] = Math.max(bb.max[0], wx)
      bb.min[1] = Math.min(bb.min[1], wy); bb.max[1] = Math.max(bb.max[1], wy)
      bb.min[2] = Math.min(bb.min[2], wz); bb.max[2] = Math.max(bb.max[2], wz)
    }
    // сечения вдоль Z: тонкий конец?
    const lo = bb.min[2], hi = bb.max[2]
    const N = 12
    const cnt = new Array(N).fill(0)
    for (let i = 0; i < n; i++) {
      let s = Math.floor((wp[i * 3 + 2] - lo) / (hi - lo) * N)
      if (s < 0) s = 0; if (s >= N) s = N - 1
      cnt[s]++
    }
    const head = cnt[0] + cnt[1] + cnt[2]      // -Z конец (тут должно быть ДУЛО)
    const tail = cnt[N - 1] + cnt[N - 2] + cnt[N - 3] // +Z конец
    const thinAt = head < tail ? '-Z (дуло слева/спереди) OK' : '+Z (ДУЛО СЗАДИ — ПЕРЕВЁРНУТО!)'
    console.log(`${f}: len=${(hi - lo).toFixed(2)} W=${(bb.max[0] - bb.min[0]).toFixed(2)} H=${(bb.max[1] - bb.min[1]).toFixed(2)} ` +
      `thinHead=${head} thinTail=${tail} → ${thinAt}`)
    console.log(`   клипы: ${g.animations.map(a => a.name).join(' | ')}`)
  }, e => console.log(`${f}: ERR ${e.message}`))
}
setTimeout(() => process.exit(0), 3000)
