import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
const browser = await chromium.launch({
  headless: true,
  executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=1800'],
})
const page = await browser.newPage({ viewport: { width: 120, height: 80 } })
const errs = []
page.on('console', m => { const t = m.text(); if (/THREE|GLTF|glb|swing|Draco|draco|Ошибка|ошибка|fail/i.test(t)) errs.push(t.slice(0, 200)) })
page.on('pageerror', e => errs.push('[PAGEERROR] ' + String(e).slice(0, 200)))
page.on('requestfailed', r => { if (r.url().includes('model')) errs.push('[REQFAIL] ' + r.url().slice(-60) + ' ' + r.failure()?.errorText) })
await page.goto('http://127.0.0.1:8099/index.html#probe?quality=low&bots=0&mode=winter&lite=7', { waitUntil: 'domcontentloaded', timeout: 90000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 60000 })
await page.evaluate(() => { document.querySelectorAll('button,span,div').forEach(e => { if (e.textContent?.includes('НАЧАТЬ МАТЧ')) (e.closest('button') ?? e).click() }) })
for (let i = 0; i < 60; i++) { await new Promise(r => setTimeout(r, 2000)); await page.evaluate(() => { const g = window.__game; if (g) g.renderOff = true }).catch(() => {}) }
console.log('ОШИБКИ (первые 12):'); errs.slice(0, 12).forEach(e => console.log(' ', e))
console.log('всего:', errs.length)
await browser.close()
