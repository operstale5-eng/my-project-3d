import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
import fs from 'fs'
const UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36'
const b = await chromium.launch({ headless: true, executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] })
const ctx = await b.newContext({ userAgent: UA, viewport: { width: 1280, height: 900 } })
const page = await ctx.newPage()
try {
  await page.goto('https://sketchfab.com/signup', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('input[name="email"]', { timeout: 45000 })
  await page.click('input[name="email"]')
  await page.type('input[name="email"]', 'stalnoy.revers.bot+13@gmail.com', { delay: 25 })
  await page.click('input[name="password"]')
  await page.type('input[name="password"]', 'Sr-Bot-2026h3i', { delay: 25 })
  for (const cb of await page.$$('form:has(input[name="email"]) input[type="checkbox"]')) { try { await cb.check({ timeout: 2000 }) } catch {} }
  await page.waitForTimeout(800)
  // ТОЧНО «Log in with email» — единственная с таким текстом
  await page.evaluate(() => {
    const f = document.querySelector('form:has(input[name="email"])')
    const btn = [...f.querySelectorAll('button')].find(b => /log in with email/i.test(b.textContent || ''))
    if (btn) btn.click()
  })
  await page.waitForTimeout(12000)
  const cookies = await ctx.cookies()
  console.log('URL:', page.url())
  console.log('куки:', cookies.map(c => c.name).join(','))
  await page.screenshot({ path: '/home/z/my-project/download/sf_reg13.jpg', type: 'jpeg', quality: 70 })
  if (cookies.some(c => c.name === 'sb_sessionid')) {
    console.log('ВОШЛИ')
    await page.goto('https://sketchfab.com/settings/password', { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.waitForTimeout(7000)
    // API-токен: на странице есть input/копия токена — найдём элементы со словом token
    const tok = await page.evaluate(() => {
      // ищем элементы с текстом API token и рядом значение
      const els = [...document.querySelectorAll('input, [data-clipboard-text], code, .token]')].map(e => ({ tag: e.tagName, val: (e.value || e.textContent || e.getAttribute('data-clipboard-text') || '').slice(0, 60) }))
      const apiSec = [...document.querySelectorAll('a')].filter(a => /api/i.test(a.href)).map(a => a.href).slice(0, 5)
      return { els: els.slice(0, 8), apiSec }
    })
    console.log(JSON.stringify(tok, null, 1).slice(0, 900))
    await page.screenshot({ path: '/home/z/my-project/download/sf_set13.jpg', type: 'jpeg', quality: 75 })
  }
} catch (e) { console.log('ошибка:', String(e).slice(0, 200)) }
await b.close()
