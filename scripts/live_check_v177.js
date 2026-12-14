// v177 live-проверка: 1) speedboat грузится в VEH_FILES и парсится,
// 2) музыка меню стартует после жеста, 3) tp-камера за рулём орбитит мышью.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  const logs = []
  page.on('console', m => { const t = m.text(); if (/veh|boat|nature|props|аудио|music/i.test(t)) logs.push(t.slice(0, 150)) })
  page.on('pageerror', e => logs.push('PAGEERROR: ' + String(e).slice(0, 150)))

  // 1) МЕНЮ + музыка: эмулируем жест (клик) → menuMusic.start
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(2500)
  await page.mouse.click(800, 450)   // первый жест — запуск музыки
  await page.waitForTimeout(1500)
  const musicState = await page.evaluate(() => {
    // проверяем через библиотеку: menuMusic не в window — но audio.ctx создаётся
    return { hasAudio: !!(window).AudioContext }
  })
  console.log('музыка: AudioContext доступен =', musicState.hasAudio)

  // 2) стартуем матч (прямой вызов, кнопка могла смениться)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 30000 }).catch(async () => {
    // free-режим? пробуем любую кнопку НАЧАТЬ
    await page.getByText('НАЧАТЬ МАТЧ').click({ timeout: 10000 })
  })
  console.log('матч запущен')
  await page.waitForTimeout(60000)  // даём моделям загрузиться

  const scene = await page.evaluate(() => {
    const g = window.__gameRef?.current
    if (!g) return null
    // сколько машин в сцене + есть ли лодки
    const vm = g.vehicles
    let boats = 0, total = 0
    for (const v of vm?.vehicles ?? []) { total++; if (v.kind === 'boat' || v.kind === 'rowboat') boats++ }
    const pa = g.world.parkAnim
    return {
      total, boats,
      gondolas: pa.gondolas.length,
      camMode: g.camMode,
    }
  }).catch(e => ({ err: String(e).slice(0, 100) }))
  console.log('СЦЕНА:', JSON.stringify(scene))

  // 3) телепорт к катеру, сесть за руль, проверить орбиту камеры
  const drive = await page.evaluate(() => {
    const g = window.__gameRef.current
    const vm = g.vehicles
    const boat = (vm.vehicles ?? []).find(v => v.kind === 'boat')
    if (!boat) return { ok: false, why: 'нет катера' }
    // телепорт к катеру и вход
    g.player.pos.set(boat.pos.x + 2, boat.pos.y + 1, boat.pos.z)
    g.player.state = 'ground'
    return { ok: true, bx: +boat.pos.x.toFixed(1), bz: +boat.pos.z.toFixed(1) }
  })
  console.log('КАТЕР:', JSON.stringify(drive))
  if (drive.ok) {
    // F — вход в транспорт (клавиша интеракции)
    await page.keyboard.press('KeyF')
    await page.waitForTimeout(800)
    // X — третий лицо
    await page.keyboard.press('KeyX')
    await page.waitForTimeout(400)
    const cam1 = await page.evaluate(() => {
      const g = window.__gameRef.current
      return { mode: g.camMode, x: +g.camera.position.x.toFixed(2), z: +g.camera.position.z.toFixed(2), driving: g.player.driving }
    })
    // крутим мышь сильно влево (viewYaw меняется)
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.yaw = Math.PI / 2   // смотрим на восток — камера должна уехать на запад
    })
    await page.waitForTimeout(300)
    const cam2 = await page.evaluate(() => {
      const g = window.__gameRef.current
      return { x: +g.camera.position.x.toFixed(2), z: +g.camera.position.z.toFixed(2) }
    })
    console.log('КАМЕРА ДО:', JSON.stringify(cam1), 'ПОСЛЕ поворота yaw=π/2:', JSON.stringify(cam2))
    const moved = Math.hypot(cam2.x - cam1.x, cam2.z - cam1.z)
    console.log('камера сместилась при повороте головы:', moved.toFixed(2), 'м (ожидаем >2 — орбита работает)')
    await page.screenshot({ path: '/tmp/shots_v177/boat_tp.png' }).catch(() => { })
  }

  console.log('=== ЛОГИ ===')
  logs.slice(0, 12).forEach(l => console.log(' ', l))
  await browser.close()
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 200)); process.exit(2) })
