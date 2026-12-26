import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
const b = await chromium.launch({ headless: true, executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--no-sandbox'] })
const page = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage()
await page.goto('https://sketchfab.com/login', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForSelector('input[name="email"]', { timeout: 45000 })
// жмём «Log in with email» если есть
try { await page.click('button:has-text("Log in with email")', { timeout: 4000 }); console.log('кнопку нажал') } catch { console.log('кнопки нет') }
await page.waitForTimeout(2000)
const dom = await page.evaluate(() => {
  const f = document.querySelector('form:has(input[name="email"])')
  if (!f) return { form: 'нет' }
  const btns = [...f.querySelectorAll('button, [type=submit], a')].map(e => ({ t: e.tagName, type: e.type || '', text: (e.textContent || '').trim().slice(0, 40), cls: (e.className || '').toString().slice(0, 60) }))
  const inputs = [...f.querySelectorAll('input')].map(e => ({ name: e.name, type: e.type }))
  return { action: f.action, method: f.method, btns, inputs }
})
console.log(JSON.stringify(dom, null, 1).slice(0, 1800))
await b.close()
