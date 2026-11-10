// v64_shots.js — аудит «кривых зданий» v64 «ФАСАД»: перечисляем дверные
// полотна (Group в сцене: BoxGeometry w×h×0.09), классифицируем:
//   pw≈1.13 → house/twostory (doorW 1.25), pw≈1.38 → townhouse (doorW 1.5)
//   2-этажность — по плите перекрытия (floorHeight y0+3.3)
//   наружная сторона — по крыльцу-платформе (floorHeight y0+0.18)
// Снимаем: двери (2.14 м), крыльца/козырьки, балконы с балясинами,
// окна с переплётами, фасады городов.
// v64-фикс: sleep был вложенным промисом (внешний resolve не вызывался
// — скрипт вис на первом ожидании); теперь честный таймаут-промис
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

  // ---- цензус дверных полотен + классификация ----
  const doors = await page.evaluate(() => {
    const g = window.__gameRef.current
    const out = []
    for (const c of g.scene.children) {
      if (c.type !== 'Group' || !c.children[0] || !c.children[0].isMesh) continue
      const gp = c.children[0].geometry.parameters
      if (!gp) continue
      // v64: все жилые полотна 2.14 м; ширина: house/twostory 1.13, townhouse 1.38
      if (Math.abs(gp.depth - 0.09) < 0.02 && gp.width > 1.0 && gp.width < 3.3 && gp.height > 1.5 && gp.height < 6) {
        const d = {
          x: +c.position.x.toFixed(1), y: +c.position.y.toFixed(1), z: +c.position.z.toFixed(1),
          rot: +c.rotation.y.toFixed(2), pw: +gp.width.toFixed(2), ph: +gp.height.toFixed(2),
        }
        const horiz = Math.abs(d.rot) < 0.1
        d.perp = horiz ? [0, 1] : [1, 0]
        // наружная сторона: крыльцо-платформа (коллайдер y0..y0+0.18)
        d.out = 1
        for (const s of [1, -1]) {
          const fh = window.__fh(d.x + d.perp[0] * s * 1.0, d.z + d.perp[1] * s * 1.0, d.y + 0.5)
          if (fh > d.y + 0.14) { d.out = s; break }
        }
        // 2-этажность: плита перекрытия y1=3.325 (зонд fy y+5.5 → fh≈3.3);
        // крыша дома y1≈3.9-4.4 (fh>3.8) — не путать с плитой!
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
  const allH = doors.map(d => d.ph)
  console.log(`DOORS total: ${doors.length} | max h: ${Math.max(...allH)} м (двери v64 = 2.14) | twostory: ${doors.filter(d => d.two && !d.townh).length} | townhouse: ${doors.filter(d => d.townh).length} | house: ${doors.filter(d => !d.two && !d.townh).length}`)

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
    await page.screenshot({ path: `download/v64/${name}.jpg`, quality: 84, type: 'jpeg' })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    console.log('shot:', name)
  }
  // фасад двери: камера НАРУЖУ по out*perp
  const doorShot = (d, dist, aimY) =>
    [d.x + d.perp[0] * d.out * dist, d.y + 1.6, d.z + d.perp[1] * d.out * dist, d.x, d.y + aimY, d.z]

  // 1. обзор ЦЕНТРАЛЬНОГО с высоты
  await shot('v64_town_overview', 0, 55, 70, 0, 20, 0)

  // 2. twostory: дверь + фрамуга + окна 2 этажа в ряд
  const two = doors.find(d => d.two && !d.townh)
  if (two) {
    await shot('v64_twostory_door', ...doorShot(two, 9, 2.4))
    await shot('v64_two_south', ...doorShot(two, 16, 3.0))
    // ракурс вдоль фасада (с торца) — читаются фронтоны/труба
    await shot('v64_two_north', two.x + (two.perp[0] ? 0 : two.out * 12), two.y + 1.8, two.z + (two.perp[1] ? 0 : two.out * 12), two.x, two.y + 2.6, two.z)
  } else console.log('нет twostory в цензусе — кадры пропущены')

  // 3. townhouse: фасад с балконом + крупно балясины
  const th = doors.find(d => d.townh)
  if (th) {
    await shot('v64_townhouse_front', ...doorShot(th, 14, 3.2))
    await shot('v64_townhouse_new', ...doorShot(th, 7, 3.6))
  } else console.log('нет townhouse в цензусе — кадры пропущены')

  // 4. house: дверь + крыльцо + козырёк + ставни
  const hs = doors.find(d => !d.two && !d.townh)
  if (hs) {
    await shot('v64_house_door', ...doorShot(hs, 9, 1.8))
    await shot('v64_house_east', ...doorShot(hs, 13, 2.2))
    // второй дом с другой стороны улицы
    const hs2 = doors.find(d => !d.two && !d.townh && d !== hs)
    if (hs2) await shot('v64_house_west', ...doorShot(hs2, 11, 2.0))
  } else console.log('нет house в цензусе — кадры пропущены')

  // 5. деревня ЛУГОВОЕ с высоты
  await shot('v64_lugovoe_overview', -180, 45, -80, -180, 16, -160)

  await browser.close()
  console.log('DONE')
}
main().catch(e => { console.error(e); process.exit(1) })
