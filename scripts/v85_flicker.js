// v85_flicker.js — найти «мерцание» ботов и персонажа игрока.
// Метод: RAF крутится; серия быстрых скриншотов подряд = случайные
// кадры. Диф пикселей в зоне ботов против фона; + телеметрия
// переключений visible (оружие в руках, mesh, playerChar) по кадрам.
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const LOG = '/tmp/v85_flicker.log'
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')
const OUT = '/home/z/my-project/download/v85'
try { fs.mkdirSync(OUT, { recursive: true }) } catch {}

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
  await waitFor(page, () => page.evaluate(() => !!document.querySelector('button')))
  await sleep(25000)
  await page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')]
    const b = btns.find(x => (x.textContent || '').includes('НАЧАТЬ МАТЧ'))
    if (b) b.click()
  })
  await waitFor(page, () => page.evaluate(() => window.__gameRef?.current?.phase === 'plane' || window.__gameRef?.current?.phase === 'playing'))
  await waitFor(page, () => page.evaluate(() => window.__gameRef?.current?.phase === 'plane'))
  await sleep(2500)
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  await waitFor(page, () => page.evaluate(() => window.__gameRef.current.player.state === 'ground'), 240000)
  await waitFor(page, () => page.evaluate(() => window.__gameRef.current.playerChar ? true : false), 60000)
  log('landed, playerChar ok')
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.zone.timer = 99999
    const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
    g.player.pos.set(t.x, 2.2, t.z)
    g.player.setState('ground')
    g.player.yaw = 0; g.player.pitch = -0.05
    // три бота прямо перед игроком (yaw=0 → лицо в −Z): 7/11/15 м
    let k = 0
    for (const b of g.bots.bots) {
      if (!b.alive) continue
      if (k >= 3) { b.pos.set(t.x + 300, 60, t.z + 300); b.waypoint = null; continue }
      const d = 7 + k * 4
      b.pos.set(t.x, 2.2, t.z - d)
      b.yaw = 0
      b.state = 'ground'
      b.hp = 100
      b.waypoint = { x: t.x, z: t.z - 1 }
      k++
    }
    g.player.inv.slots[0] = { weaponId: 'm416', mag: 30, att: [] }
    g.player.inv.activeSlot = 0
    g.player.inv.ammo['556'] = 180
  })
  const raf = await page.evaluate(() => new Promise(res => {
    let tick = false
    requestAnimationFrame(() => { tick = true })
    setTimeout(() => res({ tick, hidden: document.hidden, phase: window.__gameRef.current.phase }), 400)
  }))
  log('RAF ' + JSON.stringify(raf))
  await sleep(1500)

  // ---- телеметрия: читаем видимости 6 раз с интервалом ~1 кадр ----
  for (let s = 0; s < 6; s++) {
    const tele = await page.evaluate(() => {
      const g = window.__gameRef.current
      const out = { cam: g.camMode, bots: [], all: g.bots.bots.length, char: {}, calls: g.renderer.info.render.calls }
      for (const b of g.bots.bots) {
        const sa = b.mesh.userData.soldier
        out.bots.push({
          vis: b.mesh.visible ? 1 : 0, st: (b.state || '?').slice(0, 6),
          gun: sa?.gun?.visible ? 1 : 0, clip: sa?.current ?? '-',
          d: Math.round(Math.hypot(b.pos.x - g.player.pos.x, b.pos.z - g.player.pos.z)),
        })
      }
      const ch = g.playerChar, ca = g.playerCharAnim
      if (ch && ca) {
        out.char.visible = ch.visible
        out.char.clip = ca.current
        out.char.gun = ca.gun?.visible ? 1 : 0
        out.char.heads = g.playerCharHeads.map(h => h.visible ? 1 : 0).join('')
        out.char.vm = g.player.viewModel.visible ? 1 : 0
      }
      return out
    })
    log('TELE' + s + ' ' + JSON.stringify(tele))
    await sleep(120)
  }

  // ---- серия быстрых скриншотов = случайные кадры ----
  const shots = []
  for (let i = 0; i < 12; i++) {
    const p = `${OUT}/f${String(i).padStart(2, '0')}.png`
    await page.screenshot({ path: p })
    shots.push(p)
  }
  log('shots done')

  // ---- дифы пикселей: зона ботов (центр-верх) против неба (верх) ----
  const diffs = await page.evaluate(async () => 'skip').catch(() => 'skip')
  log('diff stage: ' + diffs)

  // ---- второй заход: снять кадры в страницу и продифать в JS ----
  const seq = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const cv = g.renderer.domElement
    const grab = () => {
      const c = document.createElement('canvas')
      c.width = 256; c.height = 144
      const cx = c.getContext('2d')
      cx.drawImage(cv, 0, 0, cv.width, cv.height, 0, 0, 256, 144)
      return cx.getImageData(0, 0, 256, 144).data
    }
    // RAF крутится: копим 40 кадров с максимальной скоростью
    const frames = []
    return new Promise(resolve => {
      let n = 0
      const step = () => {
        frames.push(grab())
        n++
        if (n < 40) requestAnimationFrame(step)
        else {
          // диф: центральная полоса (боты) и верх (небо)
          const diffsMid = [], diffsSky = []
          const midY = [40, 100], skyY = [2, 20]
          const zone = (a, b, ys) => {
            let s = 0
            for (let y = ys[0]; y < ys[1]; y++)
              for (let x = 64; x < 192; x++) {
                const i = (y * 256 + x) * 4
                s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])
              }
            return s / ((ys[1] - ys[0]) * 128 * 3)
          }
          for (let i = 1; i < frames.length; i++) {
            diffsMid.push(zone(frames[i - 1], frames[i], midY))
            diffsSky.push(zone(frames[i - 1], frames[i], skyY))
          }
          resolve({
            mid: diffsMid.map(v => Math.round(v)).join(','),
            sky: diffsSky.map(v => Math.round(v)).join(','),
          })
        }
      }
      requestAnimationFrame(step)
    })
  })
  log('SEQDIFF mid=' + seq.mid)
  log('SEQDIFF sky=' + seq.sky)
  await page.screenshot({ path: `${OUT}/fp_final.png` })
  log('errors: ' + JSON.stringify(errors.slice(0, 6)))
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
