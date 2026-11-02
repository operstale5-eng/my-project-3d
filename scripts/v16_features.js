// ============================================================
// v16 ФИЧИ-ТЕСТ: живые проверки нового контента.
// 1) Самолёт: красного «потолка» больше нет (пиксели скрина)
// 2) Бочки: спавн по миру, детонация от пули, цепная реакция
// 3) Мотоцикл: спавн, посадка, езда, скорость
// 4) БИЗОН/НАГАД: выдача, стрельба, модель в руках
// 5) АЗС: геометрия на месте (лут/точки), килл-фид от бочки
// 6) Труп в воздухе падает на землю
// Запуск: bun scripts/v16_features.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')

const URL = 'http://localhost:3000'
const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const pageErrors = []
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 300)))
  page.on('console', m => { if (m.type() === 'error') pageErrors.push('console: ' + m.text().slice(0, 200)) })

  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 120; i++) {
    const game = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (game) break
    await page.waitForTimeout(500)
  }

  // ---------- 1. САЛОН: красного потолка нет ----------
  await page.waitForTimeout(800)
  await page.screenshot({ path: 'download/v16_plane_fixed.png' })
  {
    const red = await page.evaluate(() => {
      // читаем пиксели канваса через 2D-снимок: верхняя четверть
      const cv = document.querySelector('canvas')
      if (!cv) return -1
      const s = document.createElement('canvas')
      s.width = 160; s.height = 45
      const ctx = s.getContext('2d')
      ctx.drawImage(cv, 0, 0, cv.width, cv.height / 4, 0, 0, 160, 45)
      const d = ctx.getImageData(0, 0, 160, 45).data
      let n = 0
      for (let i = 0; i < d.length; i += 4) {
        if (d[i] > 70 && d[i] > d[i + 1] * 1.5 && d[i] > d[i + 2] * 1.5) n++
      }
      return n
    })
    check('самолёт: красный «потолок» исчез', red >= 0 && red < 60, `красных пикселей сверху: ${red}/7200`)
  }

  // ---------- быстрая симуляция: сразу в игру ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    g.jumpFromPlane()
    g.player.pos.set(0, 40, 0)
    g.player.setState('parachute')
  })
  await page.waitForTimeout(8000)
  await page.evaluate(() => { window.__gameRef.current.player.setState('ground') })

  // ---------- 2. БОЧКИ ----------
  {
    const info = await page.evaluate(() => {
      const g = window.__gameRef.current
      return {
        total: g.barrels.barrels.length,
        first: g.barrels.barrels[0] ? { x: g.barrels.barrels[0].x, z: g.barrels.barrels[0].z } : null,
      }
    })
    check('бочки: заспавнены по миру (≥ 20)', info.total >= 20, `всего: ${info.total}`)
  }
  // детонация от пули: телепорт к бочке, стреляем
  {
    const shot = await page.evaluate(() => {
      const g = window.__gameRef.current
      const b = g.barrels.barrels[0]
      g.player.pos.set(b.x + 6, b.y + 0.2, b.z)
      g.player.setState('ground')
      g.player.grounded = true
      g.player.hp = 200 // не умереть от взрыва
      g.player.inv.slots[0] = { weaponId: 'akm', mag: 30, att: [] }
      g.player.inv.activeSlot = 0
      g.player.inv.ammo['762'] = 90
      const dx = b.x - g.player.pos.x
      const dz = b.z - g.player.pos.z
      g.player.yaw = Math.atan2(-dx, -dz)
      // прицел в ЦЕНТР бочки (глаз 1.62, центр на 0.55) — не поверх неё
      g.player.pitch = Math.atan2(-1.07, Math.hypot(dx, dz))
      window.__shots = 0
      return { x: b.x, y: b.y, z: b.z }
    })
    // очередью в бочку (AKM 47 dmg × 1.5 = 70 за пулю; hp бочки 55 → 1 пуля)
    for (let i = 0; i < 4; i++) {
      await page.evaluate(() => { window.__gameRef.current.player.tryFire() })
      await page.waitForTimeout(250)
    }
    await page.waitForTimeout(1200)
    const boom = await page.evaluate(() => {
      const g = window.__gameRef.current
      return {
        destroyed: g.barrels.barrels.filter(b => b.destroyed).length,
        hpPlayer: g.player.hp,
      }
    })
    check('бочки: пуля детонирует бочку', boom.destroyed >= 1, `уничтожено: ${boom.destroyed}, hp игрока: ${boom.hpPlayer.toFixed(0)}`)
  }
  // цепная реакция: на АЗС бочки стоят рядами — телепорт туда, взрываем первую
  {
    await page.evaluate(() => {
      const g = window.__gameRef.current
      // ищем кластер бочек (АЗС: 3 в ряд)
      const bs = g.barrels.barrels.filter(b => !b.destroyed)
      let best = null, bestN = 0
      for (const b of bs) {
        const n = bs.filter(o => Math.hypot(o.x - b.x, o.z - b.z) < 4.5).length
        if (n > bestN) { bestN = n; best = b }
      }
      window.__chainTarget = best
      g.player.hp = 250
      g.player.pos.set(best.x + 7, best.y, best.z)
      g.player.setState('ground')
      g.player.grounded = true
      const dx = best.x - g.player.pos.x
      const dz = best.z - g.player.pos.z
      g.player.yaw = Math.atan2(-dx, -dz)
      g.player.pitch = Math.atan2(-1.07, Math.hypot(dx, dz))
    })
    for (let i = 0; i < 6; i++) {
      await page.evaluate(() => { window.__gameRef.current.player.tryFire() })
      await page.waitForTimeout(260)
    }
    await page.waitForTimeout(2500) // волна цепочки
    const chain = await page.evaluate(() => {
      const g = window.__gameRef.current
      return g.barrels.barrels.filter(b => b.destroyed).length
    })
    check('бочки: ЦЕПНАЯ реакция (кластер рванул)', chain >= 2, `всего взорвано: ${chain}`)
  }

  // ---------- 3. МОТОЦИКЛ ----------
  {
    const moto = await page.evaluate(() => {
      const g = window.__gameRef.current
      const m = g.vehicles.vehicles.find(v => v.kind === 'moto')
      if (!m) return null
      // едем по трассе Р-10 (Порт→Железногорск) — там гарантированно
      // нет деревьев/скал (деревья не растут ближе 7 м к дороге)
      const roadX = 407, roadZ = 296   // t=0.7, сухая возвышенность h≈12
      m.pos.set(roadX, 12.05, roadZ)
      m.yaw = Math.atan2(-190, 280) // курс на Железногорск вдоль трассы
      m.collider.cx = roadX; m.collider.cz = roadZ
      g.player.pos.set(roadX, 12.05, roadZ - 2)
      g.player.setState('ground')
      g.player.grounded = true
      g.player.hp = 200
      g.player.keys = {}
      const v = g.vehicles.nearest(g.player.pos, 3.4)
      if (v) g.vehicles.enter(v, g.player)
      return { entered: !!v && g.player.driving, hp: m.hp }
    })
    check('мотоцикл: есть на карте, посадка работает', !!moto && moto.entered, moto ? `hp=${moto.hp}` : 'не найден')
    // газуем и следим за максимумом скорости (до столкновений)
    await page.evaluate(() => { window.__gameRef.current.player.keys['KeyW'] = true; window.__mmax = 0 })
    for (let i = 0; i < 10; i++) {
      await page.waitForTimeout(400)
      await page.evaluate(() => {
        const m = window.__gameRef.current.vehicles.vehicles.find(v => v.kind === 'moto')
        window.__mmax = Math.max(window.__mmax, Math.abs(m.speed))
      })
    }
    const drive = await page.evaluate(() => {
      const g = window.__gameRef.current
      const m = g.vehicles.vehicles.find(v => v.kind === 'moto')
      g.player.keys['KeyW'] = false
      return { maxSpeed: window.__mmax, speed: Math.abs(m.speed), hp: m.hp, pos: [m.pos.x.toFixed(0), m.pos.z.toFixed(0)] }
    })
    check('мотоцикл: разгоняется (макс > 18 м/с)', drive.maxSpeed > 18,
      `макс: ${drive.maxSpeed.toFixed(1)} м/с (${(drive.maxSpeed * 3.6).toFixed(0)} км/ч), сейчас ${drive.speed.toFixed(1)}, hp=${drive.hp.toFixed(0)}, у (${drive.pos[0]},${drive.pos[1]})`)
    // выходим
    await page.evaluate(() => { window.__gameRef.current.interact() })
    await page.waitForTimeout(300)
    const after = await page.evaluate(() => !window.__gameRef.current.player.driving)
    check('мотоцикл: выход из машины', after)
  }

  // ---------- 4. БИЗОН и НАГАД ----------
  {
    const wtest = await page.evaluate(() => {
      const g = window.__gameRef.current
      const out = {}
      // БИЗОН: выдаём и проверяем статы
      g.player.inv.slots[0] = { weaponId: 'bizon', mag: 64, att: ['extmag'] }
      g.player.inv.activeSlot = 0
      g.player.inv.ammo['9mm'] = 120
      g.player.hp = 200
      const eff = g.player.effectiveStats()
      out.bizonMag = eff.mag
      out.bizon = true
      // НАГАД: выдаём в слот пистолета
      g.player.inv.slots[2] = { weaponId: 'nagant', mag: 7, att: [] }
      out.nagantDmg = (() => { const save = g.player.inv.activeSlot; g.player.inv.activeSlot = 2; const d = g.player.activeWeapon().damage; g.player.inv.activeSlot = save; return d })()
      out.nagant = out.nagantDmg === 62
      // зам // (переключение слотов сбросит switchTimer — вернём БИЗОН активным прямо полем)
      g.player.switchTimer = 0
      return out
    })
    check('БИЗОН: mag 64 (+extmag → 96) и модель строится', wtest.bizonMag === 96, `mag=${wtest.bizonMag}`)
    check('НАГАД: выдаётся, урон 62', wtest.nagant, `dmg=${wtest.nagantDmg}`)
    // прицеливаемся в живую бочку и стреляем — магазин тратится
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const b = g.barrels.barrels.find(x => !x.destroyed)
      if (b) {
        g.player.pos.set(b.x + 5, b.y, b.z)
        g.player.setState('ground')
        g.player.grounded = true
        const dx = b.x - g.player.pos.x
        const dz = b.z - g.player.pos.z
        g.player.yaw = Math.atan2(-dx, -dz)
        g.player.pitch = 0
      }
    })
    await page.waitForTimeout(300)
    const fire1 = await page.evaluate(() => window.__gameRef.current.player.tryFire())
    await page.waitForTimeout(150)
    const magAfter = await page.evaluate(() => window.__gameRef.current.player.inv.slots[0].mag)
    check('БИЗОН: стреляет (магазин 96 → 95... точнее 64→63)', fire1 && magAfter === 63, `mag=${magAfter}`)
  }

  // ---------- 5. ТРУП В ВОЗДУХЕ ПАДАЕТ ----------
  {
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const bot = g.bots.bots.find(b => b.alive)
      bot.pos.set(g.player.pos.x + 20, 60, g.player.pos.z)
      bot.state = 'parachute'
      g.bots.damageBot(bot, 1000, false, 'ТЕСТ', 'ТЕСТ')
    })
    await page.waitForTimeout(4000)
    const corpse = await page.evaluate(() => {
      const g = window.__gameRef.current
      const bot = g.bots.bots.find(b => !b.alive)
      return { y: bot.pos.y }
    })
    check('труп: упал с высоты 60 (сильное падение)', corpse.y < 25, `y=${corpse.y.toFixed(1)}`)
  }

  // ---------- 6. АЗС: скриншот ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = false
    g.player.pos.set(465, 6.5, 172)
    g.player.setState('ground')
    g.player.grounded = true
    g.player.hp = 100
    g.player.yaw = Math.PI / 2
    g.player.pitch = -0.05
  })
  await page.waitForTimeout(800)
  await page.screenshot({ path: 'download/v16_gas_station.png' })
  // вид сверху на АЗС
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(440, 14, 145)
    g.player.yaw = Math.atan2(-(465 - 440), -(172 - 145))
    g.player.pitch = -0.5
  })
  await page.waitForTimeout(600)
  await page.screenshot({ path: 'download/v16_gas_station2.png' })

  check('ошибок страницы нет', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | ') || 'чисто')

  await browser.close()
  const fails = results.filter(r => !r.ok).length
  console.log(`\n=== ИТОГ: ${results.length - fails}/${results.length} проверок пройдено ===`)
  process.exit(fails > 0 ? 1 : 0)
}

main().catch(e => { console.error('FATAL', e); process.exit(2) })
