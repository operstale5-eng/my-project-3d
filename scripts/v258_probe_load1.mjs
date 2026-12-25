import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
const browser = await chromium.launch({
  headless: true,
  executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2000'],
})
const page = await browser.newPage({ viewport: { width: 120, height: 80 } })
page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 200)))
page.on('console', m => { const t = m.text(); if (t.includes('props') || t.includes('модел') || t.includes('GLB') || t.includes('fail')) console.log('[pg]', t.slice(0, 180)) })
await page.goto('http://127.0.0.1:8099/index.html#probe?quality=low&bots=0&mode=winter&lite=6', { waitUntil: 'domcontentloaded', timeout: 90000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 60000 })
await page.evaluate(() => { document.querySelectorAll('button,span,div').forEach(e => { if (e.textContent?.includes('НАЧАТЬ МАТЧ')) (e.closest('button') ?? e).click() }) })
// ждать 90 с и собрать факты
for (let i = 0; i < 45; i++) { await new Promise(r => setTimeout(r, 2000)); }
const res = await page.evaluate(async () => {
  const g = window.__game
  // прямой fetch GLB
  const r = await fetch('/models/props/swing_set.glb')
  const buf = await r.arrayBuffer()
  return {
    status: r.status, size: buf.byteLength,
    phase: g?.phase,
    // есть ли THREE загрузчик: попробуем через window (в бандле THREE не глобален — проверим хотя бы fetch)
  }
}).catch(e => ({ err: String(e).slice(0, 150) }))
console.log('FETCH:', JSON.stringify(res))
await browser.close()
