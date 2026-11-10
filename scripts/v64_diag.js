// v64_diag.js — диагностика L1 из v63_live: почему дрон гаснет
// после запуска (active=false при phase=playing, battery=75)
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 300; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }

  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'; p.hp = 100
    p.pos.set(-326, window.__terr(-326, -202) + 2, -202)
    g.zone.outside = () => false
    g.matchTime = 210
  })
  await sleep(2000)

  // перехват всех путей деактивации: подменим recall/despawn на логирующие
  const trace = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const log = []
    const d = g.drone
    const origRecall = d.recall.bind(d)
    d.recall = () => { log.push('recall@' + performance.now().toFixed(0)); return origRecall() }
    // despawn приватный — перехват через дескриптор нельзя; вместо этого
    // поллим active/battery/phase каждые 100 мс
    const p = g.player
    p.inv.drones = 1
    p.inv.droneCharge = 75
    const msg = g.toggleDrone()
    const samples = []
    for (let i = 0; i < 10; i++) {
      await new Promise(r => setTimeout(r, 100))
      samples.push({
        t: i * 100,
        active: d.active,
        bat: +d.battery.toFixed(2),
        phase: g.phase,
        hp: Math.round(p.hp),
        zoneOut: false,
      })
    }
    return { msg, samples, log }
  })
  console.log('msg:', trace.msg)
  console.log('log:', JSON.stringify(trace.log))
  for (const s of trace.samples) console.log(JSON.stringify(s))
  console.log('page errors:', errors.length)
  await browser.close()
}
main().catch(e => { console.error('ERR', e.message); process.exit(1) })
