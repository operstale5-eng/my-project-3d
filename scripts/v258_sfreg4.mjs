import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
import fs from 'fs'
const UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36'
const b = await chromium.launch({ headless: true, executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] })
const ctx = await b.newContext({ userAgent: UA, viewport: { width: 1280, height: 900 } })
const page = await ctx.newPage()
try {
  await page.goto('https://sketchfab.com/signup', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('input[name="email"]', { timeout: 45000 })
  // печать посимвольно (типинг) — живые события
  await page.click('input[name="email"]')
  await page.type('input[name="email"]', 'stalnoy.revers.bot+11@gmail.com', { delay: 25 })
  await page.click('input[name="password"]')
  await page.type('input[name="password"]', 'Sr-Bot-2026e1f', { delay: 25 })
  // чекбоксы ToS
  for (const cb of await page.$$('form:has(input[name="email"]) input[type="checkbox"]')) { try { await cb.check({ timeout: 2000 }) } catch {} }
  await page.waitForTimeout(600)
  // кнопка внутри формы
  const btn = await page.$('form:has(input[name="email"]) button[type=submit]')
  console.log('кнопка есть:', !!btn)
  if (btn) {
    await btn.evaluate(h => h.click())
  } else {
    await page.evaluate(() => { const f = document.querySelector('form:has(input[name="email"])'); if (f) f.requestSubmit() })
  }
  await page.waitForTimeout(12000)
  const cookies = await ctx.cookies()
  console.log('URL:', page.url())
  console.log('куки:', cookies.map(c => c.name).join(','))
  const formErr = await page.evaluate(() => { const e = document.querySelector('[class*=error], [class*=alert], .form-message'); return e ? e.textContent.trim().slice(0, 150) : 'нет ошибок в DOM' })
  console.log('форма:', formErr)
  await page.screenshot({ path: '/home/z/my-project/download/sf_reg11.jpg', type: 'jpeg', quality: 70 })
  // если вошли — settings/password
  if (cookies.some(c => /gravatar|ph_/i.test(c.name))) {
    await page.goto('https://sketchfab.com/settings/password', { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.waitForTimeout(6000)
    const html = await page.content()
    const m = html.match(/[0-9a-f]{32}/)
    if (m) { fs.writeFileSync('/tmp/sf_token', m[0]); console.log('ТОКЕН:', m[0].slice(0, 8)) }
  }
} catch (e) { console.log('ошибка:', String(e).slice(0, 200)) }
await b.close()
