// v79_tracks.js — инвентаризация треков клипа aim (что в FBX)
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
    const out = {}
    for (const [key, actName] of [['aim', 'aim'], ['walk', 'walk'], ['sit', 'sit'], ['death', 'death']]) {
      const s = g.bots.bots[0].mesh.userData.soldier
      const clip = s.actions[actName].getClip()
      let pos = 0, quat = 0, other = 0, posNames = []
      for (const t of clip.tracks) {
        if (t.name.endsWith('.position')) { pos++; if (pos <= 8) posNames.push(t.name) }
        else if (t.name.endsWith('.quaternion')) quat++
        else other++
      }
      out[key] = {
        dur: +clip.duration.toFixed(2), tracks: clip.tracks.length,
        pos, quat, other, posNames,
      }
    }
    return out
  }).catch(e => ({ err: String(e).slice(0, 150) }))
  console.log(JSON.stringify(r, null, 1))
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
