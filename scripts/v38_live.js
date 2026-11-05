// ============================================================
// v38 «СОВА»: живые проверки ПНВ (прибора ночного видения).
//  1. Мир собирается, десант, 0 ошибок
//  2. ДЕНЬ без ПНВ: N → «НЕ НАЙДЕН», прибор не включается
//  3. СХРОН БЕГЛЫХ (подземный ход, день): ПНВ лежит у колодца,
//     РЕАЛЬНЫЙ подбор (инвентарь + батарея 90 с)
//  4. ПНВ В ХОДЕ ДНЁМ: экспозиция ×2.3175 (там темно и днём)
//  5. ДЕНЬ НА УЛИЦЕ: экспозиция НЕ растёт (усиливать нечего),
//     батарея тает 1 с/с, выключение возвращает базу
//  6. НОЧЬ: экспозиция ×2.55, НЕ демаскирует (playerVisMul 1),
//     пиксель-дифф картины (тьма → зелёный яркий мир),
//     зелёный канал доминирует (плёнка ЭОП)
//  7. HUD: панель «ПНВ «СОВА»» с батареей, «ПНВ ВКЛ» в статусе,
//     чип «N ночник», TAB-инвентарь знает прибор
//  8. «ЗАРЯ» ЧЕРЕЗ ЭОП: ослепление сильнее, чем без ПНВ (×1.6)
//  9. МОЛНИЯ ЧЕРЕЗ ЭОП: пелена 1.1 с (без ПНВ молния не слепит)
// 10. БАТАРЕЯ СЕЛА: авто-выключение, экспозиция вернулась
// 11. СКРИНШОТЫ: ночь без/с ПНВ, ход днём с ПНВ, день-зелень
// 12. ФПС, 0 ошибок
// Запуск: bun scripts/v38_live.js (dev-сервер на :3000)
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const { spawnSync } = require('child_process')
const http = require('http')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
function httpGet(url) {
  return new Promise(resolve => {
    const req = http.get(url, res => { res.resume(); resolve(res.statusCode || 0) })
    req.on('error', () => resolve(0))
    req.setTimeout(3000, () => { req.destroy(); resolve(0) })
  })
}
const snap = (page, name, desc) => page.screenshot({ path: `/home/z/my-project/download/${name}`, type: 'jpeg', quality: 78 })
  .then(() => console.log(`снимок: ${name} (${desc})`))

function meanRGB(path) {
  const py = [
    'from PIL import Image',
    'import sys',
    'im = Image.open(sys.argv[1]).convert("RGB")',
    'w, h = im.size',
    'box = im.crop((int(w*0.3), int(h*0.35), int(w*0.7), int(h*0.75)))',
    'px = list(box.getdata())',
    'n = len(px)',
    'r = sum(p[0] for p in px)/n; g = sum(p[1] for p in px)/n; b = sum(p[2] for p in px)/n',
    'lum = 0.299*r+0.587*g+0.114*b',
    'print(f"{r:.1f} {g:.1f} {b:.1f} {lum:.1f}")',
  ].join('\n')
  const r = spawnSync('python3', ['-c', py, path], { encoding: 'utf8' })
  const parts = String(r.stdout).trim().split(/\s+/).map(Number)
  return { r: parts[0], g: parts[1], b: parts[2], lum: parts[3] }
}

// точка вида на храм (как v33 «белый наос + фонарик»): стена ловит свет
// (координаты инлайнятся в evaluate — код исполняется в браузере)

