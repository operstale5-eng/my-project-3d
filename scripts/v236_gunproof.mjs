// v236_gunproof.mjs — рендер-пруф оружия-лута v236: бандлит
// v236_gungallery_entry.ts (настоящие weapons3d/loot) в desktop-web/_gun.js,
// снимает галерею с сервера 8090 (desktop-web), печатает числовую проверку
// (меши/материалы/карты/габариты) и склеивает контактный лист для VLM.
// Запуск: node scripts/v236_gunproof.mjs   (сервер 8090 должен работать)
import { build } from 'esbuild'
import { writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const ROOT = '/home/z/my-project'
const WEB = path.join(ROOT, 'desktop-web')
const OUT = '/tmp/gun/'
mkdirSync(OUT, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

await build({
  entryPoints: [path.join(ROOT, 'scripts', 'v236_gungallery_entry.ts')],
  bundle: true, format: 'esm', target: 'es2022', outfile: path.join(WEB, '_gun.js'), logLevel: 'error',
})
writeFileSync(path.join(WEB, '_gun.html'),
  '<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>оружие v236</title>' +
  '<style>html,body{margin:0;overflow:hidden;background:#8fb3d9}</style></head><body><script type="module" src="_gun.js"></script></body></html>')

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 640 } })
const errors = []
page.on('pageerror', e => errors.push(String(e).slice(0, 160)))
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 160)) })
await page.goto('http://127.0.0.1:8090/_gun.html', { waitUntil: 'domcontentloaded' })
let ok = false
for (let i = 0; i < 120 && !ok; i++) {
  ok = await page.evaluate(() => !!(window.__gunLoaded && window.__gun)).catch(() => false)
  if (!ok) await sleep(500)
}
console.log('арсенал загружен:', ok, '| realGunsReady:', await page.evaluate(() => window.__gun?.loaded()))
const stats = await page.evaluate(() => window.__gun.stats())
console.log('id      | L(м) | комплект | меши | матер. | с картой | вид  | габариты комплекта (низ/верх/длина/высота) | слитый меш (низ/верх/длина/высота)')
for (const s of stats) {
  const f = (b) => b ? `${b.minY}/${b.maxY}/${b.len}/${b.h}` : '—'
  console.log(`${s.id.padEnd(7)} | ${String(s.L).padEnd(4)} | ${String(!!s.hq).padEnd(8)} | ${String(s.meshes).padStart(4)} | ${String(s.materials).padStart(6)} | ${String(s.withMap).padStart(8)} | ${s.visible.padEnd(4)} | ${f(s.hqBox).padEnd(30)} | ${f(s.flatBox)}`)
}
const shots = [['wide', () => window.__gun.wide()], ['group0', () => window.__gun.group(0)], ['group1', () => window.__gun.group(1)], ['group2', () => window.__gun.group(2)],
  ['close_akm', () => window.__gun.close(0)], ['close_awm', () => window.__gun.close(6)], ['close_p92', () => window.__gun.close(11)], ['side_akm', () => window.__gun.side(0)]]
for (const [name, fn] of shots) {
  await page.evaluate(fn)
  await sleep(500)
  const data = await page.evaluate(() => window.__gun.shot())
  writeFileSync(OUT + name + '.jpg', Buffer.from(data.split(',')[1], 'base64'))
}
console.log('кадры:', shots.map(s => s[0]).join(', '))
console.log('ошибки JS:', errors.length, errors.slice(0, 4))
await browser.close()
