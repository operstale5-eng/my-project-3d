// v84_diag.js — диагностика жалоб v83:
// 1) FP: тело игрока не видно (взгляд вниз), что видно вместо него
// 2) TP: «старые руки» возле рук нового облика — ищем ВСЕ видимые
//    меши в окрестности персонажа, не входящие в soldierVisual
// 3) прыжок/страйф: какие позы проигрываются
// 4) FPS: куда уходит кадр (замер времени update vs render, тени)
const fs = require('fs')
const LOG = '/tmp/v84_diag.log'
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function waitFor(page, fn, timeoutMs = 120000, step = 250) {
  const t0 = Date.now()
  let last
  while (Date.now() - t0 < timeoutMs) {
    last = await fn()
    if (last) return last
    await sleep(step)
  }
  return last
}

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  const errors = []
  page.on('pageerror', e => errors.push('PAGE: ' + e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push('CON: ' + m.text()) })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  await waitFor(page, () => page.evaluate(() => window.__gameRef?.current?.phase === 'plane'))
  await sleep(2500)
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  await waitFor(page, () => page.evaluate(() => window.__gameRef.current.player.state === 'ground'), 240000)
  await waitFor(page, () => page.evaluate(() => window.__gameRef.current.playerChar ? true : false), 60000)
  log('landed, playerChar ready')

  // сценическая площадка: ЛУГОВОЕ, открытое место, боты подальше
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.zone.timer = 99999
    const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
    g.player.pos.set(t.x, 2.2, t.z); g.player.setState('ground')
    g.player.yaw = 2.2
    for (const b of g.bots.bots) { if (b.alive) { b.pos.set(t.x + 250, 40, t.z + 250); b.waypoint = null } }
    g.player.inv.slots[0] = { weaponId: 'm416', mag: 30, att: [] }
    g.player.inv.activeSlot = 0
    g.player.inv.ammo['556'] = 180
    for (let k = 0; k < 8; k++) g.update()
  })
  await sleep(1200)

  // ============ 1) FP: взгляд ВНИЗ — что видно ============
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pitch = -1.05 // смотрим вниз
    for (let k = 0; k < 5; k++) g.update()
  })
  await sleep(700)
  await page.screenshot({ path: '/tmp/v84_fp_down.jpg', quality: 80, type: 'jpeg' })
  const fpInfo = await page.evaluate(() => {
    const g = window.__gameRef.current
    return {
      camMode: g.camMode, charVis: g.playerChar.visible, vmVis: g.player.viewModel.visible,
      pitch: +g.player.pitch.toFixed(2),
      charName: g.playerChar.name, charParent: g.playerChar.parent?.type,
    }
  })
  log('FP вниз: ' + JSON.stringify(fpInfo))

  // ============ 2) TP: полный аудит «старых рук» ============
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pitch = 0.12
    g.toggleCamera()
    for (let k = 0; k < 5; k++) g.update()
  })
  await sleep(800)
  await page.screenshot({ path: '/tmp/v84_tp_m416.jpg', quality: 80, type: 'jpeg' })

  // аудит: все ВИДИМЫЕ меши в радиусе 2.5 м от персонажа, не из soldierVisual
  const strayAudit = await page.evaluate(() => {
    const g = window.__gameRef.current
    const THREE = g.player.pos.constructor
    const center = g.playerChar.position.clone()
    center.y += 1.0
    const out = []
    g.scene.traverse(o => {
      if (!o.visible) return // учёт иерархии: проверим getWorldPosition
      if (!o.isMesh && !o.isLine && !o.isPoints) return
      const wp = o.getWorldPosition(new THREE())
      const d = wp.distanceTo(center)
      if (d > 2.6) return
      // кто владелец: поднимаемся до корня с именем
      let root = o
      while (root.parent && root.parent !== g.scene) root = root.parent
      out.push({
        root: root.name || root.type, name: o.name || o.type,
        d: +d.toFixed(2), pos: [+wp.x.toFixed(1), +wp.y.toFixed(1), +wp.z.toFixed(1)],
        vm: !!(o.parent && (() => { let p = o; while (p.parent) { if (p === g.player.viewModel) return true; p = p.parent } return false })()),
      })
    })
    return out
  })
  log('TP-окрестность персонажа (2.6 м): ' + JSON.stringify(strayAudit, null, 1))

  // то же в FP (взгляд вперёд) для сравнения — видно ли тело
  const fpStray = await page.evaluate(() => {
    const g = window.__gameRef.current
    const THREE = g.player.pos.constructor
    g.toggleCamera() // обратно в FP
    g.player.pitch = -0.6 // полувниз
    for (let k = 0; k < 5; k++) g.update()
    const center = g.player.pos.clone(); center.y += 1.0
    const out = []
    g.scene.traverse(o => {
      if (!o.visible) return
      if (!o.isMesh && !o.isLine && !o.isPoints) return
      const wp = o.getWorldPosition(new THREE())
      if (wp.distanceTo(center) > 2.6) return
      let root = o
      while (root.parent && root.parent !== g.scene) root = root.parent
      out.push({ root: root.name || root.type, name: o.name || o.type, d: +wp.distanceTo(center).toFixed(2) })
    })
    return out
  })
  log('FP-окрестность (2.6 м, полувниз): ' + JSON.stringify(fpStray, null, 1))
  await sleep(400)
  await page.screenshot({ path: '/tmp/v84_fp_halffown.jpg', quality: 80, type: 'jpeg' })

  // ============ 3) прыжок и страйфы в TP: текущие позы ============
  await page.evaluate(() => { const g = window.__gameRef.current; g.toggleCamera(); g.player.pitch = 0.12; for (let k = 0; k < 3; k++) g.update() })
  // прыжок
  await page.keyboard.down('Space')
  const jumpPose = await page.evaluate(() => {
    const g = window.__gameRef.current
    const out = []
    for (let k = 0; k < 30; k++) {
      g.update()
      if (k % 6 === 0) out.push({ t: k, pose: g.playerCharAnim.current, grounded: g.player.grounded, y: +g.player.pos.y.toFixed(2) })
    }
    return out
  })
  await page.keyboard.up('Space')
  await sleep(300)
  await page.screenshot({ path: '/tmp/v84_tp_jump.jpg', quality: 80, type: 'jpeg' })
  log('прыжок: ' + JSON.stringify(jumpPose))

  // страйф влево (A)
  await page.keyboard.down('KeyA')
  const strafeL = await page.evaluate(() => {
    const g = window.__gameRef.current
    for (let k = 0; k < 14; k++) g.update()
    return { pose: g.playerCharAnim.current, speed: +g.playerCharSpeed.toFixed(1), yaw: +g.player.yaw.toFixed(2), charYaw: +g.playerChar.rotation.y.toFixed(2) }
  })
  await sleep(500)
  await page.screenshot({ path: '/tmp/v84_tp_strafeL.jpg', quality: 80, type: 'jpeg' })
  await page.keyboard.up('KeyA')
  log('страйф влево: ' + JSON.stringify(strafeL))

  // назад (S)
  await page.keyboard.down('KeyS')
  const backPose = await page.evaluate(() => {
    const g = window.__gameRef.current
    for (let k = 0; k < 14; k++) g.update()
    return { pose: g.playerCharAnim.current, speed: +g.playerCharSpeed.toFixed(1) }
  })
  await sleep(500)
  await page.screenshot({ path: '/tmp/v84_tp_back.jpg', quality: 80, type: 'jpeg' })
  await page.keyboard.up('KeyS')
  log('назад: ' + JSON.stringify(backPose))

  // ============ 4) профиль кадра ============
  const profile = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pitch = 0.05
    // warm
    for (let k = 0; k < 30; k++) g.update()
    const r = g.renderer
    const N = 60
    let upd = 0, ren = 0
    // вручную: замер рендера = разница вокруг renderer.render? вместо этого
    // меряем весь кадр update() и внутри него статистику рендера
    const t0 = performance.now()
    for (let k = 0; k < N; k++) g.update()
    const full = (performance.now() - t0) / N
    // чистый рендер-проход (как в update, но без логики): копия хвоста update
    const t1 = performance.now()
    for (let k = 0; k < N; k++) {
      const vm = g.player.viewModel
      const vmWas = vm.visible
      if (vmWas) vm.visible = false
      if (g.composer) g.composer.render(1 / 60)
      else g.renderer.render(g.scene, g.camera)
      if (vmWas) {
        vm.visible = true
        vm.traverse(o => { o.layers.set(1) })
        const ac = g.renderer.autoClear
        g.renderer.autoClear = false
        g.renderer.setRenderTarget(null)
        g.renderer.clearDepth()
        g.camera.near = 0.01
        g.camera.updateProjectionMatrix()
        g.camera.layers.set(1)
        g.renderer.render(g.scene, g.camera)
        g.camera.layers.set(0)
        g.camera.near = 0.1
        g.camera.updateProjectionMatrix()
        g.renderer.autoClear = ac
      }
    }
    const renderOnly = (performance.now() - t1) / N
    // проход без теней (shadowMap.autoUpdate=false) — разница = цена теней в проходе
    g.renderer.shadowMap.autoUpdate = false
    const t2 = performance.now()
    for (let k = 0; k < N; k++) {
      const vm = g.player.viewModel
      const vmWas = vm.visible
      if (vmWas) vm.visible = false
      if (g.composer) g.composer.render(1 / 60)
      else g.renderer.render(g.scene, g.camera)
      if (vmWas) {
        vm.visible = true
        vm.traverse(o => { o.layers.set(1) })
        const ac = g.renderer.autoClear
        g.renderer.autoClear = false
        g.renderer.setRenderTarget(null)
        g.renderer.clearDepth()
        g.camera.near = 0.01
        g.camera.updateProjectionMatrix()
        g.camera.layers.set(1)
        g.renderer.render(g.scene, g.camera)
        g.camera.layers.set(0)
        g.camera.near = 0.1
        g.camera.updateProjectionMatrix()
        g.renderer.autoClear = ac
      }
    }
    const renderNoShadowUpd = (performance.now() - t2) / N
    g.renderer.shadowMap.autoUpdate = true
    return {
      fullUpdateMs: +full.toFixed(2), renderOnlyMs: +renderOnly.toFixed(2),
      renderNoShadowUpdateMs: +renderNoShadowUpd.toFixed(2),
      shadowSaveMs: +(renderOnly - renderNoShadowUpd).toFixed(2),
      logicMs: +(full - renderOnly).toFixed(2),
      calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles,
      quality: g.settings?.quality, pixelRatio: g.renderer.getPixelRatio(),
      renderScale: g.renderScale, fpsAvg: +g.fpsAvg.toFixed(1),
      hasComposer: !!g.composer,
    }
  })
  log('профиль: ' + JSON.stringify(profile, null, 1))

  log('ошибки: ' + (errors.length ? errors.slice(0, 5).join(' | ') : 'нет'))
  await browser.close()
  console.log(fs.readFileSync(LOG, 'utf8'))
}

main().catch(e => { log('CRASH: ' + e.message); console.error(e); process.exit(1) })
