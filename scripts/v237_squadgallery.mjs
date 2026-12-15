// v237_squadgallery.mjs — галерея «оружие в руках стрелков»: собрать
// v237_squadgallery_entry.ts в desktop-web/_squad.js, подождать кита
// солдата + арсенал, снять отряд (5 классов стволов + 3 фолбэка) крупно
// с обеих сторон. Кадры → /tmp/squad/*.jpg (сервер :8090 должен работать).
import { build } from 'esbuild'
import { writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
const ROOT = '/home/z/my-project'
const OUT = '/tmp/squad/'
mkdirSync(OUT, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
await build({ entryPoints: [ROOT + '/scripts/v237_squadgallery_entry.ts'], bundle: true, format: 'esm', target: 'es2022', outfile: ROOT + '/desktop-web/_squad.js', logLevel: 'error' })
writeFileSync(ROOT + '/desktop-web/_squad.html',
  '<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>отряд v237</title>' +
  '<style>html,body{margin:0;overflow:hidden;background:#8fb3d9}</style></head><body><script type="module" src="_squad.js"></script></body></html>')
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] })
const page = await browser.newPage({ viewport: { width: 800, height: 450 } })
page.on('pageerror', e => console.log('ОШИБКА СТРАНИЦЫ:', String(e.stack || e).slice(0, 300)))
await page.goto('http://127.0.0.1:8090/_squad.html', { waitUntil: 'domcontentloaded' })
for (let i = 0; i < 150; i++) { if (await page.evaluate(() => !!window.__squadLoaded).catch(() => false)) break; await sleep(500) }
if (!await page.evaluate(() => !!window.__squadLoaded).catch(() => false)) { console.log('кит НЕ загрузился'); process.exit(1) }
const IDS = ['akm', 'awm', 's1897', 'uzi', 'p92', 'rpk', 'vss', 'kar98']
const shots = [['wide', ['wide', 0]]]
IDS.forEach((id, i) => { shots.push([`r_${id}`, ['close', i]]); shots.push([`l_${id}`, ['closeL', i]]) })
await page.evaluate(() => window.__squad.flat(false))
for (const [name, [cmd, arg]] of shots) {
  await page.evaluate(([c, a]) => window.__squad[c](a), [cmd, arg])
  await sleep(400)
  const data = await page.evaluate(() => window.__squad.shot())
  writeFileSync(`${OUT}${name}.jpg`, Buffer.from(data.split(',')[1], 'base64'))
  console.log('кадр', name)
}
await browser.close()
