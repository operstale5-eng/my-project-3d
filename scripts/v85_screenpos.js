// v85_screenpos.js — NDC (экран) скиннинг-вершин АК-М и рук вьюмодели.
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const LOG = '/tmp/v85_sp.log'
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')

async function waitFor(page, fn, timeoutMs = 120000, step = 250) {
  const t0 = Date.now(); let last
  while (Date.now() - t0 < timeoutMs) { last = await fn(); if (last) return last; await sleep(step) }
  return last
}

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  page.on('pageerror', e => log('PAGE: ' + e.message))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await waitFor(page, () => page.evaluate(() => !!document.querySelector('button')))
  await sleep(25000)
  await page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')]
    const b = btns.find(x => (x.textContent || '').includes('НАЧАТЬ МАТЧ'))
    if (b) b.click()
  })
  await waitFor(page, () => page.evaluate(() => window.__gameRef?.current?.phase === 'plane'))
  await sleep(2500)
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  await waitFor(page, () => page.evaluate(() => window.__gameRef.current.player.state === 'ground'), 240000)
  await waitFor(page, () => page.evaluate(() => window.__gameRef.current.playerChar ? true : false), 60000)

  const res = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.zone.timer = 99999
    const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
    g.player.pos.set(t.x, 2.2, t.z)
    g.player.setState('ground')
    g.player.yaw = 0; g.player.pitch = -0.03
    g.player.inv.slots[0] = { weaponId: 'akm', mag: 30, att: [] }
    g.player.inv.activeSlot = 0
    g.player.inv.ammo['762'] = 180
    g.player.switchTimer = 0
    for (const b of g.bots.bots) { if (b.alive) { b.pos.set(t.x + 300, 60, t.z + 300); b.waypoint = null } }
    g.update()
    g.player.updateViewModel(0.016)
    g.update()
    const p = g.player
    const model = p.weaponModels.get('akm')
    const mesh = model.getObjectByName('merged')
    // мир (камера в сцене) уже свежий после update
    const out = {
      modelPosZ: +model.position.z.toFixed(3),
      vmGunScale: p.vmGun.scale.x,
      viewModelPos: { x: +p.viewModel.position.x.toFixed(2), y: +p.viewModel.position.y.toFixed(2), z: +p.viewModel.position.z.toFixed(2) },
    }
    // скиннинг-вершины → мир → NDC
    const geo = mesh.geometry
    const pos = geo.attributes.position.array
    const si = geo.attributes.skinIndex.array
    const sw2 = geo.attributes.skinWeight.array
    const bones = mesh.skeleton.bones
    const inv = mesh.skeleton.boneInverses
    const bm = mesh.bindMatrix.elements
    const bmi = mesh.bindMatrixInverse.elements
    const mw = mesh.matrixWorld.elements
    const ap = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]
    const off = bones.map((b, i) => {
      const a = b.matrixWorld.elements, q = inv[i].elements
      const o = [[], [], []]
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
        o[r][c] = a[r * 4] * q[c] + a[r * 4 + 1] * q[4 + c] + a[r * 4 + 2] * q[8 + c] + a[r * 4 + 3] * q[12 + c]
      }
      return o
    })
    const cam = g.camera
    const V = g.player.pos.constructor
    const projMat = cam.projectionMatrix.elements
    const viewMat = cam.matrixWorldInverse.elements
    const count = geo.attributes.position.count
    const step = Math.max(1, Math.floor(count / 300))
    let nxMin = 1e9, nxMax = -1e9, nyMin = 1e9, nyMax = -1e9, inView = 0, n = 0
    for (let i = 0; i < count; i += step) {
      const sv = ap(bm, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])
      let s = [0, 0, 0]
      for (let k = 0; k < 4; k++) {
        const w = sw2[i * 4 + k]
        if (w <= 0) continue
        const b = off[si[i * 4 + k]]
        s[0] += (b[0][0] * sv[0] + b[0][1] * sv[1] + b[0][2] * sv[2] + b[0][3]) * w
        s[1] += (b[1][0] * sv[0] + b[1][1] * sv[1] + b[1][2] * sv[2] + b[1][3]) * w
        s[2] += (b[2][0] * sv[0] + b[2][1] * sv[1] + b[2][2] * sv[2] + b[2][3]) * w
      }
      const tr = ap(bmi, s[0], s[1], s[2])
      const f = ap(mw, tr[0], tr[1], tr[2])
      // view → clip
      const vx = viewMat[0] * f[0] + viewMat[4] * f[1] + viewMat[8] * f[2] + viewMat[12]
      const vy = viewMat[1] * f[0] + viewMat[5] * f[1] + viewMat[9] * f[2] + viewMat[13]
      const vz = viewMat[2] * f[0] + viewMat[6] * f[1] + viewMat[10] * f[2] + viewMat[14]
      const vw = viewMat[3] * f[0] + viewMat[7] * f[1] + viewMat[11] * f[2] + viewMat[15]
      if (vw <= 0.01) continue // за камерой
      const cx = (projMat[0] * vx + projMat[4] * vy + projMat[8] * vz + projMat[12] * vw) / vw
      const cy = (projMat[1] * vx + projMat[5] * vy + projMat[9] * vz + projMat[13] * vw) / vw
      if (cx >= -1.1 && cx <= 1.1 && cy >= -1.1 && cy <= 1.1) inView++
      nxMin = Math.min(nxMin, cx); nxMax = Math.max(nxMax, cx)
      nyMin = Math.min(nyMin, cy); nyMax = Math.max(nyMax, cy)
      n++
    }
    out.skinNDC = { x: [+nxMin.toFixed(2), +nxMax.toFixed(2)], y: [+nyMin.toFixed(2), +nyMax.toFixed(2)], inViewPct: Math.round(inView / n * 100) }
    // руки: их NDC
    const hands = model.getObjectByName('vmHands')
    if (hands) {
      model.updateWorldMatrix(true, true)
      const hp = []
      for (const c of hands.children.slice(0, 3)) {
        const w = c.matrixWorld.elements
        const f = [w[12], w[13], w[14]]
        const vx = viewMat[0] * f[0] + viewMat[4] * f[1] + viewMat[8] * f[2] + viewMat[12]
        const vy = viewMat[1] * f[0] + viewMat[5] * f[1] + viewMat[9] * f[2] + viewMat[13]
        const vz = viewMat[2] * f[0] + viewMat[6] * f[1] + viewMat[10] * f[2] + viewMat[14]
        const vw2 = viewMat[3] * f[0] + viewMat[7] * f[1] + viewMat[11] * f[2] + viewMat[15]
        if (vw2 <= 0.01) { hp.push('за камерой'); continue }
        hp.push([+((projMat[0] * vx + projMat[4] * vy + projMat[8] * vz + projMat[12] * vw2) / vw2).toFixed(2),
          +((projMat[1] * vx + projMat[5] * vy + projMat[9] * vz + projMat[13] * vw2) / vw2).toFixed(2)])
      }
      out.handsNDC = hp
    } else out.handsNDC = 'vmHands нет!'
    return out
  })
  log(JSON.stringify(res, null, 1))
  await page.screenshot({ path: '/home/z/my-project/download/v85/sp_akm.png' })
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
