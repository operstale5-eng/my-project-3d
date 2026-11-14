// v85_vmdiag.js — почему вьюмодель анимированного ствола выглядит
// сломанной: дерево vmGun, матрицы, bbox меша (мировой), материал.
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const LOG = '/tmp/v85_vmdiag.log'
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

  const diag = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.zone.timer = 99999
    const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
    g.player.pos.set(t.x, 2.2, t.z)
    g.player.setState('ground')
    g.player.inv.slots[0] = { weaponId: 'akm', mag: 30, att: [] }
    g.player.inv.activeSlot = 0
    g.player.inv.ammo['762'] = 180
    for (const b of g.bots.bots) { if (b.alive) { b.pos.set(t.x + 300, 60, t.z + 300); b.waypoint = null } }
    g.update()
    const p = g.player
    const out = { vmS: null, vmGunScale: null, models: {} }
    // akm (анимированный)
    for (const id of ['akm', 'm416']) {
      const m = p.weaponModels.get(id)
      if (!m) { out.models[id] = 'нет'; continue }
      const mesh = m.getObjectByName('merged')
      const r = {}
      r.modelPos = m.position ? { x: +m.position.x.toFixed(3), y: +m.position.y.toFixed(3), z: +m.position.z.toFixed(3) } : null
      r.modelRot = m.rotation ? { x: +m.rotation.x.toFixed(2), z: +m.rotation.z.toFixed(2) } : null
      // мир
      g.scene.updateMatrixWorld(true)
      if (mesh) {
        mesh.updateWorldMatrix(true, false)
        // bbox в мире
        const geo = mesh.geometry
        const bb = geo.boundingBox || (geo.computeBoundingBox(), geo.boundingBox)
        // 8 углов локального bbox через matrixWorld
        const corners = []
        const mw = mesh.matrixWorld.elements
        const push = (x, y, z) => {
          const wx = mw[0] * x + mw[4] * y + mw[8] * z + mw[12]
          const wy = mw[1] * x + mw[5] * y + mw[9] * z + mw[13]
          const wz = mw[2] * x + mw[6] * y + mw[10] * z + mw[14]
          corners.push([+wx.toFixed(2), +wy.toFixed(2), +wz.toFixed(2)])
        }
        for (const cx of [bb.min.x, bb.max.x]) for (const cy of [bb.min.y, bb.max.y]) for (const cz of [bb.min.z, bb.max.z]) push(cx, cy, cz)
        r.cornersWorld = corners
        r.geoBB = { min: [+bb.min.x.toFixed(2), +bb.min.y.toFixed(2), +bb.min.z.toFixed(2)], max: [+bb.max.x.toFixed(2), +bb.max.y.toFixed(2), +bb.max.z.toFixed(2)] }
        r.colorAttr = !!geo.attributes.color
        r.skinIndex = !!geo.attributes.skinIndex
        r.mat = mesh.material ? mesh.material.type + ' vc=' + mesh.material.vertexColors : '-'
        r.meshType = mesh.type
      }
      r.children = m.children.map(c => c.name + ':' + c.type + (c.position ? `(${+c.position.x.toFixed(2)},${+c.position.y.toFixed(2)},${+c.position.z.toFixed(2)})` : ''))
      out.models[id] = r
    }
    out.vmGunScale = p.vmGun.scale.x
    out.vmS_akm = out.models.akm && out.models.akm !== 'нет' ? p.weaponModels.get('akm').userData.vmS : null
    // где vmGun в камере
    out.vmPos = { x: +p.viewModel.position.x.toFixed(2), y: +p.viewModel.position.y.toFixed(2), z: +p.viewModel.position.z.toFixed(2) }
    return out
  })
  log(JSON.stringify(diag, null, 1))
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
