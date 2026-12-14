// v235_sf_register4.js — финальная попытка регистрации: чистый email,
// перехват POST /signup (form method=post без action), снимаем ответ.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const N = process.argv[2] || '21'
const EMAIL = `stalnoy.revers.bot.${N}@gmail.com`
const PASS = `Sr-Bot-2026x${N}q`

;(async () => {
  const browser = await chromium.launch({ args: ['--disable-dev-shm-usage'] })
  const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0.0.0 Safari/537.36' })
  const page = await ctx.newPage()
  let postData = '', postUrl = '', respStatus = 0, respBody = ''
  page.on('request', r => {
    if (r.method() === 'POST' && /signup|login|accounts/.test(r.url())) {
      postData = (r.postData() || '').slice(0, 200); postUrl = r.url()
    }
  })
  page.on('response', async r => {
    if (r.url() === postUrl && postUrl) {
      respStatus = r.status()
      try { respBody = (await r.text()).slice(0, 300) } catch {}
    }
  })
  await page.goto('https://sketchfab.com/signup', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(4000)
  const email = page.locator('input[name="email"]').first()
  const pass = page.locator('input[name="password"]').first()
  await email.fill(EMAIL)
  await sleep(200)
  await pass.fill(PASS)
  await sleep(400)
  // кнопка submit внутри формы email
  const btn = page.locator('form[method="post"] button[data-selenium="submit-button"], form[method="post"] button[type="submit"]').first()
  await btn.click({ timeout: 8000 })
  console.log('email:', EMAIL, '| кнопка нажата')
  await sleep(10000)
  console.log('POST:', postUrl.slice(0, 70), '| статус:', respStatus)
  console.log('post-data:', postData.replace(/password=[^&]*/, 'password=***').slice(0, 120))
  console.log('ответ:', respBody.slice(0, 150))
  console.log('url:', page.url().slice(0, 80))
  await page.screenshot({ path: '/tmp/sf_after4.png' })
  const html = await page.content()
  fs.writeFileSync('/tmp/sf_page4.html', html)
  const msg = html.match(/form-global-error[^>]*>.*?<span class="message">([^<]*)/s)
  console.log('ошибка формы:', msg ? msg[1] : 'нет')
  const ok = html.match(/(check your email|verify|confirmation|welcome)[^<]{0,60}/i)
  console.log('успех-признак:', ok ? ok[0].slice(0, 70) : 'нет')
  await browser.close()
})().catch(e => { console.error('FAIL', String(e).slice(0, 200)); process.exit(1) })
