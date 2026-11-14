// v85_gunblink.js — боты БЕГУТ (правильные THREE.Vector3 waypoints),
// по-кадровый замер: gun.visible, span кистей, текущий клип. Ловим
// мигание оружия при кроссфейдах (span ниже HAND_SPAN_MIN).
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const LOG = '/tmp/v85_gunblink.log'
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
      if (k >= 3) { b.pos.set(t.x + 300, 60, t.z + 300); b.waypoint = null; continue }
      const d = 12 + k * 6
      b.pos.set(t.x, 2.2, t.z - d)
      b.yaw = 0
      b.state = 'ground'
      b.hp = 100
      k++
    }
    g.player.inv.slots[0] = { weaponId: 'm416', mag: 30, att: [] }
    g.player.inv.activeSlot = 0
    g.player.inv.ammo['556'] = 180
  })
  await sleep(600)

  const data = await page.evaluate(() => {
    const g = window.__gameRef.current
    const THREEv = g.player.pos.constructor // Vector3 класс из бандла
    const origUpdate = g.update.bind(g)
    const rows = []
    // непрерывное движение: waypoint всё время за спину игрока → бег мимо
    const wp = setInterval(() => {
      for (const b of g.bots.bots) {
        const d = Math.hypot(b.pos.x - g.player.pos.x, b.pos.z - g.player.pos.z)
        if (d > 60) continue
        b.state = 'ground'
        b.stateTimer = 30
        const side = (Math.random() - 0.5) * 60
        b.waypoint = new THREEv(g.player.pos.x + side, 0, g.player.pos.z - 40)
      }
    }, 500)
    g.update = () => {
      const r = origUpdate()
      const bots = []
      for (const b of g.bots.bots) {
        const d = Math.hypot(b.pos.x - g.player.pos.x, b.pos.z - g.player.pos.z)
        if (d > 60) continue
        const sa = b.mesh.userData.soldier
        if (!sa) continue
        const w1 = sa.hands.rHand?.matrixWorld?.elements
        const w2 = sa.hands.lHand?.matrixWorld?.elements
        let span = -1
        if (w1 && w2) span = Math.hypot(w1[12] - w2[12], w1[13] - w2[13], w1[14] - w2[14])
        bots.push({ d: Math.round(d), sp: Math.round(b.speedNow * 10) / 10, gun: sa.gun?.visible ? 1 : 0, clip: sa.current, span: Math.round(span * 100) / 100 })
      }
      rows.push({ f: rows.length, bots })
      return r
    }
    return new Promise(resolve => {
      let n = 0
      const step = () => {
        n++
        if (n < 120) requestAnimationFrame(step)
        else {
          clearInterval(wp)
          g.update = origUpdate
          resolve(rows)
        }
      }
      requestAnimationFrame(step)
    })
  })
  // статистика: gun blinks (переходы 1→0→1), min span по ботам
  let blinkEvents = 0
  const minSpans = []
  for (const r of data) {
    for (let i = 0; i < r.bots.length; i++) {
      const b = r.bots[i]
      if (b.span >= 0) minSpans.push(b.span)
    }
    for (let i = 1; i < r.bots.length; i++) {
      if (r.bots[i].gun === 0 && r.bots[i - 1].gun === 1) blinkEvents++
    }
  }
  minSpans.sort((a, b) => a - b)
  log('frames=' + data.length + ' blinkEvents=' + blinkEvents
    + ' minSpan=' + (minSpans[0] ?? 'na') + ' p5Span=' + (minSpans[Math.floor(minSpans.length * 0.05)] ?? 'na'))
  // примеры кадров с gun=0 у живого бота на земле
  let shown = 0
  for (const r of data) {
    const bad = r.bots.filter(b => b.gun === 0 && b.sp > 0.5)
    if (bad.length && shown < 8) { log('FRAME ' + JSON.stringify(r)); shown++ }
  }
  // курок: распределение клипов
  const clips = {}
  for (const r of data) for (const b of r.bots) clips[b.clip] = (clips[b.clip] || 0) + 1
  log('clips: ' + JSON.stringify(clips))
  await browser.close()
  log('done')
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
