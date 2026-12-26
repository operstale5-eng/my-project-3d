// v210_smoke_lite.mjs — лёгкий смоук десктоп-бандла (без скриншотов
// и долгих ожиданий): меню → матчевый canvas → WebGL-контекст →
// HUD-текст → консоль-ошибки. Не грузит полные модели (headless
// SwiftShader+OOM-лимит песочницы — см. ПАСПОРТ), проверяет
// интерфейс и путь загрузки.
import { chromium } from '/home/z/.npm-global/lib/node_modules/playwright/index.mjs'

const URL = 'http://127.0.0.1:3311/'
const errors = []
const pageerrors = []
let req404 = []

const browser = await chromium.launch({
  args: [
    '--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox',
    '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2560',
    '--force-color-profile=srgb', '--disable-lcd-text',
  ],
})
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)) })
page.on('pageerror', e => pageerrors.push(String(e).slice(0, 200)))
page.on('response', r => { if (r.status() >= 400 && r.url().includes('127.0.0.1')) req404.push(r.url().replace('http://127.0.0.1:3311', '') + ' ' + r.status()) })

console.log('[1] открываю', URL)
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
console.log('[2] жду меню...')
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 30000 })
console.log('  МЕНЮ ОК')
const menuTxt = (await page.textContent('body')).slice(0, 200).replace(/\s+/g, ' ')
console.log('  меню-текст:', menuTxt)

console.log('[3] кликаю «НАЧАТЬ МАТЧ»...')
await page.click('text=НАЧАТЬ МАТЧ')
console.log('[4] жду canvas (120с, без visible — рендер медленный в софт-рендере)...')
try {
  await page.waitForSelector('canvas', { timeout: 120000, state: 'attached' })
} catch {
  console.log('  canvas не появился; body:', (await page.textContent('body').catch(() => 'CRASH')).slice(0, 300))
  console.log('--- ошибки:', errors.slice(0, 5), 'pageerror:', pageerrors.slice(0, 5))
  console.log('--- 404 (уникальные):', [...new Set(req404)].slice(0, 20))
  process.exit(2)
}
console.log('  CANVAS ОК')
// даём время на терраин+HUD (не полный пул моделей)
await page.waitForTimeout(20000)
const probe = await page.evaluate(() => {
  const c = document.querySelector('canvas')
  const gl = c && (c.getContext('webgl2') ?? c.getContext('webgl'))
  return {
    canvas: !!c, w: c?.width, h: c?.height,
    webgl: !!gl,
    renderer: gl ? gl.getParameter(gl.RENDERER) : null,
    hud: (document.querySelector('[class*=hud]')?.textContent ?? document.body.textContent).slice(0, 300).replace(/\s+/g, ' '),
    __perf: typeof window.__perf === 'object'
      ? { updateMs: window.__perf.updateMs, renderMs: window.__perf.renderMs, drawCalls: window.__perf.drawCalls, tris: window.__perf.tris }
      : null,
  }
})
console.log('[5] зонд:', JSON.stringify(probe, null, 2).slice(0, 700))

// texture requests sample check (v191 photo textures must be 200)
const tex = await page.evaluate(async () => {
  const r = await fetch('/assets/v191/textures/asphalt_dark_diff.webp')
  return r.status
})
console.log('[6] fetch v191 textуры изнутри страницы:', tex)

console.log('--- ошибки консоли:', errors.length, errors.slice(0, 5))
console.log('--- pageerror:', pageerrors.length, pageerrors.slice(0, 3))
req404 = [...new Set(req404)].slice(0, 10)
console.log('--- 404 (первые 10):', req404)
await browser.close()
const ok = probe.canvas && probe.webgl && probe.hud.length > 50 && pageerrors.length === 0
console.log(ok ? '=== СМОУК OK ===' : '=== СМОУК ПРОБЛЕМЫ ===')
process.exit(ok ? 0 : 2)
