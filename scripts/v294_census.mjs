// v294_census.mjs — ПЕРЕПИСЬ СЦЕНЫ без отрисовки (debugSkipRender): в
// песочнице 4 ГБ игра с отрисовкой падает по памяти, а без неё место
// занимают только данные — и перепись снимается целиком.
// Считает на взгляд камеры (4 поворота по 90°) без THREE — своя математика
// усечённой пирамиды, в точности как в three (Frustum.setFromProjectionMatrix):
//   • вызовы рисования и треугольники по группам сцены (инстансы × count)
//   • инстансные пулы: сколько экземпляров в кадре и в дальности тумана
//     (то есть что даст проверка каждого экземпляра отдельно)
//   • материалы по типам, источники света, кто отбрасывает тень
// Запуск: node scripts/v294_census.mjs [quality=high] [tag=before] [wait=3]
//        [hash=#probe?quality=high&bots=0&mode=free&lite=3] [stub=<regex 404>]
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { mkdirSync, writeFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { extname, join, normalize } from 'node:path'
import { chromium } from '/home/z/.npm-global/lib/node_modules/playwright/index.mjs'

const args = Object.fromEntries(process.argv.slice(2).map(a => { const i = a.indexOf('='); return i < 0 ? [a, '1'] : [a.slice(0, i), a.slice(i + 1)] }))
const quality = args.quality || 'high'
const tag = args.tag || 'before'
const wait = +(args.wait || 3)
const stubRe = args.stub ? new RegExp(args.stub) : null
const PORT = 3395
const ROOT = '/home/z/my-project/desktop-web'
const OUT = `/home/z/my-project/scripts/_v294_census_${tag}_${quality}`
mkdirSync(OUT, { recursive: true })
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.fbx': 'application/octet-stream', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav' }
const reqLog = []
const server = createServer(async (req, res) => {
  try {
    const u = decodeURIComponent(req.url.split('?')[0].split('#')[0])
    if (stubRe && stubRe.test(u)) { res.writeHead(404); return res.end() }
    // delay=/delayre=: притормозить часть загрузок (например, природу),
    // чтобы её пик памяти не совпал с пиком построения мира
    if (args.delay && (!args.delayre || new RegExp(args.delayre).test(u))) await new Promise(r => setTimeout(r, +args.delay))
    let p = normalize(join(ROOT, u === '/' ? '/index.html' : u))
    if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end() }
    const data = await readFile(p)
    reqLog.push([u, data.length])
    res.writeHead(200, { 'Content-Type': types[extname(p)] || 'application/octet-stream' })
    res.end(data)
  } catch { res.writeHead(404); res.end() }
})
await new Promise(r => server.listen(PORT, '127.0.0.1', r))

// память песочницы: всего занято + по процессам chromium
let peak = 0, lastUsed = 0
const mon = setInterval(() => {
  try {
    const used = +execSync("free -m | awk 'NR==2{print $3}'").toString().trim()
    const by = {}
    for (const l of execSync('ps -eo rss,args', { maxBuffer: 1 << 24 }).toString().split('\n')) {
      const m = l.match(/--type=([a-z-]+)/)
      if (!m) continue
      by[m[1]] = (by[m[1]] || 0) + (parseInt(l.trim().split(/\s+/)[0], 10) || 0) / 1024
    }
    peak = Math.max(peak, used)
    if (Math.abs(used - lastUsed) > 150 || !lastUsed) console.log(`  [память] ${used} МБ (пик ${peak}) | ${Object.entries(by).map(([k, v]) => `${k}=${Math.round(v)}МБ`).join(' ')}`)
    lastUsed = used
  } catch { /* noop */ }
}, 1000)
process.on('exit', () => clearInterval(mon))

