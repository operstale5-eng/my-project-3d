import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
const b = await chromium.launch({ headless: true, executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--no-sandbox'] })
const page = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage()
const reqs = []
page.on('request', r => { if (r.method() === 'POST') reqs.push(r.method() + ' ' + r.url().slice(0, 90)) })
page.on('response', r => { if (r.request().method() === 'POST') reqs.push('→ ' + r.status() + ' ' + r.url().slice(0, 90)) })
await page.goto('https://sketchfab.com/signup', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForSelector('input[name="email"]', { timeout: 45000 })
await page.fill('input[name="email"]', 'stalnoy.revers.bot+10@gmail.com')
await page.fill('input[name="password"]', 'Sr-Bot-2026xd0')
for (const cb of await page.$$('form:has(input[name="email"]) input[type="checkbox"]')) { try { await cb.check({ timeout: 2000 }) } catch {} }
await page.evaluate(() => { const f = document.querySelector('form:has(input[name="email"])'); if (f) f.requestSubmit() })
await page.waitForTimeout(9000)
console.log('POST-запросы:'); reqs.forEach(r => console.log(' ', r))
console.log('URL:', page.url())
await b.close()
