// glb_info.mjs — быстрая разведка GLB без декодирования: дерево нод,
// границы мешей по accessor min/max, анимации (каналы, длительность),
// материалы/текстуры. Запуск: node scripts/glb_info.mjs <файл.glb> [--meshes] [--anim]
import fs from 'fs'

const file = process.argv[2]
const showMeshes = process.argv.includes('--meshes')
const showAnim = process.argv.includes('--anim')
const buf = fs.readFileSync(file)
if (buf.readUInt32LE(0) !== 0x46546c67) { console.log('не GLB'); process.exit(1) }
const jsonLen = buf.readUInt32LE(12)
const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'))
const binStart = 20 + jsonLen + 8

const f = (a) => a ? a.map(v => +v.toFixed(3)).join(',') : '-'
console.log(`файл: ${file}  (${(buf.length / 1048576).toFixed(2)} МБ)`)
console.log(`узлов ${json.nodes?.length}, мешей ${json.meshes?.length}, материалов ${json.materials?.length}, текстур ${json.images?.length}, анимаций ${json.animations?.length}, скинов ${json.skins?.length}`)
console.log(`extensionsUsed: ${(json.extensionsUsed || []).join(', ') || 'нет'}`)
console.log(`asset: ${JSON.stringify(json.asset)}`)

const primBounds = (mesh) => {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]
  let tris = 0
  for (const p of mesh.primitives) {
    const pa = json.accessors[p.attributes.POSITION]
    if (pa?.min && pa?.max) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], pa.min[k]); mx[k] = Math.max(mx[k], pa.max[k]) }
    tris += p.indices !== undefined ? json.accessors[p.indices].count / 3 : (pa?.count ?? 0) / 3
  }
  return { mn, mx, tris: Math.round(tris) }
}

// матрицы узлов → мировые границы
const nodeWorld = new Map()
const tmp = { t: [0, 0, 0], r: [0, 0, 0, 1], s: [1, 1, 1], m: null }
function quatMat(q) {
  const [x, y, z, w] = q
  return [
    1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
    2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
    2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]
}
function compose(t, q, s) {
  const R = quatMat(q)
  return [R[0] * s[0], R[1] * s[1], R[2] * s[2], t[0], R[3] * s[0], R[4] * s[1], R[5] * s[2], t[1], R[6] * s[0], R[7] * s[1], R[8] * s[2], t[2]]
}
function mul(A, B) { // 3x4
  const o = new Array(12).fill(0)
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
    o[r * 4 + c] = c === 3 ? A[r * 4] * B[3] + A[r * 4 + 1] * B[7] + A[r * 4 + 2] * B[11] + A[r * 4 + 3] : A[r * 4] * B[c] + A[r * 4 + 1] * B[4 + c] + A[r * 4 + 2] * B[8 + c]
  }
  return o
}
const parentOf = new Map()
json.nodes?.forEach((n, i) => (n.children || []).forEach(c => parentOf.set(c, i)))
function worldMat(i) {
  if (nodeWorld.has(i)) return nodeWorld.get(i)
  const n = json.nodes[i]
  const local = n.matrix ? n.matrix : compose(n.translation || [0, 0, 0], n.rotation || [0, 0, 0, 1], n.scale || [1, 1, 1])
  const p = parentOf.get(i)
  const w = p === undefined ? local : mul(worldMat(p), local)
  nodeWorld.set(i, w)
  return w
}

if (showMeshes || true) {
  console.log('\n--- ДЕРЕВО УЗЛОВ (mesh: границы в мире, трисы) ---')
  const rootNodes = new Set(json.scenes?.[json.scene ?? 0]?.nodes ?? [])
  const walk = (i, depth) => {
    const n = json.nodes[i]
    const w = worldMat(i)
    let info = ''
    if (n.mesh !== undefined) {
      const b = primBounds(json.meshes[n.mesh])
      // 8 углов → мир
      const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]
      for (const cx of [b.mn[0], b.mx[0]]) for (const cy of [b.mn[1], b.mx[1]]) for (const cz of [b.mn[2], b.mx[2]]) {
        const x = w[0] * cx + w[1] * cy + w[2] * cz + w[3], y = w[4] * cx + w[5] * cy + w[6] * cz + w[7], z = w[8] * cx + w[9] * cy + w[10] * cz + w[11]
        mn[0] = Math.min(mn[0], x); mn[1] = Math.min(mn[1], y); mn[2] = Math.min(mn[2], z)
        mx[0] = Math.max(mx[0], x); mx[1] = Math.max(mx[1], y); mx[2] = Math.max(mx[2], z)
      }
      info = ` [mesh ${n.mesh}] мир x ${f(mn)}..${f(mx)} трисы ${b.tris}` + (n.skin !== undefined ? ` skin ${n.skin}` : '')
    }
    if (showMeshes || depth <= 2 || n.mesh === undefined) console.log('  '.repeat(depth) + `#${i} ${n.name || '?'}${info}`)
    for (const c of n.children || []) walk(c, depth + 1)
  }
  for (const r of rootNodes) walk(r, 0)
}

if (json.animations?.length) {
  console.log('\n--- АНИМАЦИИ ---')
  for (const a of json.animations) {
    let dur = 0
    const targets = new Map()
    for (const s of a.samplers) { const inp = json.accessors[s.input]; dur = Math.max(dur, inp.max?.[0] ?? 0) }
    for (const ch of a.channels) {
      const n = json.nodes[ch.target.node]
      const key = `${n?.name || '#' + ch.target.node}:${ch.target.path}`
      targets.set(key, (targets.get(key) || 0) + 1)
    }
    console.log(`«${a.name}» длительность ${dur.toFixed(2)} с, каналов ${a.channels.length}`)
    if (showAnim) for (const [k, c] of targets) console.log('   ', k)
    else console.log('    цели:', [...targets.keys()].slice(0, 12).join(' | '), targets.size > 12 ? ` … (+${targets.size - 12})` : '')
  }
}
if (json.materials) {
  console.log('\n--- МАТЕРИАЛЫ ---')
  for (const m of json.materials) console.log(`  ${m.name || '?'}${m.alphaMode ? ' alpha=' + m.alphaMode : ''}${m.doubleSided ? ' double' : ''}`)
}
