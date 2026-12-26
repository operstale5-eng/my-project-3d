import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
const b = await chromium.launch({ headless: true, executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--no-sandbox'] })
const page = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage()
await page.goto('https://sketchfab.com/signup', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForSelector('input[name="email"]', { timeout: 45000 })
const all = await page.evaluate(() => {
  const f = document.querySelector('form:has(input[name="email"])')
  const out = { formBtns: [], outsideBtns: [] }
  if (f) out.formBtns = [...f.querySelectorAll('button')].map(b => ({ t: (b.textContent || '').trim().slice(0, 50), type: b.type, form: b.formAttribute || b.getAttribute('form') }))
  // кнопки вне формы с form=attr на нашу форму
  out.outsideBtns = [...document.querySelectorAll('button[form]')].map(b => ({ t: (b.textContent || '').trim().slice(0, 50), form: b.getAttribute('form') }))
  out.formId = f ? f.id : null
  return out
})
console.log(JSON.stringify(all, null, 1))
await b.close()
