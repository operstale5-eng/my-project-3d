// ============================================================
// v50_live.js — ЖИВЫЕ проверки v50 «ВЫЕМКА+ГРИБ» (dev на :3000):
//  1. РЕЛЬЕФ УТОНЧЁН: вершин у terrainMesh сильно больше грубой
//     сетки (31k) — коридоры трасс проработаны до ~2.3 м
//  2. ГРИБЫ: лут-семейки заспавнены (≥60), плотный кластер =
//     ГРИБНАЯ ПОЛЯНА найдена; снимок реквизита (пенёк/корзина/
//     табличка/мухоморы)
//  3. СБОР F: гриб поднимается в инвентарь (heals)
//  4. ТРАПЕЗА Y: +35 HP (вначале урон 60)
//  5. ТРАССА ПОСЛЕ ФИКСА: вид с полотна — асфальт виден (было:
//     85% зелени / 0.2% асфальта — дорога под «зелёной стеной»)
//  6. FPS: средний за 5 с ≥ 40 (утончение не рвёт кадры)
//  7. 0 ошибок страницы
// Запуск: node scripts/v50_live.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const { spawnSync } = require('child_process')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
const DIR = '/home/z/my-project/download/v50'
fs.mkdirSync(DIR, { recursive: true })

function greenPct(path, x0f, y0f, x1f, y1f) {
  const py = [
    'from PIL import Image',
    'import sys',
    'im = Image.open(sys.argv[1]).convert("RGB")',
    'w, h = im.size',
    `box = im.crop((int(w*${x0f}), int(h*${y0f}), int(w*${x1f}), int(h*${y1f})))`,
    'px = list(box.getdata())',
    'green = sum(1 for r,g,b in px if g > 70 and g > r*1.15 and g > b*1.12)',
    'asphalt = sum(1 for r,g,b in px if abs(r-g) < 22 and abs(g-b) < 22 and 40 < r < 170 and 40 < g < 170)',
    'print(green/len(px)*100, asphalt/len(px)*100)',
  ].join('\n')
  const r = spawnSync('python3', ['-c', py, path], { encoding: 'utf8' })
  const parts = String(r.stdout).trim().split(/\s+/)
  return { green: parseFloat(parts[0]) || 0, asphalt: parseFloat(parts[1]) || 0 }
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 160)) })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => window.__gameRef.current.jumpFromPlane())
  for (let i = 0; i < 250; i++) {
    if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
    await sleep(300)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
    const st = document.createElement('style')
    st.textContent = '.snap-hide { display: none !important }'
    document.head.appendChild(st)
    for (const d of document.querySelectorAll('div')) {
      if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
        if (d.parentElement) d.parentElement.classList.add('snap-hide')
      }
    }
  })
  await sleep(600)

  // ---- 1. рельеф утончён ----
  const meshInfo = await page.evaluate(() => {
    const tm = window.__gameRef.current.world.terrainMesh
    return { verts: tm.geometry.attributes.position.count }
  })
  check('рельеф: сетка утончена (вершин > 90k, грубая была 31.3k)', meshInfo.verts > 90000, `вершин ${meshInfo.verts}`)

  // ---- 2. грибы заспавнены, поляна найдена ----
  const shrooms = await page.evaluate(() =>
    window.__gameRef.current.loot.entities
      .filter(e => e.alive && e.item.kind === 'heal' && e.item.id === 'mushroom')
      .map(e => ({ x: e.pos.x, z: e.pos.z })))
  check('грибы: лут-семейки заспавнены (≥60)', shrooms.length >= 60, `${shrooms.length} шт`)
  // плотный кластер = поляна: ищем точку с ≥8 грибами в радиусе 12 м
  let glade = null, bestCnt = 0
  for (const s of shrooms) {
    let cnt = 0
    for (const t of shrooms) if (Math.hypot(s.x - t.x, s.z - t.z) < 12) cnt++
    if (cnt > bestCnt) { bestCnt = cnt; glade = s }
  }
  check('поляна: плотный кластер грибов найден (≥8 в радиусе 12 м)', bestCnt >= 8, `${bestCnt} в кластере (${glade.x.toFixed(0)}, ${glade.z.toFixed(0)})`)

  // снимок поляны: стоим в 9 м к югу от центра, смотрим на пенёк
  // (табличка у пня обращена лицом к югу — видна в кадре)
  await page.evaluate(([x, z]) => {
    const g = window.__gameRef.current
    const pl = g.player
    // высоту берём у грибного лута рядом (он стоит на земле)
    const near = g.loot.entities.filter(e => e.alive && e.item.id === 'mushroom' && Math.hypot(e.pos.x - x, e.pos.z - z) < 12)
    const gy = near.length ? Math.min(...near.map(e => e.pos.y)) : 10
    pl.pos.set(x, gy + 1.7, z + 9); pl.vel.set(0, 0, 0)
    pl.yaw = 0; pl.pitch = -0.08; pl.grounded = true
    g.update()
  }, [glade.x, glade.z])
  await sleep(900)
  await page.screenshot({ path: `${DIR}/v50_glade.jpg`, type: 'jpeg', quality: 88 })
  console.log('снимок: v50_glade.jpg')

  // ---- 3-4. сбор F и трапеза Y ----
  const pick = await page.evaluate(() => {
    const g = window.__gameRef.current
    const e = g.loot.entities.find(q => q.alive && q.item.kind === 'heal' && q.item.id === 'mushroom')
    return e ? { x: e.pos.x, y: e.pos.y, z: e.pos.z } : null
  })
  check('гриб: есть живой экземпляр для подбора', !!pick)
  if (pick) {
    await page.evaluate(([x, y, z]) => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.pos.set(x, y, z + 0.6); pl.vel.set(0, 0, 0)
      pl.yaw = Math.PI; pl.pitch = 0; pl.grounded = true
      g.update()
    }, [pick.x, pick.y, pick.z])
    await sleep(400)
    const label = await page.evaluate(() => window.__gameRef.current.interact())
    const inv = await page.evaluate(() =>
      (window.__gameRef.current.player.inv.heals.mushroom ?? 0))
    check('сбор F: гриб в инвентаре', label !== null && inv > 0, `label="${label}", в инвентаре ${inv}`)
    // трапеза: урон до 40 → Y → (таймер доводим до нуля мгновенно —
    // софт-рендер headless даёт 1.5 fps, реального времени ждать
    // пришлось бы ~40 с; логика finishHeal от этого не меняется)
    const hp = await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.hp = 40
      g.player.useHeal('mushroom')
      g.player.healTimer = 0.001
      return g.player.hp
    })
    await sleep(1500)
    const hp2 = await page.evaluate(() => window.__gameRef.current.player.hp)
    check('трапеза Y: +35 HP (40 → 75)', Math.abs(hp2 - 75) < 0.01, `hp=${hp2}`)
  }

  // ---- 5. трасса после фикса: снимок с полотна Р-17 ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(112, 5.5 + 1.7, 178.6); pl.vel.set(0, 0, 0)
    pl.yaw = 1.590; pl.pitch = 0.06; pl.grounded = true
    g.update()
  })
  await sleep(1100)
  await page.screenshot({ path: `${DIR}/v50_road_r17.jpg`, type: 'jpeg', quality: 88 })
  const pxRoad = greenPct(`${DIR}/v50_road_r17.jpg`, 0.30, 0.55, 0.70, 0.99)
  // было: зелень 85.9%, асфальт 0.1%. Теперь асфальт должен быть виден
  check('трасса Р-17: асфальт ВИДЕН с полотна (было 0.1% асфальта)', pxRoad.asphalt > 3 && pxRoad.green < 60, `зелень ${pxRoad.green.toFixed(1)}% / асфальт ${pxRoad.asphalt.toFixed(1)}%`)

  // ---- 6. FPS: софт-рендер headless — меряем «террейн виден/скрыт»:
  // если скрытие рельефа не меняет кадры — узкое место НЕ в нём
  const fpsPair = await page.evaluate(async () => {
    async function measure() {
      const t0 = performance.now()
      let frames = 0
      await new Promise(res => {
        const cnt = () => { frames++; if (performance.now() - t0 < 3000) requestAnimationFrame(cnt); else res() }
        requestAnimationFrame(cnt)
      })
      return frames / ((performance.now() - t0) / 1000)
    }
    const tm = window.__gameRef.current.world.terrainMesh
    const withT = await measure()
    tm.visible = false
    const withoutT = await measure()
    tm.visible = true
    return { withT, withoutT }
  })
  check('FPS: рельеф НЕ режет кадры (скрытие меняет < 2×)',
    fpsPair.withoutT < fpsPair.withT * 2 + 1,
    `с рельефом ${fpsPair.withT.toFixed(1)} / без ${fpsPair.withoutT.toFixed(1)} (софт-рендер)`)

  check('0 ошибок страницы', errs.length === 0, errs.slice(0, 3).join(' | '))
  const fails = results.filter(r => !r.ok).length
  console.log(`\nИТОГ: ${results.length - fails}/${results.length}`)
  await browser.close()
  process.exit(fails ? 1 : 0)
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
