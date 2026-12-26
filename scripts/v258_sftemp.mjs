// v258_sftemp.mjs — регистрация SF через временную почту Guerrilla Mail:
// адрес → signup → письмо-верификация → клик по ссылке → вход → API-токен в /tmp/sf_token
import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
import fs from 'fs'

const GM = 'https://api.guerrillamail.com/ajax.php'
const sid0 = (await (await fetch(GM + '?f=get_email_address')).json())
const EMAIL = sid0.email_addr
const SID = sid0.sid_token
const PASS = 'Sr-Temp-2026zz9'
console.log('врем. почта:', EMAIL)

const b = await chromium.launch({ headless: true, executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] })
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } })
const page = await ctx.newPage()
try {
  // --- 1) регистрация ---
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
  console.log('после signup URL:', page.url())
  await page.screenshot({ path: '/home/z/my-project/download/sf_temp1.jpg', type: 'jpeg', quality: 70 })

  // --- 2) ждём письмо (до 3 мин, раз в 10 с) ---
  let link = null
  for (let i = 0; i < 18 && !link; i++) {
    await new Promise(r => setTimeout(r, 10000))
    const box = await (await fetch(`${GM}?f=check_email&seq=0&sid_token=${SID}`)).json()
    const list = box.list || []
    for (const m of list) {
      if (/sketchfab/i.test(m.mail_from || '') || /sketchfab/i.test(m.mail_subject || '')) {
        console.log('письмо:', m.mail_subject)
        const body = await (await fetch(`${GM}?f=fetch_email&email_id=${m.mail_id}&sid_token=${SID}`)).json()
        const hm = (body.mail_body || '').match(/https?:\/\/[^"'\s<>]+verify[^"'\s<>]*/) || (body.mail_body || '').match(/https?:\/\/[^"'\s<>]*sketchfab[^"'\s<>]*/)
        if (hm) link = hm[0].replace(/&amp;/g, '&')
      }
    }
    if (!link) console.log('ждём письмо…', i + 1)
  }
  console.log('ссылка:', link ? link.slice(0, 80) : 'НЕТ')

  // --- 3) клик по ссылке верификации (в новой вкладке того же контекста) ---
  if (link) {
    const p2 = await ctx.newPage()
    await p2.goto(link, { waitUntil: 'domcontentloaded', timeout: 60000 })
    await p2.waitForTimeout(8000)
    console.log('после verify URL:', p2.url())
    await p2.screenshot({ path: '/home/z/my-project/download/sf_temp2.jpg', type: 'jpeg', quality: 70 })

    // --- 4) логин ---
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
    console.log('логин URL:', p3.url(), '| куки:', cookies.map(c => c.name).join(','))
    await p3.screenshot({ path: '/home/z/my-project/download/sf_temp3.jpg', type: 'jpeg', quality: 70 })

    // --- 5) API-токен ---
    if (cookies.some(c => c.name === 'sb_sessionid')) {
      console.log('ВОШЛИ — берём токен')
      await p3.goto('https://sketchfab.com/settings/password', { waitUntil: 'domcontentloaded', timeout: 60000 })
      await p3.waitForTimeout(8000)
      await p3.screenshot({ path: '/home/z/my-project/download/sf_temp4.jpg', type: 'jpeg', quality: 75 })
      const html = await p3.content()
      // hex32 вне путей шрифтов
      const cands = [...new Set([...html.matchAll(/[0-9a-f]{32}/g)].map(x => x[0]).filter(h => {
        const i = html.indexOf(h)
        return !/fonts|OpenSans|\.woff/.test(html.slice(Math.max(0, i - 120), i))
      }))]
      console.log('кандидаты токена:', JSON.stringify(cands.slice(0, 5)))
      const dc = await p3.evaluate(() => [...document.querySelectorAll('[data-clipboard-text]')].map(e => (e.getAttribute('data-clipboard-text') || '').slice(0, 45)))
      console.log('clipboard-тексты:', JSON.stringify(dc))
      // input value с 32hex
      const iv = await p3.evaluate(() => [...document.querySelectorAll('input')].map(i => i.value).filter(v => /^[0-9a-f]{32}$/.test(v)))
      console.log('input-токены:', JSON.stringify(iv))
      if (iv.length) { fs.writeFileSync('/tmp/sf_token', iv[0]); console.log('ТОКЕН СОХРАНЁН') }
    }
  }
} catch (e) { console.log('ошибка:', String(e).slice(0, 250)) }
await b.close()
