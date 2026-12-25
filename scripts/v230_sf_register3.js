// v230_sf_register3.js — ПОЛНЫЙ конвейер аккаунта Sketchfab:
// 1) mail.tm: создать ящик → получить адрес
// 2) sketchfab.com/signup: форма email+password → сабмит
//    (SF-паттерн: новый email = аккаунт создаётся, письмо-подтверждение
//    может требоваться для некоторых действий — увидим)
// 3) если залогинился → settings/password → токен → /tmp/sf_token
// 4) если письмо-верификация нужно → прочитать код из mail.tm
import { chromium } from 'playwright'
import { readFileSync, writeFileSync } from 'fs'

const UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36'

// ---------- 1) temp-mail ----------
const domRes = await fetch('https://api.mail.tm/domains', { headers: { accept: 'application/json' } })
const domJ = await domRes.json(); const dom = (domJ['hydra:member'] ? domJ['hydra:member'][0].domain : domJ[0].domain)
const USER = 'srb' + Date.now().toString(36)
const EMAIL = USER + '@' + dom
const PASS = 'Sr-Bot-2026x5q'
console.log('ящик:', EMAIL)

const accRes = await fetch('https://api.mail.tm/accounts', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ address: EMAIL, password: PASS })
})
if (accRes.status !== 201) { console.log('ящик не создан:', accRes.status); process.exit(1) }
const tokRes = await fetch('https://api.mail.tm/token', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ address: EMAIL, password: PASS })
})
const MT = (await tokRes.json()).token
console.log('mail.tm токен ок')

// ---------- 2) signup ----------
const b = await chromium.launch({ args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] })
const ctx = await b.newContext({ userAgent: UA, viewport: { width: 1280, height: 900 } })
const page = await ctx.newPage()
try {
  await page.goto('https://sketchfab.com/signup', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('input[name="email"]', { timeout: 45000 })
  await page.fill('input[name="email"]', EMAIL)
  await page.fill('input[name="password"]', PASS)
  await page.screenshot({ path: '/home/z/my-project/download/sf_form_filled.jpg', type: 'jpeg', quality: 70 })
  // email-форма: сабмит по кнопке в форме с email — но кнопка соц может
  // идти раньше в DOM. Выбрать кнопку по тексту 'Log in with email' ИЛИ
  // последнюю submit в форме
  const ok = await page.evaluate(() => {
    const forms = Array.from(document.querySelectorAll('form')).filter(f => f.querySelector('input[name="email"]'))
    const f = forms[0]
    if (!f) return 'noform'
    const btn = f.querySelector('button[data-selenium="submit-button"]') || f.querySelector('button[type="submit"]')
    if (btn) { btn.click(); return 'clicked:' + btn.textContent.trim().slice(0, 25) }
    return 'nobtn'
  })
  console.log('сабмит:', ok)
  await page.waitForTimeout(7000)
  console.log('URL:', page.url())
  // если письмо с подтверждением
  if (/verify|confirm/i.test(page.url()) || (await page.content()).match(/verif/i)) {
    console.log('нужна верификация — жду письмо 30с')
    for (let i = 0; i < 6; i++) {
      await page.waitForTimeout(5000)
      const ls = await fetch('https://api.mail.tm/messages', { headers: { Authorization: 'Bearer ' + MT } })
      const mj = await ls.json(); const msgs = mj['hydra:member'] || mj || [];
      if (msgs.length) {
        const mres = await fetch('https://api.mail.tm/messages/' + msgs[0].id, { headers: { Authorization: 'Bearer ' + MT } })
        const m = await mres.json()
        const link = (m.html ? m.html.join(' ') : m.text || '').match(/https:\/\/sketchfab\.com[^\s"']{10,120}/)
        console.log('письмо:', msgs[0].subject.slice(0, 50), '| ссылка:', link && link[0].slice(0, 80))
        if (link) { await page.goto(link[0], { waitUntil: 'domcontentloaded', timeout: 45000 }); await page.waitForTimeout(6000) }
        break
      }
    }
  }
  // ---------- 3) токен ----------
  await page.goto('https://sketchfab.com/settings/password', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(5000)
  const url = page.url()
  console.log('settings URL:', url.slice(0, 60))
  if (!/settings/.test(url)) {
    console.log('не залогинился; пробуем API-логин')
  }
  const tok = await page.evaluate(() => {
    // Sketchfab: токен на странице settings/password в блоке API
    const t = document.body.innerHTML.match(/[a-f0-9]{40,64}\.[A-Za-z0-9_-]{10,}/)
    if (t) return t[0]
    const el = document.querySelector('[class*="api"] input, [class*="api"] code, .api-key')
    return el ? (el.value || el.textContent || '').trim() : null
  })
  if (tok && tok.length > 30) {
    writeFileSync('/tmp/sf_token', tok + '\n')
    writeFileSync('/tmp/sf_account.json', JSON.stringify({ email: EMAIL, pass: PASS }))
    console.log('SF-ТОКЕН:', tok.slice(0, 16) + '...')
  } else {
    await page.screenshot({ path: '/home/z/my-project/download/sf_no_token.jpg', type: 'jpeg', quality: 70 })
    console.log('токен НЕ получен — sf_no_token.jpg')
  }
} catch (e) {
  console.log('ERR:', String(e).slice(0, 250))
}
await b.close()
