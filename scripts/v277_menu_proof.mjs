// v277_menu_proof.mjs — headless-пруф меню v277:
// 1) сервер на desktop-web (собранный бандл)
// 2) скрин меню: кнопки КООП (P2P) и ОНЛАЙН видны
// 3) клик ОНЛАЙН → панель «ОНЛАЙН · НОВОСТИ И КАРТА»
// 4) клик КООП → панель «КООП · P2P МУЛЬТИПЛЕЕР»
// 5) скрин паузы не нужен (запуск матча долгий) — ползунок проверен в бандле
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { chromium } from '/home/z/.npm-global/lib/node_modules/playwright/index.mjs'

const ROOT = '/home/z/my-project/desktop-web'
const PORT = 3377
const shots = '/home/z/my-project/download'

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.json': 'application/json', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.txt': 'text/plain', '.ktx2': 'application/octet-stream', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ttf': 'font/ttf' }

const server = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent((req.url ?? '/').split('?')[0])
    if (p === '/') p = '/index.html'
    const file = normalize(join(ROOT, p))
    if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return }
    const data = await readFile(file)
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' })
    res.end(data)
  } catch { res.writeHead(404); res.end('nf') }
})
await new Promise(r => server.listen(PORT, '127.0.0.1', r))
const URL = `http://127.0.0.1:${PORT}/`

const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-sandbox', '--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
const errors = []
page.on('pageerror', e => errors.push('PAGEERROR: ' + String(e?.message ?? e).slice(0, 150)))

console.log('[1] открываю', URL)
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 30000 })

console.log('[2] жду меню и кнопки КООП/ОНЛАЙН...')
let ok = true
try {
  await page.waitForSelector('text=КООП (P2P)', { timeout: 30000 })
  console.log('  КНОПКА КООП (P2P): НАЙДЕНА')
} catch {
  console.log('  КНОПКА КООП (P2P): НЕ НАЙДЕНА'); ok = false
}
try {
  await page.waitForSelector('text=ОНЛАЙН', { timeout: 5000 })
  console.log('  КНОПКА ОНЛАЙН: НАЙДЕНА')
} catch {
  console.log('  КНОПКА ОНЛАЙН: НЕ НАЙДЕНА'); ok = false
}
// версия в шапке
const header = await page.textContent('header').catch(() => '')
console.log('  шапка:', (header ?? '').replace(/\s+/g, ' ').trim().slice(0, 90))
await page.screenshot({ path: `${shots}/v277_меню_кнопки.jpg` })

console.log('[3] клик ОНЛАЙН → панель новостей')
// кнопки в низу левой колонки — скроллим меню и жмём force
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
await page.locator('button', { hasText: 'ОНЛАЙН' }).first().click({ force: true, timeout: 8000 }).catch(async e => {
  // запасной путь: JS-клик напрямую
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find(b => b.textContent.includes('ОНЛАЙН'))
    btn?.click()
  })
})
try {
  await page.waitForSelector('text=ОНЛАЙН · НОВОСТИ И КАРТА', { timeout: 8000 })
  console.log('  ПАНЕЛЬ ОНЛАЙН: ОТКРЫЛАСЬ')
  const body = await page.textContent('body')
  console.log('  фолбэк-текст виден:', body.includes('Нет связи') ? 'да (офлайн, ожидаемо)' : 'нет (получены данные)')
} catch {
  console.log('  ПАНЕЛЬ ОНЛАЙН: НЕ ОТКРЫЛАСЬ'); ok = false
}
await page.screenshot({ path: `${shots}/v277_вкладка_онлайн.jpg` })

console.log('[4] назад → клик КООП → панель лобби')
try {
  await page.locator('button', { hasText: 'назад' }).first().click({ force: true, timeout: 5000 })
  // КООП-кнопка в самом низу колонки — надёжнее JS-клик по тексту
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find(b => b.textContent.includes('КООП (P2P)'))
    btn?.click()
  })
  await page.waitForSelector('text=КООП · P2P МУЛЬТИПЛЕЕР', { timeout: 8000 })
  console.log('  ПАНЕЛЬ КООП: ОТКРЫЛАСЬ')
} catch {
  console.log('  ПАНЕЛЬ КООП: НЕ ОТКРЫЛАСЬ'); ok = false
}
await page.screenshot({ path: `${shots}/v277_вкладка_кооп.jpg` })

console.log('[5] экран загрузки: клик «НАЧАТЬ МАТЧ»')
try {
  const back = page.locator('button', { hasText: 'НАЗАД' }).first()
  if (await back.count()) await back.click({ force: true, timeout: 3000 })
  await page.locator('button', { hasText: 'НАЧАТЬ МАТЧ' }).first().click({ force: true, timeout: 5000 })
  await page.waitForSelector('text=ИГРАТЬ СЕЙЧАС', { timeout: 8000 })
  console.log('  ЭКРАН ЗАГРУЗКИ: ПОЯВИЛСЯ (кнопка «ИГРАТЬ СЕЙЧАС» найдена)')
  const body = await page.textContent('body')
  console.log('  советы на экране:', body.includes('СОВЕТ') ? 'да' : 'нет')
  await page.screenshot({ path: `${shots}/v277_экран_загрузки.jpg` })
} catch {
  console.log('  ЭКРАН ЗАГРУЗКИ: НЕ ПОЯВИЛСЯ'); ok = false
}

console.log('pageerrors:', errors.length ? errors.slice(0, 5) : 'нет')
console.log(ok ? 'SMOKE-OK' : 'SMOKE-FAIL')
await browser.close()
server.close()
process.exit(ok ? 0 : 1)
