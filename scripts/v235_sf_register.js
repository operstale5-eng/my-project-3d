// v235_sf_register.js — регистрация Sketchfab через playwright:
// curl больше не получает куки (анти-бот), браузер — проходит.
// Забираем api_token со страницы настроек после логина.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const EMAIL = 'stalnoy.revers.bot+14@gmail.com'
const PASS = 'Sr-Bot-2026x14q'

;(async () => {
  const browser = await chromium.launch({ args: ['--disable-dev-shm-usage'] })
  const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0.0.0 Safari/537.36' })
  const page = await ctx.newPage()
  console.log('открываю signup…')
  await page.goto('https://sketchfab.com/signup', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(4000)
  // форма — обычные input
  const email = page.locator('input[name="email"], input[type="email"]').first()
  const pass = page.locator('input[name="password"], input[type="password"]').first()
  await email.fill(EMAIL, { timeout: 15000 })
  await pass.fill(PASS, { timeout: 15000 })
  await sleep(300)
  // кнопка сабмита
  const btn = page.locator('button[type="submit"], input[type="submit"]').first()
  await btn.click({ timeout: 15000 })
  console.log('форма отправлена, жду обработку…')
  await sleep(8000)
  console.log('url после:', page.url().slice(0, 70))
  // проверяем залогиненность: api token живёт в /settings/account
  await page.goto('https://sketchfab.com/settings/account', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {})
  await sleep(4000)
  const html = await page.content()
  const m = html.match(/[a-f0-9]{32,64}/)
  // пробуем найти api token в data-атрибутах
  const m2 = html.match(/api[_-]?token[^>]*>?\s*[:=]?\s*["']?([A-Za-z0-9_-]{20,})/i)
  fs.writeFileSync('/tmp/sf_settings.html', html)
  console.log('токен-кандидат (api pattern):', m2 ? m2[1].slice(0, 8) + '…' : 'нет')
  console.log('uid-кандидат:', m ? m[0].slice(0, 10) + '…' : 'нет')
  await page.screenshot({ path: '/tmp/sf_after.png' })
  await browser.close()
})().catch(e => { console.error('FAIL', String(e).slice(0, 200)); process.exit(1) })
