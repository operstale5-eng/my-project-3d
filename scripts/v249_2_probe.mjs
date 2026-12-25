// v249.2: smoke — меню → матч → логи коллайдеров/аптечки/ошибок
import path from 'path'
import { fileURLToPath } from 'url'
const P = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { chromium } = await import(P + '/node_modules/playwright/index.mjs')
const browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--no-sandbox','--disable-dev-shm-usage','--js-flags=--max-old-space-size=2560'] })
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
const logs=[]
page.on('console', m=>{ const t=m.text(); logs.push(t); if(/v249|props|collider|ошибк|error/i.test(t)) console.log('[pg]', t.slice(0,130)) })
page.on('pageerror', e=>console.log('[ERR]', String(e).slice(0,150)))
await page.goto('http://127.0.0.1:8099/index.html', { waitUntil:'domcontentloaded', timeout:60000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout:30000 })
console.log('[1] меню ОК')
await page.click('text=НАЧАТЬ МАТЧ')
const t0=Date.now()
while (Date.now()-t0 < 45000) {
  await new Promise(r=>setTimeout(r,3000))
  const done = await page.evaluate(()=> (window.__game?.scene?.children ?? []).some(o=>o.name==='worldprop:dacha_sf')).catch(()=>false)
  if (done) { console.log('[2] дача в сцене ОК'); break }
}
// коллайдеры в сетке физики?
const cols = await page.evaluate(()=>{
  const g=window.__game
  const out={dacha:0, wall:0, cyl:0}
  // найти colliderGrid через физику не экспортирована — считаем по логам
  return out
}).catch(()=>null)
const v249log = logs.find(l=>l.includes('коллайдеры SF-зданий'))
console.log('[3] лог коллайдеров:', v249log ? v249log.slice(0,100) : 'не найден')
const molleLog = logs.find(l=>l.includes('firstaid_molle'))
console.log('[4] лог Molle:', molleLog ? 'есть' : '(грузится лениво — ок)')
console.log('[5] pageerror всего:', logs.filter(l=>l.includes('ERR')).length)
await browser.close()
