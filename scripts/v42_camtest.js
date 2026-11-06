// v42_camtest.js — контролируемый эксперимент: телепорт на 15 м и 200 м,
// дамп состояния/кватерниона камеры в момент снимка + пиксель-класс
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
  const st0 = await page.evaluate(() => window.__gameRef.current.player.state)
  console.log('статус после ожидания:', st0)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4500 }
    g.matchTime = 60
  })

  const look = (cx, cy, cz, tx, ty, tz) => page.evaluate(
    ([cx, cy, cz, tx, ty, tz]) => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.pos.set(cx, cy, cz); pl.vel.set(0, 0, 0)
      pl.state = 'ground'; pl.grounded = true
      const dx = tx - cx, dz = tz - cz
      pl.yaw = Math.atan2(-dx, -dz)
      pl.pitch = -Math.atan2(ty - cy, Math.hypot(dx, dz))
      pl.freeYaw = 0
      g.update()
    }, [cx, cy, cz, tx, ty, tz])

  const dump = () => page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    const m = g.camera.matrixWorld.elements
    // локальная -Z оси камеры в мировых координатах = направление взгляда
    const dir = [-m[8], -m[9], -m[10]]
    return {
      state: pl.state, y: +pl.pos.y.toFixed(1), pitch: +pl.pitch.toFixed(1),
      camY: +g.camera.position.y.toFixed(1),
      camDir: [dir[0].toFixed(2), dir[1].toFixed(2), dir[2].toFixed(2)],
    }
  })

  // эксперимент A: 15 м над центром (140,140), взгляд вниз 45°
  const tH = await page.evaluate(() => window.__terr(140, 140))
  await look(140, tH + 15, 140, 155, tH, 125)
  await sleep(1500)
  console.log('A (15 м):', JSON.stringify(await dump()))
  await page.screenshot({ path: '/tmp/v42/camA.jpg', type: 'jpeg', quality: 85 })

  // эксперимент B: 200 м, питч −65° (как в сетке)
  await look(140, tH + 200, 140, 140, tH, 50)
  await sleep(1500)
  console.log('B (200 м):', JSON.stringify(await dump()))
  await page.screenshot({ path: '/tmp/v42/camB.jpg', type: 'jpeg', quality: 85 })

  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
