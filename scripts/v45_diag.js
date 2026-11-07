// v45_diag.js — диагностика POV райдера: что за «чёрный меш слева»?
// Рейкасты из глаза райдера верхней кабинки по сетке направлений
// (влево-вниз от центра взгляда), печать мешей/материалов/дистанций.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 250; i++) {
    if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
    await sleep(300)
  }
  const out = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    // посадить райдера в кабинку 0 и поднять наверх (как в v45_live)
    const pa = g.world.parkAnim
    pa.wheelSpin = 0
    pa.wheel.rotation.z = -Math.PI / 2
    for (const gd of pa.gondolas) gd.rotation.z = Math.PI / 2
    pa.wheel.updateMatrixWorld(true)
    const seat = g.rides.gondolaSeat(0, g.player.pos.clone())
    g.player.pos.set(seat.x, 9.2, seat.z)
    g.player.state = 'ground'; g.player.grounded = true
    g.interact()
    pa.wheel.rotation.z = Math.PI / 2
    for (const gd of pa.gondolas) gd.rotation.z = -Math.PI / 2
    // взгляд как в снимке v45_wheel_top_pov
    g.player.yaw = Math.PI + 0.3
    g.player.pitch = -0.45
    g.player.freeYaw = 0; g.player.freePitch = 0
    g.update()
    // сетка рейкастов вокруг взгляда: yaw ± 0.9, pitch -0.1..-0.8
    const eye = g.player.pos.clone()
    eye.y += 1.05   // crouch-глаз
    const res = []
    const THREE = {}   // используем собственный конструктор направлений
    for (let dy = -0.9; dy <= 0.9; dy += 0.3) {
      for (let dp = -0.8; dp <= -0.05; dp += 0.25) {
        const yaw = Math.PI + 0.3 + dy, pitch = dp
        const dir = new g.player.pos.constructor(
          -Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
        const ray = new g.scene.children.constructor
        // THREE.Raycaster недоступен напрямую — возьмём из бандла через scene
        const raycaster = new (Object.getPrototypeOf(g.scene).constructor.Raycaster
          ? Object.getPrototypeOf(g.scene).constructor.Raycaster
          : null)
        res.push({ dy, dp, note: 'raycaster-unavailable' })
      }
    }
    return { eye: { x: eye.x, y: eye.y, z: eye.z }, res: res.slice(0, 1), playerYaw: g.player.yaw }
  })
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