const initJs = `(() => {
  window.__srHook = g => { try { g.debugSkipRender = true; if (g.renderer) g.renderer.render = () => {} } catch (e) {} }
  let ref = null
  Object.defineProperty(window, '__gameRef', { configurable: true, get: () => ref, set: v => {
    ref = v
    if (!v || typeof v !== 'object') return
    let cur = v.current
    Object.defineProperty(v, 'current', { configurable: true, get: () => cur, set: g => { cur = g; if (g && window.__srHook) window.__srHook(g) } })
  } })
  // без компиляции шейдеров: SwiftShader превращает каждый шейдер в
  // машинный код в памяти графического процесса (сотни МБ), а отрисовки
  // в переписи всё равно нет
  for (const P of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype]) {
    P.compileShader = function () {}
    P.linkProgram = function () {}
    P.getShaderParameter = function () { return true }
    P.getShaderInfoLog = function () { return '' }
    P.getProgramInfoLog = function () { return '' }
    P.getProgramParameter = function (prog, n) { return (n === 0x8b82 || n === 0x8b83 || n === 0x91b1) ? true : 0 }
    P.getActiveUniform = function () { return null }
    P.getActiveAttrib = function () { return null }
  }
  // полотна canvas — не крупнее 512 px (атласы природы 2048² = 16 МБ каждое
  // в графическом процессе); для переписи числа объектов это не важно
  for (const k of ['width', 'height']) {
    const d = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, k)
    Object.defineProperty(HTMLCanvasElement.prototype, k, { configurable: true, enumerable: d.enumerable, get: d.get, set(v) { d.set.call(this, Math.min(Number(v) || 0, 512)) } })
  }
  // копии текстур не крупнее 64 px: геометрия, материалы и число мешей настоящие
  const cap = 64
  const orig = window.createImageBitmap
  window.createImageBitmap = async function (src, ...rest) {
    const bm = await orig.call(window, src, ...rest)
    try {
      if (bm.width > cap || bm.height > cap) {
        const k = cap / Math.max(bm.width, bm.height)
        const c = document.createElement('canvas')
        c.width = Math.max(1, Math.round(bm.width * k)); c.height = Math.max(1, Math.round(bm.height * k))
        c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height)
        if (bm.close) bm.close()
        return await orig.call(window, c)
      }
    } catch (e) { /* noop */ }
    return bm
  }
})()`

