// v64_probe_porch.js — метрика крылец v64 «ФАСАД»: по цензусу дверей
// находим townhouse и house, сканируем staticRoot вокруг крыльца:
// платформа (0.18 h), колонны (0.12×H×0.12), козырёк (0.1 h, наклон),
// плита балкона (2.35×0.22×1.35). Сверяем верх колонны с низом
// плиты/козырька В ТОЧКЕ КОЛОННЫ (козырёк наклонён 0.17 наружу)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 300; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'; p.hp = 100
    p.pos.set(0, window.__terr(0, 0) + 30, 0)
    g.matchTime = 210
  })
  await sleep(2000)

  const report = await page.evaluate(() => {
    const g = window.__gameRef.current
    // цензус дверей (как в v64_shots)
    const doors = []
    for (const c of g.scene.children) {
      if (c.type !== 'Group' || !c.children[0] || !c.children[0].isMesh) continue
      const gp = c.children[0].geometry.parameters
      if (!gp) continue
      if (Math.abs(gp.depth - 0.09) < 0.02 && gp.width > 1.0 && gp.width < 3.3 && gp.height > 1.5 && gp.height < 6) {
        const d = { x: c.position.x, y: c.position.y, z: c.position.z, rot: c.rotation.y, pw: gp.width, ph: gp.height }
        d.townh = d.pw > 1.3
        doors.push(d)
      }
    }
    const meshY = m => {
      // мир-масштаб: бокс из единичного boxGeo — scale задаёт габариты
      const s = m.scale
      m.updateMatrixWorld()
      const wp = { x: m.position.x, y: m.position.y, z: m.position.z }
      return { x: +wp.x.toFixed(2), y: +wp.y.toFixed(2), z: +wp.z.toFixed(2), sx: +s.x.toFixed(2), sy: +s.y.toFixed(2), sz: +s.z.toFixed(2), rx: +m.rotation.x.toFixed(2), rz: +m.rotation.z.toFixed(2) }
    }
    const scan = (door, r) => {
      const out = { plats: [], posts: [], canopies: [], plates: [], rails: [] }
      for (const m of g.scene.children) {
        if (!m.isMesh) continue
        const s = m.scale
        m.updateMatrixWorld()
        const wp = { x: m.position.x, y: m.position.y, z: m.position.z }
        if (Math.hypot(wp.x - door.x, wp.z - door.z) > r) continue
        // платформа крыльца: толщина 0.18
        if (Math.abs(s.y - 0.18) < 0.02 && s.x > 1.5) out.plats.push(meshY(m))
        // колонна/столб: 0.12×H×0.12, H>1.5
        if (Math.abs(s.x - 0.12) < 0.02 && Math.abs(s.z - 0.12) < 0.02 && s.y > 1.5) out.posts.push(meshY(m))
        // козырёк: 0.1 толщина, наклонён
        if (Math.abs(s.y - 0.1) < 0.02 && s.x > 1.5 && (Math.abs(m.rotation.x) > 0.05 || Math.abs(m.rotation.z) > 0.05)) out.canopies.push(meshY(m))
        // плита балкона: 2.35×0.22×1.35
        if (Math.abs(s.y - 0.22) < 0.02 && Math.abs(s.x - 2.35) < 0.1) out.plates.push(meshY(m))
        // капитель 0.22×0.1×0.22
        if (Math.abs(s.x - 0.22) < 0.02 && Math.abs(s.y - 0.1) < 0.02) out.rails.push(meshY(m))
      }
      return out
    }
    const th = doors.find(d => d.townh)
    const hs = doors.find(d => !d.townh)
    return { th: th ? scan(th, 6) : null, hs: hs ? scan(hs, 6) : null }
  })
  console.log(JSON.stringify(report, null, 1))
  await browser.close()
}
main().catch(e => { console.error('ERR', e.message); process.exit(1) })
