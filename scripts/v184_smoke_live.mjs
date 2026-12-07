// v184_smoke_live.mjs — браузерный смоук ЖИВОГО сайта (прод).
// Меню → «НАЧАТЬ МАТЧ» → 35с загрузки → скриншот; ловим 404/5xx.
import { chromium } from '/home/z/.npm-global/lib/node_modules/playwright/index.mjs'

const URL = 'https://arseny-island-3d-z9ya.zai-ai.site/'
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

console.log('[1] открываю прод', URL)
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 45000 })

console.log('[2] жду меню...')
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 40000 })
console.log('  МЕНЮ ОК (прод)')
await page.screenshot({ path: `${shots}/v184_live_menu.jpg` })

console.log('[3] кликаю «НАЧАТЬ МАТЧ», жду 40с загрузки матча...')
await page.click('text=НАЧАТЬ МАТЧ')
await page.waitForTimeout(40000)

await page.screenshot({ path: `${shots}/v184_live_game.jpg`, timeout: 60000 })
console.log('  скриншот матча на проде снят')

console.log('\n=== ИТОГ (прод) ===')
console.log('404/5xx запросы (без /api/ai):', failed.length)
failed.slice(0, 10).forEach(f => console.log('  FAIL:', f))
console.log('page errors:', pageErrors.length)
pageErrors.slice(0, 6).forEach(e => console.log('  ERR:', e))

await browser.close()
process.exit(failed.length === 0 && pageErrors.length === 0 ? 0 : 2)
