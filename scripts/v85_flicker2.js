// v85_flicker2.js — точный захват: обёртка g.update() пишет ПОСЛЕ КАЖДОГО
// кадра: gun.visible/span/clip ботов, char, calls; + мини-кадры 128x72 →
// дифы между соседними кадрами (мерцание = большие дифы у стоячих пикселей).
// Боты ИДУТ (движение — как в реальном матче).
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const LOG = '/tmp/v85_flicker2.log'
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
  const errors = []
  page.on('pageerror', e => errors.push('PAGE: ' + e.message))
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
    g.player.yaw = 0; g.player.pitch = -0.05
    let k = 0
    for (const b of g.bots.bots) {
      if (!b.alive) continue
      if (k >= 3) { b.pos.set(t.x + 300, 60, t.z + 300); b.waypoint = null; continue }
      const d = 8 + k * 5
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
  await sleep(800)

  // ---- инструментированный захват 80 кадров ----
  const data = await page.evaluate(() => {
    const g = window.__gameRef.current
    const cv = g.renderer.domElement
    const origUpdate = g.update.bind(g)
    const rec = { rows: [], pix: [] }
    const grabPix = () => {
      const c = document.createElement('canvas')
      c.width = 128; c.height = 72
      const cx = c.getContext('2d')
      cx.drawImage(cv, 0, 0, cv.width, cv.height, 0, 0, 128, 72)
      return cx.getImageData(0, 0, 128, 72).data
    }
    g.update = () => {
      const r = origUpdate()
      // боты в радиусе 40 м: видим только их
      const bots = []
      for (const b of g.bots.bots) {
        const d = Math.hypot(b.pos.x - g.player.pos.x, b.pos.z - g.player.pos.z)
        if (d > 45) continue
        const sa = b.mesh.userData.soldier
        bots.push({
          d: Math.round(d), st: (b.state || '').slice(0, 5),
          gun: sa?.gun?.visible ? 1 : 0, clip: sa?.current ?? '-',
          vis: b.mesh.visible ? 1 : 0,
        })
      }
      const ca = g.playerCharAnim
      const ch = g.playerChar
      rec.rows.push({
        f: rec.rows.length,
        calls: g.renderer.info.render.calls,
        bots,
        char: {
          vis: ch?.visible ? 1 : 0, gun: ca?.gun?.visible ? 1 : 0,
          clip: ca?.current ?? '-', vm: g.player.viewModel.visible ? 1 : 0,
        },
        fps: Math.round(g.fpsAvg),
      })
      rec.pix.push(grabPix())
      return r
    }
    // держим ботов в движении: waypoint всё время чуть впереди игрока
    const wpTimer = setInterval(() => {
      for (const b of g.bots.bots) {
        const d = Math.hypot(b.pos.x - g.player.pos.x, b.pos.z - g.player.pos.z)
        if (d > 45) continue
        b.state = 'ground'
        b.waypoint = { x: g.player.pos.x + (Math.random() - 0.5) * 20, z: g.player.pos.z - 15 }
      }
    }, 700)
    return new Promise(resolve => {
      let n = 0
      const step = () => {
        n++
        if (n < 80) requestAnimationFrame(step)
        else {
          clearInterval(wpTimer)
          g.update = origUpdate
          // дифы соседних кадров по 3 зонам: верх(небо), центр(боты), низ(тело/вьюмодель)
          const zones = { top: [4, 16], mid: [26, 46], bot: [50, 68] }
          const out = {}
          for (const [zn, ys] of Object.entries(zones)) {
            const diffs = []
            for (let i = 1; i < rec.pix.length; i++) {
              const a = rec.pix[i - 1], b = rec.pix[i]
              let s = 0, cnt = 0
              for (let y = ys[0]; y < ys[1]; y++)
                for (let x = 16; x < 112; x++) {
                  const j = (y * 128 + x) * 4
                  const d0 = Math.abs(a[j] - b[j]) + Math.abs(a[j + 1] - b[j + 1]) + Math.abs(a[j + 2] - b[j + 2])
                  if (d0 > 30) cnt++
                  s += d0
                }
              diffs.push({ avg: Math.round(s / ((ys[1] - ys[0]) * 96 * 3)), hot: cnt })
            }
            out[zn] = diffs
          }
          resolve({ rows: rec.rows.slice(0, 80), diffs: out })
        }
      }
      requestAnimationFrame(step)
    })
  })
  // лог строк
  for (const r of data.rows) {
    log(JSON.stringify(r))
  }
  const dsum = z => data.diffs[z].map(d => d.avg).join(',')
  const dh = z => data.diffs[z].map(d => d.hot).join(',')
  log('\nDIFF top avg: ' + dsum('top'))
  log('DIFF top hot: ' + dh('top'))
  log('DIFF mid avg: ' + dsum('mid'))
  log('DIFF mid hot: ' + dh('mid'))
  log('DIFF bot avg: ' + dsum('bot'))
  log('DIFF bot hot: ' + dh('bot'))
  await page.screenshot({ path: `${OUT}/fp_probe2.png` })
  log('errors: ' + JSON.stringify(errors.slice(0, 5)))
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
