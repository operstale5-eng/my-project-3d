// v236_gunpts.mjs — распределение вершин комплекта уже в позе «на боку»
// (после PCA-поворота): перцентили по осям, доля выбросов по вертикали.
// Запуск: node scripts/v236_gunpts.mjs m416,uzi,p92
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
  const pct = (arr, p) => { const a = Array.from(arr).sort((x, y) => x - y); return +a[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(3) }
  for (const id of ids) {
    const h = g.holders[g.ids.indexOf(id)]
    const gl = h.userData.gunhq
    gl.hq.updateMatrixWorld(true)
    const lines = []
    for (const m of gl.hq.children) {
      m.geometry.computeBoundingBox()
      const b = m.geometry.boundingBox
      const p = m.geometry.attributes.position
      const e = m.matrixWorld.elements
      const xs = [], ys = [], zs = []
      const stride = Math.max(1, Math.floor(p.count / 4000))
      for (let i = 0; i < p.count; i += stride) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
        xs.push(e[0] * x + e[4] * y + e[8] * z + e[12]); ys.push(e[1] * x + e[5] * y + e[9] * z + e[13]); zs.push(e[2] * x + e[6] * y + e[10] * z + e[14])
      }
      const far = ys.filter(v => v > 0.5).length
      lines.push(`${m.name} ${p.count}в | лок.габарит x${b.min.x.toFixed(2)}..${b.max.x.toFixed(2)} y${b.min.y.toFixed(2)}..${b.max.y.toFixed(2)} z${b.min.z.toFixed(2)}..${b.max.z.toFixed(2)} | мир: x 1%=${pct(xs, .01)} 50%=${pct(xs, .5)} 99%=${pct(xs, .99)} y 1%=${pct(ys, .01)} 50%=${pct(ys, .5)} 99%=${pct(ys, .99)} z 1%=${pct(zs, .01)} 99%=${pct(zs, .99)} | y>0.5: ${far}/${ys.length}`)
    }
    res[id] = lines
  }
  return res
}, IDS)
for (const [id, arr] of Object.entries(out)) { console.log('==', id); for (const l of arr) console.log('  ' + l) }
await browser.close()
