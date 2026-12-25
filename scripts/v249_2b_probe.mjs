import path from 'path'
import { fileURLToPath } from 'url'
const P = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { chromium } = await import(P + '/node_modules/playwright/index.mjs')
const browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--no-sandbox','--disable-dev-shm-usage','--js-flags=--max-old-space-size=2560'] })
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
const logs=[]
page.on('console', m=>{ const t=m.text(); logs.push(t); if(/\[props\]|\[nature\]|v249/.test(t)) console.log('[pg]', t.slice(0,120)) })
page.on('pageerror', e=>console.log('[ERR]', String(e).slice(0,150)))
await page.goto('http://127.0.0.1:8099/index.html', { waitUntil:'domcontentloaded', timeout:60000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout:30000 })
await page.click('text=НАЧАТЬ МАТЧ')
const t0=Date.now()
while (Date.now()-t0 < 100000) {
  await new Promise(r=>setTimeout(r,5000))
  const done = await page.evaluate(()=> (window.__game?.scene?.children ?? []).some(o=>String(o.name).startsWith('worldprop:'))).catch(()=>false)
  const col = logs.find(l=>l.includes('коллайдеры SF-зданий'))
  if (done && col) break
}
console.log('=== итог ===')
console.log('коллайдеры:', logs.find(l=>l.includes('коллайдеры SF-зданий'))?.slice(0,100) ?? 'нет')
console.log('мировые здания:', logs.find(l=>l.includes('мировые здания'))?.slice(0,80) ?? 'нет')
console.log('fail-ы:', logs.filter(l=>l.includes('fail')).length)
await browser.close()
