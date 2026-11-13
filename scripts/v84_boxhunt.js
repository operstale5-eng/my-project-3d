// v84_boxhunt.js — охота на «серо-зелёный бокс» у плеча персонажа в TP:
// A) аудит эффективной видимости всех мешей в 3 м
// B) A/B-скриншоты: скрыть (1) винтовку персонажа (2) вьюмодель целиком
// C) геометрия хвата: позиции кистей/дула/приклада в локальных осях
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

  await page.evaluate(() => {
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
  })
  await sleep(600)

  // A) эффективная видимость
  const eff = await page.evaluate(() => {
    const g = window.__gameRef.current
    const V = g.player.pos.constructor
    const char = g.playerChar
    const center = char.position.clone(); center.y += 1.0
    const out = []
    const isEffVisible = o => { let p = o; while (p) { if (!p.visible) return false; p = p.parent } return true }
    g.scene.traverse(o => {
      if (!o.isMesh) return
      if (!isEffVisible(o)) return
      const wp = o.getWorldPosition(new V())
      if (wp.distanceTo(center) > 3.0) return
      let root = o, rootName = ''
      while (root.parent && root.parent !== g.scene) root = root.parent
      rootName = root.name || root.type
      // габариты меша в мире (bbox по геометрии × scale)
      let sx = 0, sy = 0, sz = 0
      const geo = o.geometry
      if (geo && geo.boundingBox) {
        sx = (geo.boundingBox.max.x - geo.boundingBox.min.x) * o.getWorldScale(new V()).x
        sy = (geo.boundingBox.max.y - geo.boundingBox.min.y) * o.getWorldScale(new V()).y
        sz = (geo.boundingBox.max.z - geo.boundingBox.min.z) * o.getWorldScale(new V()).z
      }
      out.push({ root: rootName, name: o.name || '?', d: +wp.distanceTo(center).toFixed(2),
        dims: [+sx.toFixed(2), +sy.toFixed(2), +sz.toFixed(2)],
        pos: [+wp.x.toFixed(2), +wp.y.toFixed(2), +wp.z.toFixed(2)] })
    })
    return out
  })
  console.log('A) эффективно видимые меши ≤3м:')
  for (const m of eff) console.log('  ', JSON.stringify(m))

  // C) геометрия хвата
  const grip = await page.evaluate(() => {
    const g = window.__gameRef.current
    const V = g.player.pos.constructor
    const anim = g.playerCharAnim
    const char = g.playerChar
    const rh = anim.root.getObjectByName('mixamorigRightHand')
    const lh = anim.root.getObjectByName('mixamorigLeftHand')
    const gun = anim.gun
    const wp = new V()
    const rl = rh.getWorldPosition(new V()).sub(char.position)
    const ll = lh.getWorldPosition(new V()).sub(char.position)
    const gl = gun.getWorldPosition(new V()).sub(char.position)
    const dir = gun.getWorldDirection(new V()) // +Z оружия
    return {
      rhLocal: [rl.x.toFixed(2), rl.y.toFixed(2), rl.z.toFixed(2)],
      lhLocal: [ll.x.toFixed(2), ll.y.toFixed(2), ll.z.toFixed(2)],
      gunLocal: [gl.x.toFixed(2), gl.y.toFixed(2), gl.z.toFixed(2)],
      gunZdir: [dir.x.toFixed(2), dir.y.toFixed(2), dir.z.toFixed(2)],
      gunVis: gun.visible, gunScale: gun.scale.x,
      headLocalY: +(anim.root.getObjectByName('mixamorigHead').getWorldPosition(new V()).y - char.position.y).toFixed(2),
    }
  })
  console.log('C) хват:', JSON.stringify(grip))

  // B1) скрыть винтовку персонажа — бокс исчез?
  await page.evaluate(() => { window.__gameRef.current.playerCharAnim.gun.visible = false })
  await sleep(400)
  await page.screenshot({ path: '/tmp/v84_b1_nogun.jpg', quality: 90, type: 'jpeg' })
  // B2) вернуть винтовку, скрыть вьюмодель (и так скрыта) — контроль
  await page.evaluate(() => { window.__gameRef.current.playerCharAnim.gun.visible = true })
  await sleep(400)
  await page.screenshot({ path: '/tmp/v84_b2_gunback.jpg', quality: 90, type: 'jpeg' })
  await browser.close()
  console.log('B) снимки: /tmp/v84_b1_nogun.jpg /tmp/v84_b2_gunback.jpg')
}
main().catch(e => { console.error(e); process.exit(1) })
