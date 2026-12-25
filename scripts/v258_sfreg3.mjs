import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
import fs from 'fs'
const UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36'
const EMAIL = 'stalnoy.revers.bot+9@gmail.com'
const PASS = 'Sr-Bot-2026x9c'
const b = await chromium.launch({ headless: true, executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] })
const ctx = await b.newContext({ userAgent: UA, viewport: { width: 1280, height: 900 } })
const page = await ctx.newPage()
try {
  await page.goto('https://sketchfab.com/signup', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('input[name="email"]', { timeout: 45000 })
  console.log('форма видна')
  // кнопка "Sign up with email" может быть ПЕРЕД формой — жмём её если есть
  const preBtns = await page.$$eval('button, a', els => els.map(e => (e.textContent || '').trim()).filter(t => /email/i.test(t) && t.length < 40))
  console.log('кнопки с email:', JSON.stringify(preBtns))
  if (preBtns.length) {
    for (const t of preBtns) {
      try { await page.click(`text=${t}`, { timeout: 3000 }); break } catch {}
    }
    await page.waitForTimeout(2500)
  }
  await page.fill('input[name="email"]', EMAIL)
  await page.fill('input[name="password"]', PASS)
  // чекбоксы
  for (const cb of await page.$$('form:has(input[name="email"]) input[type="checkbox"]')) {
    try { await cb.check({ timeout: 2000 }) } catch {}
  }
  // сабмит: form.requestSubmit() — честный submit формы, не клик по чужой кнопке
  await page.evaluate(() => {
    const form = document.querySelector('form:has(input[name="email"])')
    if (form) form.requestSubmit()
  })
  await page.waitForTimeout(12000)
  console.log('URL:', page.url())
  const html = await page.content()
  const cookies = await ctx.cookies()
  const loggedIn = cookies.some(c => /gravatar|ph_|account/i.test(c.name))
  console.log('похоже вошли:', loggedIn, 'куки:', cookies.map(c => c.name).join(','))
  const formErr = await page.evaluate(() => { const e = document.querySelector('.error, .alert, [class*=error]'); return e ? e.textContent.trim().slice(0, 120) : '' })
  if (formErr) console.log('ошибка формы:', formErr)
  await page.screenshot({ path: '/home/z/my-project/download/sf_after_signup2.jpg', type: 'jpeg', quality: 70 })
  // токен
  await page.goto('https://sketchfab.com/settings/password', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(5000)
  const tokHtml = await page.content()
  const m = tokHtml.match(/[0-9a-f]{32}/)
  if (m) {
    fs.writeFileSync('/tmp/sf_token', m[0])
    console.log('ТОКЕН ПОЛУЧЕН')
  } else {
    console.log('токен не найден на странице настроек')
    await page.screenshot({ path: '/home/z/my-project/download/sf_settings2.jpg', type: 'jpeg', quality: 70 })
  }
} catch (e) {
  console.log('ошибка:', String(e).slice(0, 200))
}
await b.close()
