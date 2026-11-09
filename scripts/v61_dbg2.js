// v61_dbg2.js — почему tryFire молчит: дамп гвардов
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  await page.evaluate(() => { const g = window.__gameRef.current; g.jumpFromPlane(); g.player.pitch = -0.9 })
  await sleep(3500)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'
    p.pos.set(139, window.__terr(139, 522) + 0.1, 522)
    p.hp = 100
    g.debugSkipRender = false
    p.inv.slots[0] = { weaponId: 'flare', mag: 1, att: [] }
    p.inv.ammo.flare = 3
    p.switchSlot(0)
    p.pitch = 0.42
    p.yaw = 0.2
  })
  await sleep(700)
  const dump = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    return {
      freeLook: p.freeLook, state: p.state, driving: p.driving, manning: p.manning,
      fireCooldown: p.fireCooldown, reloadTimer: p.reloadTimer, switchTimer: p.switchTimer, healTimer: p.healTimer,
      mag: p.inv.slots[p.inv.activeSlot].mag, slot: p.inv.activeSlot, wid: p.inv.slots[p.inv.activeSlot].weaponId,
      hp: p.hp, phase: g.phase, planeJumped: g.planeJumped,
    }
  })
  console.log('GUARDS:', JSON.stringify(dump, null, 1))
  const r = await page.evaluate(() => { const ok = window.__gameRef.current.player.tryFire(); return { ok, flares: window.__gameRef.current.flares.length } })
  console.log('TRYFIRE:', JSON.stringify(r))
  await browser.close()
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
