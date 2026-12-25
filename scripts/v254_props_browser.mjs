// v254_props_browser.mjs — headless-прогон страницы разбора пропов.
// Перед запуском: python3 -m http.server 8098 -d public &
// Сборка + прогон: bash scripts/v254_props_build.sh
import fs from 'fs'
const { chromium } = await import('/home/z/my-project/node_modules/playwright/index.mjs')
const browser = await chromium.launch({
  executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader'],
})
const page = await browser.newPage()
page.on('pageerror', e => console.log('[pageerror]', String(e.stack || e).slice(0, 600)))
await page.goto('http://127.0.0.1:8098/_v254_props_probe.html')
await page.waitForFunction(() => typeof window.__probeOut === 'string', null, { timeout: 300000 })
const text = await page.evaluate(() => window.__probeOut)
fs.mkdirSync('/tmp/render', { recursive: true })
fs.writeFileSync('/tmp/render/v254_props.txt', text)
console.log(text)
await browser.close()
