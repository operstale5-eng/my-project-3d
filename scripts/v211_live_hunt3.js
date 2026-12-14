// v211_live_hunt3.js — скринер отладочной страницы /debug-nature-v211:
// кит → линейка подозреваемых на ЖИВОМ пайплайне (атлас!) → 2 кадра
// в download/v211_pipeline.jpg. Лёгкий (одна страница, без матча).
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--no-sandbox', '--disable-dev-shm-usage'] })
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
  const logs = []
  page.on('console', m => { const t = m.text(); if (t.includes('nv211') || t.includes('atlas-dbg') || /error/i.test(t)) logs.push(t.slice(0, 250)) })
  page.on('pageerror', e => logs.push('PAGEERROR: ' + String(e).slice(0, 300)))
  await page.goto('http://localhost:3000/debug-nature-v211', { waitUntil: 'domcontentloaded', timeout: 90000 })
  // ждём кадры (кит — 37 моделей, на SwiftShader минуты)
  for (let i = 0; i < 150; i++) {
    const done = await page.evaluate(() => !!window.__shots?.length).catch(() => false)
    if (done) break
    await sleep(2000)
  }
  const data = await page.evaluate(() => window.__nv211 || null).catch(() => null)
  const shots = await page.evaluate(() => window.__shots || []).catch(() => [])
  console.log('nv211:', JSON.stringify(data)?.slice(0, 600))
  if (!shots.length) { console.log('нет кадров. Логи:', logs.slice(-8)); await browser.close(); process.exit(1) }
  // объединить 2 кадра вертикально
  const buf = await page.evaluate(async (urls) => {
    const imgs = await Promise.all(urls.map(u => { const im = new Image(); im.src = u; return im.decode().then(() => im) }))
    const c = document.createElement('canvas')
    c.width = imgs[0].width; c.height = imgs.reduce((a, i) => a + i.height, 0)
    const x = c.getContext('2d'); let y = 0
    for (const im of imgs) { x.drawImage(im, 0, y); y += im.height }
    return c.toDataURL('image/jpeg', 0.85)
  }, shots)
  fs.writeFileSync('/home/z/my-project/download/v211_pipeline.jpg', Buffer.from(buf.split(',')[1], 'base64'))
  console.log('ГОТОВО: download/v211_pipeline.jpg | atlas-предупреждения:', logs.filter(l => l.includes('atlas-dbg')).length)
  await browser.close(); process.exit(0)
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 300)); process.exit(2) })
