// v56_probe_wetbot.js — охота на «мокрого бота»:
// свежий матч, зона заморожена, все боты в roam — 8 минут симуляции,
// каждые 5 с ищем ботов в глубокой воде и печатаем диагностику
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 700 && g.player.state !== 'ground'; i++) g.update()
    g.clock.getDelta = orig
    // зона заморожена; игрок спрятан; боты предоставлены сами себе
    g.zone.state = 'final'; g.zone.radius = 9999; g.zone.center.set(0, 0)
    g.zone.updateRed = () => {}
    g.player.pos.set(600, 30, 600)
    window.__wet = []
  })

  // 16 партий × 300 кадров (по 15 с игры) = 4 мин; потом ещё 4 мин
  for (let round = 0; round < 32; round++) {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.1
      for (let i = 0; i < 150; i++) g.update()
      g.clock.getDelta = orig
      g.debugSkipRender = false
      // диагностика мокрых
      const wet = []
      for (const b of g.bots.bots) {
        if (!b.alive) continue
        const ws = window.__waterAt(b.pos.x, b.pos.z)
        if (ws !== null && ws - b.pos.y > 0.5) {
          const terr = window.__terr(b.pos.x, b.pos.z)
          // какой это водоём: озеро / канал / море
          let body = 'море'
          const dx = (b.pos.x + 104) / 35, dz = (b.pos.z - 164) / 39
          if (dx * dx + dz * dz < 1.6) body = 'озеро/чаша'
          if (b.pos.z > 184 && b.pos.z < 204 && b.pos.x > -142 && b.pos.x < -109) body = 'канал/водослив'
          wet.push({
            name: b.name, x: +b.pos.x.toFixed(1), y: +b.pos.y.toFixed(2), z: +b.pos.z.toFixed(1),
            ws, terr: +terr.toFixed(2), state: b.state, body,
            tgt: b.target ? (b.target.name || 'player') : null,
          })
        }
      }
      return { wet, alive: g.bots.aliveCount() }
    })
    if (r.wet.length) {
      console.log(`[${(round * 15)} с игры] ЖИВЫХ ${r.alive}, МОКРЫХ ${r.wet.length}:`)
      for (const w of r.wet) console.log('  ', JSON.stringify(w))
    }
  }
  const fin = await page.evaluate(() => {
    const g = window.__gameRef.current
    let drowned = 0
    const feed = (window.__bf || [])
    return { alive: g.bots.aliveCount() }
  })
  console.log('итог: живых', fin.alive)
  await browser.close()
}

main().catch(e => { console.error('FATAL:', e); process.exit(1) })
