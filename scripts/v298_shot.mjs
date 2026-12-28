// v298_shot.mjs — живой скриншот сцены (base fence / quarry / village)
// Запуск: node scripts/v298_shot.mjs <tag> <px> <py> <pz> <tx> <ty> <tz> [quality]
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { chromium } from '/home/z/.npm-global/lib/node_modules/playwright/index.mjs'

const ROOT = '/home/z/my-project/desktop-web'
const [tag = 'shot', px = '0', py = '20', pz = '0', tx = '0', ty = '10', tz = '0', quality = 'high'] = process.argv.slice(2)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm', '.fbx': 'application/octet-stream', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.ttf': 'font/ttf', '.woff2': 'font/woff2' }
const server = createServer(async (req, res) => {
  try {
    const u = decodeURIComponent(req.url.split('?')[0])
    const p = normalize(join(ROOT, u === '/' ? '/index.html' : u))
    if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end() }
    const data = await readFile(p)
    res.writeHead(200, { 'Content-Type': TYPES[extname(p)] || 'application/octet-stream' })
    res.end(data)
  } catch { res.writeHead(404); res.end() }
})
await new Promise(r => server.listen(3397, '127.0.0.1', r))
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=2600'] })
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
const logs = []
page.on('console', m => logs.push(m.text()))
page.on('pageerror', e => logs.push('[err] ' + e.message))
console.log('goto...')
await page.goto(`http://127.0.0.1:3397/index.html#probe?quality=${quality}&bots=0&mode=free`, { waitUntil: 'domcontentloaded', timeout: 120000 })
console.log('loaded')
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 90000 })
console.log('menu ok')
await page.evaluate(() => { document.querySelectorAll('button,span,div').forEach(e => { if (e.textContent?.includes('НАЧАТЬ МАТЧ')) (e.closest('button') ?? e).click() }) })
let ready = false
for (let i = 0; i < 90 && !ready; i++) { await new Promise(r => setTimeout(r, 2000)); ready = await page.evaluate(() => !!(window.__game && window.__game.player && window.__game.phase === 'playing')).catch(() => false) }
console.log('playing:', ready)
await new Promise(r => setTimeout(r, 8000))
await page.evaluate(([px, py, pz, tx, ty, tz]) => {
  const g = window.__game
  g.camera.position.set(+px, +py, +pz)
  g.camera.lookAt(+tx, +ty, +tz)
  for (let i = 0; i < 3; i++) g.update(0.016)
  g.renderer.render(g.scene, g.camera)
  window.__shot = g.renderer.domElement.toDataURL('image/png')
}, [px, py, pz, tx, ty, tz])
console.log('render done')
const d = await page.evaluate(() => window.__shot || '')
if (!d) { console.log('no shot'); } else {
  const { writeFileSync } = await import('node:fs')
  writeFileSync(`/home/z/my-project/scripts/_v298_${tag}.png`, Buffer.from(d.split(',')[1], 'base64'))
  console.log('saved', tag)
}
console.log('ЛОГИ:', logs.filter(l => /егоз|v263|v294|v296|v297|v298|ошибк|Error/i.test(l)).slice(-10).join(' | '))
await browser.close(); server.close()
