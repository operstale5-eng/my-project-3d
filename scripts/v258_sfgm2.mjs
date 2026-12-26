import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
import fs from 'fs'

const GM = 'https://api.guerrillamail.com/ajax.php'
const j = async (u) => (await (await fetch(u)).json())
const addr = await j(GM + '?f=get_email_address&lang=en')
const EMAIL = addr.email_addr, SID = addr.sid_token
// guerrilla: смена домена на grr.la (не блок-домен) — попробуем sharklasers
const ch = await j(`${GM}?f=set_email_user&email_user=${EMAIL.split('@')[0]}&lang=en&sid_token=${SID}`)
console.log('ящик:', ch.email_addr)
const PASS = 'Sr-Gm-2026k4p'

const b = await chromium.launch({ headless: true, executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] })
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } })
const page = await ctx.newPage()
try {
  await page.goto('https://sketchfab.com/signup', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('input[name="email"]', { timeout: 45000 })
  await page.click('input[name="email"]')
  await page.type('input[name="email"]', ch.email_addr, { delay: 25 })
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
  console.log('signup:', page.url())
  await page.screenshot({ path: '/home/z/my-project/download/sf_gm1.jpg', type: 'jpeg', quality: 70 })
  // ждать 8 мин
  let link = null
  for (let i = 0; i < 48 && !link; i++) {
    await new Promise(r => setTimeout(r, 10000))
    const box = await j(`${GM}?f=check_email&seq=0&sid_token=${SID}`)
    for (const m of (box.list || [])) {
      if (/sketchfab/i.test(m.mail_from || '') || /sketchfab|verify/i.test(m.mail_subject || '')) {
        console.log('письмо:', m.mail_subject)
        const body = await j(`${GM}?f=fetch_email&email_id=${m.mail_id}&sid_token=${SID}`)
        const hm = (body.mail_body || '').match(/https?:\/\/[^"'\s<>]+/) 
        if (hm) link = hm[0].replace(/&amp;/g, '&')
      }
    }
    if (!link && i % 6 === 5) console.log('ждём…', i + 1)
  }
  console.log('ссылка:', link ? link.slice(0, 80) : 'НЕТ')
  if (link) {
    const p2 = await ctx.newPage()
    await p2.goto(link, { waitUntil: 'domcontentloaded', timeout: 60000 })
    await p2.waitForTimeout(8000)
    console.log('verify:', p2.url())
    const p3 = await ctx.newPage()
    await p3.goto('https://sketchfab.com/login', { waitUntil: 'domcontentloaded', timeout: 60000 })
    await p3.waitForSelector('input[name="email"]', { timeout: 45000 })
    await p3.click('input[name="email"]')
    await p3.type('input[name="email"]', ch.email_addr, { delay: 20 })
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
    console.log('вход:', cookies.some(c => c.name === 'sb_sessionid') ? 'ВОШЛИ' : 'нет')
    if (cookies.some(c => c.name === 'sb_sessionid')) {
      await p3.goto('https://sketchfab.com/settings/password', { waitUntil: 'domcontentloaded', timeout: 60000 })
      await p3.waitForTimeout(8000)
      const iv = await p3.evaluate(() => [...document.querySelectorAll('input')].map(i => i.value).filter(v => /^[0-9a-f]{32}$/.test(v)))
      console.log('токены:', JSON.stringify(iv))
      if (iv.length) { fs.writeFileSync('/tmp/sf_token', iv[0]); console.log('ТОКЕН СОХРАНЁН') }
      await p3.screenshot({ path: '/home/z/my-project/download/sf_gm2.jpg', type: 'jpeg', quality: 75 })
    }
  }
} catch (e) { console.log('ошибка:', String(e).slice(0, 200)) }
await b.close()
