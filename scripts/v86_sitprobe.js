// v86_sitprobe.js — в салоне: ЧТО двигает габарит ствола бота?
// A) кости СТВОЛА (gunMixer.tick: клип Fire на time=0 стоит в bind
//    позе — не должен двигать), B) кисти СОЛДАТА (sit-клип) → span.
// Телеметрия: локальная поза ствола (position/rotation) у бота 0
// через кадр + габарит + позиции кистей в ЛОКАЛИ бота.
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const LOG = '/tmp/v86_sit.log'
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
    const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').includes('НАЧАТЬ МАТЧ'))
    if (b) b.click()
  })
  await waitFor(page, () => page.evaluate(() => window.__gameRef?.current?.phase === 'plane'))
  await sleep(2500)

  const rows = await page.evaluate(() => {
    const g = window.__gameRef.current
    const bots = g.bots.bots.filter(b => b.mesh && b.mesh.userData && b.mesh.userData.soldier)
    const bot = bots.find(b => b.state === 'inplane' && b.id < 14) || bots.find(b => b.state === 'inplane') || bots[0]
    if (!bot) { return [{ err: 'no inplane soldier', states: g.bots.bots.map(b => b.state).reduce((a, s2) => { a[s2] = (a[s2] || 0) + 1; return a }, {}) }] }
    const sa = bot.mesh.userData.soldier
    const gun = sa.gun
    const rh = sa.hands.rHand, lh = sa.hands.lHand
    const tmp = { x: 0, y: 0, z: 0 }
    const rows = []
    return new Promise(resolve => {
      let i = 0
      const step = () => {
        bot.mesh.updateMatrixWorld(true)
        const p = {}
        for (const ax of ['x', 'y', 'z']) p[ax] = Math.round(gun.position[ax] * 1000) / 1000
        const r = {}
        for (const ax of ['x', 'y', 'z']) r[ax] = Math.round(gun.rotation[ax] * 1000) / 1000
        const wp = (o) => { o.getWorldPosition(tmp); return [Math.round(tmp.x * 100) / 100, Math.round(tmp.y * 100) / 100, Math.round(tmp.z * 100) / 100] }
        const mesh = gun.getObjectByName('merged') || gun.children[0]
        let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]
        gun.traverse(o => {
          if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return
          const arr = o.geometry.attributes.position.array
          const n = arr.length / 3
          for (let k = 0; k < n; k += 5) {
            const x = arr[k * 3], y = arr[k * 3 + 1], z = arr[k * 3 + 2]
            if (x < mn[0]) mn[0] = x; if (x > mx[0]) mx[0] = x
            if (y < mn[1]) mn[1] = y; if (y > mx[1]) mx[1] = y
            if (z < mn[2]) mn[2] = z; if (z > mx[2]) mx[2] = z
          }
        })
        rows.push({
          f: i,
          gunPos: [p.x, p.y, p.z].join(','),
          gunRot: [r.x, r.y, r.z].join(','),
          gunScale: gun.scale.toArray().map(v => Math.round(v * 1000) / 1000).join(','),
          bbox: (mx[0] - mn[0]).toFixed(2) + '/' + (mx[1] - mn[1]).toFixed(2) + '/' + (mx[2] - mn[2]).toFixed(2),
          rhW: rh ? wp(rh).join(',') : '-',
          lhW: lh ? wp(lh).join(',') : '-',
          gunMixTime: sa.gunMixer ? Math.round(sa.gunMixer.time * 1000) / 1000 : null,
          clip: sa.current,
        })
        i++
        if (i < 30) setTimeout(() => requestAnimationFrame(step), 240)
        else resolve(rows)
      }
      requestAnimationFrame(step)
    })
  })
  for (const row of rows) log(JSON.stringify(row))
  log('done ' + rows)
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
