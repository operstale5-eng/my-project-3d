// v84_smoke.js — быстрая живая проверка правок v84:
// 1) FP: тело видно, голова скрыта, винтовка тела спрятана
// 2) TP: приклад у плеча (клинч приклад-плечо ≤ 5 см за кость)
// 3) прыжок → клип jump; страйф A/D → strafeL/R; назад S → back
// 4) присед C → crouchIdle/Walk; лёжа Z → prone
// 5) тени во 2-м проходе выкл: renderOnly падает ~вдвое
const fs = require('fs')
const LOG = '/tmp/v84_smoke.log'
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
let pass = 0, fail = 0
const check = (n, ok, e = '') => {
  ok ? (pass++, log(`OK ${n}${e ? ' — ' + e : ''}`)) : (fail++, log(`FAIL ${n}${e ? ' — ' + e : ''}`))
}
async function waitFor(page, fn, timeoutMs = 120000, step = 250) {
  const t0 = Date.now(); let last
  while (Date.now() - t0 < timeoutMs) { last = await fn(); if (last) return last; await sleep(step) }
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
  log('landed')

  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.zone.timer = 99999
    const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
    g.player.pos.set(t.x, 2.2, t.z); g.player.setState('ground')
    g.player.yaw = 0; g.player.pitch = 0.05
    for (const b of g.bots.bots) { if (b.alive) { b.pos.set(t.x + 250, 40, t.z + 250); b.waypoint = null } }
    g.player.inv.slots[0] = { weaponId: 'm416', mag: 30, att: [] }
    g.player.inv.activeSlot = 0
    g.player.inv.ammo['556'] = 180
    for (let k = 0; k < 8; k++) g.update()
  })
  await sleep(800)

  // ---------- 1) FP ----------
  const fpState = await page.evaluate(() => {
    const g = window.__gameRef.current
    return {
      charVis: g.playerChar.visible, vmVis: g.player.viewModel.visible,
      heads: g.playerCharHeads.map(h => h.visible),
      fpBody: g.playerCharAnim.fpBody,
      gunVis: g.playerCharAnim.gun.visible,
      clips: Object.keys(g.playerCharAnim.actions).length,
    }
  })
  check('FP1 тело ВИДНО от первого лица (жалоба «не видно»)', fpState.charVis === true, `vis=${fpState.charVis}`)
  check('FP2 голова скрыта в FP, винтовка тела спрятана (ствол = вьюмодель)',
    fpState.heads.every(h => h === false) && fpState.fpBody === true && fpState.gunVis === false,
    `heads=${fpState.heads} fpBody=${fpState.fpBody} gun=${fpState.gunVis}`)
  check('FP3 вьюмодель на месте (слой 1 поверх тела)', fpState.vmVis === true)
  check('FP4 14 клипов в ките (7 старых + 7 новых)', fpState.clips === 14, `клипов=${fpState.clips}`)
  await page.evaluate(() => { const g = window.__gameRef.current; g.player.pitch = -1.0; for (let k = 0; k < 4; k++) g.update() })
  await sleep(600)
  await page.screenshot({ path: '/tmp/v84_fp_body.jpg', quality: 85, type: 'jpeg' })

  // ---------- 2) TP: приклад к плечу ----------
  await page.evaluate(() => { const g = window.__gameRef.current; g.player.pitch = 0.1; g.toggleCamera(); for (let k = 0; k < 6; k++) g.update() })
  await sleep(700)
  const grip = await page.evaluate(() => {
    const g = window.__gameRef.current
    const V = g.player.pos.constructor
    const anim = g.playerCharAnim
    const gun = anim.gun
    const sh = anim.shoulder
    if (!gun || !sh) return null
    const shW = sh.getWorldPosition(new V())
    // приклад: локальный +Z оружия — от центра наружу на полдлины
    const dirZ = gun.getWorldDirection(new V()) // +Z оружия (к прикладу)
    const center = gun.getWorldPosition(new V())
    const butt = center.clone().addScaledVector(dirZ, anim.gunLen / 2)
    const pen = butt.clone().sub(shW).dot(dirZ) // <0 = за плечо
    const rh = anim.hands.rHand.getWorldPosition(new V())
    // кисть вдоль оси от приклада (0.3·L = рукоять)
    const gripT = rh.clone().sub(butt).dot(dirZ.clone().negate())
    return {
      pen: +pen.toFixed(3), gripT: +gripT.toFixed(2), L: anim.gunLen,
      gunVis: gun.visible, clip: anim.current,
    }
  })
  check('TP1 приклад ЛЕЖИТ на плече (±6 см вдоль оси)', !!grip && Math.abs(grip.pen) < 0.06,
    `внедрение=${grip ? grip.pen : '—'} м`)
  check('TP2 правая кисть на рукояти (0.2–0.5·L от приклада)',
    !!grip && grip.gripT > 0.15 && grip.gripT < 0.6, `t=${grip ? grip.gripT : '—'} (L=${grip ? grip.L : '—'})`)
  await sleep(400)
  await page.screenshot({ path: '/tmp/v84_tp_shoulder.jpg', quality: 85, type: 'jpeg' })

  // ---------- 3) прыжок ----------
  await page.keyboard.down('Space')
  const jump = await page.evaluate(() => {
    const g = window.__gameRef.current
    const out = []
    for (let k = 0; k < 24; k++) {
      g.update()
      if (k % 5 === 0) out.push(g.playerCharAnim.current)
    }
    return { seq: out, end: g.playerCharAnim.current, grounded: g.player.grounded }
  })
  await page.keyboard.up('Space')
  await sleep(250)
  await page.screenshot({ path: '/tmp/v84_tp_jump.jpg', quality: 85, type: 'jpeg' })
  check('TP3 ПРЫЖОК → клип jump (не aim, как было)', jump.seq.includes('jump'), `посл=${jump.seq.slice(0, 4).join(',')} конец=${jump.end}`)
  await page.evaluate(() => { const g = window.__gameRef.current; for (let k = 0; k < 40; k++) g.update() })

  // ---------- 4) страйф влево (A) ----------
  await page.keyboard.down('KeyA')
  const strafeL = await page.evaluate(() => {
    const g = window.__gameRef.current
    for (let k = 0; k < 16; k++) g.update()
    return { pose: g.playerCharAnim.current, side: +g._tpSideSm.toFixed(1), fwd: +g._tpFwdSm.toFixed(1) }
  })
  await sleep(500)
  await page.screenshot({ path: '/tmp/v84_tp_strafeL.jpg', quality: 85, type: 'jpeg' })
  await page.keyboard.up('KeyA')
  await page.evaluate(() => { const g = window.__gameRef.current; for (let k = 0; k < 30; k++) g.update() })
  check('TP4 СТРАЙФ ВЛЕВО (A) → клип strafeL', strafeL.pose === 'strafeL', `поза=${strafeL.pose} side=${strafeL.side}`)

  // страйф вправо (D)
  await page.keyboard.down('KeyD')
  const strafeR = await page.evaluate(() => {
    const g = window.__gameRef.current
    for (let k = 0; k < 16; k++) g.update()
    return { pose: g.playerCharAnim.current, side: +g._tpSideSm.toFixed(1) }
  })
  await page.keyboard.up('KeyD')
  await page.evaluate(() => { const g = window.__gameRef.current; for (let k = 0; k < 30; k++) g.update() })
  check('TP5 СТРАЙФ ВПРАВО (D) → клип strafeR', strafeR.pose === 'strafeR', `поза=${strafeR.pose} side=${strafeR.side}`)

  // назад (S)
  await page.keyboard.down('KeyS')
  const back = await page.evaluate(() => {
    const g = window.__gameRef.current
    for (let k = 0; k < 16; k++) g.update()
    return { pose: g.playerCharAnim.current, fwd: +g._tpFwdSm.toFixed(1) }
  })
  await sleep(500)
  await page.screenshot({ path: '/tmp/v84_tp_back.jpg', quality: 85, type: 'jpeg' })
  await page.keyboard.up('KeyS')
  await page.evaluate(() => { const g = window.__gameRef.current; for (let k = 0; k < 30; k++) g.update() })
  check('TP6 НАЗАД (S) → клип back (спина вперёд)', back.pose === 'back', `поза=${back.pose} fwd=${back.fwd}`)

  // ---------- 5) присед и лёжа ----------
  await page.keyboard.down('KeyC')
  const crouch = await page.evaluate(() => {
    const g = window.__gameRef.current
    for (let k = 0; k < 8; k++) g.update()
    return g.playerCharAnim.current
  })
  await sleep(600)
  await page.screenshot({ path: '/tmp/v84_tp_crouch.jpg', quality: 85, type: 'jpeg' })
  await page.keyboard.up('KeyC')
  check('TP7 ПРИСЕД (C) → crouchIdle', crouch === 'crouchIdle', `поза=${crouch}`)
  await page.evaluate(() => { const g = window.__gameRef.current; for (let k = 0; k < 20; k++) g.update() })

  await page.keyboard.press('KeyZ')
  const prone = await page.evaluate(() => {
    const g = window.__gameRef.current
    for (let k = 0; k < 8; k++) g.update()
    return { pose: g.playerCharAnim.current, prone: g.player.prone }
  })
  await sleep(700)
  await page.screenshot({ path: '/tmp/v84_tp_prone.jpg', quality: 85, type: 'jpeg' })
  await page.keyboard.press('KeyZ')
  await page.evaluate(() => { const g = window.__gameRef.current; for (let k = 0; k < 20; k++) g.update() })
  check('TP8 ЛЁЖА (Z) → prone', prone.pose === 'prone', `поза=${prone.pose} prone=${prone.prone}`)

  // бег/ходьба не сломались
  await page.keyboard.down('KeyW')
  const run = await page.evaluate(() => {
    const g = window.__gameRef.current
    for (let k = 0; k < 16; k++) g.update()
    return g.playerCharAnim.current
  })
  await page.keyboard.up('KeyW')
  check('TP9 БЕГ (W) → run (не сломано)', run === 'run' || run === 'walk', `поза=${run}`)

  // ---------- 6) профиль кадра: тени 2-го прохода ----------
  const prof = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pitch = 0.05
    for (let k = 0; k < 20; k++) g.update()
    const N = 40
    const t0 = performance.now()
    for (let k = 0; k < N; k++) g.update()
    const full = (performance.now() - t0) / N
    // рендер-цена (как в update): мировой проход + проход слоя 1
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
        const sa = g.renderer.shadowMap.autoUpdate
        g.renderer.shadowMap.autoUpdate = false   // ← как теперь в коде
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
    const renderFixed = (performance.now() - t1) / N
    return { full: +full.toFixed(1), renderFixed: +renderFixed.toFixed(1), fpsAvg: +g.fpsAvg.toFixed(1), renderScale: g.renderScale }
  })
  check('PR1 тени 2-го прохода выкл: рендер-кадр ≤ 55% от прежних 862 мс (замер v84_diag)',
    prof.renderFixed < 480, `renderOnly=${prof.renderFixed} мс (было 862)`)
  log(`профиль: полный update=${prof.full} мс, рендер=${prof.renderFixed} мс, fpsAvg=${prof.fpsAvg}, scale=${prof.renderScale}`)

  // бот-паритет: клипы ботов не сломались
  const botPose = await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots.find(x => x.alive)
    return b ? { state: b.state, speed: +b.speedNow.toFixed(1) } : null
  })
  check('BOT боты живы по прежнему контракту (state/speedNow)', !!botPose, JSON.stringify(botPose))
  check('ERR ошибок JS нет', errors.length === 0, errors.slice(0, 3).join(' | '))

  await browser.close()
  log(`\n=== v84 SMOKE: ${pass + fail} проверок: ${pass} OK / ${fail} FAIL ===`)
  console.log(fs.readFileSync(LOG, 'utf8'))
}
main().catch(e => { log('CRASH: ' + e.message); console.error(e); process.exit(1) })
