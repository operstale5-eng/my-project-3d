// v230_pixabay2.js — добор eat/win + сохранение mp3-ссылок:
// только .mp3 (картинки-превью отфильтрованы в python-скрипте)
import { chromium } from 'playwright'
import { writeFileSync } from 'fs'

const UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36'
const OUT = '/tmp/v230_snd'

const EVENTS = [
  ['eat', 'chewing food'],
  ['eat2', 'bite apple'],
  ['win', 'victory jingle'],
  
]

const b = await chromium.launch({ args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] })
const ctx = await b.newContext({ userAgent: UA, viewport: { width: 1400, height: 900 } })
const page = await ctx.newPage()

async function gotoSafe(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 })
      for (let w = 0; w < 10; w++) {
        await page.waitForTimeout(2000)
        const t = await page.title()
        if (!/just a moment/i.test(t)) return true
      }
      return true
    } catch (e) {
      if (String(e).includes('interrupted')) { await page.waitForTimeout(4000); continue }
      throw e
    }
  }
  return false
}

const more = {}
for (const [key, q] of EVENTS) {
  try {
    const url = `https://pixabay.com/sound-effects/search/${encodeURIComponent(q)}/`
    const ok = await gotoSafe(url)
    await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => { })
    await page.waitForTimeout(1500)
    const html = await page.content()
    const links = [...html.matchAll(/https:\/\/cdn\.pixabay\.com\/audio\/[^"'\\\s]+\.mp3/g)].map(m => m[0])
    const uniq = [...new Set(links)]
    console.log(key, ok ? 'ok' : 'cf-fail', '→', uniq.length, 'mp3')
    if (uniq.length) more[key] = uniq.slice(0, 8)
  } catch (e) { console.log(key, 'ERR', String(e).slice(0, 100)) }
}
writeFileSync(`${OUT}/more.json`, JSON.stringify(more, null, 1))
console.log('добрано:', Object.keys(more).length)
await b.close()
