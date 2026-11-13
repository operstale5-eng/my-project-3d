// v84_perf_ab.js — точный A/B: цена прохода слоя 1 (вьюмодель) с тенями
// и без (фикс autoUpdate=false). Одна и та же сцена/камера/FP-режим.
const fs = require('fs')
const LOG = '/tmp/v84_perf.log'
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function waitFor(page, fn, timeoutMs = 120000, step = 250) {
  const t0 = Date.now(); let last
  while (Date.now() - t0 < timeoutMs) { last = await fn(); if (last) return last; await sleep(step) }
  return last
}
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  await waitFor(page, () => page.evaluate(() => window.__gameRef?.current?.phase === 'plane'))
  await sleep(2500)
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  await waitFor(page, () => page.evaluate(() => window.__gameRef.current.player.state === 'ground'), 240000)
  await waitFor(page, () => page.evaluate(() => window.__gameRef.current.playerChar ? true : false), 60000)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.zone.timer = 99999
    const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
    g.player.pos.set(t.x, 2.2, t.z); g.player.setState('ground')
    g.player.yaw = 2.2; g.player.pitch = 0.05
    for (const b of g.bots.bots) { if (b.alive) { b.pos.set(t.x + 250, 40, t.z + 250); b.waypoint = null } }
    g.player.inv.slots[0] = { weaponId: 'm416', mag: 30, att: [] }
    g.player.inv.activeSlot = 0
    g.player.inv.ammo['556'] = 180
    for (let k = 0; k < 10; k++) g.update()
  })
  // FP-режим (по умолчанию), фиксированное состояние
  const res = await page.evaluate(() => {
    const g = window.__gameRef.current
    const N = 25
    const run = (shadowOff) => {
      const t0 = performance.now()
      for (let k = 0; k < N; k++) {
        // мировой проход (как в update)
        const vm = g.player.viewModel
        const vmWas = vm.visible
        if (vmWas) vm.visible = false
        g.renderer.render(g.scene, g.camera)
        // проход слоя 1
        if (vmWas) {
          vm.visible = true
          vm.traverse(o => { o.layers.set(1) })
          const ac = g.renderer.autoClear
          g.renderer.autoClear = false
          g.renderer.setRenderTarget(null)
          g.renderer.clearDepth()
          const sa = g.renderer.shadowMap.autoUpdate
          if (shadowOff) g.renderer.shadowMap.autoUpdate = false
          g.camera.near = 0.01
          g.camera.updateProjectionMatrix()
          g.camera.layers.set(1)
          g.renderer.render(g.scene, g.camera)
          g.camera.layers.set(0)
          g.camera.near = 0.1
          g.camera.updateProjectionMatrix()
          g.renderer.autoClear = ac
          g.renderer.shadowMap.autoUpdate = sa
        }
      }
      return (performance.now() - t0) / N
    }
    // прогрев
    run(false); run(true); run(false); run(true)
    const withShadows = run(false)
    const noShadows = run(true)
    // и цена мирового прохода отдельно
    const t0 = performance.now()
    for (let k = 0; k < N; k++) {
      const vm = g.player.viewModel
      const was = vm.visible
      if (was) vm.visible = false
      g.renderer.render(g.scene, g.camera)
      if (was) vm.visible = true
    }
    const worldOnly = (performance.now() - t0) / N
    return {
      withShadows: +withShadows.toFixed(1), noShadows: +noShadows.toFixed(1),
      worldOnly: +worldOnly.toFixed(1),
      vmPassShadows: +(withShadows - noShadows).toFixed(1),
      savingPct: +((withShadows - noShadows) / withShadows * 100).toFixed(1),
    }
  })
  log('A/B прохода слоя 1: ' + JSON.stringify(res))
  console.log(fs.readFileSync(LOG, 'utf8'))
  await browser.close()
}
main().catch(e => { log('CRASH: ' + e.message); console.error(e); process.exit(1) })
