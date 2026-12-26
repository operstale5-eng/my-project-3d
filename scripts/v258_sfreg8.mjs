import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
import fs from 'fs'
const TIO = 'https://api.internal.temp-mail.io/api/v3'
const box = await (await fetch(TIO + '/email/new', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"min_name_length":10,"max_name_length":10}' })).json()
const EMAIL = box.email
console.log('ящик:', EMAIL)
const PASS = 'Sr-Tio-2026t9u'
const b = await chromium.launch({ headless: true, executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] })
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } })
const page = await ctx.newPage()
try {
  await page.goto('https://sketchfab.com/signup', { waitUntil: 'domcontentloaded', timeout: 60000 })
  // 1) РАСКРЫТЬ email-форму (кнопка может быть ВНЕ формы на этом этапе)
  await page.waitForSelector('input[name="email"]', { timeout: 45000, state: 'attached' })
  // кнопка «Log in with email» существует?
  const visible1 = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')].filter(x => /log in with email/i.test(x.textContent || ''))
    return btns.map(x => ({ visible: x.offsetParent !== null, inForm: !!x.closest('form') }))
  })
  console.log('кнопка до раскрытия:', JSON.stringify(visible1))
  // если кнопка видима и НЕ в форме — клик раскрыть
  if (visible1.length && visible1[0].visible && !visible1[0].inForm) {
    await page.click('button:has-text("Log in with email")')
    await page.waitForTimeout(1500)
    console.log('раскрыл форму')
  }
  // 2) заполнить (теперь поля видимы)
  await page.waitForSelector('input[name="email"]', { timeout: 15000, state: 'visible' })
  await page.click('input[name="email"]')
  await page.type('input[name="email"]', EMAIL, { delay: 25 })
  await page.click('input[name="password"]')
  await page.type('input[name="password"]', PASS, { delay: 25 })
  for (const cb of await page.$$('form:has(input[name="email"]) input[type="checkbox"]')) { try { await cb.check({ timeout: 2000 }) } catch {} }
  await page.waitForTimeout(800)
  // 3) кнопка теперь ВНУТРИ формы = submit — честный click
  const st = await page.evaluate(() => {
    const f = document.querySelector('form:has(input[name="email"])')
    if (!f) return 'нет формы'
    const btn = [...f.querySelectorAll('button')].find(x => /log in with email/i.test(x.textContent || ''))
    if (!btn) return 'нет кнопки в форме'
    btn.click()
    return 'кликнул: ' + (btn.type || '')
  })
  console.log('submit:', st)
  await page.waitForTimeout(12000)
  console.log('signup URL:', page.url())
  await page.screenshot({ path: '/home/z/my-project/download/sf_tio7.jpg', type: 'jpeg', quality: 70 })
  let link = null
  for (let i = 0; i < 36 && !link; i++) {
    await new Promise(r => setTimeout(r, 10000))
    const msgs = await (await fetch(`${TIO}/email/${encodeURIComponent(EMAIL)}/messages`)).json()
    for (const m of (Array.isArray(msgs) ? msgs : [])) {
      if (/sketchfab/i.test(m.from || '') || /sketchfab|verify/i.test(m.subject || '')) {
        console.log('письмо:', m.subject)
        const html = m.bodyHtml || m.bodyText || m.body || ''
        const hm = html.match(/https?:\/\/[^"'\s<>]+/)
        if (hm) link = hm[0].replace(/&amp;/g, '&')
      }
    }
    if (!link && i % 6 === 5) console.log('ждём…', i + 1)
  }
  console.log('ссылка:', link ? link.slice(0, 80) : 'НЕТ')
  if (!link) { await b.close(); process.exit(1) }
  const p2 = await ctx.newPage()
  await p2.goto(link, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await p2.waitForTimeout(8000)
  console.log('verify:', p2.url())
  const p3 = await ctx.newPage()
  await p3.goto('https://sketchfab.com/login', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await p3.waitForSelector('button:has-text("Log in with email")', { timeout: 45000 }).catch(() => {})
  const vis = await page.evaluate(() => 0).catch(() => 0)
  // на /login: тоже раскрыть если скрыто
  const pre = await p3.evaluate(() => {
    const btns = [...document.querySelectorAll('button')].filter(x => /log in with email/i.test(x.textContent || ''))
    return btns.map(x => x.offsetParent !== null)
  })
  if (pre.length && pre[0]) { try { await p3.click('button:has-text("Log in with email")'); await p3.waitForTimeout(1500) } catch {} }
  await p3.waitForSelector('input[name="email"]', { timeout: 15000, state: 'visible' })
  await p3.click('input[name="email"]')
  await p3.type('input[name="email"]', EMAIL, { delay: 20 })
  await p3.click('input[name="password"]')
  await p3.type('input[name="password"]', PASS, { delay: 20 })
  await p3.waitForTimeout(500)
  await p3.evaluate(() => {
    const f = document.querySelector('form:has(input[name="email"])')
    const btn = f && [...f.querySelectorAll('button')].find(x => /log in with email/i.test(x.textContent || ''))
    if (btn) btn.click(); else if (f) f.requestSubmit()
  })
  await p3.waitForTimeout(10000)
  const cookies = await ctx.cookies()
  const ok = cookies.some(c => c.name === 'sb_sessionid')
  console.log('вход:', ok ? 'ВОШЛИ' : 'нет')
  if (ok) {
    await p3.goto('https://sketchfab.com/settings/password', { waitUntil: 'domcontentloaded', timeout: 60000 })
    await p3.waitForTimeout(8000)
    const iv = await p3.evaluate(() => [...document.querySelectorAll('input')].map(i => i.value).filter(v => /^[0-9a-f]{32}$/.test(v)))
    const dc = await p3.evaluate(() => [...document.querySelectorAll('[data-clipboard-text]')].map(e => (e.getAttribute('data-clipboard-text') || '').slice(0, 45)))
    console.log('input:', JSON.stringify(iv), 'clip:', JSON.stringify(dc))
    await p3.screenshot({ path: '/home/z/my-project/download/sf_tio8.jpg', type: 'jpeg', quality: 75 })
    if (iv.length) { fs.writeFileSync('/tmp/sf_token', iv[0]); console.log('ТОКЕН!') }
  }
} catch (e) { console.log('ошибка:', String(e).slice(0, 250)) }
await b.close()
