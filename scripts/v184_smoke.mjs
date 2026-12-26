// v184_smoke.mjs — headless-проверка десктоп-бандла игры.
// 1. Загружает http://127.0.0.1:3311 (desktop-web)
// 2. Ждёт меню (текст «СТАЛЬНОЙ РЕВЕРС» или кнопку «В БОЙ»)
// 3. Кликает «В БОЙ», ждёт canvas + WebGL-контекст
// 4. Ловит console.error / pageerror
// 5. Снимок скриншота в download/v184_*.jpg
import { chromium } from '/home/z/.npm-global/lib/node_modules/playwright/index.mjs'

const URL = 'http://127.0.0.1:3311/'
const shots = '/home/z/my-project/download'

const browser = await chromium.launch({
  headless: true,
  args: [
    '--use-gl=swiftshader', '--enable-unsafe-swiftshader',
    '--disable-gpu-sandbox', '--no-sandbox',
  ],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })

const errors = []
const failed = []
page.on('console', m => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 200))
})
page.on('pageerror', e => errors.push('PAGEERROR: ' + String(e?.message ?? e).slice(0, 200)))
page.on('requestfailed', r => {
  // /api/ai — ожидаемо падает (нет сервера в десктопе) — пропускаем
  if (!r.url().includes('/api/ai')) failed.push(r.url().replace(URL, '') + ' — ' + (r.failure()?.errorText ?? ''))
})
page.on('response', r => {
  if (r.status() >= 400 && !r.url().includes('/api/ai')) failed.push(`${r.status()} ${r.url().replace(URL, '')}`)
})

console.log('[1] открываю', URL)
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 30000 })

// ждём меню (GameShell рисует MainMenu сразу)
console.log('[2] жду меню...')
const menuSel = 'text=НАЧАТЬ МАТЧ'
try {
  await page.waitForSelector(menuSel, { timeout: 25000 })
  console.log('  МЕНЮ ОК: кнопка «НАЧАТЬ МАТЧ» найдена')
} catch {
  const body = await page.textContent('body').catch(() => '')
  console.log('  МЕНЮ НЕ НАЙДЕНО. body:', (body ?? '').slice(0, 300))
  await page.screenshot({ path: `${shots}/v184_menu_fail.jpg` })
  await browser.close()
  process.exit(1)
}
await page.screenshot({ path: `${shots}/v184_menu.jpg` })

// кликаем НАЧАТЬ МАТЧ → грузится матч (модели, терраин)
console.log('[3] кликаю «НАЧАТЬ МАТЧ»...')
await page.click(menuSel)
try {
  await page.waitForSelector('canvas', { timeout: 30000 })
  console.log('  CANVAS ОК')
} catch {
  console.log('  CANVAS НЕ НАЙДЕН')
}
// даём 25 с на загрузку моделей и старт рендера
console.log('[4] жду рендер 25с (модели+терраин)...')
await page.waitForTimeout(25000)

const gl = await page.evaluate(() => {
  const c = document.querySelector('canvas')
  if (!c) return { canvas: false }
  const gl = c.getContext('webgl2') ?? c.getContext('webgl')
  return {
    canvas: true,
    w: c.width, h: c.height,
    webgl: !!gl,
    renderer: gl ? gl.getParameter(gl.RENDERER) : null,
  }
})
console.log('  canvas:', JSON.stringify(gl))

const hud = await page.evaluate(() => document.body.innerText.slice(0, 400))
console.log('  HUD-текст:', hud.replace(/\n/g, ' | ').slice(0, 250))

await page.screenshot({ path: `${shots}/v184_game.jpg` })

console.log('\n=== ИТОГ ===')
console.log('console errors:', errors.length)
errors.slice(0, 10).forEach(e => console.log('  ERR:', e))
console.log('failed requests (без /api/ai):', failed.length)
failed.slice(0, 10).forEach(f => console.log('  FAIL:', f))

await browser.close()
process.exit(errors.length === 0 && failed.length === 0 && gl.canvas ? 0 : 2)
