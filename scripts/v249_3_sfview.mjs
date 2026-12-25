// v249_3_sfview.mjs — зонд расстановки на лёгкой странице scripts/sfview
// (мир + кит мировых моделей, дословный код расстановки из game.ts).
// node scripts/v249_3_sfview.mjs [summer|winter] [iso|eye|far|none] [key,key,...]
// Без третьего аргумента снимаются все новые модели v249.3.
import { execSync, spawn } from 'child_process'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
const P = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { chromium } = await import(P + '/node_modules/playwright/index.mjs')
const season = process.argv[2] ?? 'summer'
const mode = process.argv[3] ?? 'none'
const only = process.argv[4] ? process.argv[4].split(',') : null
const PORT = 8125
const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', path.join(P, 'scripts/sfview/dist')], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 800))
const rss = () => { try { return execSync("ps -eo rss,comm | grep -i 'chrome-headless' | sort -rn | head -1 | awk '{print int($1/1024)}'", { encoding: 'utf8' }).trim() } catch { return '?' } }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--single-process', '--no-zygote', '--js-flags=--max-old-space-size=2048'] })
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
const logs = []
page.on('console', m => logs.push(m.text()))
page.on('pageerror', e => console.log('[ERR]', String(e).slice(0, 240)))
await page.goto(`http://127.0.0.1:${PORT}/index.html?winter=${season === 'winter' ? 1 : 0}`, { waitUntil: 'domcontentloaded', timeout: 60000 })
const t0 = Date.now()
let phase = ''
while (Date.now() - t0 < 240000) {
  await new Promise(r => setTimeout(r, 3000))
  phase = await page.evaluate(() => window.__sf?.phase ?? '').catch(() => 'CRASH')
  console.log(`t+${Math.round((Date.now() - t0) / 1000)}с ${phase} rss ${rss()} МБ`)
  if (phase === 'ready' || phase.startsWith('error') || phase === 'CRASH') break
}
if (phase !== 'ready') {
  console.log('логи:', logs.slice(-12).map(l => l.slice(0, 160)))
  await browser.close(); srv.kill(); process.exit(1)
}
const list = await page.evaluate(() => window.__sf.list)
const groups = await page.evaluate(() => window.__sf.groups())
fs.mkdirSync('/tmp/render/sfv', { recursive: true })
fs.writeFileSync(`/tmp/render/sfv/${season}.json`, JSON.stringify({ list, groups }, null, 1))
console.log(`=== ${season}: паспорт ${list.length} моделей, предупреждения ${list.filter(s => s.warn).length} ===`)
for (const s of list.filter(s => s.warn)) console.log(`${s.key.padEnd(20)} x ${s.x.toFixed(0).padStart(5)} z ${s.z.toFixed(0).padStart(5)} y ${s.y.toFixed(1).padStart(6)}  ${s.hx.toFixed(1)}×${s.hz.toFixed(1)}  ${s.warn}`)
const byKey = {}
for (const g of groups) byKey[g.key] = (byKey[g.key] ?? 0) + 1
console.log('=== поставлено по видам:', JSON.stringify(byKey))
if (mode !== 'none') {
  const pick = groups.filter(g => !only || only.includes(g.key))
  for (const g of pick) {
    const url = await page.evaluate(([i, m]) => window.__sf.shot(i, m), [g.i, mode])
    if (url) fs.writeFileSync(`/tmp/render/sfv/${season}_${mode}_${String(g.i).padStart(3, '0')}_${g.key.replace('_sf', '')}.jpg`, Buffer.from(url.split(',')[1], 'base64'))
  }
  console.log('снимков:', pick.length)
}
await browser.close()
srv.kill()
