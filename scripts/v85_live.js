// v85_live.js — приёмка v85:
//  A) ассеты anim/*.glb (200)
//  B) FP: тело игрока СКРЫТО (фикс «прежде руки и сам перс»), вьюмодель с
//     АНИМИРОВАННЫМ АК-М: клип Fire при выстреле (затвор), Reload при
//     перезарядке (магазин падает)
//  C) TP: тело видно, ствол в руках, вьюмодели нет; выстрел в TP —
//     рывок затвора ствола в руках тела
//  D) боты: у анимированного ствола клип Fire при выстреле бота
//  E) тени: фрустум солнца КВАНТУЕТСЯ по текселям (снап — фикса
//     «мерцают»); тени по-прежнему через кадр, но скачков нет
//  F) П-90: новый ствол — инвентарь/выстрел/магазин 50
// Снимки → download/v85/ + VLM-проверка
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const LOG = '/tmp/v85_live.log'
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')
const OUT = '/home/z/my-project/download/v85'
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
  // ---------- A: ассеты ----------
  const httpGet = url => new Promise(res => {
    const req = require('http').get('http://localhost:3000' + url, r => {
      let n = 0; r.on('data', c => { n += c.length }); r.on('end', () => res({ status: r.statusCode, size: n }))
    })
    req.on('error', () => res({ status: 0, size: 0 }))
  })
  const animIds = ['akm', 'awm', 's1897', 'p92', 'nagant', 'p90']
  const animRes = await Promise.all(animIds.map(id => httpGet(`/models/weapons/anim/${id}.fbx`)))
  check('A1 шесть анимированных FBX отдаются (200, >80КБ)',
    animRes.every(r => r.status === 200 && r.size > 80000),
    animIds.map((id, i) => `${id}=${animRes[i].status}/${Math.round(animRes[i].size / 1024)}КБ`).join(' '))

  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  const errors = []
  page.on('pageerror', e => errors.push('PAGE: ' + e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push('CON: ' + m.text()) })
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
  log('landed')

  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.zone.timer = 99999
    const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
    g.player.pos.set(t.x, 2.2, t.z)
    g.player.setState('ground')
    g.player.yaw = 0; g.player.pitch = -0.12
    g.player.inv.slots[0] = { weaponId: 'akm', mag: 30, att: [] }
    g.player.inv.activeSlot = 0
    g.player.inv.ammo['762'] = 180
    for (const b of g.bots.bots) { if (b.alive) { b.pos.set(t.x + 300, 60, t.z + 300); b.waypoint = null } }
  })
  await sleep(1200)

  // ---------- B: FP — тело скрыто, анимированный АК-М, Fire/Reload ----------
  const fpInfo = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    return {
      cam: g.camMode,
      charVisible: g.playerChar?.visible ?? null,
      vmVisible: p.viewModel.visible,
      model: p.weaponModels ? (p.weaponModels.get('akm') ? 1 : 0) : -1,
      mixer: p.vmMixer ? 1 : 0,
      fireAction: p.vmFireAction ? 1 : 0,
      reloadAction: p.vmReloadAction ? 1 : 0,
    }
  })
  log('FP ' + JSON.stringify(fpInfo))
  check('B1 FP: тело игрока скрыто (фикс двойных рук)', fpInfo.charVisible === false)
  check('B2 FP: вьюмодель видна', fpInfo.vmVisible === true)
  check('B3 вьюмодель АК-М анимированная (микшер+Fire+Reload)',
    fpInfo.mixer === 1 && fpInfo.fireAction === 1 && fpInfo.reloadAction === 1)

  await sleep(700)
  await page.screenshot({ path: `${OUT}/v85_fp_akm.png` })

  // выстрел → клип Fire
  const fireInfo = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pitch = -0.05
    const fired = p.tryFire()
    g.update()
    const a = p.vmFireAction
    return { fired, running: a ? a.isRunning() : false, time: a ? +a.time.toFixed(2) : -1 }
  })
  log('FIRE ' + JSON.stringify(fireInfo))
  check('B4 клип Fire играет при выстреле', fireInfo.fired === true && fireInfo.running === true)
  await sleep(120)
  await page.evaluate(() => { for (let k = 0; k < 4; k++) window.__gameRef.current.update() })
  await page.screenshot({ path: `${OUT}/v85_fp_akm_fire.png` })

  // перезарядка → клип Reload (магазин падает)
  const reloadInfo = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.inv.slots[0].mag = 3
    const started = p.tryReload()
    g.update()
    const a = p.vmReloadAction
    return { started, running: a ? a.isRunning() : false, timer: +p.reloadTimer.toFixed(2) }
  })
  log('RELOAD ' + JSON.stringify(reloadInfo))
  check('B5 клип Reload играет при перезарядке', reloadInfo.started === true && reloadInfo.running === true)
  // кадр в середине перезарядки: магазин на середине пути
  await page.evaluate(() => { for (let k = 0; k < 8; k++) window.__gameRef.current.update() })
  await sleep(150)
  await page.screenshot({ path: `${OUT}/v85_fp_akm_reload.png` })
  const midReload = await page.evaluate(() => {
    const a = window.__gameRef.current.player.vmReloadAction
    return { running: a ? a.isRunning() : false, time: a ? +a.time.toFixed(2) : -1 }
  })
  log('MIDRELOAD ' + JSON.stringify(midReload))
  await page.evaluate(() => { window.__gameRef.current.player.reloadTimer = 0.01; for (let k = 0; k < 3; k++) window.__gameRef.current.update() })

  // ---------- F: П-90 ----------
  const p90Info = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.inv.slots[1] = { weaponId: 'p90', mag: 50, att: [] }
    p.inv.ammo['9mm'] = 200
    p.switchTimer = 0
    p.inv.activeSlot = 1
    p.updateViewModel(0.016)
    g.update()
    return {
      w: p.activeWeapon().id,
      mixer: p.vmMixer ? 1 : 0,
      fire: p.vmFireAction ? 1 : 0,
      reload: p.vmReloadAction ? 1 : 0,
      fired: p.tryFire(),
    }
  })
  log('P90 ' + JSON.stringify(p90Info))
  check('F1 П-90: сменился, анимированный, стреляет',
    p90Info.w === 'p90' && p90Info.mixer === 1 && p90Info.fired === true)
  await sleep(600)
  await page.screenshot({ path: `${OUT}/v85_fp_p90.png` })
  // вернуть АК-М (дальше TP-тесты на нём — клип не пустой, треки есть)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.inv.activeSlot = 0
    g.player.switchTimer = 0
    g.player.updateViewModel(0.016)
    g.update()
  })

  // ---------- C: TP ----------
  const tpInfo = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.toggleCamera()
    g.update()
    const p = g.player
    return {
      cam: g.camMode,
      charVisible: g.playerChar?.visible ?? null,
      vmVisible: p.viewModel.visible,
      charGun: g.playerCharAnim?.gun?.visible ?? null,
      charGunMixer: g.playerCharAnim?.gunMixer ? 1 : 0,
    }
  })
  log('TP ' + JSON.stringify(tpInfo))
  check('C1 TP: тело видно, вьюмодели нет, ствол в руках',
    tpInfo.cam === 'tp' && tpInfo.charVisible === true && tpInfo.vmVisible === false && tpInfo.charGun === true)
  await sleep(900)
  await page.screenshot({ path: `${OUT}/v85_tp_player.png` })

  // выстрел в TP: клип Fire ствола в руках тела
  const tpFire = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pitch = -0.1
    const fired = g.player.tryFire()
    g.update()
    const ca = g.playerCharAnim
    return { fired, gunFire: ca?.gunFireAction ? (ca.gunFireAction.isRunning() ? 1 : 0) : -1, mixer: ca?.gunMixer ? 1 : 0 }
  })
  log('TPFIRE ' + JSON.stringify(tpFire))
  check('C2 TP: выстрел — рывок затвора ствола в руках тела',
    tpFire.fired === true && tpFire.gunFire === 1)

  // ---------- D: бот с анимированным стволом (на земле, перед игроком) ----------
  const botFire = await page.evaluate(() => {
    const g = window.__gameRef.current
    let b = null
    for (const cand of g.bots.bots) {
      if (!cand.alive || !cand.mesh.userData.soldier?.gunMixer) continue
      b = cand; break
    }
    if (!b) return { found: false }
    b.pos.set(g.player.pos.x, 2.2, g.player.pos.z - 9)
    b.yaw = 0
    b.state = 'ground'
    b.hp = 100
    b.waypoint = null
    g.update()
    const sa = b.mesh.userData.soldier
    b.fireT = 0.6
    g.update()
    return { found: true, w: b.weaponId, running: sa.gunFireAction.isRunning() ? 1 : 0, clip: sa.current, gunVis: sa.gun?.visible ? 1 : 0 }
  })
  log('BOTFIRE ' + JSON.stringify(botFire))
  check('D1 выстрел бота — клип Fire ствола бота (на земле)',
    botFire.found && botFire.running === 1,
    `w=${botFire.w} clip=${botFire.clip} gun=${botFire.gunVis}`)
  const animatedBots = await page.evaluate(() => {
    const g = window.__gameRef.current
    let anim = 0, stat = 0
    for (const b of g.bots.bots) {
      const sa = b.mesh.userData.soldier
      if (!sa) continue
      if (sa.gunMixer) anim++; else stat++
    }
    return { anim, stat }
  })
  log('BOTSANIM ' + JSON.stringify(animatedBots))
  check('D2 у части ботов анимированные стволы (микшер в руках)',
    animatedBots.anim > 0, `anim=${animatedBots.anim} static=${animatedBots.stat}`)
  await sleep(400)
  await page.screenshot({ path: `${OUT}/v85_tp_bot.png` })

  // ---------- E: тени — квантование target по ПОПЕРЕЧНЫМ осям ----------
  const snapInfo = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.sunLight.target.position
    const so = g._sunOff
    const len = Math.hypot(so.x, so.y, so.z)
    const d = [so.x / len, so.y / len, so.z / len]
    const up0 = Math.abs(d[1]) > 0.98 ? [1, 0, 0] : [0, 1, 0]
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l) }
    const right = norm(cross(up0, d))
    const upL = norm(cross(d, right))
    const proj = v => v.x * right[0] + v.y * right[1] + v.z * right[2]
    const projU = v => v.x * upL[0] + v.y * upL[1] + v.z * upL[2]
    const base = { r: proj(p), u: projU(p) }
    const jumps = []
    const pos0x = g.player.pos.x
    for (let i = 0; i < 10; i++) {
      g.player.pos.x += 0.07
      g.update()
      const dr = Math.abs(proj(p) - base.r)
      const du = Math.abs(projU(p) - base.u)
      jumps.push(+(dr + du).toFixed(4))
    }
    g.player.pos.x = pos0x
    // ПОШАГОВЫЕ дельты: со снапом шаг либо ~0 (между текселями), либо
    // ~целый тексель. Без снапа target ехал бы ЗА камерой 1:1 — каждый
    // шаг ~0.07 м, нулевых шагов не бывает вовсе
    const steps = []
    for (let i = 1; i < jumps.length; i++) steps.push(+(jumps[i] - jumps[i - 1]).toFixed(4))
    steps.unshift(+jumps[0].toFixed(4))
    const texel = 0.1025
    const zeroSteps = steps.filter(s => s < 0.025).length
    // >2.6 текселя = сразу по трём границам — не бывает (шаг хода 0.07 <
    // тексель; 2.05 текселя = скачок по ОБОИМ осям сразу — норма)
    const bigSteps = steps.filter(s => s > 2.6 * texel).length
    return { steps, zeroSteps, bigSteps, texel: +g._shadowTexel.toFixed(4) }
  })
  log('SNAP ' + JSON.stringify(snapInfo))
  check('E1 фрустум теней квантован по текселям (шаги: ~0 или ~тексель, без ползания)',
    snapInfo.zeroSteps >= 3 && snapInfo.bigSteps === 0,
    `steps=[${snapInfo.steps.join(',')}] zero=${snapInfo.zeroSteps}/${snapInfo.steps.length} texel=${snapInfo.texel}`)

  const perf = await page.evaluate(() => ({
    calls: window.__gameRef.current.renderer.info.render.calls,
    fps: Math.round(window.__gameRef.current.fpsAvg),
  }))
  log('PERF ' + JSON.stringify(perf))
  log('errors: ' + JSON.stringify(errors.slice(0, 8)))
  check('Z1 ошибок страницы нет', errors.length === 0, errors.slice(0, 3).join(' | '))
  await browser.close()
  log(`\nИТОГ: ${pass} OK, ${fail} FAIL`)
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
