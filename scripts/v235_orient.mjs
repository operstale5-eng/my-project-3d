// v235_orient.mjs — подбор ориентации модели на земле перебором:
// для ключа перебираются варианты поворота (градусы), каждый снимается
// «глазами игрока» и нижним боковым видом, VLM отвечает ВСЛЕПУЮ, что это.
// Запуск: node scripts/v235_orient.mjs <ключ> ["x,y,z;x,y,z;…"]
// Кадры → download/.orient/<ключ>_<вариант>_<вид>.jpg
import { build } from 'esbuild'
import { writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'

const ROOT = '/home/z/my-project'
const WEB = path.join(ROOT, 'desktop-web')
const OUT = path.join(ROOT, 'download', '.orient') + '/'
const require = createRequire(import.meta.url)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const key = process.argv[2] || 'helmet'
const CANDS = (process.argv[3] || '0,0,0;90,0,0;-90,0,0;0,0,90;0,0,-90;90,0,45;-90,0,45').split(';')

await build({
  entryPoints: [path.join(ROOT, 'scripts', 'v235_gallery_entry.ts')],
  bundle: true, format: 'esm', target: 'es2022', outfile: path.join(WEB, '_gallery.js'), logLevel: 'error',
})
writeFileSync(path.join(WEB, '_gallery.html'),
  '<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>галерея v235</title>' +
  '<style>html,body{margin:0;overflow:hidden;background:#8fb3d9}</style></head><body><script type="module" src="_gallery.js"></script></body></html>')
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] })
const Q = 'На кадре ОДИН игровой предмет на травяной земле (серое выше травы — небо), снятый камерой в игре. Не выдумывай и не подбирай вариантов: напиши строкой: НАЗВАНИЕ (что это, 1-3 слова) | УВЕРЕННОСТЬ (0-100) | что именно видно (форма, цвет, детали, до 15 слов). Если предмет неразличим — НАЗВАНИЕ: неразличимо.'
const rows = []
for (const rot of CANDS) {
  // вариант «ingame» — поворот из самой игры (LOOT_GLBS), без подмены
  const rotq = rot === 'ingame' ? '' : `&rot=${rot}`
  const page = await browser.newPage({ viewport: { width: 720, height: 405 } })
  await page.goto(`http://127.0.0.1:8090/_gallery.html?key=${key}${rotq}`, { waitUntil: 'domcontentloaded' })
  let ok = false
  for (let i = 0; i < 40 && !ok; i++) {
    const st = await page.evaluate(() => window.__gal?.state?.[window.__gal.keys[0]]).catch(() => null)
    if (st === 'glb') ok = true
    else await sleep(400)
  }
  if (!ok) { rows.push(`${rot} | модель не загрузилась`); await page.close().catch(() => {}); continue }
  for (const view of ['eye', 'side']) {
    try {
      await page.evaluate(v => window.__gal[v](0), view)
      await sleep(400)
      const data = await page.evaluate(() => window.__gal.shot())
      const f = `${OUT}${key}_${rot.replace(/,/g, '_')}_${view}.jpg`
      writeFileSync(f, Buffer.from(data.split(',')[1], 'base64'))
      // NOVLM=1 — только кадры (VLM недоступен из фонового процесса:
      // оценивать отдельным запуском из терминала, см. v235_orient.sh)
      const ans = process.env.NOVLM ? '' : execFileSync('python3', [path.join(ROOT, 'scripts', 'vlm.py'), f, Q], { encoding: 'utf8', timeout: 240 }).trim()
      rows.push(`${rot.padEnd(10)} ${view.padEnd(5)} | ${ans}`)
      console.log(rows[rows.length - 1])
    } catch (e) {
      rows.push(`${rot} ${view} | СРЫВ: ${String(e).slice(0, 60)}`)
    }
  }
  await page.close().catch(() => {})
}
await browser.close()
console.log('\n=== ИТОГ ' + key + ' ===\n' + rows.join('\n'))
