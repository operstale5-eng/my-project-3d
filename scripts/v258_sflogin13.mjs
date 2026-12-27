import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
import fs from 'fs'
const b = await chromium.launch({ headless: true, executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--no-sandbox'] })
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } })
const page = await ctx.newPage()
try {
  await page.goto('https://sketchfab.com/login', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('input[name="email"]', { timeout: 45000 })
  await page.click('input[name="email"]')
  await page.type('input[name="email"]', 'stalnoy.revers.bot+13@gmail.com', { delay: 20 })
  await page.click('input[name="password"]')
  await page.type('input[name="password"]', 'Sr-Bot-2026h3i', { delay: 20 })
  await page.waitForTimeout(500)
  await page.evaluate(() => {
    const f = document.querySelector('form:has(input[name="email"])')
    const btn = [...f.querySelectorAll('button')].find(b => /log in with email/i.test(b.textContent || ''))
    if (btn) btn.click()
  })
  await page.waitForTimeout(10000)
  const cookies = await ctx.cookies()
  console.log('URL:', page.url())
  console.log('куки:', cookies.map(c => c.name).join(','))
  if (cookies.some(c => c.name === 'sb_sessionid')) {
    console.log('ВОШЛИ!')
    // API-токен через /settings/password → там «API token» c data-clipboard
    await page.goto('https://sketchfab.com/settings/password', { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.waitForTimeout(7000)
    const html = await page.content()
    // токен: слово token рядом, hex32 НЕ в пути шрифта
    const m = [...html.matchAll(/[0-9a-f]{32}/g)].map(x => x[0]).filter(h => !/fonts|OpenSans/.test(h))
    console.log('кандидаты:', JSON.stringify([...new Set(m)].slice(0, 5)))
    await page.screenshot({ path: '/home/z/my-project/download/sf_set13b.jpg', type: 'jpeg', quality: 75 })
    const dc = await page.evaluate(() => [...document.querySelectorAll('[data-clipboard-text]')].map(e => e.getAttribute('data-clipboard-text').slice(0, 40)))
    console.log('clipboard:', JSON.stringify(dc))
  }
} catch (e) { console.log('ошибка:', String(e).slice(0, 200)) }
await b.close()
