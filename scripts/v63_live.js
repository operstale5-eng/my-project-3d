// v63_live.js — ЖИВОЙ тест v63 «ФИЛИН»: дрон + лагерь «ВЁСНА» + цифры урона
//  A. СТАРТ: движок поднялся, 0 ошибок
//  B. ЛАГЕРЬ: плато 22 м, лут-споты, ГАРАНТИРОВАННЫЙ дрон у вожатского
//     стола, здания/коллайдеры стоят
//  C. ПОДБОР ДРОНА: inv.drones=1, заряд 75 с
//  D. ЗАПУСК [V]: дрон активен, батарея 75, viewmodel скрыт
//  E. ПОЛЁТ: W 3 c — дрон сместился, батарея тает; SPACE — высота растёт
//  F. МЫШЬ ОПЕРАТОРА: yaw меняется
//  G. МЕТКИ: бот в 40 м от борта → метка через 0.5 с; метка тает
//  H. ОПЕРАТОР БЕЗ ОРУЖИЯ: игрок не двигается при W, авто-огонь гейт
//  I. ОТЗЫВ [V]: неактивен, заряд сохранён, борт в рюкзаке
//  J. РАЗРЯД: батарея → 0 → борт потерян (drones--), тост
//  K. ЦИФРЫ УРОНА: выстрел игрока по боту → спрайт в сцене
//  L. HUD: панель оператора в DOM
//  M. NaN + ошибки страницы
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
let pass = 0, fail = 0
function check(name, ok, extra = '') {
  if (ok) pass++; else fail++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
const N = v => v !== undefined && v !== null && Number.isFinite(v)

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 300)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  check('A1 движок поднялся', await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane')
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
  // быстрый спуск игрока
  for (let i = 0; i < 120; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') break
    await page.evaluate(() => {
      const g = window.__gameRef.current, p = g.player
      if (i0 === undefined) var i0 = 0
      if (p.state === 'plane') { try { g.jumpFromPlane() } catch { /* уже */ } }
      if (p.state === 'freefall') p.openParachute()
      if (p.state === 'freefall' || p.state === 'parachute') p.pos.y = Math.max(window.__terr(p.pos.x, p.pos.z) + 1.2, p.pos.y - 80)
    })
    await sleep(200)
  }

  // телепорт в лагерь, к вожатскому столу (дрон гарантирован)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(-326, 23.2, -202)
    g.player.vel.set(0, 0, 0)
    g.player.hp = 100
    // v64-стабилизация: тест идёт минуты — зона успевала сжаться
    // и убить неподвижного игрока (фаза over роняла L-проверки).
    // Тест-патч: игрок «всегда внутри зоны» — как hp=100 выше
    g.zone.outside = () => false
    // отогнать ботов от лагеря (чистый эксперимент)
    for (const b of g.bots.bots) {
      if (!b.alive) continue
      const ang = Math.atan2(b.pos.x + 330, b.pos.z + 180)
      const nx = -330 + Math.sin(ang) * 700, nz = -180 + Math.cos(ang) * 700
      b.pos.set(nx, window.__terr(nx, nz) + 1, nz)
      if (b.state === 'combat') { b.state = 'roam'; b.target = null }
    }
  })

  // ============ B. ЛАГЕРЬ ============
  const camp = await page.evaluate(() => {
    const g = window.__gameRef.current
    const h = window.__terr(-330, -180)
    const spot = (x, z) => window.__terr(x, z)
    const droneLoot = g.loot.entities.filter(e => e.item.kind === 'drone' && Math.hypot(e.pos.x + 327, e.pos.z + 203) < 30)
    const nearLoot = g.loot.entities.filter(e => Math.hypot(e.pos.x + 330, e.pos.z + 180) < 60).length
    return {
      center: Math.round(h * 10) / 10,
      corner: Math.round(spot(-310, -250) * 10) / 10,
      droneLoot: droneLoot.map(e => ({ x: Math.round(e.pos.x), y: Math.round(e.pos.y * 10) / 10, z: Math.round(e.pos.z) })),
      nearLoot,
    }
  })
  check('B1 плато лагеря 22 м (центр)', camp.center === 22, `${camp.center}`)
  check('B2 флаттен работает внутри радиуса', Math.abs(camp.corner - 22) < 2.5, `${camp.corner}`)
  check('B3 ГАРАНТИРОВАННЫЙ дрон у стола столовой', camp.droneLoot.length >= 1, JSON.stringify(camp.droneLoot))
  check('B4 лут в лагере ≥ 8 спотов', camp.nearLoot >= 8, `${camp.nearLoot} предметов в 60 м`)

  // ============ C. ПОДБОР ДРОНА ============
  const pickup = await page.evaluate(() => {
    const g = window.__gameRef.current
    // встать точно на дрон
    const d = g.loot.entities.find(e => e.item.kind === 'drone' && Math.hypot(e.pos.x + 327, e.pos.z + 203) < 30)
    if (!d) return { ok: false }
    g.player.pos.set(d.pos.x, d.pos.y + 0.1, d.pos.z)
    const e2 = g.loot.nearest(g.player.pos.x, g.player.pos.z, 2.6, g.player.pos.y + 1)
    if (!e2) return { ok: false, noNear: true }
    const label = g.player.pickup(e2, g.loot)
    g.loot.remove?.(e2)
    return { ok: true, label, drones: g.player.inv.drones, charge: g.player.inv.droneCharge }
  })
  check('C1 дрон подобран', pickup.ok && pickup.drones >= 1, JSON.stringify(pickup))
  check('C2 заряд полного борта 75 с', pickup.charge === 75, `${pickup.charge}`)

  // ============ D. ЗАПУСК [V] ============
  const launch = await page.evaluate(() => {
    const g = window.__gameRef.current
    const msg = g.toggleDrone()
    return { msg, active: g.drone.active, battery: g.drone.battery }
  })
  check('D1 запуск: дрон в воздухе', launch.active === true, launch.msg)
  check('D2 батарея при старте = 75', Math.abs(launch.battery - 75) < 1, `${launch.battery}`)
  // D3: viewmodel обновляется в рендер-проходе — разрешаем один кадр
  const vmDrone = await page.evaluate(async () => {
    const g = window.__gameRef.current
    g.debugSkipRender = false
    await new Promise(r => setTimeout(r, 400))
    const vm = g.player.viewModel.visible
    g.debugSkipRender = true
    return vm
  })
  check('D3 viewmodel скрыт за пультом', vmDrone === false, `${vmDrone}`)

  // ============ E. ПОЛЁТ ============
  const flight = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const d = g.drone
    const p1 = { x: d.pos.x, y: d.pos.y, z: d.pos.z }
    const b1 = d.battery
    // жмём W 3 c
    g.player.keys['KeyW'] = true
    await new Promise(r => setTimeout(r, 3000))
    g.player.keys['KeyW'] = false
    const p2 = { x: d.pos.x, y: d.pos.y, z: d.pos.z }
    // SPACE вверх 2 c
    g.player.keys['Space'] = true
    await new Promise(r => setTimeout(r, 2000))
    g.player.keys['Space'] = false
    const p3 = { x: d.pos.x, y: d.pos.y, z: d.pos.z }
    return {
      moved: Math.hypot(p2.x - p1.x, p2.z - p1.z),
      battery: d.battery, b1,
      rose: p3.y - p2.y,
      playerMoved: 0, // заполним снаружи
      playerPos: { x: g.player.pos.x, z: g.player.pos.z },
    }
  })
  check('E1 W: дрон летит вперёд >6 м', flight.moved > 6, `${flight.moved.toFixed(1)} м`)
  check('E2 батарея тает', flight.battery < flight.b1 - 3, `${flight.b1.toFixed(1)}→${flight.battery.toFixed(1)} с`)
  check('E3 SPACE: высота растёт >4 м', flight.rose > 4, `${flight.rose.toFixed(1)} м`)

  // оператор не ходит: игрок остался на месте при W
  const opStill = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pp1 = { x: g.player.pos.x, z: g.player.pos.z }
    g.player.keys['KeyW'] = true
    await new Promise(r => setTimeout(r, 1500))
    g.player.keys['KeyW'] = false
    const pp2 = { x: g.player.pos.x, z: g.player.pos.z }
    return Math.hypot(pp2.x - pp1.x, pp2.z - pp1.z)
  })
  check('E4 оператор стоит на месте (W не ходит)', opStill < 0.5, `${opStill.toFixed(2)} м`)

  // ============ F. МЫШЬ ОПЕРАТОРА ============
  const mouse = await page.evaluate(() => {
    const g = window.__gameRef.current
    const y1 = g.drone.yaw
    g.droneMouse(300, 50)
    const y2 = g.drone.yaw
    const p1 = g.drone.pitch
    g.droneMouse(0, 200)
    const p2 = g.drone.pitch
    return { dy: y2 - y1, dp: p2 - p1 }
  })
  check('F1 мышь: yaw меняется', Math.abs(mouse.dy) > 0.3, `${mouse.dy.toFixed(3)}`)
  check('F2 мышь: pitch наклоняется', mouse.dp < -0.2, `${mouse.dp.toFixed(3)}`)

  // ============ G. МЕТКИ ============
  const marks = await page.evaluate(async () => {
    const g = window.__gameRef.current
    // подкинуть живого бота в 30 м от борта
    const b = g.bots.bots.find(x => x.alive)
    if (!b) return { noBot: true }
    b.pos.set(g.drone.pos.x + 30, window.__terr(g.drone.pos.x + 30, g.drone.pos.z) + 1, g.drone.pos.z)
    b.state = 'roam'; b.target = null
    // подождать сканера (0.5 c) + чуть
    await new Promise(r => setTimeout(r, 1500))
    const m1 = g.drone.marks.length
    // увести бота — метка должна протухнуть (10 с ИГРОВОГО времени;
    // v64-стабилизация: свифтшейдер тормозит dt — опрос вместо
    // фиксированных 11 с стенового времени)
    b.pos.set(g.drone.pos.x + 500, window.__terr(g.drone.pos.x + 500, g.drone.pos.z) + 1, g.drone.pos.z)
    let m2 = g.drone.marks.length
    for (let i = 0; i < 40 && m2 > 0; i++) {
      await new Promise(r => setTimeout(r, 500))
      m2 = g.drone.marks.length
    }
    return { noBot: false, m1, m2 }
  })
  if (marks.noBot) check('G1 метка появляется', false, 'нет живых ботов')
  else {
    check('G1 бот в 30 м от борта → метка засечена', marks.m1 >= 1, `${marks.m1} меток`)
    check('G2 метка протухла после 10+ с', marks.m2 === 0, `${marks.m2} осталось`)
  }

  // ============ I. ОТЗЫВ ============
  const recall = await page.evaluate(() => {
    const g = window.__gameRef.current
    const before = g.drone.battery
    const msg = g.toggleDrone()
    return { msg, active: g.drone.active, charge: g.player.inv.droneCharge, before, drones: g.player.inv.drones }
  })
  check('I1 отзыв: дрон сел', recall.active === false, recall.msg)
  check('I2 остаток батареи в рюкзаке', recall.charge > 0 && recall.charge < 75, `${recall.before.toFixed(1)} → ${recall.charge.toFixed(1)}`)
  check('I3 борт остался в рюкзаке', recall.drones === 1, `${recall.drones}`)
  const vmBack = await page.evaluate(async () => {
    const g = window.__gameRef.current
    g.debugSkipRender = false
    await new Promise(r => setTimeout(r, 400))
    const vm = g.player.viewModel.visible
    g.debugSkipRender = true
    return vm
  })
  check('I4 viewmodel вернулся', vmBack === true, `${vmBack}`)

  // ============ J. РАЗРЯД ============
  const dead = await page.evaluate(async () => {
    const g = window.__gameRef.current
    g.player.inv.droneCharge = 1.5
    g.toggleDrone()
    if (!g.drone.active) return { launched: false }
    await new Promise(r => setTimeout(r, 2500))
    return { launched: true, active: g.drone.active, drones: g.player.inv.drones, charge: g.player.inv.droneCharge }
  })
  check('J1 батарея села: борт потерян', dead.launched && dead.active === false && dead.drones === 0, JSON.stringify(dead))
  check('J2 заряд обнулён', dead.charge === 0, `${dead.charge}`)

  // ============ K. ЦИФРЫ УРОНА ============
  const dmg = await page.evaluate(async () => {
    const g = window.__gameRef.current
    // пистолет в слот 2 через ЧЕСТНЫЙ switchSlot (синхронизирует магазин)
    g.player.inv.slots[2] = { weaponId: 'p92', mag: 15, att: [] }
    g.player.inv.ammo['9mm'] = 90
    g.player.switchSlot(2)
    // переждать экипировку (switchTimer 0.45 c)
    await new Promise(r => setTimeout(r, 700))
    const b = g.bots.bots.find(x => x.alive)
    if (!b) return { noBot: true }
    // бот строго ПЕРЕД прицелом: наводим игрока точно на него
    b.pos.set(g.player.pos.x + 10, g.player.pos.y, g.player.pos.z)
    b.hp = 100; b.state = 'roam'; b.target = null
    g.player.pitch = 0
    g.player.yaw = Math.atan2(-(b.pos.x - g.player.pos.x), -(b.pos.z - g.player.pos.z))
    const hp1 = b.hp
    const n1 = (g.effects.dmgNums || []).length
    g.player.firing = true
    g.player.tryFire()
    g.player.firing = false
    const n2 = (g.effects.dmgNums || []).length
    // v64-стабилизация №2: выстрел поднимает ботов (слух ~140 м), а
    // «мишень» стоит в 10 м — они расстреливали НЕПОДВИЖНОГО игрока
    // в следующие секунды (K3/L падали: endMatch → recall дрона).
    // Сразу отводим угрозу: мишень и всех привлечённых — за 400 м
    g.player.hp = 100
    for (const bt of g.bots.bots) {
      if (!bt.alive) continue
      if (Math.hypot(bt.pos.x - g.player.pos.x, bt.pos.z - g.player.pos.z) < 400) { bt.pos.x += 600; bt.target = null; bt.state = 'roam' }
    }
    return { noBot: false, n1, n2, hp: hp1 - b.hp }
  })
  if (dmg.noBot) check('K1 цифра урона при попадании', false, 'нет ботов')
  else {
    check('K1 выстрел → цифра урона в сцене', dmg.n2 > dmg.n1, `спрайтов ${dmg.n1}→${dmg.n2}, hp-${dmg.hp}`)
    check('K2 урон прошёл', dmg.hp > 0, `-${dmg.hp}`)
  }
  // спрайт исчезает
  const fade = await page.evaluate(async () => {
    const g = window.__gameRef.current
    await new Promise(r => setTimeout(r, 1500))
    return (g.effects.dmgNums || []).length
  })
  check('K3 цифра исчезает <1.5 c', fade === 0, `${fade} спрайтов`)

  // ============ L. HUD-панель ============
  // дрон снова в воздухе — проверить DOM
  // v64-стабилизация №2: K-выстрел поднял ботов (слух ~140 м) — они
  // сбегались и убивали НЕПОДВИЖНОГО игрока прямо во время L-проверки
  // (endMatch → recall дрона → панель гасла). Диагноз v64_diag2:
  // recall ← endMatch ← bots.onPlayerDamaged. Отгоняем ботов от лагеря
  // заново (как в начале теста) и восстанавливаем hp
  const dom = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const p = g.player
    p.hp = 100
    for (const b of g.bots.bots) {
      if (!b.alive) continue
      if (Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) < 400) { b.pos.x += 600; b.target = null; b.state = 'roam' }
    }
    const gates = { phase: g.phase, state: p.state, driving: !!p.driving, manning: !!p.manning, freeLook: !!p.freeLook, riding: !!p.riding, hp: p.hp }
    p.inv.drones = 1
    p.inv.droneCharge = 75
    const msg = g.toggleDrone()
    await new Promise(r => setTimeout(r, 600))
    const txt = document.body.innerText
    return { active: g.drone.active, hasPanel: txt.includes('ФИЛИН') && txt.includes('ЗАПИСЬ'), hasBattery: /БАТАРЕЯ \d+ с/.test(txt), msg, gates }
  })
  check('L1 панель оператора в DOM', dom.active && dom.hasPanel, JSON.stringify(dom))
  check('L2 батарея в панели', dom.hasBattery)
  await page.evaluate(() => { window.__gameRef.current.toggleDrone() })

  // ============ M. Финал ============
  const sweep = await page.evaluate(() => {
    const g = window.__gameRef.current
    const bad = []
    for (const b of g.bots.bots) if (b.alive && (!Number.isFinite(b.pos.x) || !Number.isFinite(b.pos.y) || !Number.isFinite(b.pos.z))) bad.push('bot')
    for (const v of g.vehicles.vehicles) if (!Number.isFinite(v.pos.x) || !Number.isFinite(v.pos.z)) bad.push('veh')
    for (const it of g.loot.entities) if (!Number.isFinite(it.pos.x) || !Number.isFinite(it.pos.z)) bad.push('loot')
    const z = g.zone
    if (!Number.isFinite(z.center.x) || !Number.isFinite(z.center.y) || !Number.isFinite(z.radius)) bad.push('zone')
    const d = g.drone
    if (d.active && (!Number.isFinite(d.pos.x) || !Number.isFinite(d.pos.y) || !Number.isFinite(d.pos.z) || !Number.isFinite(d.battery))) bad.push('drone')
    return bad.length
  })
  check('M1 NaN-sweep чист', sweep === 0, `${sweep}`)
  check('M2 ошибок страницы 0', errs.length === 0, errs.length ? errs[0] : 'чисто')

  console.log(`\n=== v63_live: ${pass}/${pass + fail} ===`)
  if (errs.length) console.log('ERRS:', errs.slice(0, 4).join('\n'))
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
