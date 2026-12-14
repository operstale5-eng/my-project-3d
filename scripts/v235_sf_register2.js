// v235_sf_register2.js — регистрация Sketchfab v2: целевой submit
// ЛОГИН-формы (не соц-кнопка). Sketchfab слился с Epic — обычный
// email-signup может требовать подтверждение почты; тогда берём
// токен через страницу /settings/account уже залогиненного.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const EMAIL = 'stalnoy.revers.bot+15@gmail.com'
const PASS = 'Sr-Bot-2026x15q'

;(async () => {
  const browser = await chromium.launch({ args: ['--disable-dev-shm-usage'] })
  const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0.0.0 Safari/537.36' })
  const page = await ctx.newPage()
  await page.goto('https://sketchfab.com/signup', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(4000)
  console.log('url:', page.url().slice(0, 60))
  // заполняем поля (могут быть в iframe или прямо в DOM)
  const email = page.locator('input[name="email"], input[type="email"]').first()
  const pass = page.locator('input[name="password"], input[type="password"]').first()
  await email.fill(EMAIL, { timeout: 15000 }).catch(e => console.log('email fill:', String(e).slice(0, 60)))
  await pass.fill(PASS, { timeout: 15000 }).catch(e => console.log('pass fill:', String(e).slice(0, 60)))
  await sleep(400)
  // ищем кнопку внутри той же формы, что и поле email
  const form = email.locator('xpath=ancestor::form[1]')
  const submit = form.locator('button[type="submit"], button:not([type])').last()
  try {
    await submit.click({ timeout: 8000 })
    console.log('submit по форме найден и нажат')
  } catch {
    // запасной: Enter в поле пароля
    await pass.press('Enter')
    console.log('Enter в пароле')
  }
  await sleep(8000)
  console.log('url после:', page.url().slice(0, 80))
  await page.screenshot({ path: '/tmp/sf_after2.png' })
  const html = await page.content()
  fs.writeFileSync('/tmp/sf_page2.html', html)
  // ищем признак ошибки/успеха
  const err = html.match(/(already|exists|invalid|captcha|verify your email|confirmation)[^<]{0,60}/i)
  console.log('признак:', err ? err[0].slice(0, 70) : 'не найден')
  await browser.close()
})().catch(e => { console.error('FAIL', String(e).slice(0, 200)); process.exit(1) })
