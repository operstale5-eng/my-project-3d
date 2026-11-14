// v85_views.js — направленные снимки: FP прямо, FP вниз (тело изнутри),
// TP (персонаж + бот рядом), TP с оружием. Проекция бота в NDC — гарантия
// что он в кадре.
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const LOG = '/tmp/v85_views.log'
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')
const OUT = '/home/z/my-project/download/v85'

async function waitFor(page, fn, timeoutMs = 120000, step = 250) {
  const t0 = Date.now(); let last
  while (Date.now() - t0 < timeoutMs) { last = await fn(); if (last) return last; await sleep(step) }
  return last
}

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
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
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.zone.timer = 99999
    const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
    g.player.pos.set(t.x, 2.2, t.z)
    g.player.setState('ground')
    g.player.yaw = 0
    let k = 0
    for (const b of g.bots.bots) {
      if (!b.alive) continue
      if (k >= 1) { b.pos.set(t.x + 300, 60, t.z + 300); b.waypoint = null; continue }
      b.pos.set(t.x, 2.2, t.z - 8)   // 8 м прямо перед игроком
      b.yaw = 0
      b.state = 'ground'
      b.hp = 100
      b.waypoint = null
      k++
    }
    g.player.inv.slots[0] = { weaponId: 'm416', mag: 30, att: [] }
    g.player.inv.activeSlot = 0
    g.player.inv.ammo['556'] = 180
  })
  await sleep(1200)

  // проверка: бот реально в кадре (NDC-проекция)
  const proj = await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots.find(b => Math.hypot(b.pos.x - g.player.pos.x, b.pos.z - g.player.pos.z) < 30)
    if (!b) return { ok: false }
    const v = b.pos.clone()
    v.y += 1.0
    v.project(g.camera)
    return { ok: true, x: +v.x.toFixed(2), y: +v.y.toFixed(2), z: +v.z.toFixed(2), vis: b.mesh.visible, d: Math.round(b.pos.distanceTo(g.player.pos)) }
  })
  log('bot projection: ' + JSON.stringify(proj))

  await page.screenshot({ path: `${OUT}/view_fp_straight.png` })

  // FP — смотреть вниз (вниз видно своё тело + руки viewmodel)
  await page.evaluate(() => { window.__gameRef.current.player.pitch = -1.1 })
  await sleep(700)
  await page.screenshot({ path: `${OUT}/view_fp_down.png` })

  // TP — вид от третьего лица
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pitch = -0.25
    g.toggleCamera()
  })
  await sleep(900)
  await page.screenshot({ path: `${OUT}/view_tp.png` })
  const tpInfo = await page.evaluate(() => {
    const g = window.__gameRef.current
    return { cam: g.camMode, charVis: g.playerChar?.visible, vmVis: g.player.viewModel.visible, gunVis: g.playerCharAnim?.gun?.visible }
  })
  log('TP info: ' + JSON.stringify(tpInfo))

  // TP — пусть бот идёт (движение) для теней
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots.find(b => Math.hypot(b.pos.x - g.player.pos.x, b.pos.z - g.player.pos.z) < 30)
    if (b) { b.state = 'ground'; b.waypoint = { x: g.player.pos.x + 15, z: g.player.pos.z - 25 } }
  })
  await sleep(2500)
  await page.screenshot({ path: `${OUT}/view_tp_moving.png` })
  log('done')
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
