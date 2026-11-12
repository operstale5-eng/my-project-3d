// v74_calls_probe.js — диагноз draw calls: авто-сброс инфо, зависимость
// от локации/ракурса (ГСК пустой запад vs ЛУГОВОЕ центр острова)
const fs = require('fs')
const LOG = '/tmp/v74_calls.log'
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 300; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    const p = g.player
    p.pos.set(-614, 6.35, -110); p.vel.set(0, 0, 0)
    p.state = 'ground'; p.grounded = true; p.chutePhase = 'none'
    p.hp = 100; p.yaw = 0; p.pitch = -0.1
    g.update()
  })
  await sleep(2000)

  const spots = [
    ['ГСК запад (как v73)', -614, -110, 0, -0.1],
    ['ГСК вниз', -614, -110, 0, -1.3],
    ['ЛУГОВОЕ (как v74_live)', -180, -160, 0, -0.05],
    ['ЛУГОВОЕ вниз', -180, -160, 0, -1.3],
    ['КОЛОС', 340, 60, 0, -0.05],
  ]
  for (const [name, x, z, yaw, pitch] of spots) {
    await page.evaluate(({ x, z, yaw, pitch }) => {
      const g = window.__gameRef.current, p = g.player
      const fh = window.__fh ? window.__fh(x, z, 20) : 10
      p.pos.set(x, fh + 0.15, z); p.vel.set(0, 0, 0)
      p.state = 'ground'; p.grounded = true; p.chutePhase = 'none'
      p.hp = 100; p.yaw = yaw; p.pitch = pitch
      g.update()
    }, { x, z, yaw, pitch })
    await sleep(1500)
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      return {
        autoReset: g.renderer.info.autoReset,
        calls: g.renderer.info.render.calls,
        tris: g.renderer.info.render.triangles,
      }
    })
    log(`${name}: calls=${r.calls} tris=${r.tris} autoReset=${r.autoReset}`)
  }
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
