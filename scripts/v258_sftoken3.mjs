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
  // СНАЧАЛА: может есть кнопка "Log in with email" — раскрывает форму
  const pre = await page.$$eval('button', els => els.map(e => (e.textContent || '').trim()).filter(t => /log in with email/i.test(t)))
  console.log('кнопки:', JSON.stringify(pre))
  if (pre.length) { try { await page.click('text=Log in with email', { timeout: 3000 }) } catch {} await page.waitForTimeout(2000) }
  await page.fill('input[name="email"]', 'stalnoy.revers.bot+8@gmail.com')
  await page.fill('input[name="password"]', 'Sr-Bot-2026x8b')
  await page.evaluate(() => { const f = document.querySelector('form:has(input[name="email"])'); if (f) f.requestSubmit() })
  await page.waitForTimeout(10000)
  console.log('URL после логина:', page.url())
  // вытащить api-токен из JS-стора
  const tok = await page.evaluate(() => {
    const out = {}
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); const v = localStorage.getItem(k); if (v && v.length < 400) out['ls:' + k] = v.slice(0, 200) }
    for (let i = 0; i < sessionStorage.length; i++) { const k = sessionStorage.key(i); const v = sessionStorage.getItem(k); if (v && v.length < 400) out['ss:' + k] = v.slice(0, 200) }
    return out
  })
  console.log('стор:', JSON.stringify(tok, null, 1).slice(0, 1500))
  // cookies
  const cookies = await ctx.cookies()
  console.log('куки:', cookies.map(c => c.name).join(','))
  await page.screenshot({ path: '/home/z/my-project/download/sf_login3.jpg', type: 'jpeg', quality: 70 })
} catch (e) { console.log('ошибка:', String(e).slice(0, 150)) }
await b.close()
