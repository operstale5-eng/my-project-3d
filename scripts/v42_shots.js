// ============================================================
// v42_shots.js — витринные снимки ФАУНЫ для README:
//  стадо оленей, кабан, охота (хитмаркер + дичь на земле)
// Запуск: node scripts/v42_shots.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/tmp/v42s'
fs.rmSync(OUT, { recursive: true, force: true })
fs.mkdirSync(OUT, { recursive: true })

async function setup(page) {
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
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4500 }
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
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => errors.push(String(e).slice(0, 200)))
  await setup(page)
  await sleep(600)

  await page.evaluate(() => {
    window.__camWatch = null
    window.__camTimer = setInterval(() => {
      const w = window.__camWatch
      const g = window.__gameRef.current
      if (!w || !g) return
      const pl = g.player
      pl.pos.set(w.x, w.y, w.z); pl.vel.set(0, 0, 0)
      pl.state = 'ground'; pl.grounded = true
      pl.yaw = w.yaw; pl.pitch = w.pitch
      pl.freeYaw = 0; pl.freePitch = 0
      if (w.hold) return // не двигаем игрока
    }, 33)
  })

  const look = (cx, cy, cz, tx, ty, tz) => page.evaluate(
    ([cx, cy, cz, tx, ty, tz]) => {
      const dx = tx - cx, dz = tz - cz
      const pitch = Math.atan2(ty - cy, Math.hypot(dx, dz))
      const yaw = Math.atan2(-dx, -dz)
      window.__camWatch = { x: cx, y: cy, z: cz, yaw, pitch, hold: true }
      window.__gameRef.current.update()
    }, [cx, cy, cz, tx, ty, tz])

  const snap = async n => {
    await sleep(900)
    await page.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 90 })
    console.log('снимок: ' + n)
  }

  // ---- 1. стадо оленей (с 35 м — спокойны) ----
  const herd = await page.evaluate(() => {
    const f = window.__gameRef.current.fauna
    const d = f.animals.find(a => a.kind === 'deer' && a.alive && a.state !== 'flee')
    return d ? { x: d.pos.x, y: d.pos.y, z: d.pos.z } : null
  })
  if (herd) {
    await look(herd.x + 24, herd.y + 2.2, herd.z + 24, herd.x, herd.y + 1.2, herd.z)
    await snap('42_deer_herd')
  }

  // ---- 2. кабан у леса ----
  const boar = await page.evaluate(() => {
    const f = window.__gameRef.current.fauna
    const b = f.animals.find(a => a.kind === 'boar' && a.alive && a.state !== 'flee')
    return b ? { x: b.pos.x, y: b.pos.y, z: b.pos.z } : null
  })
  if (boar) {
    await look(boar.x + 16, boar.y + 2.0, boar.z + 16, boar.x, boar.y + 0.6, boar.z)
    await snap('42_boar')
  }

  // ---- 3. ОХОТА: прицел на оленя, выстрел, хитмаркер/дичь ----
  {
    // КАР-98 (одна пуля — труп). Прицел и ВЫСТРЕЛ в одном тике:
    // олень бродит (1.5 м/с) — за 0.5 с паузы уходит из прицела
    const placed = await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      const f = g.fauna
      const V = pl.pos.constructor
      const e = g.loot.spawn({ kind: 'weapon', id: 'kar98', amount: 0, weaponDef: null, mag: 5 }, pl.pos.x, pl.pos.y + 0.2, pl.pos.z)
      pl.pickup(e, g.loot)
      const d = f.animals.find(a => a.kind === 'deer' && a.alive && a.state !== 'flee')
      if (!d) return false
      const R = 20
      for (let k = 0; k < 24; k++) {
        const ang = (k / 24) * Math.PI * 2
        const eyeY = d.pos.y + 0.9 * d.scale + 1.66
        const eye = new V(d.pos.x + Math.sin(ang) * R, eyeY, d.pos.z + Math.cos(ang) * R)
        const dir = new V(d.pos.x - eye.x, d.pos.y + 0.9 * d.scale - eyeY, d.pos.z - eye.z).normalize()
        const wall = window.__rc(eye, dir, R)
        if (wall && wall.dist < R - 1.5) continue
        const fa = f.raycastHit(eye, dir, R + 5)
        if (!fa || fa.animal !== d) continue
        // ставим игрока по этому углу и СРАЗУ стреляем
        pl.pos.set(eye.x, eye.y - 1.66, eye.z); pl.vel.set(0, 0, 0)
        pl.state = 'ground'; pl.grounded = true
        pl.yaw = Math.atan2(-dir.x, -dir.z)
        pl.pitch = Math.asin(dir.y)
        pl.freeYaw = 0; pl.freePitch = 0
        g.update()
        window.__huntWatch = { x: eye.x - 1.66, y: eye.y, z: eye.z - 1.66, yaw: pl.yaw, pitch: pl.pitch }
        const fired = pl.tryFire()
        window.__fired = fired
        return true
      }
      return false
    })
    console.log('угол охоты найден:', placed, 'выстрел:', await page.evaluate(() => window.__fired))
    if (placed) {
      await sleep(1800)
      await snap('42_hunt_kill')
      const info = await page.evaluate(() => {
        const g = window.__gameRef.current
        return {
          dead: g.fauna.animals.filter(a => !a.alive).length,
          lootMeat: g.loot.entities.filter(e => e.item.kind === 'heal' && e.item.id === 'meat').length,
        }
      })
      console.log('охота:', JSON.stringify(info))
    }
  }

  console.log(`ошибок страницы: ${errors.length}`)
  for (const e of errors) console.log('  ' + e)
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
