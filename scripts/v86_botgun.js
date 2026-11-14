// v86_botgun.js — ствол СОЛДАТА-БОТА в САЛОНЕ: локальная поза ствола
// (position/rotation/scale) и мировые кисти, 30 кадров, каждый 240 мс.
// Цель: увидеть, ЧТО дёргается — позиция ствола (lookAt по кистям),
// кости самого ствола (mixer) или поза солдата.
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const LOG = '/tmp/v86_sit.log'
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').includes('НАЧАТЬ МАТЧ'))
    if (b) b.click()
  })
  const t0 = Date.now()
  while (Date.now() - t0 < 120000) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase === 'plane')) break
    await sleep(250)
  }
  // ждём свапа в солдаты (~11 c после старта)
  {
    const t0 = Date.now()
    while (Date.now() - t0 < 20000) {
      const st = await page.evaluate(() => {
        const g = window.__gameRef.current
        const b0 = g.bots.bots[0]
        return b0 && b0.mesh.userData && b0.mesh.userData.soldier
      })
      if (st) break
      await sleep(1000)
    }
  }
  log('pre-eval')
  const rows = await page.evaluate(() => {
    const g = window.__gameRef.current
    const bots = g.bots.bots.filter(b => b.mesh && b.mesh.userData && b.mesh.userData.soldier)
    const bot = bots.find(b => b.state === 'inplane' && b.id < 14) || bots[0]
    if (!bot) return [{ err: 'no soldiers', states: g.bots.bots.map(b => b.state).reduce((a, s) => { a[s] = (a[s] || 0) + 1; return a }, {}) }]
    const sa = bot.mesh.userData.soldier
    const gun = sa.gun
    const rh = sa.hands.rHand, lh = sa.hands.lHand
    const rows = []
    const tmp = { x: 0, y: 0, z: 0 }
    const manualBox = (obj) => {
      let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]
      obj.updateMatrixWorld(true)
      obj.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return
        const arr = o.geometry.attributes.position.array
        const e = o.matrixWorld.elements
        const n = arr.length / 3
        for (let k = 0; k < n; k++) {
          const x = arr[k * 3] * e[0] + arr[k * 3 + 1] * e[4] + arr[k * 3 + 2] * e[8] + e[12]
          const y = arr[k * 3] * e[1] + arr[k * 3 + 1] * e[5] + arr[k * 3 + 2] * e[9] + e[13]
          const z = arr[k * 3] * e[2] + arr[k * 3 + 1] * e[6] + arr[k * 3 + 2] * e[10] + e[14]
          if (x < mn[0]) mn[0] = x; if (x > mx[0]) mx[0] = x
          if (y < mn[1]) mn[1] = y; if (y > mx[1]) mx[1] = y
          if (z < mn[2]) mn[2] = z; if (z > mx[2]) mx[2] = z
        }
      })
      return [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]].map(v => Math.round(v * 100) / 100)
    }
    return new Promise(resolve => {
      let i = 0
      const step = () => {
        bot.mesh.updateMatrixWorld(true)
        const wp = (o) => { o.getWorldPosition(tmp); return [Math.round(tmp.x * 100) / 100, Math.round(tmp.y * 100) / 100, Math.round(tmp.z * 100) / 100].join(',') }
        rows.push({
          f: i,
          pos: gun.position.toArray().map(v => Math.round(v * 1000) / 1000).join(','),
          rot: gun.rotation.toArray().map(v => Math.round(v * 1000) / 1000).join(','),
          scl: gun.scale.toArray().map(v => Math.round(v * 1000) / 1000).join(','),
          world: manualBox(gun).join('/'),
          rhW: rh ? wp(rh) : '-',
          lhW: lh ? wp(lh) : '-',
          mixT: sa.gunMixer ? Math.round(sa.gunMixer.time * 100) / 100 : null,
          clip: sa.current,
          wid: bot.weaponId,
        })
        i++
        if (i < 30) setTimeout(() => requestAnimationFrame(step), 240)
        else resolve(rows)
      }
      requestAnimationFrame(step)
    })
  })
  log('post-eval rows=' + (Array.isArray(rows) ? rows.length : 'arr?'))
  for (const r of rows || []) log(JSON.stringify(r))
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
