// v254_view_browser.mjs — headless-отрисовка пропа: 4 вида в один
// монтаж /tmp/render/view_<key>.jpg (2×2, 960×720).
import fs from 'fs'
const key = process.argv[2] || 'prop'
const { chromium } = await import('/home/z/my-project/node_modules/playwright/index.mjs')
const browser = await chromium.launch({
  executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader'],
})
const page = await browser.newPage()
page.on('pageerror', e => console.log('[pageerror]', String(e.stack || e).slice(0, 600)))
await page.goto('http://127.0.0.1:8098/_v254_view_probe.html')
await page.waitForFunction(() => typeof window.__probeOut === 'string', null, { timeout: 300000 })
console.log(await page.evaluate(() => window.__probeOut))
const shots = await page.evaluate(() => window.__shots || {})
fs.mkdirSync('/tmp/render', { recursive: true })
let i = 0
for (const [name, data] of Object.entries(shots)) {
  fs.writeFileSync(`/tmp/render/view_${key}_${i}_${name}.png`, Buffer.from(data.split(',')[1], 'base64'))
  i++
}
await browser.close()
