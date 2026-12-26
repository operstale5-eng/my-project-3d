// v258_sftm.mjs — SF-регистрация через mail.tm (врем. почта с нормальным API):
// создать ящик → signup → ждать письмо → клик verify → логин → API-токен
import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
import fs from 'fs'

const API = 'https://api.mail.tm'
const rnd = Math.random().toString(36).slice(2, 10)
const EMAIL = `sr.bot.${rnd}@euploading.com`
const PASS = 'Sr-Temp-2026q7w'
console.log('ящик:', EMAIL)

// создать аккаунт mail.tm
const r1 = await fetch(API + '/accounts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address: EMAIL, password: PASS }) })
if (r1.status !== 201) { console.log('mail.tm создание:', r1.status, (await r1.text()).slice(0, 120)); process.exit(1) }
const r2 = await fetch(API + '/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address: EMAIL, password: PASS }) })
const { token: MT } = await r2.json()
console.log('mail.tm токен есть')

const b = await chromium.launch({ headless: true, executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] })
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } })
const page = await ctx.newPage()
try {
  await page.goto('https://sketchfab.com/signup', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('input[name="email"]', { timeout: 45000 })
  await page.click('input[name="email"]')
  await page.type('input[name="email"]', EMAIL, { delay: 25 })
  await page.click('input[name="password"]')
  await page.type('input[name="password"]', PASS, { delay: 25 })
  for (const cb of await page.$$('form:has(input[name="email"]) input[type="checkbox"]')) { try { await cb.check({ timeout: 2000 }) } catch {} }
  await page.waitForTimeout(800)
  await page.evaluate(() => {
    const f = document.querySelector('form:has(input[name="email"])')
    const btn = [...f.querySelectorAll('button')].find(x => /log in with email/i.test(x.textContent || ''))
    if (btn) btn.click()
  })
  await page.waitForTimeout(9000)
  console.log('signup URL:', page.url())
  await page.screenshot({ path: '/home/z/my-project/download/sf_tm1.jpg', type: 'jpeg', quality: 70 })

  // ждать письмо (4 мин)
  let link = null, mailId = null
  for (let i = 0; i < 24 && !link; i++) {
    await new Promise(r => setTimeout(r, 10000))
    const ls = await (await fetch(API + '/messages', { headers: { Authorization: 'Bearer ' + MT } })).json()
    for (const m of (ls['hydra:member'] || [])) {
      if (/sketchfab/i.test(m.from?.address || '') || /sketchfab/i.test(m.subject || '')) {
        mailId = m.id
        console.log('письмо:', m.subject)
        const full = await (await fetch(`${API}/messages/${mailId}`, { headers: { Authorization: 'Bearer ' + MT } })).json()
        const html = [full.html, full.text].filter(Boolean).join('\n')
        const hm = html.match(/https?:\/\/[^"'\s<>]+/)
        if (hm) link = hm[0].replace(/&amp;/g, '&')
      }
    }
    if (!link) console.log('ждём…', i + 1)
  }
  console.log('ссылка:', link ? link.slice(0, 90) : 'НЕТ')
  if (!link) { await b.close(); process.exit(1) }

  // клик verify
  const p2 = await ctx.newPage()
  await p2.goto(link, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await p2.waitForTimeout(8000)
  console.log('verify URL:', p2.url())
  await p2.screenshot({ path: '/home/z/my-project/download/sf_tm2.jpg', type: 'jpeg', quality: 70 })

  // логин
  const p3 = await ctx.newPage()
  await p3.goto('https://sketchfab.com/login', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await p3.waitForSelector('input[name="email"]', { timeout: 45000 })
  await p3.click('input[name="email"]')
  await p3.type('input[name="email"]', EMAIL, { delay: 20 })
  await p3.click('input[name="password"]')
  await p3.type('input[name="password"]', PASS, { delay: 20 })
  await p3.waitForTimeout(500)
  await p3.evaluate(() => {
    const f = document.querySelector('form:has(input[name="email"])')
    const btn = [...f.querySelectorAll('button')].find(x => /log in with email/i.test(x.textContent || ''))
    if (btn) btn.click()
  })
  await p3.waitForTimeout(10000)
  const cookies = await ctx.cookies()
  console.log('логин URL:', p3.url(), '| есть session:', cookies.some(c => c.name === 'sb_sessionid'))
  await p3.screenshot({ path: '/home/z/my-project/download/sf_tm3.jpg', type: 'jpeg', quality: 70 })

  if (cookies.some(c => c.name === 'sb_sessionid')) {
    console.log('ВОШЛИ')
    await p3.goto('https://sketchfab.com/settings/password', { waitUntil: 'domcontentloaded', timeout: 60000 })
    await p3.waitForTimeout(8000)
    await p3.screenshot({ path: '/home/z/my-project/download/sf_tm4.jpg', type: 'jpeg', quality: 75 })
    const iv = await p3.evaluate(() => [...document.querySelectorAll('input')].map(i => i.value).filter(v => /^[0-9a-f]{32}$/.test(v)))
    console.log('input-токены:', JSON.stringify(iv))
    // а может токен просто текстом в кнопке copy — data-clipboard
    const dc = await p3.evaluate(() => [...document.querySelectorAll('[data-clipboard-text]')].map(e => (e.getAttribute('data-clipboard-text') || '').slice(0, 45)))
    console.log('clipboard:', JSON.stringify(dc))
    if (iv.length) { fs.writeFileSync('/tmp/sf_token', iv[0]); console.log('ТОКЕН СОХРАНЁН') }
  }
} catch (e) { console.log('ошибка:', String(e).slice(0, 250)) }
await b.close()
