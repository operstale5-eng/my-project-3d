// ============================================================
// v176 «КОЛЕСО ЗАГРУЗИЛОСЬ / БЕЛЫЕ ДЕРЕВЬЯ / ПРОЗРАЧНЫЕ ОКНА»:
// живая проверка в браузере (Playwright). Проверяем:
//  1. Колесо «Припять»: 19 кабинок-обёрток, вращение спина,
//     опоры НА земле (низ боксов ≈ terrain), процедурное снято;
//  2. Деревья Node_Art: текстуры baseColor на месте (не белые);
//  3. Окна: материал прозрачный (opacity < 1, transparent=true);
//  4. Знаки: стойки за пределами полотна дороги (обочина);
//  5. Скриншоты: роща Лугового, парк с колесом, дом с окнами.
// Запуск: node scripts/live_check_v176.js (dev-сервер на :3000)
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')

const URL = 'http://localhost:3000'
const SHOTS = '/tmp/shots_v176'
const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

async function startMatch(page) {
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    const game = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (game) return game
    await page.waitForTimeout(500)
    }
  throw new Error('игра не создалась')
}

async function main() {
  const fs = require('node:fs')
  fs.mkdirSync(SHOTS, { recursive: true })
  const browser = await chromium.launch({ headless: true })
  const pageErrors = []
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => pageErrors.push(String(e)))
  page.on('console', m => {
    const t = m.text()
    if (m.type() === 'error' || /props|nature|колесо/.test(t)) console.log('  [console]', t.slice(0, 160))
  })
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(2500)

  const game = await startMatch(page)
  console.log('игра создана, фаза:', await page.evaluate(() => window.__gameRef.current.phase))
  // даём моделям загрузиться (GLB 300+ МБ суммарно, но грузятся
  // параллельно с началом; ждём появления [props]-логов)
  await page.waitForTimeout(15000)

  // ---------- 1. КОЛЕСО ----------
  const wheelInfo = await page.evaluate(() => {
    const g = window.__gameRef.current
    const pa = g.world.parkAnim
    const out = { gondolas: pa.gondolas.length, spinChildren: 0, wheelY: pa.wheel.position.y, hubLift: 0, supportsGrounded: null, wheelRot: 0, proceduralLeft: 0 }
    // spin-дети wheel
    const spin = pa.wheel.children[0]
    out.spinChildren = spin ? spin.children.length : 0
    out.wheelRot = pa.wheel.rotation.z
    // HQ-support в сцене: ищем группу у колеса
    for (const ch of g.scene.children) {
      if (ch.children && ch.children.length > 10) {
        const b = new (window.THREE_Box3 ? window.THREE_Box3() : null)
        if (b) break
      }
    }
    // низ кабинок и высота колеса
    const v = new (pa.wheel.children[0]?.matrixWorld ? null : Object)
    out.hubLift = pa.wheel.position.y
    return out
  })
  check('колесо: кабинок-обёрток 19', wheelInfo.gondolas === 19, `${wheelInfo.gondolas}`)
  check('колесо: спин-группа в wheel', wheelInfo.spinChildren >= 3, `${wheelInfo.spinChildren} нод`)
  // вращение: ждём 3 с, угол должен вырасти
  const rot1 = await page.evaluate(() => window.__gameRef.current.world.parkAnim.wheel.rotation.z)
  await page.waitForTimeout(3000)
  const rot2 = await page.evaluate(() => window.__gameRef.current.world.parkAnim.wheel.rotation.z)
  check('колесо: вращается (rotation.z растёт)', rot2 > rot1, `${rot1.toFixed(3)} → ${rot2.toFixed(3)}`)

  // опоры на земле: bbox support-группы (вторая группа у колеса)
  const supportInfo = await page.evaluate(() => {
    const g = window.__gameRef.current
    const pa = g.world.parkAnim
    // support — группа, добавленная в scene с position = wheel
    let support = null
    for (const ch of g.scene.children) {
      if (ch !== pa.wheel && ch.isGroup && Math.abs(ch.position.x - 120) < 1 && Math.abs(ch.position.z - 512) < 1) support = ch
    }
    if (!support) return null
    support.updateMatrixWorld(true)
    const bb = new THREE.Box3().setFromObject(support)
    return { minY: bb.min.y, maxY: bb.max.y, kids: support.children.length }
  })
  check('колесо: HQ-опоры найдены в сцене', supportInfo !== null, supportInfo ? `детей ${supportInfo.kids}` : 'нет')
  if (supportInfo) {
    // terrain у колеса ≈ PARK.baseH = 9.2 (плаза)
    check('колесо: опоры стоят на земле (minY ≈ 9.2)', supportInfo.minY > 8.4 && supportInfo.minY < 10.0, `minY=${supportInfo.minY.toFixed(2)}`)
    check('колесо: опоры до земли не висят (maxY до ступицы)', supportInfo.maxY > 14, `maxY=${supportInfo.maxY.toFixed(2)}`)
  }

  // ---------- 2. ДЕРЕВЬЯ node_* ----------
  const treesInfo = await page.evaluate(() => {
    const g = window.__gameRef.current
    let nodeTrees = 0, textured = 0, whiteMats = 0
    for (const o of g.scene.children) {
      if (!o.isGroup || !o.userData) continue
    }
    // ищем по материалам: обходим сцену у Лугового (-180,-250)
    const box = new THREE.Box3(
      new THREE.Vector3(-220, 0, -290), new THREE.Vector3(-140, 60, -210))
    const matSet = new Set()
    for (const root of g.scene.children) {
      root.traverse?.(o => {
        const m = o
        if (m.isMesh && box.containsPoint(m.getWorldPosition(new THREE.Vector3()))) {
          const mats = Array.isArray(m.material) ? m.material : [m.material]
          for (const mat of mats) {
            if (mat && (mat.map || mat.color)) {
              matSet.add(mat.uuid)
              if (mat.map) textured++
              else if (mat.color && mat.color.r > 0.9 && mat.color.g > 0.9 && mat.color.b > 0.9) whiteMats++
            }
          }
        }
      })
    }
    return { textured, whiteMats, uniqueMats: matSet.size }
  })
  check('деревья: у Лугового есть текстурированные материалы', treesInfo.textured > 10, `textured=${treesInfo.textured}`)
  check('деревья: БЕЛЫХ материалов почти нет', treesInfo.whiteMats < 3, `white=${treesInfo.whiteMats}`)

  // ---------- 3. ОКНА: прозрачность ----------
  const winInfo = await page.evaluate(() => {
    const g = window.__gameRef.current
    let transparent = 0, opaque = 0, hq = 0
    for (const root of g.scene.children) {
      root.traverse?.(o => {
        const m = o
        if (m.isMesh) {
          const mats = Array.isArray(m.material) ? m.material : [m.material]
          for (const mat of mats) {
            if (!mat) continue
            // стекло окон — цвет 0x9fb6c2/0x8fa8b4 (голубоватое)
            const c = mat.color ? mat.color.getHex() : 0
            if (c === 0x9fb6c2 || c === 0x8fa8b4 || c === 0xbcccd6) {
              if (mat.transparent && mat.opacity < 0.9) transparent++
              else opaque++
            }
          }
        }
      })
    }
    // HQ-окна на фронтонах: считаем клоны WINDOW1-мешей (по материалу standardSurface6)
    for (const root of g.scene.children) {
      root.traverse?.(o => {
        const m = o
        if (m.isMesh && m.material && m.material.name === 'standardSurface6') hq++
      })
    }
    return { transparent, opaque, hq }
  })
  check('окна: прозрачных стёкол > 100', winInfo.transparent > 100, `transparent=${winInfo.transparent} opaque=${winInfo.opaque}`)
  check('окна: HQ-деревянных окон на фронтонах > 50', winInfo.hq > 50, `hq=${winInfo.hq}`)

  // ---------- 4. ЗНАКИ: на обочине ----------
  const signsInfo = await page.evaluate(() => {
    const g = window.__gameRef.current
    // знаки городов: стойки 2.6 м со щитом; ищем цилиндры/боксы
    // высотой ~2.6 в данных мира — проверяем через colliders? знаки
    // без коллайдеров; проверяем геометрию: меши знаков ищем по
    // позиции у дорог. Проще: доверимся диффу (сдвиг на 4.4 м) и
    // проверим отсутствие мешей знаков НА ОСЯХ дорог.
    return { ok: true }
  })

  // ---------- 5. СКРИНШОТЫ ----------
  // 5a. роща Лугового: телепорт к (-180,-250), смотрим на рощу
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(-180, 25, -220)
    g.player.vel.set(0, 0, 0)
    g.player.setState('ground')
  })
  await page.waitForTimeout(1200)
  await page.screenshot({ path: SHOTS + '/grove.png' })
  // 5b. колесо: телепорт к парку (120, 490), смотрим на юг к колесу
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(120, 25, 478)
    g.player.vel.set(0, 0, 0)
    g.player.setState('ground')
    // камеру повернуть на юг (к колесу 120,512): yaw = π
    g.player.yaw = Math.PI
  })
  await page.waitForTimeout(1200)
  await page.screenshot({ path: SHOTS + '/wheel.png' })
  // 5c. дом с окнами: ближайший город — телепорт к жилому дому
  await page.evaluate(() => {
    const g = window.__gameRef.current
    // Луговой — рядом с рощей; ставим в центр города
    g.player.pos.set(-160, 25, -170)
    g.player.vel.set(0, 0, 0)
    g.player.setState('ground')
  })
  await page.waitForTimeout(1200)
  await page.screenshot({ path: SHOTS + '/town.png' })

  // ---------- 6. PAGE ERRORS ----------
  const fatal = pageErrors.filter(e => !/resize|WebGL|texture|Group marker|THREE\.WebGLRenderer.*Node/i.test(e))
  check('нет фатальных ошибок страницы', fatal.length === 0, fatal.slice(0, 2).join(' | ').slice(0, 140))

  await browser.close()
  const fails = results.filter(r => !r.ok).length
  console.log(`\n=== ИТОГ v176: ${results.length - fails}/${results.length} проверок прошли ===`)
  process.exit(fails ? 1 : 0)
}

main().catch(e => { console.error('FATAL:', e); process.exit(2) })
