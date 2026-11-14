// v85_dbg.js — точечный дебаг: пустые клипы P90, TP fire-flow, bot fire-flow
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const LOG = '/tmp/v85_dbg.log'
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

  // 1) какие клипы реально в кэше (пустые треки?)
  const clips = await page.evaluate(() => {
    const g = window.__gameRef.current
    const out = []
    for (const b of g.bots.bots) {
      const sa = b.mesh.userData.soldier
      if (!sa) continue
      out.push({ w: b.weaponId, mixer: sa.gunMixer ? 1 : 0, act: sa.gunFireAction ? 1 : 0 })
    }
    // достать имена клипов из action
    const sa2 = g.bots.bots.map(b => b.mesh.userData.soldier).find(s => s?.gunFireAction)
    return { out, sampleClip: sa2 ? sa2.gunFireAction.getClip().name : '-', sampleTracks: sa2 ? sa2.gunFireAction.getClip().tracks.length : -1 }
  })
  log('BOTS ' + JSON.stringify(clips))

  // 2) TP fire flow по шагам
  const tp = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.zone.timer = 99999
    const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
    g.player.pos.set(t.x, 2.2, t.z)
    g.player.setState('ground')
    g.player.yaw = 0; g.player.pitch = -0.05
    g.player.inv.slots[0] = { weaponId: 'akm', mag: 30, att: [] }
    g.player.inv.activeSlot = 0
    g.player.inv.ammo['762'] = 180
    g.player.switchTimer = 0
    for (const b of g.bots.bots) { if (b.alive) { b.pos.set(t.x + 300, 60, t.z + 300); b.waypoint = null } }
    g.update()
    // TP
    g.toggleCamera()
    g.update()
    const ca = g.playerCharAnim
    const step = {
      charW: g.playerCharW,
      gunMixer: ca?.gunMixer ? 1 : 0,
      act: ca?.gunFireAction ? 1 : 0,
      actClip: ca?.gunFireAction?.getClip().name ?? '-',
      actTracks: ca?.gunFireAction?.getClip().tracks.length ?? -1,
      lastFireT: ca?.gunLastFireT,
      gunVis: ca?.gun?.visible,
    }
    // выстрел
    const fired = g.player.tryFire()
    step.fired = fired
    step.fireTAfterShot = g.playerCharFireT
    g.update()
    const ca2 = g.playerCharAnim
    step.lastFireT2 = ca2.gunLastFireT
    step.running = ca2.gunFireAction?.isRunning() ? 1 : 0
    step.gunVis2 = ca2.gun?.visible
    return step
  })
  log('TPFLOW ' + JSON.stringify(tp))

  // 3) bot fire flow: бот на земле рядом с анимированным стволом
  const botFlow = await page.evaluate(() => {
    const g = window.__gameRef.current
    // найти бота с mixer и поставить его на землю перед игроком
    let target = null
    for (const b of g.bots.bots) {
      const sa = b.mesh.userData.soldier
      if (sa?.gunMixer) { target = b; break }
    }
    if (!target) return { found: false }
    target.pos.set(g.player.pos.x, 2.2, g.player.pos.z - 9)
    target.yaw = 0
    target.state = 'ground'
    target.hp = 100
    target.waypoint = null
    g.update()
    const sa = target.mesh.userData.soldier
    const pre = { clip: sa.current, gunVis: sa.gun?.visible, lastFireT: sa.gunLastFireT }
    target.fireT = 0.6
    g.update()
    const post = {
      running: sa.gunFireAction?.isRunning() ? 1 : 0,
      lastFireT: sa.gunLastFireT,
      gunVis: sa.gun?.visible,
      clip: sa.current,
    }
    g.update()
    const post2 = { running: sa.gunFireAction?.isRunning() ? 1 : 0, time: +sa.gunFireAction?.time?.toFixed(2) }
    return { found: true, w: target.weaponId, pre, post, post2 }
  })
  log('BOTFLOW ' + JSON.stringify(botFlow))
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
