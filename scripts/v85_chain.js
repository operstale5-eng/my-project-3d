// v85_chain.js — полная цепочка трансформов вьюмодели akm:
// model → weapon_akm → inner → fbxRoot → mesh: pos/rot/scale на каждом
// уровне + скелетные bind-матрицы. Против ПРОТОТИПА (до клона).
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const LOG = '/tmp/v85_chain.log'
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')

async function waitFor(page, fn, timeoutMs = 120000, step = 250) {
  const t0 = Date.now(); let last
  while (Date.now() - t0 < timeoutMs) { last = await fn(); if (last) return last; await sleep(step) }
  return last
}

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await waitFor(page, () => page.evaluate(() => !!document.querySelector('button')))
  await sleep(25000)
  await page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')]
    const b = btns.find(x => (x.textContent || '').includes('НАЧАТЬ МАТЧ'))
    if (b) b.click()
  })
  await waitFor(page, () => page.evaluate(() => window.__gameRef?.current?.phase === 'plane'))
  await sleep(2500)
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  await waitFor(page, () => page.evaluate(() => window.__gameRef.current.player.state === 'ground'), 240000)
  await waitFor(page, () => page.evaluate(() => window.__gameRef.current.playerChar ? true : false), 60000)

  const chain = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.zone.timer = 99999
    const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
    g.player.pos.set(t.x, 2.2, t.z)
    g.player.setState('ground')
    g.player.inv.slots[0] = { weaponId: 'akm', mag: 30, att: [] }
    g.player.inv.activeSlot = 0
    g.player.inv.ammo['762'] = 180
    for (const b of g.bots.bots) { if (b.alive) { b.pos.set(t.x + 300, 60, t.z + 300); b.waypoint = null } }
    g.update()
    const dump = (root, label) => {
      const lines = []
      const walk = (o, depth) => {
        const p = o.position ? `p(${+o.position.x.toFixed(3)},${+o.position.y.toFixed(3)},${+o.position.z.toFixed(3)})` : ''
        const r = o.rotation ? `r(${+o.rotation.x.toFixed(2)},${+o.rotation.y.toFixed(2)},${+o.rotation.z.toFixed(2)})` : ''
        const s = o.scale ? `s(${+o.scale.x.toFixed(4)},${+o.scale.y.toFixed(4)},${+o.scale.z.toFixed(4)})` : ''
        lines.push('  '.repeat(depth) + o.name + ':' + o.type + ' ' + p + ' ' + r + ' ' + s)
        for (const c of o.children) if (c.name !== 'vmHands' && c.name !== 'flash') walk(c, depth + 1)
      }
      walk(root, 0)
      return label + '\n' + lines.join('\n')
    }
    const p = g.player
    const model = p.weaponModels.get('akm')
    const out = []
    out.push(dump(model, '=== CLONE (вьюмодель) ==='))
    // прототип — из кэша ботов нельзя... найдём через any bot с akm? нет —
    // используем soldier-объект бота с akm (там тот же клоySkinned путь)
    // а сам прототип: weaponProtoCache недоступен — сравним с БОТОМ
    const botAkm = g.bots.bots.find(b => b.mesh.userData.soldier && b.weaponId === 'akm')
    if (botAkm) {
      const gun = botAkm.mesh.getObjectByName('gun')
      out.push(dump(gun, '=== GUN БОТА (cloneSkinned из того же прототипа) ==='))
    }
    return out.join('\n\n')
  })
  log(chain)
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
