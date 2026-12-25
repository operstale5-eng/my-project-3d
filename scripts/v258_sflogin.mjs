import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
import fs from 'fs'
const UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36'
const b = await chromium.launch({ headless: true, executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--no-sandbox'] })
const ctx = await b.newContext({ userAgent: UA, viewport: { width: 1280, height: 900 } })
const page = await ctx.newPage()
try {
  await page.goto('https://sketchfab.com/login', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('input[name="email"]', { timeout: 45000 })
  await page.fill('input[name="email"]', 'stalnoy.revers.bot+8@gmail.com')
  await page.fill('input[name="password"]', 'Sr-Bot-2026x8b')
  await page.evaluate(() => { const f = document.querySelector('form:has(input[name="email"])'); if (f) f.requestSubmit() })
  await page.waitForTimeout(8000)
  console.log('URL:', page.url())
  // API-токен: страница настроек
  await page.goto('https://sketchfab.com/settings/password', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(6000)
  await page.screenshot({ path: '/home/z/my-project/download/sf_pass.jpg', type: 'jpeg', quality: 70 })
  const html = await page.content()
  // API-токен на странице: строка из 32 hex рядом со словом token
  const m = html.match(/([0-9a-f]{32})/)
  // поищем все hex-32
  const all = html.match(/[0-9a-f]{32}/g) || []
  console.log('hex32 на странице:', all.length, all.slice(0, 3))
  if (m) { fs.writeFileSync('/tmp/sf_token2', m[0]); console.log('сохранён') }
} catch (e) { console.log('ошибка:', String(e).slice(0, 150)) }
await b.close()
