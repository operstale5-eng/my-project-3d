// v230_sf_register2.js — регистрация Sketchfab через playwright:
// /signup → форма "OR WITH EMAIL" (email+password) → сабмит →
// settings/password → API-токен → /tmp/sf_token
// WAF-челлендж браузер решает сам (JS), ждём networkidle по факту
import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'

const UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36'
const EMAIL = 'stalnoy.revers.bot+6@gmail.com'
const PASS = 'Sr-Bot-2026x6z'

const b = await chromium.launch({ headless: true, executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] })
const ctx = await b.newContext({ userAgent: UA, viewport: { width: 1280, height: 900 } })
const page = await ctx.newPage()
try {
  await page.goto('https://sketchfab.com/signup', { waitUntil: 'domcontentloaded', timeout: 60000 })
  // дождаться email-поля (WAF-челлендж решается сам)
  await page.waitForSelector('input[name="email"]', { timeout: 45000 })
  console.log('форма видна')
  await page.fill('input[name="email"]', EMAIL)
  await page.fill('input[name="password"]', PASS)
  // чекбоксы ToS — только в форме с email
  for (const cb of await page.$$('form:has(input[name="email"]) input[type="checkbox"]')) {
    try { await cb.check({ timeout: 2000 }) } catch { }
  }
  // сабмит: кнопка ТОЛЬКО внутри формы с email (не соцкнопки)
  const form = await page.$('form:has(input[name="email"])')
  if (form) {
    const fb = await form.$('button[type="submit"]')
    if (fb) { await fb.click() } else { await page.keyboard.press('Enter') }
  }
  await page.waitForTimeout(6000)
  console.log('URL:', page.url())
  const html = await page.content()
  const loggedIn = /settings|log ?out|feed/i.test(html) && !/log in or sign up with/i.test(html.slice(0, 100000))
  console.log('похоже вошли:', loggedIn)
  await page.screenshot({ path: '/home/z/my-project/download/sf_after_signup.jpg', type: 'jpeg', quality: 70 })
  // токен
  await page.goto('https://sketchfab.com/settings/password', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(5000)
  const tokHtml = await page.content()
  await page.screenshot({ path: '/home/z/my-project/download/sf_settings.jpg', type: 'jpeg', quality: 70 })
  // API-токен: обычно <code> или input
  let tok = await page.evaluate(() => {
    const el = document.querySelector('.api-key, .api_token, [class*="api"] input, [class*="api"] code')
    if (el) return el.value || el.textContent
    return null
  })
  if (!tok) {
    const m = tokHtml.match(/([a-f0-9]{40,64}\.[A-Za-z0-9_-]{10,})/)
    if (m) tok = m[1]
  }
  if (tok) {
    const fs = await import('fs')
    fs.writeFileSync('/tmp/sf_token', tok + '\n')
    console.log('SF-ТОКЕН:', tok.slice(0, 14) + '...')
  } else {
    console.log('токен не извлечён — смотри sf_settings.jpg')
  }
} catch (e) {
  console.log('ERR:', String(e).slice(0, 250))
  await page.screenshot({ path: '/home/z/my-project/download/sf_error.jpg', type: 'jpeg', quality: 70 })
}
await b.close()
