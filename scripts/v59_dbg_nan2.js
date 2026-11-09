// v59: точная ловля NaN в gunshot — патчим аудио и проверяем каждый кадр
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 300)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(6000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    // патч: ловим не-finite аргументы gunshot
    const reports = []
    const a = g.vehicles.audio
    const origGun = a.gunshot.bind(a)
    a.gunshot = function (cls, dist, dir, sup) {
      if (!isFinite(dist) || !isFinite(dir)) {
        reports.push(`gunshot(${cls}, dist=${dist}, dir=${dir}); playerPos=(${g.bots.playerPos.x},${g.bots.playerPos.y},${g.bots.playerPos.z})`)
      }
      return origGun(cls, isFinite(dist) ? dist : 0, isFinite(dir) ? dir : 0, sup)
    }
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    let nanBots = []
    for (let i = 0; i < 700 && g.player.state !== 'ground'; i++) {
      g.update()
      for (const b of g.bots.bots) {
        if (b.alive && (!isFinite(b.pos.x) || !isFinite(b.pos.y) || !isFinite(b.pos.z))) {
          if (nanBots.length < 5) nanBots.push(`t${i} ${b.name} (${b.pos.x},${b.pos.y},${b.pos.z}) st=${b.state} ffVy=${b.ffVy}`)
        }
      }
      if (!isFinite(g.player.pos.x) || !isFinite(g.player.pos.y) || !isFinite(g.player.pos.z)) {
        if (nanBots.length < 5) nanBots.push(`t${i} PLAYER (${g.player.pos.x},${g.player.pos.y},${g.player.pos.z}) st=${g.player.state}`)
      }
    }
    g.clock.getDelta = orig
    return { reports: reports.slice(0, 6), nanBots: nanBots.slice(0, 6), pState: g.player.state, pPos: `${g.player.pos.x.toFixed(1)},${g.player.pos.y.toFixed(1)},${g.player.pos.z.toFixed(1)}` }
  })
  console.log('GUNSHOT-NaN reports:', JSON.stringify(r.reports, null, 1))
  console.log('NaN positions:', JSON.stringify(r.nanBots, null, 1))
  console.log('player:', r.pState, r.pPos)
  console.log('pageerrors:', errs.slice(0, 3))
  await browser.close()
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
