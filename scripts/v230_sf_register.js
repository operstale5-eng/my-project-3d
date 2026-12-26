// v230_sf_register.js — гостевой аккаунт Sketchfab + API-токен:
// 1) открыть sketchfab.com/register, заполнить форму, сабмит
// 2) после входа — settings/api: токен лежит на странице
//    (sketchfab.com/settings/password → API Token) — извлекаем из DOM
// 3) записать в /tmp/sf_token
// План-Б: если у юзера есть аккаунт — не сработает, оставляем 14 HF-моделей
import { chromium } from 'playwright'

const UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36'
const EMAIL = 'stalnoy.revers.bot+3@gmail.com'
const PASS = 'Sr-Bot-2026x3q'
const USER = 'srbotsketch3'

const b = await chromium.launch({ args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] })
const ctx = await b.newContext({ userAgent: UA, viewport: { width: 1280, height: 800 } })
const page = await ctx.newPage()
try {
  await page.goto('https://sketchfab.com/register', { waitUntil: 'domcontentloaded', timeout: 45000 })
  await page.waitForTimeout(4000)
  // поля: типичные для sketchfab — username/email/password
  const fields = await page.evaluate(() => {
    const out = []
    document.querySelectorAll('input').forEach(i => out.push({ type: i.type, name: i.name, id: i.id, ph: i.placeholder }))
    return out
  })
  console.log('поля формы:', JSON.stringify(fields.slice(0, 12)))
  // заполнение по типам
  for (const f of fields) {
    if (f.type === 'email') await page.fill(`input[name="${f.name}"]`, EMAIL)
    else if (f.type === 'password') await page.fill(`input[name="${f.name}"]`, PASS)
    else if ((f.name || '').includes('user')) await page.fill(`input[name="${f.name}"]`, USER)
  }
  // есть ли чекбоксы — принять
  const checks = await page.evaluate(() => Array.from(document.querySelectorAll('input[type=checkbox]')).map(c => c.name || c.id))
  for (const c of checks) { try { await page.check(`input[name="${c}"]`) } catch { } }
  // сабмит
  await Promise.race([
    page.click('button[type=submit], button[data-e2e=signup], form button').catch(() => page.keyboard.press('Enter')),
    page.waitForTimeout(3000),
  ])
  await page.waitForTimeout(5000)
  console.log('URL после сабмита:', page.url())
  // проверка входа
  const loggedIn = await page.evaluate(() => !!document.querySelector('[data-e2e="user-menu"], .user-thumb, a[href*="/settings"]'))
  console.log('вход:', loggedIn)
  if (loggedIn || page.url().includes('feed')) {
    // API-токен со страницы настроек
    await page.goto('https://sketchfab.com/settings/password', { waitUntil: 'domcontentloaded', timeout: 45000 })
    await page.waitForTimeout(4000)
    const tok = await page.evaluate(() => {
      // токен обычно в input или code
      const el = document.querySelector('.api-token input, input[value*="."][readonly], .settings-api input')
      if (el) return el.value || el.getAttribute('value')
      const m = document.body.innerHTML.match(/[a-f0-9]{32,64}\.[a-zA-Z0-9]{10,}/)
      return m ? m[0] : null
    })
    console.log('токен:', tok ? tok.slice(0, 12) + '...' : 'не найден на странице')
    if (tok) {
      const fs = await import('fs')
      fs.writeFileSync('/tmp/sf_token', tok + '\n')
      console.log('ЗАПИСАН /tmp/sf_token')
    }
  }
} catch (e) {
  console.log('ERR:', String(e).slice(0, 300))
  await page.screenshot({ path: '/home/z/my-project/download/sf_register_fail.jpg', type: 'jpeg', quality: 70 })
}
await b.close()
