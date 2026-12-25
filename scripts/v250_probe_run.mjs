// v250_probe_run.mjs — живой прогон игры (зима) с проверкой:
// 1) снегоходы Polaris заспавнились (kind snowmobile, GLB loaded)
// 2) канатка: главная станция B (пилон+шкив R1.75) — скрин
// 3) Икар = HM Airplane (замена тележки) — скрин у ВПП
// 4) C-17 в фазе plane (обычный бой) — bbox 53 м — скрин
// Запуск: static на 8099 из desktop-web/, затем этот скрипт.
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'

const require = createRequire(import.meta.url)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const OUT = '/home/z/my-project/download/'
const sleep = ms => new Promise(r => setTimeout(r, ms))

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2800'] })
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
page.on('console', m => { const t = m.text(); if (/^\[(vehicles3d|ikar|plane|cable|winter)/i.test(t)) console.log('[pg]', t.slice(0, 160)) })
page.on('pageerror', e => console.log('[ERR]', String(e).slice(0, 180)))

// --- 1: ЗИМА (снегоходы + канатка + Икар) ---
await page.goto('http://127.0.0.1:8099/index.html#probe&mode=winter&quality=low&bots=0&lite=1', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 40000 })
await page.click('text=НАЧАТЬ МАТЧ')
console.log('зима: матч запущен')

let st = null
const t0 = Date.now()
while (Date.now() - t0 < 300000) {
  await sleep(2000)
  st = await page.evaluate(() => {
    const g = window.__gameRef?.current
    if (!g || !g.player) return null
    const v = g.vehicles ?? []
    return {
      t: Math.round((performance.now()) / 1000),
      snm: v.filter(x => x.kind === 'snowmobile').length,
      sled: v.filter(x => x.kind === 'sled').length,
      ikarHM: !!(g.trike && g.trike.wing && g.trike.wing.children.length && g.trike.wing.children[0].children.length),
      ikarX: g.trike ? Math.round(g.trike.pos.x) : null,
      phase: g.phase,
      snowmobiles: v.filter(x => x.kind === 'snowmobile').map(x => `${Math.round(x.pos.x)},${Math.round(x.pos.z)}`),
    }
  }).catch(() => null)
  if (!st) { console.log('страница недоступна'); break }
  console.log(`t+${st.t}с снегоходов ${st.snm} санок ${st.sled} икарHM=${st.ikarHM} фаза ${st.phase}`)
  if (st.snm > 0 && st.ikarHM) break
}

// скрин снегохода: телепорт к первому
if (st?.snm > 0 && await page.evaluate(() => !!window.__gameRef?.current?.player).catch(() => false)) {
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.find(x => x.kind === 'snowmobile')
    g.player.pos.set(v.pos.x + 3, v.pos.y + 1.6, v.pos.z + 3)
    g.player.setState('ground')
  })
  await sleep(1200)
  const shot = await page.screenshot({ type: 'jpeg', quality: 80 })
  writeFileSync(OUT + 'v250_пруф_снегоход.jpg', shot)
  console.log('скрин снегохода снят')
}

// скрин канатки: станция B (обсерватория) — телепорт к шкиву
for (let i = 0; i < 60 && !(await page.evaluate(() => !!window.__gameRef?.current?.player).catch(() => false)); i++) await sleep(1000)
await page.evaluate(() => {
  const g = window.__gameRef.current
  g.player.pos.set(-105 - 14, 24, -385 - 6)
  g.player.setState('ground')
})
await sleep(1500)
writeFileSync(OUT + 'v250_пруф_канатка.jpg', await page.screenshot({ type: 'jpeg', quality: 80 }))
console.log('скрин канатки снят')

// скрин Икара (ВПП Берёза: 655, -48)
for (let i = 0; i < 30 && !(await page.evaluate(() => !!window.__gameRef?.current?.player).catch(() => false)); i++) await sleep(1000)
await page.evaluate(() => {
  const g = window.__gameRef.current
  g.player.pos.set(655 + 6, g.trike.pos.y + 1.7, -48 + 6)
  g.player.setState('ground')
})
await sleep(1500)
writeFileSync(OUT + 'v250_пруф_икар.jpg', await page.screenshot({ type: 'jpeg', quality: 80 }))
console.log('скрин икара снят')
await page.close()

// --- 2: БОЙ (C-17 в фазе plane) ---
const page2 = await browser.newPage({ viewport: { width: 960, height: 540 } })
page2.on('console', m => { const t = m.text(); if (/^\[plane/i.test(t)) console.log('[pg2]', t.slice(0, 160)) })
page2.on('pageerror', e => console.log('[ERR2]', String(e).slice(0, 180)))
await page2.goto('http://127.0.0.1:8099/index.html#probe&quality=low&bots=0&lite=1', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page2.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 40000 })
await page2.click('text=НАЧАТЬ МАТЧ')
let planeOk = false
const t1 = Date.now()
while (Date.now() - t1 < 240000 && !planeOk) {
  await sleep(2000)
  planeOk = await page2.evaluate(() => {
    const g = window.__gameRef?.current
    return !!(g?.plane?.mesh?.getObjectByName('an2_shell'))
  }).catch(() => false)
}
await sleep(4000)  // дать烘焙 доработать и модели встать
writeFileSync(OUT + 'v250_пруф_c17.jpg', await page2.screenshot({ type: 'jpeg', quality: 80 }))
console.log('скрин C-17 снят')
const info = await page2.evaluate(() => {
  const g = window.__gameRef?.current
  const shell = g?.plane?.mesh?.getObjectByName('an2_shell')
  let bbox = null
  if (shell && shell.geometry?.attributes?.position) {
    const p = shell.geometry.attributes.position
    let mnx = 1e9, mxx = -1e9
    for (let i = 0; i < p.count; i++) { const x = p.getX(i); if (x < mnx) mnx = x; if (x > mxx) mxx = x }
    bbox = [Math.round(mnx * 10) / 10, Math.round(mxx * 10) / 10]
  }
  return { bbox, phase: g?.phase, rampX: g?.plane ? Math.round(g.plane.rampExit().x) : null }
}).catch(() => null)
console.log('C-17 shell bbox X:', JSON.stringify(info))
await browser.close()
console.log('ГОТОВО')
