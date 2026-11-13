// v79_shots.js — сцена-сет v79: салон, падение, стойка, бег, огонь, смерть
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const { chromium: PW } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await PW.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 160)))
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)) })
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
  await sleep(4500)
  // ---- САЛОН ----
  await page.screenshot({ path: '/tmp/v79_plane.jpg', quality: 72, type: 'jpeg' })

  // ---- ПРЫЖОК: свободное падение + купол (двумя позами, одним кадром) ----
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  await sleep(2400)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const V = g.player.pos.constructor
    const b9 = g.bots.bots[9], b10 = g.bots.bots[10]
    b9.state = 'freefall'
    b9.landingSpot.copy(g.player.pos)
    b9.pos.copy(g.player.pos).add(new V(1.9, 0.9, 3.4))
    b9.mesh.visible = true
    b10.state = 'parachute'
    b10.stateTimer = 2.6
    b10.landingSpot.copy(g.player.pos)
    b10.pos.copy(g.player.pos).add(new V(-2.3, 3.2, 4.6))
    b10.mesh.visible = true
    g.player.pitch = -0.06
    g.update()
  })
  await sleep(1150)
  await page.screenshot({ path: '/tmp/v79_fall.jpg', quality: 74, type: 'jpeg' })

  // ---- до земли ----
  for (let i = 0; i < 300; i++) {
    const st = await page.evaluate(() => window.__gameRef?.current?.player?.state)
    if (st === 'ground') break
    await sleep(300)
  }
  await sleep(2500)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.zone.timer = 99999
    const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
    g.player.pos.set(t.x, 2.2, t.z); g.player.setState('ground')
    g.player.yaw = 0.8; g.player.pitch = 0
    g.update()
    // всех лишних ботов — за горизонт (не фотобомбят)
    for (const b of g.bots.bots) {
      if (b.id === 9 || b.id === 11 || !b.alive) continue
      b.pos.set(t.x + 250, 40, t.z + 250)
      b.waypoint = null
    }
    // спрятать HUD-плашку «КУЛАКИ» (VLM путает её с руками солдата)
    document.querySelectorAll('div').forEach(d => {
      if (d.childElementCount === 0 && /КУЛАКИ/.test(d.innerText || '')) {
        if (d.parentElement) d.parentElement.style.display = 'none'
      }
    })
  })
  await sleep(1500)

  const faceAt = (bot, dist) => page.evaluate(({ bot, dist }) => {
    const g = window.__gameRef.current
    const b = g.bots.bots[bot]
    const fwd = g.camera.getWorldDirection(b.mesh.position.clone())
    fwd.y = 0; fwd.normalize()
    b.alive = true; b.hp = 100
    b.pos.set(g.player.pos.x + fwd.x * dist, g.player.pos.y, g.player.pos.z + fwd.z * dist)
    b.state = 'camp'; b.stateTimer = 999; b.waypoint = null; b.target = null
    b.yaw = Math.atan2(g.player.pos.x - b.pos.x, g.player.pos.z - b.pos.z)
    g.update()
  }, { bot, dist })

  // ---- СТОЙКА (aim) ----
  await faceAt(9, 3.4)
  await sleep(1400)
  await page.screenshot({ path: '/tmp/v79_aim.jpg', quality: 78, type: 'jpeg' })

  // ---- БЕГ НА КАМЕРУ (винтовка в двух руках) ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    // интервал в странице: бот 9 всё время бежит НА камеру
    window.__v79run = setInterval(() => {
      const b = window.__gameRef.current?.bots?.bots?.[9]
      if (!b || !b.alive) { clearInterval(window.__v79run); return }
      const g = window.__gameRef.current
      b.state = 'roam'
      b.waypoint = g.player.pos.clone()
      b.target = null
    }, 120)
    const b = g.bots.bots[9]
    const fwd = g.camera.getWorldDirection(b.mesh.position.clone())
    fwd.y = 0; fwd.normalize()
    b.pos.set(g.player.pos.x + fwd.x * 5.2, g.player.pos.y, g.player.pos.z + fwd.z * 5.2)
    b.yaw = Math.atan2(g.player.pos.x - b.pos.x, g.player.pos.z - b.pos.z)
    g.update()
  })
  await sleep(900)
  await page.screenshot({ path: '/tmp/v79_walk.jpg', quality: 78, type: 'jpeg' })
  await page.evaluate(() => clearInterval(window.__v79run))

  // ---- ОГОНЬ (клип Firing, лицом) ----
  await faceAt(11, 4.6)
  await page.evaluate(() => {
    // интервал: держим бот 11 в camp + лицом + окно огня
    window.__v79fire = setInterval(() => {
      const g = window.__gameRef.current
      const b = g.bots.bots[11]
      if (!b || !b.alive) { clearInterval(window.__v79fire); return }
      b.state = 'camp'; b.waypoint = null; b.target = null
      b.yaw = Math.atan2(g.player.pos.x - b.pos.x, g.player.pos.z - b.pos.z)
      b.fireT = 0.4
    }, 100)
  })
  await sleep(600)
  await page.screenshot({ path: '/tmp/v79_fire.jpg', quality: 78, type: 'jpeg' })
  await page.evaluate(() => {
    clearInterval(window.__v79fire)
    // бот-стрелок больше не нужен — за горизонт, чтобы не мелькал в кадрах смерти
    const g = window.__gameRef.current
    const b = g.bots.bots[11]
    b.pos.set(g.player.pos.x + 260, 40, g.player.pos.z + 260)
    b.waypoint = null
  })

  // ---- СМЕРТЬ (Rifle_Death): чистая земля перед камерой ----
  await faceAt(9, 3.4)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[9]
    // опустить на рельеф, в сторону от ящиков
    const V = g.player.pos.constructor
    b.pos.y = g.player.pos.y
    b.pos.add(new V(0.6, 0, 0.4))
    g.update()
    g.bots.killBot(b, 'ТЕСТ', 'тест')
  })
  await sleep(1500)
  await page.screenshot({ path: '/tmp/v79_death_fall.jpg', quality: 78, type: 'jpeg' })
  await sleep(3100)
  const dead = await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[9]
    const s = b.mesh.userData.soldier
    b.mesh.updateMatrixWorld(true)
    const V = g.player.pos.constructor
    const mp = b.mesh.getWorldPosition(new V())
    const at = n => {
      const o = b.mesh.getObjectByName(n)
      return o ? +o.getWorldPosition(new V()).y.toFixed(2) : null
    }
    return {
      clip: s.current, played: s.deathPlayed, tilt: +b.mesh.rotation.x.toFixed(2),
      gunVis: !!s.gun?.visible,
      heights: { hips: at('mixamorigHips'), head: at('mixamorigHead'), foot: at('mixamorigLeftFoot') },
    }
  })
  console.log('DEAD:', JSON.stringify(dead))
  await page.screenshot({ path: '/tmp/v79_death.jpg', quality: 78, type: 'jpeg' })

  // ---- ПРОИЗВОДИТЕЛЬНОСТЬ ----
  const perf = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.yaw = 2.2
    g.player.pitch = 0.05
    g.update()
    const i = g.renderer.info
    let lam = 0, std = 0, sk = 0
    g.scene.traverse(o => {
      const m = o
      if (m.isMesh && m.visible) {
        if (m.material?.type === 'MeshLambertMaterial') lam++
        if (m.material?.type === 'MeshStandardMaterial') std++
        if (m.isSkinnedMesh) sk++
      }
    })
    return { calls: i.render.calls, tris: i.render.triangles, lambert: lam, standard: std, skinned: sk }
  })
  console.log('PERF:', JSON.stringify(perf))
  console.log('ERRS:', errs.length, errs.slice(0, 4))
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
