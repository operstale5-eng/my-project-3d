import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
import fs from 'fs'
const UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36'
const b = await chromium.launch({ headless: true, executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--no-sandbox'] })
const ctx = await b.newContext({ userAgent: UA, viewport: { width: 1280, height: 900 } })
const page = await ctx.newPage()
try {
  await page.goto('https://sketchfab.com/login', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('input[name="email"]', { timeout: 45000 })
  // раскрыть email-форму (кнопка ВНЕ формы в этот раз)
  try { await page.click('button:has-text("Log in with email")', { timeout: 4000 }) } catch { console.log('раскрытия не надо') }
  await page.waitForTimeout(1500)
  await page.fill('input[name="email"]', 'stalnoy.revers.bot+8@gmail.com')
  await page.fill('input[name="password"]', 'Sr-Bot-2026x8b')
  // кнопка может быть disable пока пусто; теперь она есть?
  const has = await page.$('form button[type=submit]')
  console.log('submit в форме:', !!has)
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 20000 }).catch(() => console.log('навигации нет')),
    page.evaluate(() => { const f = document.querySelector('form:has(input[name="email"])'); const btn = f && f.querySelector('button[type=submit]'); if (btn) btn.click(); else if (f) f.requestSubmit() }),
  ])
  await page.waitForTimeout(6000)
  console.log('URL:', page.url())
  await page.screenshot({ path: '/home/z/my-project/download/sf_login5.jpg', type: 'jpeg', quality: 70 })
  const cookies = await ctx.cookies()
  console.log('куки:', cookies.map(c => c.name).join(','))
} catch (e) { console.log('ошибка:', String(e).slice(0, 200)) }
await b.close()
