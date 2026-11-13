// v79_probe.js — калибровка/диагностика солдат v79 «КАК В РЕАЛЕ»
// Салон (сидят+стоят) → прыжок → земля (стойка/ходьба с винтовкой)
// → стрельба → смерть. Замеры кистей/винтовки/стоп + скриншоты.
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 160)))
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)) })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(18000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })

  // ждём кит солдат в фазе самолёта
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

  // ---------- САЛОН ----------
  const cab = await page.evaluate(() => {
    const g = window.__gameRef.current
    const hist = {}
    let soldiers = 0, gunVis = 0, sitY = null
    for (const b of g.bots.bots) {
      const s = b.mesh.userData.soldier
      if (!s) continue
      soldiers++
      hist[s.current] = (hist[s.current] || 0) + 1
      if (s.gun?.visible) gunVis++
      if (s.current === 'sit' && sitY === null) {
        sitY = Math.round(b.mesh.position.y * 100) / 100
      }
    }
    const s0 = g.bots.bots.find(b => b.mesh.userData.soldier)?.mesh.userData.soldier
    return {
      phase: g.phase, soldiers, hist, gunVis, sitY,
      refs: s0?.refs, errs: 0,
    }
  })
  console.log('CABIN:', JSON.stringify(cab))
  await page.screenshot({ path: '/tmp/v79_plane.jpg', quality: 70, type: 'jpeg' })

  // ---------- ПРЫЖОК → ЗЕМЛЯ ----------
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 300; i++) {
    const st = await page.evaluate(() => window.__gameRef?.current?.player?.state)
    if (st === 'ground') break
    await sleep(300)
  }
  await sleep(22000) // боты десантируются вслед за игроком

  // телепорт к живому солдату НА ЗЕМЛЕ лицом к нему
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots.find(x => x.alive && x.mesh.userData.soldier
      && x.state !== 'inplane' && x.state !== 'freefall' && x.state !== 'parachute')
    if (!b) return
    const V = g.player.pos.constructor
    const off = new V(5.5, 0, 5.5)
    g.player.pos.copy(b.pos).add(off)
    g.player.yaw = Math.atan2(b.pos.x - g.player.pos.x, b.pos.z - g.player.pos.z)
    g.player.pitch = -0.05
    g.update()
  })
  await sleep(2500)

  // замер: кисти/винтовка/стопы/клипы
  const ground = await page.evaluate(() => {
    const g = window.__gameRef.current
    const out = { hist: {}, gun: null }
    const V = g.player.pos.constructor
    let bGun = null
    for (const b of g.bots.bots) {
      const s = b.mesh.userData.soldier
      if (!s || !b.alive) continue
      out.hist[s.current] = (out.hist[s.current] || 0) + 1
      if (s.gun?.visible && !bGun) bGun = b
    }
    if (bGun) {
      const s = bGun.mesh.userData.soldier
      bGun.mesh.updateMatrixWorld(true)
      const rh = s.hands.rHand.getWorldPosition(new V())
      const lh = s.hands.lHand.getWorldPosition(new V())
      const gp = s.gun.getWorldPosition(new V())
      const gz = s.gun.getWorldDirection(new V()) // +Z (казённый срез)
      out.gun = {
        clip: s.current,
        span: +rh.distanceTo(lh).toFixed(3),
        gunToRightHand: +gp.distanceTo(rh).toFixed(3),
        gunZ_y: +gz.y.toFixed(2), // казённая часть должна смотреть ВНИЗ-НАЗАД
        handY: +rh.y.toFixed(2),
        botY: +bGun.mesh.position.y.toFixed(2),
      }
    }
    return out
  })
  console.log('GROUND:', JSON.stringify(ground))
  await page.screenshot({ path: '/tmp/v79_ground.jpg', quality: 70, type: 'jpeg' })

  // ---------- СТРЕЛЬБА (fireT) ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots.find(x => x.alive && x.mesh.userData.soldier
      && x.state !== 'inplane' && x.state !== 'freefall' && x.state !== 'parachute')
    if (b) b.fireT = 1.4
  })
  await sleep(500)
  const fire = await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots.find(x => x.alive && x.mesh.userData.soldier && x.mesh.userData.soldier.current === 'fire')
    return b ? { clip: 'fire', gun: !!b.mesh.userData.soldier.gun.visible } : null
  })
  console.log('FIRE:', JSON.stringify(fire))
  await page.screenshot({ path: '/tmp/v79_fire.jpg', quality: 70, type: 'jpeg' })
  await sleep(2500)

  // ---------- СМЕРТЬ (клип Rifle_Death) ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots.find(x => x.alive && x.mesh.userData.soldier
      && x.state !== 'inplane' && x.state !== 'freefall' && x.state !== 'parachute')
    if (b) g.bots.killBot(b, 'ТЕСТ', 'тест')
  })
  await sleep(1800)
  const dead = await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots.find(x => !x.alive && x.mesh.userData.soldier)
    if (!b) return null
    const V = g.player.pos.constructor
    // телепорт поближе к трупу
    const s = b.mesh.userData.soldier
    g.player.pos.copy(b.mesh.position).add(new V(4, 1.6, 4))
    g.player.yaw = Math.atan2(b.mesh.position.x - g.player.pos.x, b.mesh.position.z - g.player.pos.z)
    g.player.pitch = -0.25
    g.update()
    const hips = b.mesh.children[0]
    return {
      clip: s.current, deathPlayed: s.deathPlayed,
      tilt: +b.mesh.rotation.x.toFixed(2),
      gunVis: !!s.gun?.visible,
      modelY: hips ? +hips.position.y.toFixed(2) : null,
    }
  })
  console.log('DEAD:', JSON.stringify(dead))
  await sleep(600)
  await page.screenshot({ path: '/tmp/v79_death.jpg', quality: 70, type: 'jpeg' })

  // ---------- ПРОИЗВОДИТЕЛЬНОСТЬ (методика v76+) ----------
  const perf = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.yaw = 2.2
    g.player.pitch = 0.05
    g.update()
    const i = g.renderer.info
    let lam = 0, std = 0, skinned = 0
    g.scene.traverse(o => {
      const m = o
      if (m.isMesh && m.visible) {
        if (m.material?.type === 'MeshLambertMaterial') lam++
        if (m.material?.type === 'MeshStandardMaterial') std++
        if (m.isSkinnedMesh) skinned++
      }
    })
    return { calls: i.render.calls, tris: i.render.triangles, lambert: lam, standard: std, skinned }
  })
  console.log('PERF:', JSON.stringify(perf))
  console.log('ERRS:', errs.length, errs.slice(0, 5))
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