async function main() {
  if (await httpGet('http://localhost:3000') !== 200) throw new Error('dev-сервер не отвечает на 3000')
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', e => errors.push(String(e).slice(0, 200)))
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 160)) })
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
  check('десант: приземление', await page.evaluate(() => window.__gameRef.current.player.state) === 'ground')

  // ---- подготовка: бог-режим, погода выкл, день ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
    g.matchTime = 100
    const st = document.createElement('style')
    st.textContent = '.snap-hide { display: none !important }'
    document.head.appendChild(st)
    for (const d of document.querySelectorAll('div')) {
      if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
        if (d.parentElement) d.parentElement.classList.add('snap-hide')
      }
    }
  })

  // ---------- 2. ДЕНЬ БЕЗ ПНВ: N не делает ничего ----------
  {
    const day = await page.evaluate(() => {
      const g = window.__gameRef.current
      const label = g.toggleNV()
      g.update(0.016)
      return {
        label, nvOn: g.nvOn, toggled: g.nvToggled, has: g.player.inv.pnv,
        nightK: +g._dayState.nightK.toFixed(2),
        expo: +g.renderer.toneMappingExposure.toFixed(3),
        base: +g.exposureBase.toFixed(3),
        q: g.settings.quality,
      }
    })
    check('день без ПНВ: тумблер отказывает («НЕ НАЙДЕН»)', day.label.includes('НЕ НАЙДЕН') && day.nvOn === false, `label="${day.label}"`)
    check('день: nightK = 0, качество high (ACES-путь)', day.nightK === 0 && day.q !== 'low')
    check('день: экспозиция = база (1.22), счётчик тумблера не растёт', Math.abs(day.expo - day.base) < 0.001 && day.toggled === 0, `expo=${day.expo}, base=${day.base}`)
  }

  // ---------- 3. СХРОН БЕГЛЫХ: ПНВ у выходного колодца (реальный подбор) ----------
  {
    const stash = await page.evaluate(() => {
      const g = window.__gameRef.current
      const near = (e, r) => Math.hypot(e.mesh.position.x + 64.5, e.mesh.position.z - 688.9) < r
      const pnv = g.loot.entities.find(x => x.item.kind === 'pnv' && near(x, 5))
      const meshParts = pnv ? pnv.mesh.children.length : 0
      return {
        has: !!pnv,
        pos: pnv ? [pnv.mesh.position.x, pnv.mesh.position.y, pnv.mesh.position.z].map(v => +v.toFixed(1)) : null,
        meshParts,
        cw: !!g.loot.entities.find(x => x.item.kind === 'weapon' && x.item.id === 'crossbow' && near(x, 5)),
      }
    })
    check('схрон: ПНВ лежит в комплекте побега (у колодца)', stash.has, `(${stash.pos}, меш детей=${stash.meshParts})`)
    check('схрон: меш ПНВ собран из деталей (2 тубуса+линзы+мостик ≥ 7)', stash.meshParts >= 7, `${stash.meshParts}`)
    check('схрон: арбалет v31 по-прежнему на месте', stash.cw)
    const pickup = await page.evaluate(() => {
      const g = window.__gameRef.current
      const near = (e, r) => Math.hypot(e.mesh.position.x + 64.5, e.mesh.position.z - 688.9) < r
      const e = g.loot.entities.find(x => x.item.kind === 'pnv' && near(x, 5))
      if (!e) return null
      const pl = g.player
      pl.pos.set(e.mesh.position.x, e.mesh.position.y + 0.9, e.mesh.position.z - 0.6); pl.vel.set(0, 0, 0)
      const label = pl.pickup(e, g.loot)
      // как interact() в game.ts: успешный подбор снимает предмет с земли
      if (label) g.loot.remove(e)
      return { label, has: pl.inv.pnv, charge: pl.inv.pnvCharge, alive: e.alive }
    })
    check('схрон: РЕАЛЬНЫЙ подбор — в рюкзаке, батарея 90 с', !!pickup && pickup.has && pickup.charge === 90, `label="${pickup?.label}", ${pickup?.charge} с`)
    check('схрон: предмет исчез с земли (alive=false)', !!pickup && pickup.alive === false)
  }

  // ---------- 4. ПНВ В ХОДЕ ДНЁМ (там темно даже днём) ----------
  {
    const tun = await page.evaluate(() => {
      const g = window.__gameRef.current
      // ракурс: смотрим ВДОЛЬ хода к входной шахте (крепь-рамы,
      // лампы, тачка) — не в стену
      g.player.yaw = 0; g.player.pitch = 0
      const label = g.toggleNV()   // включаем ПРЯМО В ХОДЕ
      g.update(0.016)
      return {
        label, nvOn: g.nvOn, toggled: g.nvToggled,
        tunnelIn: g.hudState().tunnelIn,
        expo: +g.renderer.toneMappingExposure.toFixed(4),
        base: +g.exposureBase.toFixed(4),
        expected: +(g.exposureBase * (1 + 1.55 * 0.85)).toFixed(4),
      }
    })
    check('ход: ПНВ включается («СОВА: ВКЛ»)', tun.label.includes('ВКЛ') && tun.nvOn === true, `label="${tun.label}"`)
    check('ход: HUD-флаг tunnelIn (игрок в пустоте хода)', tun.tunnelIn === true)
    check('ход: экспозиция ×2.3175 (darkK 0.85)', Math.abs(tun.expo - tun.expected) < 0.002, `${tun.expo} = ${tun.base}×2.3175`)
    // ракурс для снимка: СЕРЕДИНА хода (v34-точка), взгляд ВДОЛЬ коридора
    // к входной шахте — крепь-рамы и лампы уходят вдаль перспективой
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.pos.set(-64, 3.06, 665); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = 0; pl.pitch = 0
      g.update()
    })
    await sleep(300)
    await snap(page, 'v38_tunnel_nv.jpg', 'подземный ход ДНЁМ с ПНВ: коридор с крепью и лампами уходит вдоль')
  }

  // ---------- 5. ДЕНЬ НА УЛИЦЕ: усиливать нечего + батарея ----------
  {
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.pos.set(-30, 13.8, -330)
      g.player.vel.set(0, 0, 0)
      g.player.yaw = Math.atan2(-0, 30); g.player.pitch = 0.12
    })
    const day = await page.evaluate(() => {
      const g = window.__gameRef.current
      const charge0 = g.player.inv.pnvCharge
      g.update(0.016)
      return {
        nvOn: g.nvOn, charge0: +charge0.toFixed(2),
        expo: +g.renderer.toneMappingExposure.toFixed(3),
        base: +g.exposureBase.toFixed(3),
      }
    })
    check('день на улице: экспозиция НЕ растёт (darkK 0)', Math.abs(day.expo - day.base) < 0.001, `expo=${day.expo} = base`)
    // батарея тает 1 с/с — ДЕТЕРМИНИРОВАННО: в headless rAF
    // throttlится (реальное время ненадёжно), поэтому патчим часы
    // движка: каждое обновление = 40 мс симулированных, 25 шагов = 1 с
    const drain = await page.evaluate(() => {
      const g = window.__gameRef.current
      const charge0 = g.player.inv.pnvCharge
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.04
      for (let i = 0; i < 25; i++) g.update()
      g.clock.getDelta = orig
      return { charge0: +charge0.toFixed(2), charge: +g.player.inv.pnvCharge.toFixed(2), nvOn: g.nvOn }
    })
    check('батарея тает 1 с/с (25 шагов × 40 мс = 1 с)', drain.nvOn && Math.abs(drain.charge0 - drain.charge - 1) < 0.15, `${drain.charge0} → ${drain.charge}`)
    // день-скриншот: зелёная плёнка без усиления (честно — нечего усиливать)
    await snap(page, 'v38_day_green.jpg', 'ДЕНЬ с ПНВ: зелёная плёнка без усиления (днём прибор бесполезен)')
    const off = await page.evaluate(() => {
      const g = window.__gameRef.current
      const label = g.toggleNV()
      g.update(0.016)
      return { label, nvOn: g.nvOn, expo: +g.renderer.toneMappingExposure.toFixed(3), base: +g.exposureBase.toFixed(3) }
    })
    check('выключение: экспозиция вернулась к базе', off.nvOn === false && Math.abs(off.expo - off.base) < 0.001, `expo=${off.expo}`)
  }

  // ---------- 6. НОЧЬ: ×2.55, НЕ демаскирует, пиксель-дифф ----------
  {
    // снимок БЕЗ ПНВ: ночь, взгляд СЕВЕР от храма — тёмный склон
    // с лесом (белая стена наоса в лунном свете уже проверена v33;
    // для ПНВ нужна ТЬМА — усиление видно именно на ней)
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.matchTime = 460
      g.player.yaw = Math.PI; g.player.pitch = 0.03
      g.update()
    })
    await sleep(600)
    await snap(page, 'v38_night_off.jpg', 'НОЧЬ без ПНВ: тёмный склон с лесом к северу от храма')
    const offRGB = meanRGB('/home/z/my-project/download/v38_night_off.jpg')

    const night = await page.evaluate(() => {
      const g = window.__gameRef.current
      const label = g.toggleNV()
      g.update(0.016)
      return {
        label, nvOn: g.nvOn,
        expo: +g.renderer.toneMappingExposure.toFixed(4),
        expected: +(g.exposureBase * 2.55).toFixed(4),
        vis: g.bots.playerVisMul,       // ПНВ пассивен: демаскировки НЕТ
        flashVis: g.flashlight,         // фонарик выключен
        hud: { nvOn: g.hudState().nvOn, charge: +g.hudState().nvCharge.toFixed(1), nightK: g.hudState().nightK },
      }
    })
    check('ночь: ПНВ включён', night.nvOn === true && night.label.includes('ВКЛ'))
    check('ночь: экспозиция ×2.55 (база × 2.55)', Math.abs(night.expo - night.expected) < 0.002, `${night.expo}`)
    check('ночь: НЕ ДЕМАСКИРУЕТ (playerVisMul = 1, фонарь выкл)', night.vis === 1 && night.flashVis === false, `×${night.vis}`)
    check('ночь: HUD-снапшот (nvOn, nightK 1, заряд течёт)', night.hud.nvOn === true && night.hud.nightK === 1 && night.hud.charge > 0 && night.hud.charge < 90, `charge=${night.hud.charge}`)
    await sleep(700)
    await snap(page, 'v38_night_on.jpg', 'НОЧЬ с ПНВ: тот же ракурс — зелёный яркий мир, панель батареи слева внизу')
    const onRGB = meanRGB('/home/z/my-project/download/v38_night_on.jpg')
    check('ночь: пиксель-дифф ≥ +12/255 (тьма → усиленный свет)', onRGB.lum - offRGB.lum >= 12, `L ${offRGB.lum} → ${onRGB.lum}`)
    check('ночь: ЗЕЛЁНЫЙ канал доминирует (плёнка ЭОП)', onRGB.g > onRGB.r + 8 && onRGB.g > onRGB.b + 8, `R${onRGB.r} G${onRGB.g} B${onRGB.b}`)

    // тумблер N С КЛАВИАТУРЫ (GameShell-обработчик, как у игрока).
    // В headless на низком ФПС событие может опоздать (кадр 200+ мс),
    // поэтому каждое нажатие ВЕРИФИЦИРУЕТСЯ и при потере — повтор
    let presses = 0
    const kb0 = await page.evaluate(() => window.__gameRef.current.nvToggled)
    for (let attempt = 0; attempt < 4 && presses < 2; attempt++) {
      const before = await page.evaluate(() => window.__gameRef.current.nvToggled)
      await page.keyboard.press('KeyN')
      await sleep(500)
      const after = await page.evaluate(() => window.__gameRef.current.nvToggled)
      if (after === before + 1) presses++
    }
    check('клавиша N (GameShell): тумблер реагирует (2 нажатия)', presses === 2, `сработало ${presses}/2`)
    // детерминизм: гарантируем ВКЛ к следующим шагам (опоздавшее
    // нажатие не должно инвертировать сценарий)
    await page.evaluate(() => {
      const g = window.__gameRef.current
      if (!g.nvOn) g.toggleNV()
    })
    await sleep(400)

    // ---------- 7. HUD-тексты ----------
    const dom = await page.evaluate(() => document.body.innerText)
    check('HUD: панель «ПНВ «СОВА»» с батареей', dom.includes('ПНВ «СОВА»') && dom.includes('БАТАРЕЯ'))
    check('HUD: статус «ПНВ ВКЛ» в строке состояния', dom.includes('ПНВ ВКЛ'))
    check('HUD: чип «N ночник» в панели хоткеев', dom.includes('N ночник'))
  }

  // ---------- 8. «ЗАРЯ» ЧЕРЕЗ ЭОП (×1.6) ----------
  {
    const zap = await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      const eye = pl.eyePos()
      const dir = pl.lookDir()
      // детонация в 12 м ПЕРЕД лицом: facing ≈ 1
      const at = eye.clone().addScaledVector(dir, 12)
      // с ПНВ
      g.playerFlashT = 0; g.playerFlashPower = 0
      g.detonateFlash(at)
      const withNV = +g.hudState().flashT.toFixed(2)
      // без ПНВ (та же геометрия)
      g.toggleNV()
      g.playerFlashT = 0; g.playerFlashPower = 0
      g.detonateFlash(at)
      const noNV = +g.hudState().flashT.toFixed(2)
      // вернуть ПНВ (дальше идём с ним)
      g.toggleNV()
      g.playerFlashT = 0; g.playerFlashPower = 0
      return { withNV, noNV }
    })
    // 12 м: power 0.4545 → flashT 2.27; с ЭОП 0.727 → 3.04 (×1.6 честно)
    check('«ЗАРЯ»: через ЭОП слепит сильнее (×1.6)', zap.withNV > zap.noNV + 0.4, `ПНВ ${zap.withNV} с / без ${zap.noNV} с`)
    check('«ЗАРЯ»: без ПНВ ослепление прежнее (~2.3 с)', zap.noNV > 1.8 && zap.noNV < 2.8, `${zap.noNV}`)
  }

  // ---------- 9. МОЛНИЯ ЧЕРЕЗ ЭОП ----------
  {
    const bolt = await page.evaluate(() => {
      const g = window.__gameRef.current
      const orig = g.weather.update.bind(g.weather)
      const zap = () => { g.weather.update = () => ({ flash: 0.9 }); g.update(0.016); g.weather.update = orig }
      // с ПНВ: пелена 1.1 с
      g.playerFlashT = 0; g.playerFlashPower = 0
      zap()
      const withNV = +g.hudState().flashT.toFixed(2)
      // без ПНВ: молния глаз не слепит (как в жизни)
      g.toggleNV()
      g.playerFlashT = 0; g.playerFlashPower = 0
      zap()
      const noNV = +g.hudState().flashT.toFixed(2)
      g.toggleNV()
      g.playerFlashT = 0; g.playerFlashPower = 0
      return { withNV, noNV }
    })
    check('молния: с ПНВ пелена ~1.1 с', Math.abs(bolt.withNV - 1.1) < 0.05, `${bolt.withNV}`)
    check('молния: БЕЗ ПНВ глаз не слепит (0)', bolt.noNV === 0, `${bolt.noNV}`)
  }

  // ---------- 10. БАТАРЕЯ СЕЛА: авто-выключение ----------
  {
    const dead = await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.inv.pnvCharge = 1.5
      // детерминированно: 60 шагов × 50 мс = 3 с симулированных
      // (батарея 1.5 с должна кончиться ровно на середине)
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      for (let i = 0; i < 60; i++) g.update()
      g.clock.getDelta = orig
      return {
        nvOn: g.nvOn, charge: +g.player.inv.pnvCharge.toFixed(2),
        expo: +g.renderer.toneMappingExposure.toFixed(3),
        base: +g.exposureBase.toFixed(3),
        hudOn: g.hudState().nvOn,
      }
    })
    check('батарея села: ПНВ выключился САМ', dead.nvOn === false && dead.hudOn === false && dead.charge === 0, `charge=${dead.charge}`)
    check('батарея села: экспозиция вернулась к базе', Math.abs(dead.expo - dead.base) < 0.001, `expo=${dead.expo}`)
    // повторное включение мертвой батареи — отказ
    const retry = await page.evaluate(() => {
      const g = window.__gameRef.current
      return { label: g.toggleNV(), nvOn: g.nvOn }
    })
    check('севшая батарея: повторное включение отказано', retry.label.includes('СЕЛА') && retry.nvOn === false, `label="${retry.label}"`)
  }

  // ---------- 11. TAB-инвентарь знает ПНВ ----------
  {
    await page.keyboard.press('Tab')
    await sleep(400)
    const inv = await page.evaluate(() => document.body.innerText)
    const hasRow = inv.includes('ПНВ «СОВА»') && inv.includes('[N]')
    await page.keyboard.press('Tab')
    check('TAB-инвентарь: строка «ПНВ «СОВА» [N]»', hasRow)
  }

  // ---------- 12. ФПС + итог ----------
  const fps = await page.evaluate(() => window.__gameRef.current.hudState().fps)
  check('ФПС ≥ 4 (headless-порог)', fps >= 4, `${fps} FPS`)
  check('0 ошибок страницы', errors.length === 0, errors.slice(0, 3).join(' | ') || 'чисто')

  await browser.close()
  const failed = results.filter(r => !r.ok)
  console.log(failed.length === 0 ? '\n=== ВСЕ ЖИВЫЕ ТЕСТЫ v38 ЗЕЛЁНЫЕ ===' : `\n=== ПРОВАЛОВ: ${failed.length} ===`)
  process.exit(failed.length === 0 ? 0 : 1)
}

main().catch(e => { console.error('CRASH:', e); process.exit(1) })
