// v249_3_shots.mjs — скриншоты обработанных GLB (3 вида: front/side/top,
// сетка 1 м, масштаб = игровой целевой высоте h) через headless chromium.
// Нужен статик-сервер в scripts/glbview (python3 -m http.server 8124).
// node scripts/v249_3_shots.mjs list.json outdir
import fs from 'fs'
import path from 'path'

const P = '/home/z/my-project'
const { chromium } = await import(P + '/node_modules/playwright/index.mjs')
const list = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
const outDir = process.argv[3] || '/tmp/render/glbview'
fs.mkdirSync(outDir, { recursive: true })
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox', '--disable-dev-shm-usage'] })
const page = await browser.newPage({ viewport: { width: 400, height: 300 } })
page.on('pageerror', e => console.log('[ERR]', String(e).slice(0, 160)))
const infoFile = path.join(outDir, 'info.json')
const info = fs.existsSync(infoFile) ? JSON.parse(fs.readFileSync(infoFile, 'utf8')) : {}
for (const it of list) {
  const url = `http://127.0.0.1:8124/view.html?m=/models/${it.dir}/${it.key}.glb&h=${it.h || 0}&w=${it.w || 400}&v=${it.v || 300}${it.only ? '&only=' + it.only : ''}`
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 })
    await page.waitForFunction(() => !!window.__ready, null, { timeout: 60000 })
    const r = await page.evaluate(() => window.__ready)
    if (r.error) { console.log('[load fail]', it.key, r.error.slice(0, 120)); info[it.key] = { error: r.error }; continue }
    r.shots.forEach((d, i) => fs.writeFileSync(path.join(outDir, `${it.key}_${it.only ? it.only : i + 1}.jpg`), Buffer.from(d.split(',')[1], 'base64')))
    delete r.shots
    info[it.key] = r
    console.log('[ok]', it.key, 'raw', JSON.stringify(r.raw), '→', JSON.stringify(r.out), 'anims', (r.anims || []).slice(0, 8).join('|'))
  } catch (e) {
    console.log('[FAIL]', it.key, String(e).slice(0, 140))
    info[it.key] = { error: String(e).slice(0, 200) }
  }
}
fs.writeFileSync(infoFile, JSON.stringify(info, null, 1))
await browser.close()
