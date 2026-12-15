// v236_gunalpha.mjs — проверка «невидимой геометрии»: доля вершин меша,
// у которых альфа текстуры в UV вершины ≈ 0 (руки/тело в той же сетке).
// Запуск: node scripts/v236_gunalpha.mjs m416
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const IDS = (process.argv[2] || 'm416').split(',')
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] })
const page = await browser.newPage({ viewport: { width: 320, height: 180 } })
await page.goto('http://127.0.0.1:8090/_gun.html', { waitUntil: 'domcontentloaded' })
for (let i = 0; i < 120; i++) { if (await page.evaluate(() => !!window.__gunLoaded).catch(() => false)) break; await sleep(500) }
const out = await page.evaluate((ids) => {
  const g = window.__gun
  const res = {}
  for (const id of ids) {
    const h = g.holders[g.ids.indexOf(id)]
    const lines = []
    for (const m of h.userData.gunhq.hq.children) {
      const mat = Array.isArray(m.material) ? m.material[0] : m.material
      const img = mat.map?.image
      if (!img || !m.geometry.attributes.uv) { lines.push(`${m.name}: нет карты/uv`); continue }
      const S = 512
      const cv = document.createElement('canvas'); cv.width = S; cv.height = S
      const ctx = cv.getContext('2d', { willReadFrequently: true })
      ctx.drawImage(img, 0, 0, S, S)
      const px = ctx.getImageData(0, 0, S, S).data
      const uv = m.geometry.attributes.uv, pos = m.geometry.attributes.position
      const e = m.matrixWorld.elements
      const pct = (arr, p) => { if (!arr.length) return '—'; const a = Array.from(arr).sort((x, y) => x - y); return +a[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(2) }
      const vis = { x: [], y: [], z: [] }, inv = { x: [], y: [], z: [] }
      let transparent = 0, total = 0
      const stride = Math.max(1, Math.floor(uv.count / 6000))
      for (let i = 0; i < uv.count; i += stride) {
        const u = Math.min(S - 1, Math.max(0, Math.floor(uv.getX(i) * S))), v = Math.min(S - 1, Math.max(0, Math.floor((1 - uv.getY(i)) * S)))
        const a = px[(v * S + u) * 4 + 3]
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
        const wx = e[0] * x + e[4] * y + e[8] * z + e[12], wy = e[1] * x + e[5] * y + e[9] * z + e[13], wz = e[2] * x + e[6] * y + e[10] * z + e[14]
        const tgt = a < 16 ? inv : vis
        tgt.x.push(wx); tgt.y.push(wy); tgt.z.push(wz)
        if (a < 16) transparent++
        total++
      }
      lines.push(`${m.name} [${mat.name || '?'}] transparent=${mat.transparent} alphaTest=${mat.alphaTest} карта ${img.width}x${img.height} | альфа<16: ${transparent}/${total}` +
        ` | видимая геометрия: x ${pct(vis.x, .01)}..${pct(vis.x, .99)} y ${pct(vis.y, .01)}..${pct(vis.y, .99)} z ${pct(vis.z, .01)}..${pct(vis.z, .99)}` +
        ` | прозрачная: x ${pct(inv.x, .01)}..${pct(inv.x, .99)} y ${pct(inv.y, .01)}..${pct(inv.y, .99)} z ${pct(inv.z, .01)}..${pct(inv.z, .99)}`)
    }
    res[id] = lines
  }
  return res
}, IDS)
for (const [id, arr] of Object.entries(out)) { console.log('==', id); for (const l of arr) console.log('  ' + l) }
await browser.close()