const censusSrc = `(yaws) => {
  const g = window.__gameRef ? window.__gameRef.current : window.__game
  const scene = g.scene, cam = g.camera
  scene.updateMatrixWorld(true)
  cam.updateMatrixWorld(true)
  cam.matrixWorldInverse.copy(cam.matrixWorld).invert()
  const fog = scene.fog
  const fogFar = fog && fog.far ? fog.far : Infinity
  const P = cam.projectionMatrix.elements
  const cw = cam.matrixWorld.elements
  const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s } return o }
  // камера «с земли»: window.__camOverride = [x, y, z, наклон_вниз_град] —
  // стоит в точке, смотрит вдоль −Z с наклоном вниз; повороты yaws крутят её
  let px = cw[12], py = cw[13], pz = cw[14]
  let V0 = cam.matrixWorldInverse.elements
  const co = window.__camOverride
  if (co) {
    px = co[0]; py = co[1]; pz = co[2]
    const ph = -(Math.abs(co[3] || 8)) * Math.PI / 180, c = Math.cos(ph), s = Math.sin(ph)
    const RT = [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1]
    const Tm = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -px, -py, -pz, 1]
    V0 = mul(RT, Tm)
  }
  const planesOf = (deg) => {
    let V = V0
    if (deg) {
      // поворот камеры вокруг вертикали через её позицию: V' = V0 · (T(p)·Ry(−θ)·T(−p))
      const t = deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t)
      const B = [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, px * (1 - c) + s * pz, 0, pz * (1 - c) - s * px, 1]
      V = mul(V0, B)
    }
    const m = mul(P, V)
    const pl = [
      [m[3] - m[0], m[7] - m[4], m[11] - m[8], m[15] - m[12]],
      [m[3] + m[0], m[7] + m[4], m[11] + m[8], m[15] + m[12]],
      [m[3] - m[1], m[7] - m[5], m[11] - m[9], m[15] - m[13]],
      [m[3] + m[1], m[7] + m[5], m[11] + m[9], m[15] + m[13]],
      [m[3] - m[2], m[7] - m[6], m[11] - m[10], m[15] - m[14]],
      [m[3] + m[2], m[7] + m[6], m[11] + m[10], m[15] + m[14]]
    ]
    for (const p of pl) { const l = Math.hypot(p[0], p[1], p[2]) || 1; p[0] /= l; p[1] /= l; p[2] /= l; p[3] /= l }
    return pl
  }
  const maxScale = e => Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10]))
  const sphVis = (pl, cx, cy, cz, r) => { for (let i = 0; i < 6; i++) { const p = pl[i]; if (p[0] * cx + p[1] * cy + p[2] * cz + p[3] < -r) return false } return true }
  const objVis = (o, pl) => {
    if (!o.frustumCulled) return true
    let s
    if (o.boundingSphere !== undefined) { if (o.boundingSphere === null) o.computeBoundingSphere(); s = o.boundingSphere }
    else { const geo = o.geometry; if (!geo) return false; if (geo.boundingSphere === null) geo.computeBoundingSphere(); s = geo.boundingSphere }
    if (!s || !(s.radius >= 0)) return false
    const e = o.matrixWorld.elements, c = s.center
    const cx = e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12]
    const cy = e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13]
    const cz = e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14]
    return sphVis(pl, cx, cy, cz, s.radius * maxScale(e))
  }
  const trisOf = geo => { if (!geo) return 0; const n = geo.index ? geo.index.count : (geo.attributes && geo.attributes.position ? geo.attributes.position.count : 0); return (n / 3) | 0 }
  const firstMesh = (o, d) => { if (d > 4) return ''; if (o.isMesh && o.name) return o.name; for (const c of o.children) { const n = firstMesh(c, d + 1); if (n) return n } return '' }
  const roots = scene.children.map((r, i) => r.name || ('#' + i + (firstMesh(r, 0) ? ' ' + firstMesh(r, 0) : '')))
  const mats = new Map(), matsSeen = new Set(), lights = [], inst = [], hogs = [], instMap = new Map(), instDone = new Set()
  const matKey = x => [x.type, 'map' + (x.map ? 1 : 0), 'nrm' + (x.normalMap ? 1 : 0), 'rgh' + (x.roughnessMap ? 1 : 0), 'mtl' + (x.metalnessMap ? 1 : 0), 'ao' + (x.aoMap ? 1 : 0), 'em' + (x.emissiveMap ? 1 : 0), 'aT' + (x.alphaTest > 0 ? 1 : 0), x.transparent ? 'прозр' : '', 'side' + x.side, x.vertexColors ? 'vcol' : '', x.flatShading ? 'flat' : '', x.envMap ? 'env' : '', x.fog === false ? 'nofog' : '', x.toneMapped === false ? 'notone' : '', x.depthWrite === false ? 'noDepthW' : '', x.blending !== 1 ? 'blend' + x.blending : '', x.polygonOffset ? 'polyOff' : ''].join(' ')
  const run = (deg, full) => {
    const pl = planesOf(deg)
    const per = roots.map(() => ({ mesh: 0, draw: 0, tris: 0, cast: 0, instTris: 0, names: full ? new Map() : null, mm: new Set() }))
    const tot = { mesh: 0, draw: 0, tris: 0, inst: 0, cast: 0, sprites: 0, points: 0, instObj: 0 }
    const walk = (o, ri, pv) => {
      const vis = pv && o.visible !== false
      if (full && o.isLight) lights.push({ t: o.type, sh: !!o.castShadow, ms: o.shadow ? o.shadow.mapSize.x : 0, i: o.intensity })
      if (vis && o.isLOD) { try { o.update(cam) } catch (e) { /* noop */ } }
      if (vis && o.isSprite) tot.sprites++
      if (vis && (o.isPoints || o.isLine)) tot.points++
      if (vis && o.isMesh && o.geometry) {
        const R = per[ri]
        R.mesh++; tot.mesh++
        if (!objVis(o, pl)) return
        const m = o.material
        let d = 0, tr = 0
        if (Array.isArray(m)) {
          const gs = o.geometry.groups || []
          for (const gr of gs) { const gm = m[gr.materialIndex]; if (!gm || gm.visible === false || !gr.count) continue; d++; tr += (gr.count / 3) | 0 }
        } else { d = 1; tr = trisOf(o.geometry) }
        const cnt = o.isInstancedMesh ? o.count : 1
        if (o.isInstancedMesh) { tr *= cnt; tot.inst += cnt; tot.instObj++ }
        R.draw += d; R.tris += tr; tot.draw += d; tot.tris += tr
        if (o.castShadow) { R.cast += d; tot.cast += d }
        if (full) {
          const nm = o.name || '(без имени)'
          const e = R.names.get(nm) || [0, 0, 0]
          e[0]++; e[1] += d; e[2] += tr
          R.names.set(nm, e)
          if (tr >= 20000) hogs.push([tr, d, nm, roots[ri], o.isInstancedMesh ? 'инстансов ' + cnt : ''])
          for (const x of (Array.isArray(m) ? m : [m])) {
            if (!x) continue
            R.mm.add(x.uuid)
            if (matsSeen.has(x.uuid)) continue
            matsSeen.add(x.uuid)
            const k = matKey(x)
            mats.set(k, (mats.get(k) || 0) + 1)
          }
        }
        if (o.isInstancedMesh) {
          const geo = o.geometry
          if (geo.boundingSphere === null) geo.computeBoundingSphere()
          const e2 = o.matrixWorld.elements
          const r1 = geo.boundingSphere ? geo.boundingSphere.radius * maxScale(e2) : 0
          const a = o.instanceMatrix.array
          let fr = 0, fogN = 0, near = 0
          for (let i = 0; i < o.count; i++) {
            const x = a[i * 16 + 12], y = a[i * 16 + 13], z = a[i * 16 + 14]
            const wx = e2[0] * x + e2[4] * y + e2[8] * z + e2[12]
            const wy = e2[1] * x + e2[5] * y + e2[9] * z + e2[13]
            const wz = e2[2] * x + e2[6] * y + e2[10] * z + e2[14]
            if (!sphVis(pl, wx, wy, wz, r1)) continue
            fr++
            const dist = Math.hypot(wx - px, wy - py, wz - pz) - r1
            if (dist <= fogFar) fogN++
            if (dist <= 150) near++
          }
          let rec = instMap.get(o)
          if (!rec) { rec = { root: roots[ri], name: o.name || '', geo: geo.name || geo.type || '', n: o.count, t1: trisOf(geo), bs: o.boundingSphere ? Math.round(o.boundingSphere.radius) : -1, cast: !!o.castShadow, fr: [], fogN: [], near: [], det: [o.type, geo.type, geo.attributes && geo.attributes.position ? geo.attributes.position.count : -1, o.material ? o.material.type + (o.material.color ? '#' + o.material.color.getHexString() : '') + (o.material.map ? '+map' : '') + (o.material.name ? ':' + o.material.name.slice(0, 20) : '') : '', 'pos ' + Math.round(e2[12]) + ',' + Math.round(e2[13]) + ',' + Math.round(e2[14]), 'ud[' + Object.keys(o.userData || {}).slice(0, 4).join(',') + ']', o.parent && o.parent !== scene ? 'parent ' + (o.parent.name || o.parent.type) : '', o.frustumCulled ? '' : 'nocull', o.boundingSphere ? (o.userData && o.userData.cellKey !== undefined ? 'sphere(cell)' : 'sphere?') : 'sphere(null)'].join(' ') }; instMap.set(o, rec); inst.push(rec) }
          rec.fr.push(fr); rec.fogN.push(fogN); rec.near.push(near)
          R.instTris = (R.instTris || 0) + fr * trisOf(geo)
        }
      }
      for (const c of o.children) walk(c, ri, vis)
    }
    scene.children.forEach((r, i) => walk(r, i, true))
    return { deg, tot, per }
  }
  const out = []
  for (const y of yaws) out.push(run(y, y === yaws[0]))
  const fmt = n => n.toLocaleString('ru')
  const lines = []
  for (const o of out) lines.push('=== ПОВОРОТ ' + o.deg + '°: мешей ' + o.tot.mesh + ', вызовов ' + fmt(o.tot.draw) + ', треугольников ' + fmt(o.tot.tris) + ', инстансов ' + fmt(o.tot.inst) + ' (пулов ' + o.tot.instObj + '), тень-вызовов ' + fmt(o.tot.cast) + ', спрайтов ' + o.tot.sprites + ' ===')
  // группы: максимум по 4 поворотам
  const agg = roots.map((n, i) => {
    let d = 0, t = 0, c = 0, mi = 0, ds = [], ts = []
    for (const o of out) { if (o.per[i].draw > d) { d = o.per[i].draw; mi = out.indexOf(o) } t = Math.max(t, o.per[i].tris); c = Math.max(c, o.per[i].cast); ds.push(o.per[i].draw); ts.push(o.per[i].tris) }
    return { name: n, mesh: out[0].per[i].mesh, draw: d, tris: t, cast: c, ds, ts, mm: out[mi].per[i].mm.size, names: [...out[0].per[i].names.entries()].map(([n, e]) => [n, e[0], e[1], e[2]]).sort((a, b) => b[3] - a[3] || b[2] - a[2]).slice(0, 8) }
  }).sort((a, b) => b.draw - a.draw || b.tris - a.tris)
  lines.push('')
  lines.push('ТОП ГРУПП ПО ВЫЗОВАМ (макс. из 4 поворотов; вызовы по поворотам 0/90/180/270):')
  for (const r of agg.slice(0, 45)) {
    if (!r.draw) continue
    lines.push('  ' + r.name.slice(0, 46).padEnd(46) + ' мешей ' + String(r.mesh).padStart(5) + '  вызовов ' + String(r.draw).padStart(5) + ' [' + r.ds.join('/') + ']  трис ' + fmt(r.tris).padStart(12) + '  тень ' + String(r.cast).padStart(4) + '  мат.' + String(r.mm).padStart(3))
    for (const n of r.names.slice(0, 4)) if (n[1] >= 4) lines.push('        · ' + String(n[0]).slice(0, 40).padEnd(40) + ' ×' + n[1] + '  вызовов ' + n[2] + '  трис ' + fmt(n[3]))
  }
  const small = agg.filter(r => r.mesh && r.draw <= 2)
  lines.push('')
  lines.push('МЕЛКИХ ГРУПП (≤2 вызова): ' + small.length + ', в них мешей ' + small.reduce((s, r) => s + r.mesh, 0) + ', вызовов ' + small.reduce((s, r) => s + r.draw, 0))
  lines.push('ВСЕГО групп верхнего уровня ' + agg.length + ', мешей ' + agg.reduce((s, r) => s + r.mesh, 0) + ', вызовов (макс.) ' + agg.reduce((s, r) => s + r.draw, 0))
  // потенциал слияния: сколько вызовов осталось бы, если внутри каждой группы
  // слить меши с одинаковым материалом
  const yawBest = out.reduce((b, o) => o.tot.draw > b.tot.draw ? o : b, out[0])
  const mi = out.indexOf(yawBest)
  lines.push('ПОТЕНЦИАЛ СЛИЯНИЯ по материалу внутри групп (поворот ' + yawBest.deg + '°): вызовов сейчас ' + fmt(yawBest.tot.draw) + ' → после слияния ' + fmt(roots.reduce((s, n, i) => s + out[mi].per[i].mm.size, 0)))
  for (const bw of [[1, 2], [3, 8], [9, 20], [21, 60], [61, 1e9]]) {
    const rs = agg.filter(r => r.mesh >= bw[0] && r.mesh <= bw[1])
    lines.push('  групп с ' + (bw[1] > 1e8 ? bw[0] + '+' : bw[0] + '-' + bw[1]) + ' мешами: ' + String(rs.length).padStart(4) + ', вызовов ' + String(rs.reduce((s, r) => s + r.ds[mi], 0)).padStart(5) + ', трис ' + fmt(rs.reduce((s, r) => s + r.ts[mi], 0)))
  }
  // кто эти группы: геометрия, материал, позиция
  const wi = window.__whois || []
  if (wi.length) {
    lines.push('')
    lines.push('КТО ЭТО (первые 12 мешей группы):')
    for (const i of wi) {
      const r = scene.children[i]
      if (!r) continue
      const rows = []
      let k = 0, mset = new Set()
      r.traverse(o => { if (!o.isMesh) return; for (const x of (Array.isArray(o.material) ? o.material : [o.material])) if (x) mset.add(x.uuid); if (k < 12) { k++; rows.push([o.type, o.geometry.type, o.geometry.index ? 'ind' : 'noind', Math.round(o.position.x), Math.round(o.position.y), Math.round(o.position.z), o.material ? o.material.type : '', o.material && o.material.color ? '#' + o.material.color.getHexString() : '', o.castShadow ? 'тень' : '', o.matrixAutoUpdate ? '' : 'static'].join(' ')) } })
      lines.push('  #' + i + ' ' + String(roots[i]).slice(0, 40) + ' | ' + r.type + ' pos ' + [Math.round(r.position.x), Math.round(r.position.y), Math.round(r.position.z)].join(',') + ' userData[' + Object.keys(r.userData || {}).join(',') + '] материалов ' + mset.size)
      for (const row of rows) lines.push('      ' + row)
    }
  }
  lines.push('')
  lines.push('ИНСТАНСНЫЕ ПУЛЫ (в кадре; экземпляры: всего / в кадре / в тумане / ближе 150 м):')
  inst.sort((a, b) => b.t1 * b.n - a.t1 * a.n)
  for (const p of inst.slice(0, 45)) lines.push('  ' + String(p.root).slice(0, 30).padEnd(30) + ' n=' + String(p.n).padStart(4) + ' ×' + String(p.t1).padStart(6) + ' = ' + fmt(p.t1 * p.n).padStart(10) + ' трис  сфера ' + String(p.bs).padStart(4) + '  в кадре ' + p.fr.join('/').padEnd(15) + ' в тумане ' + p.fogN.join('/').padEnd(15) + ' <150м ' + p.near.join('/') + (p.cast ? '  тень' : '') + '\\n      · ' + p.det)
  let pt = 0, pv = [0, 0, 0, 0], pvis = [0, 0, 0, 0], pall = 0
  for (const p of inst) { pt += p.t1 * p.n; pall += p.n; for (let y = 0; y < 4; y++) { if (p.fr[y] > 0) { pv[y] += p.t1 * p.n; pvis[y] += p.n } } }
  lines.push('  ИТОГО пулов ' + inst.length + ', экземпляров ' + pall + ', треугольников во всех пулах ' + fmt(pt))
  lines.push('  РИСУЕТСЯ целиком (пул попал в кадр): по поворотам ' + pv.map(fmt).join(' / ') + ' трис; экземпляров ' + pvis.join('/'))
  lines.push('  РИСОВАЛОСЬ БЫ при отсечении каждого экземпляра: ' + out.map(o => fmt(o.per.reduce((s, r) => s + r.instTris, 0))).join(' / ') + ' трис')
  lines.push('')
  lines.push('МАТЕРИАЛЫ (уникальных ' + matsSeen.size + ', вариантов шейдера ' + mats.size + '):')
  for (const [k, n] of [...mats.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14)) lines.push('  ×' + String(n).padStart(4) + '  ' + k)
  lines.push('')
  lines.push('СВЕТ: ' + lights.map(l => l.t + (l.sh ? ' (тень ' + l.ms + ')' : '') + ' i=' + l.i).join('; '))
  lines.push('')
  lines.push('КРУПНЕЙШИЕ ПО ТРЕУГОЛЬНИКАМ В КАДРЕ (≥20 тыс.):')
  hogs.sort((a, b) => b[0] - a[0])
  for (const h of hogs.slice(0, 30)) lines.push('  ' + fmt(h[0]).padStart(12) + '  вызовов ' + String(h[1]).padStart(4) + '  ' + String(h[2]).slice(0, 44).padEnd(44) + '  ← ' + String(h[3]).slice(0, 30) + (h[4] ? '  ' + h[4] : ''))
  const info = g.renderer && g.renderer.info ? g.renderer.info : null
  return { text: lines.join('\\n'), groups: agg, inst, totals: out.map(o => ({ deg: o.deg, ...o.tot })), mem: info ? info.memory : null, programs: info && info.programs ? info.programs.length : -1, roots: roots.length, fogFar, cam: [Math.round(px), Math.round(py), Math.round(pz)] }
}`

