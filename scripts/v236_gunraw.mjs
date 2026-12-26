// v236_gunraw.mjs — сырые комплекты (без запечки): скиннинг/масштабы.
// Запуск: node scripts/v236_gunraw.mjs scarh.glb,romero.glb
import { build } from 'esbuild'
const ROOT = '/home/z/my-project'
const { createRequire } = await import('node:module')
const require = createRequire(import.meta.url)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
await build({ entryPoints: [ROOT + '/scripts/v236_gungallery_entry.ts'], bundle: true, format: 'esm', target: 'es2022', outfile: ROOT + '/desktop-web/_gun.js', logLevel: 'error' })
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] })
const page = await browser.newPage({ viewport: { width: 320, height: 180 } })
await page.goto('http://127.0.0.1:8090/_gun.html', { waitUntil: 'domcontentloaded' })
for (let i = 0; i < 120; i++) { if (await page.evaluate(() => !!window.__gunLoaded).catch(() => false)) break; await sleep(500) }
for (const f of process.argv[2].split(',')) {
  const lines = await page.evaluate(f => window.__gun.bindtest(f), f)
  console.log('==', f); for (const l of lines) console.log('  ' + l)
}
await browser.close()
