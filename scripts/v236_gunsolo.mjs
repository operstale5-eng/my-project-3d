// v236_gunsolo.mjs — одиночные виды стволов (x/top/z/iso) для разбора
// комплектов. Запуск: node scripts/v236_gunsolo.mjs akm,m416,scarh,romero,uzi
// Кадры: /tmp/gun/solo_<id>_<вид>.jpg (сервер 8090 должен работать)
import { build } from 'esbuild'
import { writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
const ROOT = '/home/z/my-project'
const OUT = '/tmp/gun/'
mkdirSync(OUT, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const IDS = (process.argv[2] || 'akm,m416,scarh,romero,uzi').split(',')
await build({
  entryPoints: [ROOT + '/scripts/v236_gungallery_entry.ts'], bundle: true, format: 'esm', target: 'es2022',
  outfile: ROOT + '/desktop-web/_gun.js', logLevel: 'error',
})
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] })
const page = await browser.newPage({ viewport: { width: 800, height: 450 } })
await page.goto('http://127.0.0.1:8090/_gun.html', { waitUntil: 'domcontentloaded' })
for (let i = 0; i < 120; i++) { if (await page.evaluate(() => !!window.__gunLoaded).catch(() => false)) break; await sleep(500) }
for (const id of IDS) {
  const i = await page.evaluate(id => window.__gun.ids.indexOf(id), id)
  if (i < 0) { console.log('нет id', id); continue }
  for (const v of (process.argv[3] || 'x,top,z,iso').split(',')) {
    const box = await page.evaluate(([i, v]) => window.__gun.solo(i, v), [i, v])
    await sleep(350)
    const data = await page.evaluate(() => window.__gun.shot())
    writeFileSync(`${OUT}solo_${id}_${v}.jpg`, Buffer.from(data.split(',')[1], 'base64'))
    console.log(id, v, JSON.stringify(box))
  }
  await page.evaluate(() => window.__gun.unsolo())
}
await browser.close()