const browser = await chromium.launch({
  headless: true,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--disable-dev-shm-usage', '--disable-features=AudioServiceOutOfProcess', '--enable-precise-memory-info', '--js-flags=' + (args.jsflags || '--max-old-space-size=1024')]
})
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
await page.addInitScript(initJs)
const logs = []
page.on('console', m => { const t = m.text(); if (args.console || /\]|готов|загруж|прогрев/i.test(t)) logs.push(t.slice(0, 160)) })
page.on('pageerror', e => logs.push('[pageerror] ' + String(e && e.message || e).slice(0, 200)))
page.on('crash', () => console.log('!!! СТРАНИЦА УПАЛА (память песочницы)'))

const t0 = Date.now()
const step = s => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${s}`)
let res = null
try {
  const hash = 'hash' in args ? args.hash : ''
  await page.goto(`http://127.0.0.1:${PORT}/index.html${hash}`, { waitUntil: 'domcontentloaded', timeout: 60000 })
  if (hash) {
    // режим зонда: меню показывает «НАЧАТЬ»
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some(e => (e.textContent || '').includes('НАЧАТЬ')), null, { timeout: 60000 })
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => (e.textContent || '').includes('НАЧАТЬ')); if (b) b.click() })
  } else {
    await page.waitForSelector('text=СВОБОДНЫЙ МИР', { timeout: 60000 })
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await page.getByRole('button', { name: { low: 'БЫСТРАЯ', high: 'ВЫСОКАЯ', ultra: 'УЛЬТРА' }[quality], exact: true }).dispatchEvent('click')
    await page.getByRole('button', { name: /СВОБОДНЫЙ МИР/ }).first().dispatchEvent('click')
  }
  step('запущено, ждём мир')
  await page.waitForFunction(() => { const g = window.__gameRef ? window.__gameRef.current : window.__game; return !!(g && g.world && g.scene && g.camera) }, null, { timeout: 300000, polling: 500 })
  step('мир построен; догрузка ' + wait + ' с')
  await page.evaluate(() => { const g = window.__gameRef ? window.__gameRef.current : window.__game; g.debugSkipRender = true; if (g.renderer) g.renderer.render = () => {} })
  // городские пропы и здания грузятся ПОСЛЕ построения мира (цепочка
  // loadProps → loadCityProps/loadWorldProps): ждём, пока число мешей
  // перестанет расти (или пока память песочницы не подойдёт к пределу)
  const tBuild = Date.now(), maxW = +(args.maxwait || 45)
  let last = '', stable = 0, usedNow = 0
  while (Date.now() - tBuild < maxW * 1000) {
    await page.waitForTimeout(1000)
    const st = await page.evaluate(() => { const g = window.__gameRef ? window.__gameRef.current : window.__game; let m = 0, inst = 0; g.scene.traverse(o => { if (o.isMesh) { m++; if (o.isInstancedMesh) inst += o.count } }); return g.scene.children.length + ':' + m + ':' + inst })
    usedNow = +execSync("free -m | awk 'NR==2{print $3}'").toString().trim()
    const el = (Date.now() - tBuild) / 1000
    if (st !== last) { console.log(`  +${el.toFixed(0)} с: групп/мешей/инстансов ${st}, память ${usedNow} МБ`); stable = 0; last = st } else stable++
    if (stable >= 4 && el >= wait && +String(st).split(':')[2] >= +(args.mininst || 0)) break
    if (usedNow > 3450) { console.log('  память близка к пределу — перепись сейчас'); break }
  }
  const pre = await page.evaluate(() => { const g = window.__gameRef ? window.__gameRef.current : window.__game; return { skip: g.debugSkipRender, children: g.scene.children.length, fog: g.scene.fog ? [Math.round(g.scene.fog.near), Math.round(g.scene.fog.far)] : null } })
  step('перед переписью: ' + JSON.stringify(pre))
  if (args.whois) await page.evaluate(l => { window.__whois = l }, String(args.whois).split(',').map(Number))
  // cam=wire — встать «на землю» у егозы: центр масс секций проволоки,
  // высота глаз на 0,7 м ниже проволоки (проволока лежит на ~2,1 м над землёй)
  if (String(args.cam) === 'wire') {
    const co = await page.evaluate(() => {
      const g = window.__gameRef ? window.__gameRef.current : window.__game; let sx = 0, sy = 0, sz = 0, n = 0
      g.scene.traverse(o => {
        if (!o.isInstancedMesh || !o.material || o.material.name !== 'aiStandardSurface2SG') return
        const a = o.instanceMatrix.array
        for (let i = 0; i < o.count; i++) { sx += a[i * 16 + 12]; sy += a[i * 16 + 13]; sz += a[i * 16 + 14]; n++ }
      })
      if (!n) return null
      return [sx / n, sy / n - 0.7, sz / n, 8]
    })
    console.log('  камера с земли у егозы: ' + JSON.stringify(co))
    await page.evaluate(c => { window.__camOverride = c }, co)
  }
  // cam=x,y,z[,наклон] — встать в точную точку (сравнимость прогонов:
  // спавн игрока рандомен, без фиксации камеры числа несравнимы)
  if (String(args.cam).includes(',')) {
    const co = String(args.cam).split(',').map(Number)
    console.log('  камера в точке: ' + JSON.stringify(co))
    await page.evaluate(c => { window.__camOverride = c }, co)
  }
  res = await page.evaluate(`(${censusSrc})([0, 90, 180, 270])`)
  console.log(res.text)
  console.log(`\nrenderer.info: память ${JSON.stringify(res.mem)}, программ шейдеров ${res.programs}, групп верхнего уровня ${res.roots}, туман до ${res.fogFar} м, камера ${res.cam}`)
} catch (e) {
  console.log('ОШИБКА:', String(e && e.message || e).slice(0, 600))
}
clearInterval(mon)
if (res) writeFileSync(join(OUT, 'result.json'), JSON.stringify({ quality, tag, ...res, logs }, null, 1))
const byDir = {}
for (const [u, n] of reqLog) { const d = u.split('/').slice(0, 3).join('/'); byDir[d] = byDir[d] || { n: 0, b: 0 }; byDir[d].n++; byDir[d].b += n }
  console.log(`\nЗАПРОСОВ ${reqLog.length}, ${(reqLog.reduce((s, r) => s + r[1], 0) / 1048576).toFixed(0)} МБ; пик памяти песочницы ${peak} М`)
if (logs.length) console.log('журнал страницы:\n  ' + logs.slice(-25).join('\n  '))
for (const [d, v] of Object.entries(byDir).sort((a, b) => b[1].b - a[1].b).slice(0, 12)) console.log('  ' + d.padEnd(40) + String(v.n).padStart(4) + ' шт' + (v.b / 1048576).toFixed(1).padStart(9) + ' МБ')
await browser.close()
server.close()
process.exit(0)
