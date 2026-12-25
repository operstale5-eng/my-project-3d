// v254_veh_browser.mjs — headless-прогон страницы разбора колёс.
// Перед запуском: python3 -m http.server 8098 -d public &
// и сборка: node scripts/v254_veh_build.sh
// Итог: /tmp/render/v254_veh.txt (+ stdout).
import fs from 'fs'
const { chromium } = await import('/home/z/my-project/node_modules/playwright/index.mjs')
const browser = await chromium.launch({
  executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader'],
})
const page = await browser.newPage()
page.on('console', m => { if (m.type() === 'error' || /vehicles3d/.test(m.text())) console.log('[page]', m.text().slice(0, 200)) })
page.on('pageerror', e => console.log('[pageerror]', String(e.stack || e).slice(0, 600)))
await page.goto('http://127.0.0.1:8098/_v254_veh_probe.html')
await page.waitForFunction(() => typeof window.__probeOut === 'string', null, { timeout: 240000 })
const text = await page.evaluate(() => window.__probeOut)
await page.waitForFunction(() => window.__sheets === true, null, { timeout: 120000 })
for (const name of ['side', 'iso']) await page.locator('div.sheet.' + name).screenshot({ path: '/tmp/render/v254_veh_' + name + '.png' })
fs.mkdirSync('/tmp/render', { recursive: true })
fs.writeFileSync('/tmp/render/v254_veh.txt', text)
console.log(text)
await browser.close()
