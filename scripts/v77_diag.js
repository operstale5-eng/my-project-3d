// v77_diag.js — телеметрия draw calls в свободном мире: что даёт 2383?
const fs = require('fs')
const LOG = '/tmp/v77_diag.log'
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▲ СВОБОДНЫЙ МИР' }).click({ timeout: 90000 })
  for (let i = 0; i < 200; i++) {
    const ph = await page.evaluate(() => window.__gameRef?.current?.phase)
    if (ph === 'playing') break
    await sleep(300)
  }
  await sleep(3000)

  const probe = tag => page.evaluate(t => {
    const g = window.__gameRef.current
    const st = g.hudState()
    const lights = []
    g.scene.traverse(o => {
      if (o.isLight && o.castShadow) lights.push(o.type + '@' + (o.shadow?.mapSize?.x ?? 0))
    })
    return {
      tag: t,
      calls: g.renderer.info.render.calls,
      tris: g.renderer.info.render.triangles,
      weather: st.weatherLabel,
      day: st.dayLabel,
      shadowOn: g.renderer.shadowMap.enabled,
      shadowLights: lights.join(','),
      autoUpd: g.renderer.shadowMap.autoUpdate,
    }
  }, tag)

  log('кадр 1: ' + JSON.stringify(await probe('t0')))
  await sleep(4000)
  log('кадр 2 (+4с): ' + JSON.stringify(await probe('t4')))
  await sleep(8000)
  log('кадр 3 (+12с): ' + JSON.stringify(await probe('t12')))

  await browser.close()
  console.log(fs.readFileSync(LOG, 'utf8'))
}
main().catch(e => { log('CRASH: ' + e.message); console.error(e); process.exit(1) })
