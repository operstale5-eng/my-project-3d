// v278_furn_visual.mjs — визуальная проверка мебели: заходим в
// СВОБОДНЫЙ МИР, телепорт в жилой дом ЦЕНТРАЛЬНОГО (0,0), скрин
// интерьера. Компактно: без долгих поллингов, скрин в 2 позициях.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { chromium } from '/home/z/.npm-global/lib/node_modules/playwright/index.mjs'

const ROOT = '/home/z/my-project/desktop-web'
const PORT = 3383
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

const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-sandbox', '--no-sandbox', '--js-flags=--max-old-space-size=3000'] })
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
const logs = []
page.on('console', m => { const t = m.text(); if (/мебель|props\]/.test(t)) logs.push(t.slice(0, 160)) })
page.on('pageerror', e => logs.push('PAGEERROR: ' + String(e?.message ?? e).slice(0, 160)))

console.log('[1] меню → БЫСТРАЯ графика + СВОБОДНЫЙ МИР')
await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'domcontentloaded', timeout: 30000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 30000 })
// низкое качество — меньше геометрии/текстур, спасает от OOM в песочнице
try { await page.click('text=БЫСТРАЯ', { timeout: 4000 }); console.log('  графика: БЫСТРАЯ') } catch { console.log('  кнопки БЫСТРАЯ нет (пропуск)') }
await page.click('text=СВОБОДНЫЙ МИР')

// экран загрузки: ИГРАТЬ СЕЙЧАС или автоготовность
try { await page.click('text=ИГРАТЬ СЕЙЧАС', { timeout: 10000 }); console.log('[2] ИГРАТЬ СЕЙЧАС') } catch { console.log('[2] ждём автоготовность') }

// ждём канвас и лог мебели (до 120 с, поллинг раз в 4 с)
let ready = false, furnSeen = false
for (let i = 0; i < 30; i++) {
  await page.waitForTimeout(4000)
  furnSeen = furnSeen || logs.some(l => l.includes('v278 мебель'))
  try {
    const st = await page.evaluate(() => ({
      hasCanvas: !!document.querySelector('canvas'),
      body: (document.body.innerText || '').slice(0, 200),
    }))
    if (!ready && st.hasCanvas && !/ЗАГРУЗКА|СОВЕТ|подготовка|высадка/i.test(st.body)) { ready = true; console.log(`[3] мир готов (~${(i + 1) * 4}s)`) }
    if (ready && furnSeen) break
  } catch { /* вкладка жива? продолжаем */ }
}
console.log('[4] ready =', ready, '| furniture log =', furnSeen)
for (const l of logs) console.log('  ', l)

// скрины: вид от 1-го лица около центра ЦЕНТРАЛЬНОГО (там жилые дома)
if (ready) {
  try {
    await page.mouse.move(640, 360)
    await page.waitForTimeout(1500)
    await page.screenshot({ path: '/home/z/my-project/download/v278_furn_spawn.png', timeout: 20000 })
    console.log('[5] скрин спавна сохранён')
  } catch (e) { console.log('[5] скрин не удался:', String(e).slice(0, 60)) }
}
await browser.close()
server.close()
process.exit(0)
