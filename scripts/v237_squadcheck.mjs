// v237_squadcheck.mjs — числовая проверка хвата: для каждого солдата
// (стартовый кадр, поза aim) — габарит ствола, дистанции дуло/кисти,
// приклад/плечо. Запуск: node scripts/v237_squadcheck.mjs
import { build } from 'esbuild'
import { createRequire } from 'node:module'
const ROOT = '/home/z/my-project'
const require = createRequire(import.meta.url)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
await build({ entryPoints: [ROOT + '/scripts/v237_squadgallery_entry.ts'], bundle: true, format: 'esm', target: 'es2022', outfile: ROOT + '/desktop-web/_squad.js', logLevel: 'error' })
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] })
const page = await browser.newPage({ viewport: { width: 320, height: 180 } })
page.on('pageerror', e => console.log('ОШИБКА СТРАНИЦЫ:', String(e.stack || e).slice(0, 300)))
await page.goto('http://127.0.0.1:8090/_squad.html', { waitUntil: 'domcontentloaded' })
for (let i = 0; i < 150; i++) { if (await page.evaluate(() => !!window.__squadLoaded).catch(() => false)) break; await sleep(500) }
await sleep(2500) // поза aim успокоится, хват поставлен
for (let i = 0; i < 8; i++) console.log(await page.evaluate(i => window.__squad.check(i), i));
for (const i of [0, 1, 2, 3, 4]) console.log(await page.evaluate(i => window.__squad.gunAxis(i), i))
// uzi виден ли и где
console.log(await page.evaluate(() => { const a = window.__squad; return JSON.stringify(a.check ? undefined : undefined) }))
await browser.close()
// (добавлено) сравнение хвата: тот же ствол СЛИТЫМ мешом vs комплект
