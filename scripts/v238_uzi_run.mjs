// v238_uzi_probe.mjs (браузерная часть) — собрать v238_uzi_entry.ts,
// открыть страницу, напечатать покомпонентный отчёт и снять 4 ракурса.
// Запуск: node scripts/v238_uzi_run.mjs  (сервер :8091 → /tmp/uziroot)
import { build } from 'esbuild'
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const ROOT = '/home/z/my-project'
const WEB = '/tmp/uziroot'
const require = createRequire(import.meta.url)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

await build({ entryPoints: [ROOT + '/scripts/v238_uzi_entry.ts'], bundle: true, format: 'esm', target: 'es2022', outfile: WEB + '/_uzi.js', logLevel: 'error' })
writeFileSync(WEB + '/_uzi.html',
  '<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>uzi v238</title>' +
  '<style>html,body{margin:0;overflow:hidden;background:#8fb3d9}</style></head><body><script type="module" src="_uzi.js"></script></body></html>')

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] })
const page = await browser.newPage({ viewport: { width: 700, height: 480 } })
page.on('pageerror', e => console.log('ОШИБКА СТРАНИЦЫ:', String(e.stack || e).slice(0, 400)))
await page.goto('http://127.0.0.1:8091/_uzi.html', { waitUntil: 'domcontentloaded' })
let rep = ''
for (let i = 0; i < 90; i++) {
  rep = await page.evaluate(() => window.__uzi?.report?.() ?? '').catch(() => '')
  if (rep && !rep.includes('грузится')) break
  await sleep(500)
}
console.log(rep || 'ОТЧЁТ НЕ ПОЛУЧЕН')
const stripLog = await page.evaluate(() => (window.__stripLog ?? []).join('\n')).catch(() => '')
if (stripLog) console.log('STRIP-ЛОГ:\n' + stripLog)
const audit = await page.evaluate(() => (window.__audit ?? '').trim()).catch(() => '')
if (audit) console.log('АУДИТ:\n' + audit)
const scn = await page.evaluate(() => (window.__scn ?? '')).catch(() => '')
if (scn) console.log('СЦЕНА:\n' + scn)
for (const dir of ['iso', 'left', 'right', 'top', 'front']) {
  await page.evaluate(d => window.__uzi.view(d), dir)
  await sleep(350)
  const data = await page.evaluate(() => window.__uzi.shot())
  writeFileSync(`/tmp/uziroot/uzi_${dir}.jpg`, Buffer.from(data.split(',')[1], 'base64'))
  console.log('кадр', dir)
}
await browser.close()
