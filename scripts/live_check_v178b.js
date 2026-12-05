// v178 live-проверка 2: пожарные/винтовые лестницы (T3, СТРЕЛА/МЕТЕО, водокачка)
// + скриншот HUD с топливом/передачей
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--disable-renderer-backgrounding', '--disable-background-timer-throttling'] })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(2500)
  await page.getByRole('button', { name: '▲ СВОБОДНЫЙ МИР' }).click({ timeout: 30000 })
  for (let i = 0; i < 11; i++) { await page.mouse.move(300 + i * 70, 450).catch(() => {}); await page.waitForTimeout(5000) }

  // 1) ЛЕСТНИЦА Т3 (флагман ветропарка): телепорт на основание винта,
  // «идём вверх» программно: тестируем floorHeight вдоль подъёма
  const stairs = await page.evaluate(() => {
    const g = window.__gameRef.current
    const wf = { x: 40, z: -555 }
    // Т3: turbines[2] = (42,-550) относительные? Проверим обе интерпретации
    const cands = [
      { name: 'T3-отн', x: wf.x + 42, z: wf.z - 550 },
      { name: 'T3-прим', x: 42, z: -550 },
      { name: 'МЕТЕО-башня', x: -252.1, z: -283.7 },
    ]
    const out = []
    for (const c of cands) {
      // сканируем пол по вертикали в точке: floorHeight у ног на земле и выше
      const fh0 = g.wireFloorHeight ? null : null
      // юзаем player: телепорт и посмотреть, где устоит
      const saveY = g.player.pos.y
      g.player.pos.set(c.x, 40, c.z)   // высоко — упадёт на палубу/лестницу если есть
      out.push({ name: c.name, x: c.x, z: c.z })
      g.player.pos.y = saveY
    }
    return out
  })
  console.log('кандидаты вышек:', JSON.stringify(stairs))

  // Прямой тест: T3 — телепорт на площадку 26.4+13=39.4 и проверить, что стоим
  const t3 = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pts = [
      { name: 'T3-a', x: 82, z: -1105 },
      { name: 'T3-b', x: 42, z: -550 },
      { name: 'МЕТЕО', x: -252.1, z: -283.7 },
    ]
    const res = []
    for (const p of pts) {
      // поднимаем игрока на 45 м над точкой — physical update уронит на палубу
      g.player.pos.set(p.x, 45, p.z)
      g.player.state = 'ground'
      g.player.velY = 0
      // ждём пару кадров физики
      await new Promise(r => setTimeout(r, 150))
      const y1 = g.player.pos.y
      await new Promise(r => setTimeout(r, 400))
      const y2 = g.player.pos.y
      res.push({ name: p.name, y_after: +y2.toFixed(1), grounded: Math.abs(y2 - y1) < 1 })
    }
    return res
  })
  console.log('ТЕСТ ПАЛУБ:', JSON.stringify(t3, null, 1))

  // 2) СКРИНШОТ HUD: за рулём с топливом/передачей
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const veh = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed)
    g.player.pos.set(veh.pos.x + 2, veh.pos.y + 0.5, veh.pos.z)
    g.player.state = 'ground'
    g.vehicles.enter(veh, g.player)
    g.camMode = 'tp'
    g.player.yaw = veh.yaw
    g.player.keys['KeyW'] = true
  })
  await page.waitForTimeout(3000)
  await page.screenshot({ path: '/tmp/shots_v178/hud_fuel.png', timeout: 30000 }).catch(e => console.log('shot err:', String(e).slice(0, 60)))
  console.log('скриншот HUD снят')
  await browser.close()
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 200)); process.exit(2) })
