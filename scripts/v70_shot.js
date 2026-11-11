// v70_shot.js — скриншот релиза v70: игрок только высадился,
// HUD показывает новую отсечку «сузится через 1:2x» (раньше 0:4x)
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 300; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }

  await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    g.jumpFromPlane()
    p.hp = 100
    // высадка: двор ТЮРЬМЫ, взгляд на юг (поле ПОДКОПА и ЮВ вышка с тросом)
    p.pos.set(-64, 9.15, 639); p.yaw = Math.PI; p.pitch = -0.08
    p.vel.set(0, 0, 0); p.state = 'ground'; p.grounded = true; p.chutePhase = 'none'
  })
  await sleep(2500)
  const label = await page.evaluate(() => window.__gameRef.current.zone.label())
  fs.writeFileSync('/tmp/v70_label.txt', label)
  await page.screenshot({ path: 'download/v70/v70_zone_hud.jpg', type: 'jpeg', quality: 70 })
  await browser.close()
  console.log('label:', label)
}
main().catch(e => { console.error('FATAL', e.message); process.exit(1) })
