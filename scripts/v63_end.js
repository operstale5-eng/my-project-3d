// v63_end.js — финал матча: смерть игрока → EndScreen со статистикой (место/киллы/урон),
// кнопки работают, перезапуск в лобби без ошибок
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
let pass = 0, fail = 0
function check(name, ok, extra = '') {
  if (ok) pass++; else fail++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
  for (let i = 0; i < 200; i++) {
    const air = await page.evaluate(() => window.__gameRef.current.bots.bots.filter(b => b.alive && (b.state === 'inplane' || b.state === 'freefall' || b.state === 'parachute')).length)
    if (air === 0) break
    await sleep(500)
  }
  // дать статистику: 2 килла ботов через damageBot
  const stat = await page.evaluate(() => {
    const g = window.__gameRef.current
    const bs = g.bots.bots.filter(b => b.alive)
    let killed = 0
    for (let i = 0; i < 2 && i < bs.length; i++) {
      const res = g.bots.damageBot(bs[i], 999, false, g.playerNick || 'ИГРОК', 'ТЕСТ')
      if (res.killed) killed++
    }
    return { killed, shots: g.shotsFired || 0 }
  })
  check('A1 2 убийства засчитаны', stat.killed === 2, `killed=${stat.killed}`)

  // убить игрока честно (через бот-путь onPlayerDamaged → endMatch)
  await page.evaluate(() => { window.__gameRef.current.bots.onPlayerDamaged(9999, 0, 'АУДИТ', 'p92', false) })
  await sleep(2500)
  const phase = await page.evaluate(() => window.__gameRef.current.phase)
  check('A2 фаза после смерти', phase === 'dead' || phase === 'spectate' || phase === 'result', phase)

  // EndScreen DOM
  await sleep(2000)
  const endDom = await page.evaluate(() => {
    const txt = document.body.innerText
    return {
      hasPlace: /#?\s?\d+\s*из\s*\d+/.test(txt) || txt.includes('МЕСТО'),
      hasKills: txt.includes('УБИЙСТВ') || txt.includes('КИЛЛ'),
      hasDamage: txt.includes('УРОН'),
      snippet: txt.slice(0, 400).replace(/\n+/g, ' | ')
    }
  })
  check('A3 EndScreen: место', endDom.hasPlace, endDom.snippet.slice(0, 200))
  check('A4 EndScreen: киллы', endDom.hasKills)
  check('A5 EndScreen: урон', endDom.hasDamage)

  // кнопка возврата в лобби
  let back = false
  try {
    const btn = page.getByRole('button', { name: /ЛОББИ|В ЛОББИ|МЕНЮ|ЗАНОВО/ })
    if (await btn.count()) { await btn.first().click({ timeout: 5000 }); await sleep(3000); back = true }
  } catch (e) { }
  const lobbyPhase = await page.evaluate(() => window.__gameRef?.current ? window.__gameRef.current.phase : 'menu')
  check('A6 возврат в лобби', back && (lobbyPhase === 'menu' || lobbyPhase === 'lobby' || lobbyPhase === 'idle'), `back=${back} phase=${lobbyPhase}`)
  check('A7 ошибок страницы 0', errs.length === 0, errs.length ? errs[0] : 'чисто')
  console.log(`\n=== v63_end: ${pass}/${pass + fail} ===`)
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
