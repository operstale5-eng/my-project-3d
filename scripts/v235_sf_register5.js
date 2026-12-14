// v235_sf_register5.js — точный клик: кнопка «Sign up» внутри
// MUI-формы (не соц-кнопка Epic). Ищем по тексту внутри form[method=post]
// с полями email/password. После сабмита ловим редирект/ошибку.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const N = process.argv[2] || '31'
const EMAIL = `stalnoy.revers.bot.${N}@gmail.com`
const PASS = `Sr-Bot-2026x${N}q`

;(async () => {
  const browser = await chromium.launch({ args: ['--disable-dev-shm-usage'] })
  const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0.0.0 Safari/537.36' })
  const page = await ctx.newPage()
  let postUrl = '', respStatus = 0
  page.on('request', r => { if (r.method() === 'POST' && !/social/.test(r.url())) { postUrl = r.url(); } })
  page.on('response', r => { if (r.url() === postUrl && postUrl) respStatus = r.status() })
  await page.goto('https://sketchfab.com/signup', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(4000)
  await page.locator('input[name="email"]').first().fill(EMAIL)
  await sleep(200)
  await page.locator('input[name="password"]').first().fill(PASS)
  await sleep(400)
  // ВСЕ кнопки с текстом Sign up / Create — кликнуть ту, что НЕ в соц-форме
  const btns = page.locator('button:has-text("Sign up"), button:has-text("Create account"), button:has-text("Join")')
  const cnt = await btns.count()
  console.log('кнопок-кандидатов:', cnt)
  for (let i = 0; i < cnt; i++) {
    const b = btns.nth(i)
    const inSocial = await b.evaluate(el => !!el.closest('form[action*="/social/"]'))
    const txt = (await b.innerText().catch(() => '')).trim()
    console.log(`  кнопка ${i}: "${txt}" соц=${inSocial}`)
    if (!inSocial && txt) { await b.click(); console.log('кликнул', i); break }
  }
  await sleep(10000)
  console.log('POST:', postUrl.slice(0, 70), '| статус:', respStatus)
  console.log('url:', page.url().slice(0, 80))
  await page.screenshot({ path: `/tmp/sf_after5_${N}.png` })
  const html = await page.content()
  fs.writeFileSync(`/tmp/sf_page5_${N}.html`, html)
  const msg = html.match(/form-global-error[^>]*>\s*<i[^>]*><\/i>\s*<span class="message">([^<]*)/)
  const msg2 = html.match(/"message">([^<]{5,80})</)
  console.log('ошибка:', (msg || msg2) ? ((msg || msg2)[1]) : 'нет')
  const ok = html.match(/(check your email|verify|Confirmation|Welcome|onboarding)[^<]{0,50}/i)
  console.log('успех:', ok ? ok[0].slice(0, 60) : 'нет')
  await browser.close()
})().catch(e => { console.error('FAIL', String(e).slice(0, 200)); process.exit(1) })
