// v85_ndc.js — куда проецируется АК-М вьюмодели на экране (NDC),
// расчёт по скиннинг-вершинам формулой шейдера + цвет пикселей в той зоне.
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const LOG = '/tmp/v85_ndc.log'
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
    const model = g.player.weaponModels.get('akm')
    if (!model) return { err: 'no model' }
    const mesh = model.getObjectByName('merged')
    mesh.updateWorldMatrix(true, false)
    // скиннинг-формула шейдера (как в Node-тесте, 400 вершин)
    const geo = mesh.geometry
    const pos = geo.attributes.position.array
    const skinIdx = geo.attributes.skinIndex.array
    const skinW = geo.attributes.skinWeight.array
    const bones = mesh.skeleton.bones
    const inv = mesh.skeleton.boneInverses
    const bm = mesh.bindMatrix.elements
    const bmi = mesh.bindMatrixInverse.elements
    const mw = mesh.matrixWorld.elements
    const apply = (m, x, y, z) => [
      m[0] * x + m[4] * y + m[8] * z + m[12],
      m[1] * x + m[5] * y + m[9] * z + m[13],
      m[2] * x + m[6] * y + m[10] * z + m[14],
    ]
    const count = geo.attributes.position.count
    const step = Math.max(1, Math.floor(count / 400))
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9, cx = 0, cy = 0, cz = 0, n = 0
    for (let i = 0; i < count; i += step) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]
      const sv = apply(bm, x, y, z)
      let sx = 0, sy = 0, sz = 0
      for (let k = 0; k < 4; k++) {
        const w = skinW[i * 4 + k]
        if (w <= 0) continue
        const bi = skinIdx[i * 4 + k]
        const b = bones[bi]
        if (!b) continue
        // off = b.matrixWorld × inv[bi]
        const a = b.matrixWorld.elements, q = inv[bi].elements
        const o = []
        for (let r = 0; r < 4; r++) {
          o[r] = []
          for (let c = 0; c < 4; c++) {
            o[r][c] = a[r * 4 + 0] * q[0 * 4 + c] + a[r * 4 + 1] * q[1 * 4 + c] + a[r * 4 + 2] * q[2 * 4 + c] + a[r * 4 + 3] * q[3 * 4 + c]
          }
          o[r][3] += 0 // w-строка не трогаем (аффинно)
        }
        const v = [
          o[0][0] * sv[0] + o[0][1] * sv[1] + o[0][2] * sv[2] + o[0][3],
          o[1][0] * sv[0] + o[1][1] * sv[1] + o[1][2] * sv[2] + o[1][3],
          o[2][0] * sv[0] + o[2][1] * sv[1] + o[2][2] * sv[2] + o[2][3],
        ]
        sx += v[0] * w; sy += v[1] * w; sz += v[2] * w
      }
      const tr = apply(bmi, sx, sy, sz)
      const f = apply(mw, tr[0], tr[1], tr[2])
      minX = Math.min(minX, f[0]); maxX = Math.max(maxX, f[0])
      minY = Math.min(minY, f[1]); maxY = Math.max(maxY, f[1])
      minZ = Math.min(minZ, f[2]); maxZ = Math.max(maxZ, f[2])
      cx += f[0]; cy += f[1]; cz += f[2]; n++
    }
    const world = {
      x: [+minX.toFixed(3), +maxX.toFixed(3)], y: [+minY.toFixed(3), +maxY.toFixed(3)], z: [+minZ.toFixed(3), +maxZ.toFixed(3)],
      lenZ: +(maxZ - minZ).toFixed(3), centerY: +(cy / n).toFixed(3),
    }
    // NDC зоны через камеру
    const cam = g.camera
    const v = new (g.player.pos.constructor)(cx / n, cy / n, cz / n)
    v.project(cam)
    return { world, ndc: { x: +v.x.toFixed(2), y: +v.y.toFixed(2), z: +v.z.toFixed(2) }, meshType: mesh.type }
  })
  log(JSON.stringify(res))
  await page.screenshot({ path: '/home/z/my-project/download/v85/ndc_akm.png' })
  // пиксели в зоне гана (право-низ, как у M-416): посчитать среднюю яркость
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
