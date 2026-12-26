import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
import fs from 'fs'
const b = await chromium.launch({ headless: true, executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--no-sandbox'] })
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } })
const page = await ctx.newPage()
const ACCS = [
  ['stalnoy.revers.bot+4@gmail.com', 'Sr-Bot-2026x4q'],
  ['stalnoy.revers.bot@gmail.com', 'Sr-Bot-2026x4q'],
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
    console.log(email, '→', ok ? 'ВОШЛИ' : 'нет', '| URL:', page.url().slice(0, 60))
    if (ok) {
      await page.goto('https://sketchfab.com/settings/password', { waitUntil: 'domcontentloaded', timeout: 60000 })
      await page.waitForTimeout(8000)
      const iv = await page.evaluate(() => [...document.querySelectorAll('input')].map(i => i.value).filter(v => /^[0-9a-f]{32}$/.test(v)))
      console.log('токены:', JSON.stringify(iv))
      if (iv.length) { fs.writeFileSync('/tmp/sf_token', iv[0]); console.log('СОХРАНЁН'); break }
    }
    // выйти перед следующей попыткой
    if (ok) break
  } catch (e) { console.log(email, 'ошибка:', String(e).slice(0, 120)) }
}
await b.close()
