import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
import fs from 'fs'
const b = await chromium.launch({ headless: true, executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--no-sandbox'] })
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } })
const page = await ctx.newPage()
const ACCS = [
  ['stalnoy.revers.bot+14@gmail.com', 'Sr-Bot-2026p14'],
  ['stalnoy.revers.bot+13@gmail.com', 'Sr-Bot-2026h3i'],
  ['stalnoy.revers.bot+11@gmail.com', 'Sr-Bot-2026e1f'],
]
for (const [email, pass] of ACCS) {
  try {
    await page.goto('https://sketchfab.com/login', { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.waitForSelector('input[name="email"]', { timeout: 45000 })
    await page.click('input[name="email"]')
    await page.type('input[name="email"]', email, { delay: 20 })
    await page.click('input[name="password"]')
    await page.type('input[name="password"]', pass, { delay: 20 })
    await page.waitForTimeout(500)
    await page.evaluate(() => {
      const f = document.querySelector('form:has(input[name="email"])')
      const btn = [...f.querySelectorAll('button')].find(x => /log in with email/i.test(x.textContent || ''))
      if (btn) btn.click()
    })
    await page.waitForTimeout(9000)
    const cookies = await ctx.cookies()
    const ok = cookies.some(c => c.name === 'sb_sessionid')
    const msg = await page.evaluate(() => { const e = document.querySelector('[class*=error], [class*=message], .c-alert'); return e ? e.textContent.trim().slice(0, 100) : '' })
    console.log(email, '→', ok ? 'ВОШЛИ!' : 'нет | ' + msg)
    if (ok) {
      await page.goto('https://sketchfab.com/settings/password', { waitUntil: 'domcontentloaded', timeout: 60000 })
      await page.waitForTimeout(8000)
      const iv = await page.evaluate(() => [...document.querySelectorAll('input')].map(i => i.value).filter(v => /^[0-9a-f]{32}$/.test(v)))
      console.log('токены:', JSON.stringify(iv))
      if (iv.length) { fs.writeFileSync('/tmp/sf_token', iv[0]); console.log('ТОКЕН!'); break }
      await page.screenshot({ path: `/home/z/my-project/download/sf_set_${email.split('+')[1].split('@')[0]}.jpg`, type: 'jpeg', quality: 75 })
    }
  } catch (e) { console.log(email, 'ошибка:', String(e).slice(0, 100)) }
}
await b.close()
