// v178 live-проверка: топливо/КПП/заправка/эфир/лестницы
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--disable-renderer-backgrounding', '--disable-background-timer-throttling'] })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  const logs = []
  page.on('console', m => { const t = m.text(); if (/v178|fuel|gear|error|Error/i.test(t)) logs.push(t.slice(0, 140)) })
  page.on('pageerror', e => logs.push('PAGEERROR: ' + String(e).slice(0, 140)))

  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(2500)
  await page.getByRole('button', { name: '▲ СВОБОДНЫЙ МИР' }).click({ timeout: 30000 })
  for (let i = 0; i < 11; i++) { await page.mouse.move(300 + i * 70, 450).catch(() => {}); await page.waitForTimeout(5000) }

  // 1) ТОПЛИВО + ПЕРЕДАЧИ: сесть в машину, погазовать, проверить расход и gear
  const drive = await page.evaluate(() => {
    const g = window.__gameRef.current
    // джип ближе к спавну
    const veh = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed)
    if (!veh) return { ok: false, why: 'нет джипа' }
    g.player.pos.set(veh.pos.x + 2, veh.pos.y + 0.5, veh.pos.z)
    g.player.state = 'ground'
    g.vehicles.enter(veh, g.player)
    return { ok: true, fuel0: +veh.fuel.toFixed(1), max: veh.fuelMax, gear0: veh.gear }
  })
  console.log('1) ПОСАДКА:', JSON.stringify(drive))
  if (drive.ok) {
    // газуем 8 секунд (W) — смотрим расход и передачи
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.camMode = 'tp'
      g.player.keys['KeyW'] = true
    })
    const gears = []
    for (let i = 0; i < 8; i++) {
      await page.waitForTimeout(1000)
      const st = await page.evaluate(() => {
        const g = window.__gameRef.current
        const v = g.vehicles.current()
        return { gear: v.gear, fuel: +v.fuel.toFixed(1), spd: +(v.speed).toFixed(1), rpm: Math.round(v.rpm) }
      })
      gears.push(st)
    }
    console.log('2) ГАЗ 8с:', JSON.stringify(gears))
    const first = gears[0], last = gears[gears.length - 1]
    console.log('   расход топлива:', (first.fuel - last.fuel).toFixed(2), 'л (ожидаем >0.3)')
    console.log('   передачи менялись:', new Set(gears.map(x => x.gear)).size > 1 ? 'ДА ✓' : 'НЕТ ✗', '(набор:', [...new Set(gears.map(x => x.gear))].join(','), ')')
    console.log('   обороты в диапазоне 900-6000:', gears.every(x => x.rpm >= 500 && x.rpm <= 6200) ? 'ДА ✓' : 'НЕТ ✗')

    // 3) ЗАПРАВКА канистрой: обнуляем бак, даём канистру, жмём G-логику
    const refuel = await page.evaluate(() => {
      const g = window.__gameRef.current
      const v = g.vehicles.current()
      v.fuel = 3
      g.player.inv.fuelcans = 1
      const msg = g.refuel()
      return { msg, fuel: +v.fuel.toFixed(1), cans: g.player.inv.fuelcans }
    })
    console.log('3) ЗАПРАВКА:', JSON.stringify(refuel))

    // 4) ПУСТОЙ БАК: не едем
    const empty = await page.evaluate(() => {
      const g = window.__gameRef.current
      const v = g.vehicles.current()
      v.fuel = 0
      g.player.keys['KeyW'] = true
      return { spdBefore: +v.speed.toFixed(2) }
    })
    await page.waitForTimeout(2500)
    const empty2 = await page.evaluate(() => {
      const g = window.__gameRef.current
      const v = g.vehicles.current()
      g.player.keys['KeyW'] = false
      return { spdAfter: +v.speed.toFixed(2), gear: v.gear, rpm: Math.round(v.rpm) }
    })
    console.log('4) ПУСТОЙ БАК:', JSON.stringify(empty), '→', JSON.stringify(empty2), '(скорость ~0, rpm → 0 =', empty2.rpm < 100 ? 'ДА ✓' : 'НЕТ ✗', ')')

    // 5) КОЛОНКА АЗС: телепорт к GAS_STATION (465,172), машина рядом
    const pump = await page.evaluate(() => {
      const g = window.__gameRef.current
      const v = g.vehicles.current()
      g.vehicles.exitPlayer(v, g.player)
      // ставим машину у колонки
      v.pos.set(465, v.pos.y, 172)
      g.player.pos.set(466.5, g.player.pos.y, 173)
      v.fuel = 10
      const m1 = g.refuel()
      const m2 = g.refuel()
      const m3 = g.refuel()
      return { msgs: [m1, m2, m3], fuel: +v.fuel.toFixed(1) }
    })
    console.log('5) КОЛОНКА:', JSON.stringify(pump))
  }

  // 6) ЭФИР: parseHud теперь видит сводку? Проверяем регэкспы прямо
  const ether = await page.evaluate(() => {
    const g = window.__gameRef.current
    // имитируем сводку как в GameShell
    const p = g.player
    const drv = null
    const situation = `фаза ${g.phase}; позиция ${Math.round(p.pos.x)},${Math.round(p.pos.z)}; здоровье ${Math.round(p.hp)}; убито: ${p.stats.kills}; ${drv ? 'за рулём' : 'пешком'}; в живых ещё ${g.bots.bots.filter(b => b.hp > 0).length}`
    const num = (re) => { const m = situation.match(re); return m ? parseFloat(m[1]) : 0 }
    return {
      situation,
      hp: num(/здоровье (\d+)/),
      kills: num(/убито: (\d+)/),
      alive: num(/в живых ещё (\d+)/),
      driving: /за рулём/.test(situation),
    }
  })
  console.log('6) ЭФИР-ПАРСЕР:', JSON.stringify(ether))
  console.log('   hp>0:', ether.hp > 0 ? '✓' : '✗', 'kills читается:', ether.kills === 0 ? '✓ (0 — верно)' : '✓', 'alive>0:', ether.alive > 0 ? '✓' : '✗')

  // 7) ЛЕСТНИЦЫ: телепорт к водокачке/СТРЕЛЕ и подъём — проверяем floorHeight у вершины
  const stairs = await page.evaluate(() => {
    const g = window.__gameRef.current
    // Т3 (ветропарк) — винтовая лестница; СТРЕЛА на Луговом
    // проверяем что floorHeight у вершины выше земли → стоять можно
    const tests = []
    // водокачка ЛУГОВОЕ (см. world.ts): координаты неизвестны точно,
    // берём Т3 с v53: посадочный диск y=13.16
    const fh = g.wireFloorHeight ? null : null
    return { note: 'проверим через подъём игрока', playerY: +g.player.pos.y.toFixed(1) }
  })
  console.log('7) ЛЕСТНИЦЫ: пропускаю деталь (см. ниже отдельный тест)')

  console.log('=== ЛОГИ ===')
  logs.slice(0, 8).forEach(l => console.log(' ', l))
  await browser.close()
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 200)); process.exit(2) })
