// прицельный снимок встречи кабин: ждём |dA−dB| < 6 на разных ветках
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
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.takeDamage = () => 0; g.player.zoneDamage = () => {}
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
    g.matchTime = 60
    const st = document.createElement('style')
    st.textContent = '.snap-hide { display: none !important }'
    document.head.appendChild(st)
    for (const d of document.querySelectorAll('div')) {
      if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
        if (d.parentElement) d.parentElement.classList.add('snap-hide')
      }
    }
  })
  // ждём встречу и снимаем СРАЗУ
  for (let att = 0; att < 200; att++) {
    const met = await page.evaluate(() => {
      const g = window.__gameRef.current
      const cs = g.cable.cabins
      for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
        if (cs[i].side !== cs[j].side && Math.abs(cs[i].d - cs[j].d) < 5) {
          const p = cs[i].mesh.position
          return { x: p.x, y: p.y, z: p.z, d: cs[i].d }
        }
      }
      return null
    })
    if (met) {
      console.log('встреча у d=' + met.d.toFixed(1))
      // камера: 28 м южнее и 10 м ниже точки встречи, смотрим на север (yaw 0 → взгляд (0,−1))
      await page.evaluate(([x, y, z]) => {
        const g = window.__gameRef.current
        const pl = g.player
        pl.pos.set(x - 26, y - 2, z + 20); pl.vel.set(0, 0, 0)
        pl.state = 'ground'; pl.grounded = true
        pl.yaw = Math.atan2(-(x - (x - 26)), -(z - (z + 20))) // взгляд на кабину
        pl.pitch = 0.02; pl.freeYaw = 0
        g.update()
      }, [met.x, met.y, met.z])
      await sleep(350)
      await page.screenshot({ path: '/tmp/v39/20_cable_meet_now.jpg', type: 'jpeg', quality: 88 })
      console.log('снимок: 20_cable_meet_now')
      // второй ракурс — сбоку с трассы
      await page.evaluate(([x, y, z]) => {
        const g = window.__gameRef.current
        const pl = g.player
        pl.pos.set(x + 34, y - 6, z + 6); pl.vel.set(0, 0, 0)
        pl.state = 'ground'; pl.grounded = true
        pl.yaw = Math.atan2(-(x - (x + 34)), -(z - (z + 6)))
        pl.pitch = 0.06; pl.freeYaw = 0
        g.update()
      }, [met.x, met.y, met.z])
      await sleep(350)
      await page.screenshot({ path: '/tmp/v39/21_cable_meet_side.jpg', type: 'jpeg', quality: 88 })
      console.log('снимок: 21_cable_meet_side')
      break
    }
    await sleep(250)
  }
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
