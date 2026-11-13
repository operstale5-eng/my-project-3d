// v84_guncheck.js — чёткий TP-кадр (renderScale=1): как винтовка
// лежит в руках персонажа; где правая/левая кисть относительно +X
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function waitFor(page, fn, timeoutMs = 120000, step = 250) {
  const t0 = Date.now(); let last
  while (Date.now() - t0 < timeoutMs) { last = await fn(); if (last) return last; await sleep(step) }
  return last
}
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  await waitFor(page, () => page.evaluate(() => window.__gameRef?.current?.phase === 'plane'))
  await sleep(2500)
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  await waitFor(page, () => page.evaluate(() => window.__gameRef.current.player.state === 'ground'), 240000)
  await waitFor(page, () => page.evaluate(() => window.__gameRef.current.playerChar ? true : false), 60000)

  const info = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.zone.timer = 99999
    const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
    g.player.pos.set(t.x, 2.2, t.z); g.player.setState('ground')
    g.player.yaw = 0; g.player.pitch = 0.1
    for (const b of g.bots.bots) { if (b.alive) { b.pos.set(t.x + 250, 40, t.z + 250); b.waypoint = null } }
    g.player.inv.slots[0] = { weaponId: 'm416', mag: 30, att: [] }
    g.player.inv.activeSlot = 0
    g.player.inv.ammo['556'] = 180
    g.renderScale = 1
    g.applyRenderScale()
    g.toggleCamera()
    for (let k = 0; k < 10; k++) g.update()
    // bind-поза: локальный +X персонажа против правой кисти
    const V = g.player.pos.constructor
    const anim = g.playerCharAnim
    const rh = anim.root.getObjectByName('mixamorigRightHand')
    const lh = anim.root.getObjectByName('mixamorigLeftHand')
    const wp = new V()
    // локальный +X обёртки в мире:
    const char = g.playerChar
    const localX = char.localToWorld(new V(1, 0, 0)).sub(char.localToWorld(new V(0, 0, 0)))
    const rhX = rh.getWorldPosition(wp).clone().sub(char.position)
    return {
      charYaw: +char.rotation.y.toFixed(2),
      localXworld: [+localX.x.toFixed(2), +localX.z.toFixed(2)],
      rhLocal: [+rhX.x.toFixed(2), +rhX.y.toFixed(2), +rhX.z.toFixed(2)],
      lhLocalX: +(lh.getWorldPosition(new V()).x - char.position.x).toFixed(2),
    }
  })
  console.log('bind/geo:', JSON.stringify(info))
  await sleep(900)
  await page.screenshot({ path: '/tmp/v84_tp_crisp.jpg', quality: 90, type: 'jpeg' })
  await browser.close()
  console.log('снимок: /tmp/v84_tp_crisp.jpg')
}
main().catch(e => { console.error(e); process.exit(1) })
