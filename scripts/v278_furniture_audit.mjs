// v278_furniture_audit.mjs — аудит авто-рассадки мебели по зданиям:
// сервер на desktop-web (бандл v278) → СВОБОДНЫЙ МИР (без ботов) →
// ждём готовности мира по bodyText (паттерн sky_audit) → собираем
// логи [props] v273/v278 мебель → скрин города с высоты.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { chromium } from '/home/z/.npm-global/lib/node_modules/playwright/index.mjs'

const ROOT = '/home/z/my-project/desktop-web'
const PORT = 3382
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.json': 'application/json', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.txt': 'text/plain', '.ktx2': 'application/octet-stream', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ttf': 'font/ttf' }

const server = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent((req.url ?? '/').split('?')[0]); if (p === '/') p = '/index.html'
    const file = normalize(join(ROOT, p))
    if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return }
    const data = await readFile(file)
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' })
    res.end(data)
  } catch { res.writeHead(404); res.end('nf') }
})
await new Promise(r => server.listen(PORT, '127.0.0.1', r))

const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-sandbox', '--no-sandbox', '--js-flags=--max-old-space-size=2500'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const logs = []
page.on('console', m => {
  const t = m.text()
  if (/мебель|v273|v278|СКЛЕЙКА|коллайдеры|props\]/.test(t)) logs.push(t.slice(0, 250))
})
page.on('pageerror', e => logs.push('PAGEERROR: ' + String(e?.message ?? e).slice(0, 250)))

console.log('[1] открываю')
await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'domcontentloaded', timeout: 30000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 30000 })
console.log('[2] меню ок — СВОБОДНЫЙ МИР')
await page.click('text=СВОБОДНЫЙ МИР')

// паттерн sky_audit: поллинг bodyText до готовности мира
let worldReady = false
for (let i = 0; i < 36; i++) {
  await page.waitForTimeout(5000)
  try {
    const state = await page.evaluate(() => ({
      hasCanvas: !!document.querySelector('canvas'),
      bodyText: (document.body.innerText || '').slice(0, 300).replace(/\n/g, ' | '),
    }))
    if (i % 3 === 0) console.log(`  t=${(i + 1) * 5}s:`, state.bodyText.slice(0, 110))
    if (state.hasCanvas && !/ЗАГРУЗКА|СОВЕТ|высадка|подготовка/i.test(state.bodyText) && i > 3) {
      worldReady = true
      console.log(`  мир готов на ${(i + 1) * 5}s`)
      break
    }
  } catch (e) { console.log('  поллинг упал:', String(e).slice(0, 60)); break }
}
console.log('[3] worldReady =', worldReady)

// ещё 20 с — потоковая догрузка GLB мебели + отложенный furnPut
await page.waitForTimeout(20000)

const furnLog = logs.find(l => l.includes('v278 мебель'))
console.log('[4] ЛОГ МЕБЕЛИ:', furnLog || 'НЕ НАЙДЕН')
console.log('--- все логи (' + logs.length + ') ---')
for (const l of logs) console.log(' ', l)

try {
  await page.screenshot({ path: '/home/z/my-project/download/v278_furn_check.png', timeout: 15000 })
  console.log('[5] скриншот сохранён')
} catch (e) { console.log('[5] скриншот не удался:', String(e).slice(0, 80)) }

await browser.close()
server.close()
process.exit(0)
