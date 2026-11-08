// v56_probe_trace.js — трассировка перехода бота «сухой → мокрый»:
// опрос каждую игровую секунду; при переходе печатаем снимок:
// состояние, позиция, за рулём ли, таргет, рядом машины.
// Плюс лог всех exitBot (выход бота из машины) с позицией и глубиной.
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
    g.zone.state = 'final'; g.zone.radius = 9999; g.zone.center.set(0, 0)
    g.zone.updateRed = () => {}
    g.player.pos.set(-600, 30, 600) // спрятан на СУШЕ (юго-зап. угол)
    // лог выходов ботов из машин
    window.__exitLog = []
    const vm = g.vehicles
    const origExit = vm.exitBot.bind(vm)
    vm.exitBot = (v, bot) => {
      const ws = window.__waterAt(v.pos.x, v.pos.z)
      window.__exitLog.push({
        bot: bot.name, kind: v.kind,
        x: +v.pos.x.toFixed(1), z: +v.pos.z.toFixed(1),
        ws: ws, terr: +window.__terr(v.pos.x, v.pos.z).toFixed(2),
        hpV: Math.round(v.hp), speed: +v.speed.toFixed(1),
      })
      return origExit(v, bot)
    }
  })

  let t = 0
  for (let round = 0; round < 300; round++) {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      const events = []
      const wet = new Set()
      for (const b of g.bots.bots) if (b.alive) {
        const ws = window.__waterAt(b.pos.x, b.pos.z)
        if (ws !== null && ws - b.pos.y > 0.5) wet.add(b.name)
      }
      const wasWet = window.__wasWet || new Set()
      for (const b of g.bots.bots) {
        if (!b.alive) continue
        const ws = window.__waterAt(b.pos.x, b.pos.z)
        const isWet = ws !== null && ws - b.pos.y > 0.5
        if (isWet && !wasWet.has(b.name)) {
          events.push({
            name: b.name, x: +b.pos.x.toFixed(1), y: +b.pos.y.toFixed(2), z: +b.pos.z.toFixed(1),
            ws, terr: +window.__terr(b.pos.x, b.pos.z).toFixed(2),
            state: b.state, driving: !!b.drivingVehicle,
            tgt: b.target === 'player' ? 'player' : b.target ? (b.target.name || 'bot') : null,
          })
        }
      }
      window.__wasWet = wet
      for (let i = 0; i < 20; i++) g.update() // 1 с игры
      g.clock.getDelta = orig
      g.debugSkipRender = false
      return { events, exits: window.__exitLog.splice(0), alive: g.bots.aliveCount() }
    })
    t += 1
    for (const e of r.events) console.log(`[${t}с] В ВОДУ: ${JSON.stringify(e)}`)
    for (const e of r.exits) console.log(`[${t}с] EXITBOT: ${JSON.stringify(e)}`)
  }
  console.log('done')
  await browser.close()
}

main().catch(e => { console.error('FATAL:', e); process.exit(1) })
