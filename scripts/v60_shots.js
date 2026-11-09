// v60_shots.js — визуальная верификация после оптимизаций:
// купол/город/парк/остров/ГЭС/ночь — VLM проверит, что мир цел
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const SHOTS = [
  { name: 'парк_аттракционы', x: 140, z: 473, yaw: 0.29, pitch: 0 },
  { name: 'город_панорама', x: 0, z: 0, yaw: 0.8, pitch: -0.05 },
  { name: 'остров_карась', x: -110, z: 203, yaw: 1.2, pitch: -0.05 },
  { name: 'гэс_плотина', x: -110, z: 250, yaw: 3.6, pitch: -0.03 },
  { name: 'милбаза_двор', x: 430, z: -460, yaw: 2.4, pitch: -0.02 },
  { name: 'аэродром', x: 520, z: -60, yaw: -0.5, pitch: -0.05 },
]

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'
    p.hp = 100
    g.windOn = false
  })
  require('fs').mkdirSync('download/v60', { recursive: true })
  for (const s of SHOTS) {
    await page.evaluate(async s => {
      const g = window.__gameRef.current
      const p = g.player
      p.pos.set(s.x, window.__terr(s.x, s.z) + 1.7, s.z)
      p.yaw = s.yaw; p.pitch = s.pitch
      g.debugSkipRender = false
      await new Promise(res => setTimeout(res, 1400))
    }, s)
    await page.screenshot({ path: `download/v60/v60_${s.name}.png` })
    console.log('снимок:', s.name)
  }
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
