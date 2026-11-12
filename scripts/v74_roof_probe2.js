// v74_roof_probe2.js — дефinitивная проверка черепицы:
//  1) что происходит с игроком/камерой при «парении» (пал readback)
//  2) стояние НА крыше соседа + прицел на соседнюю крышу
const fs = require('fs')
const LOG = '/tmp/v74_roof2.log'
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
    if (g.zone) { g.zone.timer = 1e9; g.zone.state = 'waiting' }
    const w = g.weather
    if (w) { w.active = false; w.foggy = false; if (w.mesh) w.mesh.visible = false }
    if (g.scene.fog) { g.scene.fog.near = 140; g.scene.fog.far = 620 }
    g.ambientLight.intensity = 1.05
    g.sunLight.intensity = 1.6
    const p = g.player
    p.hp = 100
  })
  await sleep(500)
  await page.evaluate(() => {
    document.querySelectorAll('div').forEach(d => {
      if (d.childElementCount === 0 && d.innerText && d.innerText.includes('ЗАХВАТИТЬ')) {
        if (d.parentElement) d.parentElement.style.display = 'none'
      }
    })
  })

  // ---- топ-3 кластеров крыш (реальные дома) ----
  const houses = await page.evaluate(() => {
    const g = window.__gameRef.current
    let mesh = null
    g.scene.traverse(o => {
      if (mesh || !o.isMesh || !o.geometry || !o.geometry.attributes.position) return
      const mats = Array.isArray(o.material) ? o.material : [o.material]
      for (const m of mats) if (m.color && m.color.getHexString() === '6b5b4a') { mesh = o; break }
    })
    if (!mesh) return []
    const pos = mesh.geometry.attributes.position
    const bins = new Map()
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), y = pos.getY(i)
      const k = Math.floor(x / 3) + ',' + Math.floor(z / 3)
      let b = bins.get(k)
      if (!b) { b = { n: 0, sx: 0, sz: 0, ymin: 1e9, ymax: -1e9 }; bins.set(k, b) }
      b.n++; b.sx += x; b.sz += z
      if (y < b.ymin) b.ymin = y
      if (y > b.ymax) b.ymax = y
    }
    const all = [...bins.values()].map(b => ({
      x: +(b.sx / b.n).toFixed(1), z: +(b.sz / b.n).toFixed(1),
      top: +b.ymax.toFixed(1), bot: +b.ymin.toFixed(1), n: b.n,
    })).sort((a, b) => b.n - a.n)
    // БЛИЖНЯЯ ПАРА 8-30 м (в одной деревне), иначе топ-3 врозь
    const top = all.slice(0, 60)
    let pair = null
    for (let i = 0; i < top.length && !pair; i++) {
      for (let j = i + 1; j < top.length; j++) {
        const d = Math.hypot(top[i].x - top[j].x, top[i].z - top[j].z)
        if (d >= 8 && d <= 30) { pair = [top[i], top[j]]; break }
      }
    }
    if (pair) return pair
    const picked = []
    for (const c of all) {
      if (picked.every(pp => Math.hypot(pp.x - c.x, pp.z - c.z) >= 7)) picked.push(c)
      if (picked.length === 3) break
    }
    return picked
  })
  log('дома-кластеры: ' + JSON.stringify(houses))
  if (houses.length < 2) { log('МАЛО домов для пары'); }

  // ---- тест 1: «парение» — что с игроком/камерой через 1.2 с ----
  if (houses.length) {
    await page.evaluate(({ h }) => {
      const g = window.__gameRef.current, p = g.player
      p.pos.set(h.x, h.top + 14, h.z); p.vel.set(0, 0, 0)
      p.state = 'ground'; p.grounded = true; p.chutePhase = 'none'
      p.hp = 100; p.yaw = 0; p.pitch = -0.8
      g.update()
    }, { h: houses[0] })
    await sleep(1200)
    const hov = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player, c = g.camera
      return {
        state: p.state, grounded: p.grounded,
        py: +p.pos.y.toFixed(2), chute: p.chutePhase,
        camY: +c.position.y.toFixed(2),
        camRot: ['x' + c.rotation.x.toFixed(2), 'y' + c.rotation.y.toFixed(2), 'z' + c.rotation.z.toFixed(2), c.rotation.order],
        debugSkip: g.debugSkipRender,
      }
    })
    log('парение readback: ' + JSON.stringify(hov))
    await page.screenshot({ path: '/tmp/v74_hoverCheck.jpg', type: 'jpeg', quality: 88 })
  }

  // ---- тест 2: стоя НА крыше дома №1, прицел на крышу дома №2 ----
  if (houses.length >= 2) {
    const [a, b] = houses
    await page.evaluate(({ a, b }) => {
      const g = window.__gameRef.current, p = g.player
      p.pos.set(a.x, a.top + 0.25, a.z); p.vel.set(0, 0, 0)
      p.state = 'ground'; p.grounded = true; p.chutePhase = 'none'
      p.hp = 100
      const dx = b.x - a.x, dz = b.z - a.z, dy = b.top - (a.top + 1.7)
      p.yaw = Math.atan2(-dx, -dz)
      p.pitch = Math.atan2(dy, Math.hypot(dx, dz))
      g.update()
    }, { a, b })
    await sleep(1500)
    const stand = await page.evaluate(() => {
      const g = window.__gameRef.current, p = g.player
      return { state: p.state, py: +p.pos.y.toFixed(2) }
    })
    log('стоя на крыше: ' + JSON.stringify(stand))
    await page.screenshot({ path: '/tmp/v74_roofFromRoof.jpg', type: 'jpeg', quality: 88 })
  }

  // ---- тест 3: с ЗЕМЛИ у самой стены: СЕРЕДИНА СКАТА в центре кадра ----
  if (houses.length >= 2) {
    const b = houses[1]
    await page.evaluate(({ b }) => {
      const g = window.__gameRef.current, p = g.player
      const fh = window.__fh ? window.__fh(b.x, b.z + 5, 20) : 10
      p.pos.set(b.x, fh + 0.15, b.z + 6); p.vel.set(0, 0, 0)
      p.state = 'ground'; p.grounded = true; p.chutePhase = 'none'
      p.hp = 100
      // прицел в ВЕРХ ската (top-0.3): у бина кластера ymin лжёт
      // (козырьки/капы), центр по (bot+top)/2 попадал в СТЕНУ
      const midY = b.top - 0.3
      const dx = 0, dz = -6, dy = midY - (fh + 1.7)
      p.yaw = Math.atan2(-dx, -dz)
      p.pitch = Math.atan2(dy, 6)
      g.update()
    }, { b })
    await sleep(1500)
    await page.screenshot({ path: '/tmp/v74_roofFromGround.jpg', type: 'jpeg', quality: 88 })
    // конёк: с 5 м, прицел НАД гребнем (валик на фоне неба, крупно)
    await page.evaluate(({ b }) => {
      const g = window.__gameRef.current, p = g.player
      const fh = window.__fh ? window.__fh(b.x, b.z + 5, 20) : 10
      p.pos.set(b.x, fh + 0.15, b.z + 5); p.vel.set(0, 0, 0)
      p.state = 'ground'; p.grounded = true; p.chutePhase = 'none'
      p.hp = 100
      const dx = 0, dz = -5, dy = b.top + 0.3 - (fh + 1.7)
      p.yaw = Math.atan2(-dx, -dz)
      p.pitch = Math.atan2(dy, 5)
      g.update()
    }, { b })
    await sleep(1500)
    await page.screenshot({ path: '/tmp/v74_ridgeAgainstSky.jpg', type: 'jpeg', quality: 88 })
  }
  // ---- тест 4: ПАРЕНИЕ над самой крышей (8 м и 5 м, steep down):
  // скат во весь кадр — бобровка обязана читаться ----
  if (houses.length) {
    const b = houses[0]
    await page.evaluate(({ b }) => {
      const g = window.__gameRef.current, p = g.player
      p.pos.set(b.x + 2, b.top + 8, b.z + 2); p.vel.set(0, 0, 0)
      p.state = 'ground'; p.grounded = true; p.chutePhase = 'none'
      p.hp = 100; p.yaw = 0; p.pitch = -1.0
      g.update()
    }, { b })
    await sleep(1500)
    await page.screenshot({ path: '/tmp/v74_roofHover8.jpg', type: 'jpeg', quality: 88 })
    log('кадр: v74_roofHover8.jpg')
    await page.evaluate(({ b }) => {
      const g = window.__gameRef.current, p = g.player
      p.pos.set(b.x + 1, b.top + 5, b.z + 1); p.vel.set(0, 0, 0)
      p.state = 'ground'; p.grounded = true; p.chutePhase = 'none'
      p.hp = 100; p.yaw = 0; p.pitch = -1.2
      g.update()
    }, { b })
    await sleep(1500)
    await page.screenshot({ path: '/tmp/v74_roofHover5.jpg', type: 'jpeg', quality: 88 })
    log('кадр: v74_roofHover5.jpg')
  }
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
