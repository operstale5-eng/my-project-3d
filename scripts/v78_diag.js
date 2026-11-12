// v78_diag.js — почему gun не найден и видимость ботов
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  page.on('pageerror', e => console.log('PAGEERR:', e.message))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 300; i++) {
    const ok = await page.evaluate(() => {
      const g = window.__gameRef?.current
      return g && g.bots.bots[0] && g.bots.bots[0].mesh.userData.soldier ? true : false
    })
    if (ok) break
    await sleep(300)
  }
  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[0]
    const names = []
    let gun = null, hand = null, anchor = null
    b.mesh.traverse(o => {
      if (/RightHand$/.test(o.name)) { hand = o.name; }
      if (o.name === 'gun') gun = o
      if (o.name === 'handAnchor') anchor = o
      if (o.name) names.push(o.name)
    })
    return {
      soldier: !!b.mesh.userData.soldier,
      gun: !!gun, anchor: !!anchor, handName: hand,
      rightHandLike: names.filter(n => /RightHand/.test(n)).slice(0, 5),
      totalNames: names.length,
      sampleNames: names.slice(0, 12),
      visible: b.mesh.visible,
      state: b.state,
      distanceToPlayer: b.pos.distanceTo(g.player.pos),
      cullDist: g.bots.cullDist,
    }
  })
  console.log(JSON.stringify(r, null, 1))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
