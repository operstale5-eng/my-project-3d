// v85_browsermesh.js — в БРАУЗЕРЕ: bbox меша вьюмодели (как в Node-тесте,
// тот же расчёт), материал, цветовой атрибут, слои. В момент скриншота.
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const LOG = '/tmp/v85_bm.log'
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
    if (!model) return { err: 'нет модели' }
    const mesh = model.getObjectByName('merged')
    if (!mesh) return { err: 'нет меша' }
    // bbox меша в мире КАМЕРЫ (vm) — mesh.matrixWorld уже включает камеру
    mesh.updateWorldMatrix(true, false)
    const bb = mesh.geometry.boundingBox || (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox)
    const mw = mesh.matrixWorld.elements
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9
    for (const cx of [bb.min.x, bb.max.x]) for (const cy of [bb.min.y, bb.max.y]) for (const cz of [bb.min.z, bb.max.z]) {
      const wx = mw[0] * cx + mw[4] * cy + mw[8] * cz + mw[12]
      const wy = mw[1] * cx + mw[5] * cy + mw[9] * cz + mw[13]
      const wz = mw[2] * cx + mw[6] * cy + mw[10] * cz + mw[14]
      minX = Math.min(minX, wx); maxX = Math.max(maxX, wx)
      minY = Math.min(minY, wy); maxY = Math.max(maxY, wy)
      minZ = Math.min(minZ, wz); maxZ = Math.max(maxZ, wz)
    }
    const geo = mesh.geometry
    const pos0 = geo.attributes.position.array
    return {
      meshType: mesh.type,
      worldBB: { x: [+minX.toFixed(3), +maxX.toFixed(3)], y: [+minY.toFixed(3), +maxY.toFixed(3)], z: [+minZ.toFixed(3), +maxZ.toFixed(3)] },
      len: +(maxZ - minZ).toFixed(3),
      localBB: { min: [+bb.min.x.toFixed(2), +bb.min.y.toFixed(2), +bb.min.z.toFixed(2)], max: [+bb.max.x.toFixed(2), +bb.max.y.toFixed(2), +bb.max.z.toFixed(2)] },
      colorAttr: !!geo.attributes.color,
      colorSample: geo.attributes.color ? [geo.attributes.color.array[0].toFixed(3), geo.attributes.color.array[1].toFixed(3), geo.attributes.color.array[2].toFixed(3)] : null,
      matType: mesh.material?.type,
      matVC: mesh.material?.vertexColors,
      layersMesh: mesh.layers.mask,
      layersModel: model.layers.mask,
      vmGunScale: p.vmGun.scale.x,
      modelPos: [model.position.x.toFixed(3), model.position.y.toFixed(3), model.position.z.toFixed(3)],
      cameraNear: g.camera.near,
      frustum: mesh.frustumCulled,
      skel: mesh.skeleton ? mesh.skeleton.bones.length : -1,
      bindMode: mesh.bindMode,
      cameraPos: [g.camera.position.x.toFixed(1), g.camera.position.y.toFixed(1), g.camera.position.z.toFixed(1)],
    }
  })
  log(JSON.stringify(res, null, 1))
  await page.screenshot({ path: '/home/z/my-project/download/v85/bm_akm.png' })
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
