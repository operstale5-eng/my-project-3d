// v184_smoke2.mjs — облегчённая финальная проверка бандла.
// Без evaluate на загруженной странице (главный поток занят
// swiftshader-рендером): только сетевые 404 + скриншот матча.
import { chromium } from '/home/z/.npm-global/lib/node_modules/playwright/index.mjs'

const URL = 'http://127.0.0.1:3311/'
const shots = '/home/z/my-project/download'

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-sandbox', '--no-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })

const failed = []
const pageErrors = []
page.on('pageerror', e => pageErrors.push(String(e?.message ?? e).slice(0, 150)))
page.on('response', r => {
  if (r.status() >= 400 && !r.url().includes('/api/ai')) failed.push(`${r.status()} ${r.url().replace(URL, '')}`)
})

console.log('[1] открываю', URL)
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 30000 })

console.log('[2] жду меню...')
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 25000 })
console.log('  МЕНЮ ОК')
await page.screenshot({ path: `${shots}/v184_menu.jpg` })

console.log('[3] кликаю «НАЧАТЬ МАТЧ», жду 35с загрузки матча...')
await page.click('text=НАЧАТЬ МАТЧ')
await page.waitForTimeout(35000)

// скриншот без evaluate — CDP-скриншот работает даже при занятом рендере
await page.screenshot({ path: `${shots}/v184_game.jpg`, timeout: 60000 })
console.log('  скриншот матча снят')

console.log('\n=== ИТОГ ===')
console.log('404/5xx запросы (без /api/ai):', failed.length)
failed.slice(0, 10).forEach(f => console.log('  FAIL:', f))
console.log('page errors:', pageErrors.length)
pageErrors.slice(0, 6).forEach(e => console.log('  ERR:', e))

await browser.close()
process.exit(failed.length === 0 && pageErrors.length === 0 ? 0 : 2)
