// v79_bones2.js — точные замеры костей на земле + лицо-в-камеру
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(18000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 300; i++) {
    const ok = await page.evaluate(() => {
      const g = window.__gameRef?.current
      return g && g.bots.bots[0] && g.bots.bots[0].mesh.userData.soldier ? true : false
    })
    if (ok) break
    await sleep(300)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 200; i++) {
    const s = await page.evaluate(() => window.__gameRef.current.player.state)
    if (s === 'ground') break
    await sleep(300)
  }
  // ЛУГОВОЕ — открытое место
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
    g.player.pos.set(t.x, 2.2, t.z); g.player.setState('ground')
    g.player.yaw = 0.8; g.player.pitch = 0
    g.update()
  })
  await sleep(1200)

  // бот 9 в camp перед камерой
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[9]
    const fwd = g.camera.getWorldDirection(b.mesh.position.clone())
    fwd.y = 0; fwd.normalize()
    b.alive = true; b.hp = 100
    b.pos.set(g.player.pos.x + fwd.x * 4.5, g.player.pos.y + 0.2, g.player.pos.z + fwd.z * 4.5)
    b.state = 'camp'; b.stateTimer = 90; b.waypoint = null
    b.mesh.visible = true
    g.update()
  })
  await sleep(2000)
  // перед снимком: свежий yaw (ИИ бота мог развернуть за паузу)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[9]
    b.state = 'camp'; b.stateTimer = 90; b.waypoint = null; b.target = null
    // поставить его прямо перед камерой и лицом к ней
    const fwd = g.camera.getWorldDirection(b.mesh.position.clone())
    fwd.y = 0; fwd.normalize()
    b.pos.set(g.player.pos.x + fwd.x * 3.4, g.player.pos.y, g.player.pos.z + fwd.z * 3.4)
    b.yaw = Math.atan2(g.player.pos.x - b.pos.x, g.player.pos.z - b.pos.z)
    g.update()
  })
  await sleep(180)

  // точные замеры
  const bones = await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[9]
    const m = b.mesh
    const s = m.userData.soldier
    m.updateMatrixWorld(true)
    const V = g.player.pos.constructor
    const mp = m.getWorldPosition(new V())
    const at = name => {
      const o = m.getObjectByName(name)
      return o ? o.getWorldPosition(new V()).sub(mp).toArray().map(v => +v.toFixed(3)) : null
    }
    // hips track клипа aim
    const kit = s.actions.aim.getClip()
    const hipsTrack = kit.tracks.find(t => t.name === 'mixamorigHips.position')
    const hipsLocal = m.getObjectByName('mixamorigHips')?.position?.toArray()?.map(v => +v.toFixed(2))
    return {
      clip: s.current,
      wrapper: b.mesh.position.toArray().map(v => +v.toFixed(2)),
      local: {
        hips: at('mixamorigHips'), footL: at('mixamorigLeftFoot'), footR: at('mixamorigRightFoot'),
        head: at('mixamorigHead'), rHand: at('mixamorigRightHand'), lHand: at('mixamorigLeftHand'),
        gun: s.gun ? s.gun.getWorldPosition(new V()).sub(mp).toArray().map(v => +v.toFixed(3)) : null,
      },
      hipsBindLocal: hipsLocal,
      hipsTrackFirst: hipsTrack ? [hipsTrack.values[0], hipsTrack.values[1], hipsTrack.values[2]] : null,
      gunVis: s.gun?.visible,
    }
  })
  console.log('BONES:', JSON.stringify(bones))
  await page.screenshot({ path: '/tmp/v79_face.jpg', quality: 78, type: 'jpeg' })
  console.log('ERRS:', errs.length, errs.slice(0, 3))
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
