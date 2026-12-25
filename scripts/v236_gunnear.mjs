// v236_gunnear.mjs — чистый пруф ближнего ряда (текстурные комплекты,
// дальний ряд слитых мешей скрыт): общий вид + 3 группы по 5 стволов.
// Запуск: node scripts/v236_gunnear.mjs   Кадры: /tmp/gun/near_*.jpg
import { build } from 'esbuild'
import { writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
const ROOT = '/home/z/my-project'
const OUT = '/tmp/gun/'
mkdirSync(OUT, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
await build({ entryPoints: [ROOT + '/scripts/v236_gungallery_entry.ts'], bundle: true, format: 'esm', target: 'es2022', outfile: ROOT + '/desktop-web/_gun.js', logLevel: 'error' })
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 640 } })
await page.goto('http://127.0.0.1:8090/_gun.html', { waitUntil: 'domcontentloaded' })
for (let i = 0; i < 120; i++) { if (await page.evaluate(() => !!window.__gunLoaded).catch(() => false)) break; await sleep(500) }
await page.evaluate(() => window.__gun.far(false))
for (const [name, fn] of [['wide', () => window.__gun.wide()], ['g0', () => window.__gun.group(0)], ['g1', () => window.__gun.group(1)], ['g2', () => window.__gun.group(2)]]) {
  await page.evaluate(fn)
  await sleep(400)
  const data = await page.evaluate(() => window.__gun.shot())
  writeFileSync(`${OUT}near_${name}.jpg`, Buffer.from(data.split(',')[1], 'base64'))
  console.log('кадр', name)
}
await browser.close()
