// v235_gallery.mjs — собрать галерею (v235_gallery_entry.ts → desktop-web/_gallery.js)
// и снять крупные планы всех моделей: по ОДНОЙ на страницу (под swiftshader
// рендер падает, когда в кадр разом входят несколько текстур).
// Запуск: node scripts/v235_gallery.mjs   (нужен static-сервер desktop-web на :8090)
// Скрины → download/v235_пруф_крупно_<ключ>.jpg
import { build } from 'esbuild'
import { writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const ROOT = '/home/z/my-project'
const WEB = path.join(ROOT, 'desktop-web')
const OUT = path.join(ROOT, 'download') + '/'
const require = createRequire(import.meta.url)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const log = m => console.log(new Date().toISOString().slice(11, 19), m)

await build({
  entryPoints: [path.join(ROOT, 'scripts', 'v235_gallery_entry.ts')],
  bundle: true, format: 'esm', target: 'es2022', outfile: path.join(WEB, '_gallery.js'), logLevel: 'error',
})
writeFileSync(path.join(WEB, '_gallery.html'),
  '<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>галерея v235</title>' +
  '<style>html,body{margin:0;overflow:hidden;background:#8fb3d9}</style></head><body><script type="module" src="_gallery.js"></script></body></html>')
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] })
const open = async query => {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  page.on('pageerror', e => log('ОШИБКА СТРАНИЦЫ: ' + String(e.stack || e).slice(0, 300)))
  await page.goto('http://127.0.0.1:8090/_gallery.html' + query, { waitUntil: 'domcontentloaded' })
  let st = null
  for (let i = 0; i < 60; i++) {
    st = await page.evaluate(() => ({ ...window.__gal.state })).catch(() => null)
    if (st && Object.values(st).every(v => v === 'glb')) break
    await sleep(500)
  }
  return { page, st }
}

// порядок ключей = порядок LOOT_GLBS (src/lib/game/lootglb.ts); страница со всеми
// моделями под swiftshader падает нестабильно — берём список из аргумента
// либо из константы, а не со страницы
const ALL = ['ammo_9mm', 'ammo_45', 'ammo_rifle', 'ammo_old', 'firstaid', 'medkit',
  'pills', 'energy', 'vest', 'helmet', 'grenade']
const keys = process.argv[2] ? process.argv[2].split(',') : ALL
const idx = k => ALL.indexOf(k)
log('модели: ' + keys.length)

let done = 0
for (let i = 0; i < keys.length; i++) {
  const { page, st } = await open(`?from=${idx(keys[i])}&to=${idx(keys[i])}`)
  if (!st || Object.values(st).some(v => v !== 'glb')) { log(`НЕ ЗАГРУЗИЛСЯ ${keys[i]}: ${JSON.stringify(st)}`); await page.close().catch(() => {}); continue }
  try {
    await page.evaluate(() => window.__gal.close(0))
    await sleep(500)
    const data = await page.evaluate(() => window.__gal.shot())
    writeFileSync(`${OUT}v235_пруф_крупно_${keys[i]}.jpg`, Buffer.from(data.split(',')[1], 'base64'))
    done++
  } catch (e) {
    log(`СРЫВ РЕНДЕРА на ${keys[i]}: ${String(e).slice(0, 80)}`)
  }
  await page.close().catch(() => {})
}
log(`крупные планы готовы: ${done} из ${keys.length}`)
await browser.close()
