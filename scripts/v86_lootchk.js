// v86_lootchk.js — габариты лежащего лута-оружия (короткая сессия):
// до фикса setScalar(1.0) поверх нормализации ~0.012 раздувал
// анимированные стволы до ~100 м («на всю карту»). Теперь обёртка —
// внешние масштабы безопасны. Замер сразу после старта (лут на земле
// с начала матча), браузер закрывается быстро.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
  page.on('crash', () => console.log('CRASHED'))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').includes('НАЧАТЬ МАТЧ'))
    if (b) b.click()
  })
  {
    const t0 = Date.now()
    while (Date.now() - t0 < 60000) {
      if (await page.evaluate(() => window.__gameRef?.current?.phase === 'plane')) break
      await sleep(250)
    }
  }
  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const out = []
    for (const e of g.loot.entities) {
      if (e.item.kind !== 'weapon') continue
      const wm = e.mesh.children.find(c => (c.name || '').startsWith('weapon_'))
      if (!wm) continue
      let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], cnt = 0
      wm.updateMatrixWorld(true)
      wm.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return
        const arr = o.geometry.attributes.position.array
        const el = o.matrixWorld.elements
        const n = arr.length / 3
        for (let k = 0; k < n; k++) {
          const x = arr[k * 3] * el[0] + arr[k * 3 + 1] * el[4] + arr[k * 3 + 2] * el[8] + el[12]
          const y = arr[k * 3] * el[1] + arr[k * 3 + 1] * el[5] + arr[k * 3 + 2] * el[9] + el[13]
          const z = arr[k * 3] * el[2] + arr[k * 3 + 1] * el[6] + arr[k * 3 + 2] * el[10] + el[14]
          cnt++
          if (x < mn[0]) mn[0] = x; if (x > mx[0]) mx[0] = x
          if (y < mn[1]) mn[1] = y; if (y > mx[1]) mx[1] = y
          if (z < mn[2]) mn[2] = z; if (z > mx[2]) mx[2] = z
        }
      })
      out.push({
        id: e.item.id,
        box: cnt ? [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]].map(v => Math.round(v * 100) / 100).join('/') : null,
        scale: wm.scale.toArray()[0],
      })
      if (out.length >= 8) break
    }
    return out
  })
  console.log(JSON.stringify(r, null, 1))
  await browser.close()
}
main().catch(e => { console.error('FATAL', e.message); process.exit(1) })
