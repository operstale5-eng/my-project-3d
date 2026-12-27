import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
import fs from 'fs'
const b = await chromium.launch({ headless: true, executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--no-sandbox'] })
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } })
const page = await ctx.newPage()
try {
  await page.goto('https://sketchfab.com/login', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('input[name="email"]', { timeout: 45000 })
  await page.click('input[name="email"]')
  await page.type('input[name="email"]', 'stalnoy.revers.bot+11@gmail.com', { delay: 20 })
  await page.click('input[name="password"]')
  await page.type('input[name="password"]', 'Sr-Bot-2026e1f', { delay: 20 })
  const btn = await page.$('form:has(input[name="email"]) button[type=submit]')
  if (btn) await btn.evaluate(h => h.click())
  await page.waitForTimeout(10000)
  const cookies = await ctx.cookies()
  console.log('URL:', page.url())
  console.log('куки:', cookies.map(c => c.name).join(','))
  if (cookies.some(c => c.name === 'sb_sessionid')) {
    console.log('ВОШЛИ')
    await page.goto('https://sketchfab.com/settings/password', { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.waitForTimeout(7000)
    // API-токен: может быть скрыт за кнопкой "Regenerate"? Сначала просто страница
    const html = await page.content()
    // ищем слово API/token рядом с hex
    const hasTok = /api/i.test(html) && /[0-9a-f]{32}/.test(html)
    console.log('на settings есть api+hex:', hasTok)
    await page.screenshot({ path: '/home/z/my-project/download/sf_settings11.jpg', type: 'jpeg', quality: 75 })
    // все hex с контекстом
    const ctxs = [...html.matchAll(/[^>]{0,60}[0-9a-f]{32}[^<]{0,60}/g)].map(m => m[0].slice(0, 130)).slice(0, 5)
    console.log('hex-контексты:', JSON.stringify(ctxs, null, 1))
  }
} catch (e) { console.log('ошибка:', String(e).slice(0, 200)) }
await b.close()
