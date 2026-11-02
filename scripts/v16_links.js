// ============================================================
// v16 СВЯЗКИ: джип по мосту (регресс) + граната → цепь бочек
// Запуск: bun scripts/v16_links.js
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
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 300)))
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 120; i++) {
    const game = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (game) break
    await page.waitForTimeout(500)
  }

  // быстрая высадка
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    g.jumpFromPlane()
    g.player.pos.set(-452, 12, 417)
    g.player.setState('parachute')
  })
  await page.waitForTimeout(3500)
  await page.evaluate(() => { window.__gameRef.current.player.setState('ground') })

  // ---- 1. ДЖИП ПО КАМЕНСКОМУ МОСТУ ----
  {
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const j = g.vehicles.vehicles.find(v => v.kind === 'jeep')
      // южный въезд моста, курс на север вдоль оси
      j.pos.set(-452.3, 6.4, 417.5)
      j.yaw = Math.atan2(269, -248)  // курс вдоль оси моста к (-183,169)
      j.collider.cx = -452.3; j.collider.cz = 417.5
      g.player.pos.set(-452.3, 6.4, 415.5)
      g.player.setState('ground')
      g.player.grounded = true
      g.player.keys = {}
      g.vehicles.enter(j, g.player)
    })
    await page.evaluate(() => { window.__gameRef.current.player.keys['KeyW'] = true; window.__jmax = 0; window.__jy = [] })
    for (let i = 0; i < 14; i++) {
      await page.waitForTimeout(500)
      await page.evaluate(() => {
        const g = window.__gameRef.current
        const j = g.vehicles.vehicles.find(v => v.kind === 'jeep')
        window.__jmax = Math.max(window.__jmax, Math.abs(j.speed))
        window.__jy.push(j.pos.y.toFixed(2))
      })
    }
    const jres = await page.evaluate(() => {
      const g = window.__gameRef.current
      const j = g.vehicles.vehicles.find(v => v.kind === 'jeep')
      g.player.keys['KeyW'] = false
      return { max: window.__jmax, y: j.pos.y.toFixed(2), x: j.pos.x.toFixed(0), z: j.pos.z.toFixed(0), hp: j.hp, driving: g.player.driving }
    })
    // прошли ли на палубу: конечная точка в пролёте (y≈6.5) и продвинулись по оси
    check('джип по мосту: едет по палубе (y ≈ 6.5, без падения в воду)', Math.abs(parseFloat(jres.y) - 6.5) < 0.8,
      `макс ${jres.max.toFixed(1)} м/с, конец у (${jres.x},${jres.z}) y=${jres.y}, hp=${jres.hp.toFixed(0)}`)
    await page.evaluate(() => { window.__gameRef.current.interact() })
  }

  // ---- 2. ГРАНАТА → ЦЕПЬ БОЧЕК ----
  {
    const gres = await page.evaluate(() => {
      const g = window.__gameRef.current
      // кластер бочек (ищем 3+ рядом)
      const bs = g.barrels.barrels.filter(b => !b.destroyed)
      let best = null, bestN = 0
      for (const b of bs) {
        const n = bs.filter(o => Math.hypot(o.x - b.x, o.z - b.z) < 4.5).length
        if (n > bestN) { bestN = n; best = b }
      }
      g.player.hp = 400
      g.player.pos.set(best.x + 9, best.y, best.z)
      g.player.setState('ground')
      g.player.grounded = true
      g.player.inv.grenades = 1
      const dx = best.x - g.player.pos.x
      const dz = best.z - g.player.pos.z
      const dist = Math.hypot(dx, dz)
      g.player.yaw = Math.atan2(-dx, -dz)
      g.player.pitch = -0.03 // почти горизонтально: бросок ~10 м (навес +3.5 сам даёт дугу)
      g.throwGrenade()
      return { target: bestN }
    })
    await page.waitForTimeout(6000) // полёт 1.5-2 с + взрыв + волна цепи
    const chain = await page.evaluate(() => {
      const g = window.__gameRef.current
      return {
        destroyed: g.barrels.barrels.filter(b => b.destroyed).length,
        hp: g.player.hp.toFixed(0),
      }
    })
    check('граната → детонация кластера бочек (цепь ≥ 2)', chain.destroyed >= 2,
      `взорвано ${chain.destroyed} (кластер из ${gres.target}), hp игрока ${chain.hp}`)
  }

  check('ошибок страницы нет', pageErrors.length === 0, pageErrors.slice(0, 2).join(' | ') || 'чисто')
  await browser.close()
  const fails = results.filter(r => !r.ok).length
  console.log(`\n=== ИТОГ: ${results.length - fails}/${results.length} ===`)
  process.exit(fails > 0 ? 1 : 0)
}

main().catch(e => { console.error('FATAL', e); process.exit(2) })
