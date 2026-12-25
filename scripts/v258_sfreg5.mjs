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
  await page.type('input[name="email"]', 'stalnoy.revers.bot+12@gmail.com', { delay: 25 })
  await page.click('input[name="password"]')
  await page.type('input[name="password"]', 'Sr-Bot-2026f2g', { delay: 25 })
  for (const cb of await page.$$('form:has(input[name="email"]) input[type="checkbox"]')) { try { await cb.check({ timeout: 2000 }) } catch {} }
  await page.waitForTimeout(800)
  // точная кнопка: внутри формы email, submit, и её текст НЕ содержит SSO-брендов
  const info = await page.evaluate(() => {
    const f = document.querySelector('form:has(input[name="email"])')
    if (!f) return null
    const btn = [...f.querySelectorAll('button')].find(b => b.type === 'submit' || /sign up|create|зарегистр/i.test(b.textContent || ''))
    return { text: btn ? (btn.textContent || '').trim() : null, type: btn ? btn.type : null, disabled: btn ? btn.disabled : null }
  })
  console.log('кнопка:', JSON.stringify(info))
  await page.evaluate(() => {
    const f = document.querySelector('form:has(input[name="email"])')
    const btn = [...f.querySelectorAll('button')].find(b => b.type === 'submit' || /sign up|create|зарегистр/i.test(b.textContent || ''))
    if (btn) btn.click()
  })
  await page.waitForTimeout(12000)
  const cookies = await ctx.cookies()
  console.log('URL:', page.url())
  console.log('куки:', cookies.map(c => c.name).join(','))
  const formErr = await page.evaluate(() => { const e = document.querySelector('[class*=error], [class*=message]'); return e ? (e.textContent || '').trim().slice(0, 120) : '' })
  if (formErr) console.log('форма говорит:', formErr)
  await page.screenshot({ path: '/home/z/my-project/download/sf_reg12.jpg', type: 'jpeg', quality: 70 })
  if (cookies.some(c => c.name === 'sb_sessionid')) {
    console.log('ВОШЛИ!')
    await page.goto('https://sketchfab.com/settings/password', { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.waitForTimeout(7000)
    const html = await page.content()
    await page.screenshot({ path: '/home/z/my-project/download/sf_set12.jpg', type: 'jpeg', quality: 75 })
    const ctxs = [...html.matchAll(/[^>]{0,80}[0-9a-f]{32}[^<]{0,80}/g)].map(m => m[0].slice(0, 160)).slice(0, 4)
    console.log('hex:', JSON.stringify(ctxs))
  }
} catch (e) { console.log('ошибка:', String(e).slice(0, 200)) }
await b.close()
