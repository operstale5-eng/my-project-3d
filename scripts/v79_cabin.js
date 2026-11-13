// v79_cabin.js — крупный план: сидящий на лавке + стоящий в проходе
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
  for (let i = 0; i < 250; i++) {
    const st = await page.evaluate(() => {
      const g = window.__gameRef?.current
      const n = g?.bots?.bots?.filter(b => b.mesh.userData.soldier)?.length ?? 0
      return { phase: g?.phase, soldiers: n }
    })
    if (st.phase === 'plane' && st.soldiers > 0) break
    await sleep(300)
  }
  await sleep(5000)

  // ---- замер костей сидящего и стоящего ----
  const bones = await page.evaluate(() => {
    const g = window.__gameRef.current
    const V = g.player.pos.constructor
    const sitB = g.bots.bots.find(b => b.mesh.userData.soldier?.current === 'sit')
    const aimB = g.bots.bots.find(b => b.mesh.userData.soldier?.current === 'aim')
    const measure = (b) => {
      if (!b) return null
      const m = b.mesh
      m.updateMatrixWorld(true)
      const hips = m.children[0].getObjectByName('mixamorigHips')
      const foot = m.children[0].getObjectByName('mixamorigLeftFoot')
      const head = m.children[0].getObjectByName('mixamorigHead')
      const rh = m.children[0].getObjectByName('mixamorigRightHand')
      const lh = m.children[0].getObjectByName('mixamorigLeftHand')
      const r = {}
      for (const [k, o] of [['hips', hips], ['foot', foot], ['head', head], ['rh', rh], ['lh', lh]]) {
        r[k] = o ? o.getWorldPosition(new V()).sub(m.getWorldPosition(new V())).round() : null
      }
      return r
    }
    return {
      sit: { wrapperY: +sitB?.mesh.position.y.toFixed(2), bones: measure(sitB), yaw: +(sitB?.mesh.rotation.y || 0).toFixed(2) },
      aim: { wrapperY: +aimB?.mesh.position.y.toFixed(2), bones: measure(aimB) },
    }
  })
  console.log('BONES:', JSON.stringify(bones))

  // ---- камера лицом к сидящему ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots.find(x => x.mesh.userData.soldier?.current === 'sit')
    if (!b) return
    const V = g.player.pos.constructor
    const bp = b.mesh.getWorldPosition(new V())
    g.player.pos.set(bp.x + 2.2, bp.y + 1.5, bp.z + 2.2)
    g.player.yaw = Math.atan2(bp.x - g.player.pos.x, bp.z - g.player.pos.z)
    g.player.pitch = -0.15
    g.update()
  })
  await sleep(1200)
  await page.screenshot({ path: '/tmp/v79_sit.jpg', quality: 75, type: 'jpeg' })

  // ---- камера лицом к стоящему ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots.find(x => x.mesh.userData.soldier?.current === 'aim')
    if (!b) return
    const V = g.player.pos.constructor
    const bp = b.mesh.getWorldPosition(new V())
    g.player.pos.set(bp.x + 2.5, bp.y + 1.5, bp.z + 2.5)
    g.player.yaw = Math.atan2(bp.x - g.player.pos.x, bp.z - g.player.pos.z)
    g.player.pitch = -0.1
    g.update()
  })
  await sleep(1200)
  await page.screenshot({ path: '/tmp/v79_stand.jpg', quality: 75, type: 'jpeg' })
  console.log('ERRS:', errs.length, errs.slice(0, 3))
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
