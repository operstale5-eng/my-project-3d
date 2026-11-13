// v79_death_dbg.js — почему хвост смерти не режется: дамп hips-трека
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(15000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 200; i++) {
    const ok = await page.evaluate(() => {
      const g = window.__gameRef?.current
      return g && g.bots.bots[0] && g.bots.bots[0].mesh.userData.soldier ? true : false
    })
    if (ok) break
    await sleep(300)
  }
  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const s = g.bots.bots[0].mesh.userData.soldier
    const clip = s.actions.death.getClip()
    const t = clip.tracks.find(k => k.name === 'mixamorigHips.position')
    if (!t) return { err: 'no hips track', tracks: clip.tracks.length }
    const v = t.values, times = t.times
    let minY = 1e9, maxY = -1e9, minAt = 0
    const N = times.length
    for (let i = 0; i < N; i++) {
      if (v[i * 3 + 1] < minY) { minY = v[i * 3 + 1]; minAt = times[i] }
      if (v[i * 3 + 1] > maxY) maxY = v[i * 3 + 1]
    }
    const samples = []
    for (let i = 0; i < N; i += Math.max(1, Math.floor(N / 24))) {
      samples.push(`${times[i].toFixed(2)}:${v[i * 3 + 1].toFixed(0)}`)
    }
    return {
      dur: +clip.duration.toFixed(2),
      keys: N,
      yFirst: +v[1].toFixed(1),
      yMin: +minY.toFixed(1), yMinAt: +minAt.toFixed(2),
      yMax: +maxY.toFixed(1),
      yLast: +v[(N - 1) * 3 + 1].toFixed(1),
      samples: samples.join(' '),
    }
  })
  console.log(JSON.stringify(r, null, 1))
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
