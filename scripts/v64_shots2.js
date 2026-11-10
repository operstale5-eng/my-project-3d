// v64_shots2.js — ПРИЦЕЛЬНЫЕ БЛИЖНИЕ снимки для VLM-дефектовки v64:
// двери/окна/крыльца/балконы с 3.5-5 м (дальний план VLM путал).
// Цензус дверей как в v64_shots.js; съёмка: дверь+крыльцо, окно+импосты,
// балкон+балясины крупно, звонница крупно (проверка «гигантской двери»)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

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
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'
    p.hp = 100
    p.pos.set(0, window.__terr(0, 0) + 30, 0)
    g.debugSkipRender = true
    g.matchTime = 210
  })
  await sleep(2500)

  const doors = await page.evaluate(() => {
    const g = window.__gameRef.current
    const out = []
    for (const c of g.scene.children) {
      if (c.type !== 'Group' || !c.children[0] || !c.children[0].isMesh) continue
      const gp = c.children[0].geometry.parameters
      if (!gp) continue
      if (Math.abs(gp.depth - 0.09) < 0.02 && gp.width > 1.0 && gp.width < 3.3 && gp.height > 1.5 && gp.height < 6) {
        const d = { x: c.position.x, y: c.position.y, z: c.position.z, rot: c.rotation.y, pw: gp.width, ph: gp.height }
        const horiz = Math.abs(d.rot) < 0.1
        d.perp = horiz ? [0, 1] : [1, 0]
        d.out = 1
        for (const s of [1, -1]) {
          const fh = window.__fh(d.x + d.perp[0] * s * 1.0, d.z + d.perp[1] * s * 1.0, d.y + 0.5)
          if (fh > d.y + 0.14) { d.out = s; break }
        }
        d.two = false
        for (const s of [1, -1]) {
          const fh = window.__fh(d.x + d.perp[0] * s * 2.2, d.z + d.perp[1] * s * 2.2, d.y + 5.5)
          if (fh > d.y + 3.0 && fh < d.y + 3.7) { d.two = true; break }
        }
        d.townh = d.pw > 1.3
        out.push(d)
      }
    }
    return out
  })

  await page.evaluate(() => {
    const c = document.querySelector('canvas')
    Object.defineProperty(document, 'pointerLockElement', { get: () => c, configurable: true })
    document.dispatchEvent(new Event('pointerlockchange'))
  })

  const shot = async (name, px, py, pz, tx, ty, tz) => {
    await page.evaluate(({ px, py, pz, tx, ty, tz }) => {
      const g = window.__gameRef.current, p = g.player
      p.pos.set(px, py, pz)
      const dx = tx - px, dz = tz - pz, dy = ty - py
      p.yaw = Math.atan2(-dx, -dz)
      p.pitch = -Math.atan2(dy, Math.hypot(dx, dz))
      g.debugSkipRender = false
    }, { px, py, pz, tx, ty, tz })
    await sleep(2800)
    await page.screenshot({ path: `download/v64/${name}.jpg`, quality: 88, type: 'jpeg' })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    console.log('shot:', name)
  }
  const doorShot = (d, dist, aimY) =>
    [d.x + d.perp[0] * d.out * dist, d.y + 1.6, d.z + d.perp[1] * d.out * dist, d.x, d.y + aimY, d.z]

  // 1. дом: дверь+крыльцо ВУПОР (3.6 м) — наличники/полотно/фрамуга
  const hs = doors.find(d => !d.two && !d.townh)
  if (hs) await shot('v64_house_close', ...doorShot(hs, 3.6, 1.5))
  // 2. дом: окно с импостами крупно — окно на ДОРОЖНОЙ стене в ±2 м
  // от двери (ряд окон: cx ± max(w/4, 1.55)), камера наружу 3.2 м
  if (hs) {
    const wallX = hs.perp[0] === 0, sgn = -1
    const wx = wallX ? hs.x + sgn * 2.0 : hs.x, wz = wallX ? hs.z : hs.z + sgn * 2.0
    await shot('v64_win_close', wx + hs.perp[0] * hs.out * 3.2, hs.y + 2.4, wz + hs.perp[1] * hs.out * 3.2, wx, hs.y + 2.4, wz)
  }
  // 3. twostory: фасад вупор — дверь+фрамуга+окна 2 эт.
  const two = doors.find(d => d.two && !d.townh)
  if (two) await shot('v64_two_close', ...doorShot(two, 4.2, 2.2))
  // 4. townhouse: балкон КРУПНО (4.5 м, прицел в плиту) — балясины/плита/створки
  const th = doors.find(d => d.townh)
  if (th) await shot('v64_balc_close', ...doorShot(th, 4.5, 3.4))

  // 5. звонница часовни крупно: столбы/шатёр/колокол — «гигантская дверь»?
  await shot('v64_belfry_close', 361.5, 11.5 + 1.7, 40.5, 361.5, 14.6, 35.5)
  // 6. часовня: крыльцо/дверь/окна-арки вупор
  await shot('v64_chapel_close', 370, 11.5 + 1.9, 34.2, 370, 13.6, 27.6)

  await browser.close()
  console.log('DONE')
}
main().catch(e => { console.error(e); process.exit(1) })
