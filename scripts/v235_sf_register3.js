// v235_sf_register3.js — регистрация через их JS-эндпоинт.
// На /signup поле одно-step: email+password → POST /api/v3/auth/signup
// (эндпоинт из js-authenticate бандла). Если 404 — пробуем варианты.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const EMAIL = 'stalnoy.revers.bot+17@gmail.com'
const PASS = 'Sr-Bot-2026x17q'

;(async () => {
  const browser = await chromium.launch({ args: ['--disable-dev-shm-usage'] })
  const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0.0.0 Safari/537.36' })
  const page = await ctx.newPage()
  // ловим XHR signup/login
  const calls = []
  page.on('request', r => { if (/signup|register|auth/.test(r.url()) && r.method() === 'POST') calls.push(r.url() + ' ' + r.postData()?.slice(0, 80)) })
  page.on('response', async r => { if (/signup|register/.test(r.url())) console.log('RESP', r.status(), r.url().slice(0, 70)) })
  await page.goto('https://sketchfab.com/signup', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(4000)
  // перехватываем сетевые вызовы: заполняем и жмём НАСТОЯЩУЮ кнопку Sign up
  const email = page.locator('input[name="email"], input[type="email"]').first()
  const pass = page.locator('input[name="password"], input[type="password"]').first()
  await email.fill(EMAIL).catch(() => {})
  await pass.fill(PASS).catch(() => {})
  await sleep(300)
  // ищем кнопку с текстом Sign up / Create account / Join
  const candidates = ['button:has-text("Sign up")', 'button:has-text("Create")', 'button:has-text("Join")', 'a:has-text("Sign up")']
  let clicked = false
  for (const sel of candidates) {
    const el = page.locator(sel).first()
    if (await el.count() > 0) { await el.click({ timeout: 5000 }).catch(e => {}); console.log('кликнул:', sel); clicked = true; break }
  }
  if (!clicked) { await pass.press('Enter'); console.log('Enter') }
  await sleep(9000)
  console.log('url:', page.url().slice(0, 80))
  console.log('POST-вызовы:', JSON.stringify(calls, null, 1).slice(0, 500))
  await page.screenshot({ path: '/tmp/sf_after3.png' })
  const html = await page.content()
  fs.writeFileSync('/tmp/sf_page3.html', html)
  const err = html.match(/(incorrect|already|exists|captcha|verify|confirm|check your email)[^<]{0,50}/i)
  console.log('признак:', err ? err[0] : 'нет')
  await browser.close()
})().catch(e => { console.error('FAIL', String(e).slice(0, 200)); process.exit(1) })
