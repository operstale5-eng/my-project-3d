// v64_probe_fix.js — объективная проверка багфиксов крылец:
// через __cn (collidersNear) у столбов: house y1≈y0+2.365 (низ
// наклонённого козырька в точке), townhouse y1≈y0+3.105 и xz ПОД
// плитой балкона (кромка 1.35 от стены). Платформа y1=y0+0.18.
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
    const doors = []
    for (const c of g.scene.children) {
      if (c.type !== 'Group' || !c.children[0] || !c.children[0].isMesh) continue
      const gp = c.children[0].geometry.parameters
      if (!gp) continue
      if (Math.abs(gp.depth - 0.09) < 0.02 && gp.width > 1.0 && gp.width < 3.3 && gp.height > 1.5 && gp.height < 6) {
        const d = { x: c.position.x, y: c.position.y, z: c.position.z, rot: c.rotation.y, pw: gp.width }
        d.townh = d.pw > 1.3
        doors.push(d)
      }
    }
    const T = 0.35, PLATD = 1.44
    const probeDoor = d => {
      const horiz = Math.abs(d.rot) < 0.1
      const perp = horiz ? [0, 1] : [1, 0]
      const out = 1
      for (const s of [1, -1]) {
        const fh = window.__fh(d.x + perp[0] * s * 1.0, d.z + perp[1] * s * 1.0, d.y + 0.5)
        if (fh > d.y + 0.14) { d.out = s; break }
      }
      const postOff = d.townh ? 0.06 : PLATD / 2 - 0.2
      const doorW = d.townh ? 1.5 : 1.25
      const res = { townh: d.townh, y0: +d.y.toFixed(2), posts: [], plat: null, plate: null }
      // платформа: центр в стене + T/2+0.72 наружу
      const pcx = d.x + perp[0] * (T / 2 + 0.72), pcz = d.z + perp[1] * (T / 2 + 0.72)
      res.plat = window.__fh(pcx, pcz, d.y + 2)
      for (const s of [-1, 1]) {
        const px = pcx + perp[0] * postOff + (horiz ? 1 : 0) * s * (doorW / 2 + 0.18)
        const pz = pcz + perp[1] * postOff + (horiz ? 0 : 1) * s * (doorW / 2 + 0.18)
        // наружное удаление от плоскости стены (для taunhouse-кромки)
        const outward = Math.abs(perp[0] ? px - d.x : pz - d.z)
        const near = window.__cn(px, pz) || []
        const postCols = near.filter(c => c.hx < 0.1 && c.hz < 0.1 && c.y1 - c.y0 > 1.5)
        res.posts.push({ px: +px.toFixed(2), pz: +pz.toFixed(2), outward: +outward.toFixed(3), cols: postCols.map(c => ({ y0: +c.y0.toFixed(2), y1: +c.y1.toFixed(2) })) })
        if (d.townh) {
          // плита балкона: floorHeight на посте с высоты 3.3
          res.plate = window.__fh(px, pz, 3.3)
        }
      }
      return res
    }
    const th = doors.find(d => d.townh)
    const hs = doors.find(d => !d.townh)
    return { hs: hs ? probeDoor(hs) : null, th: th ? probeDoor(th) : null }
  })
  console.log(JSON.stringify(report, null, 1))
  await browser.close()
}
main().catch(e => { console.error('ERR', e.message); process.exit(1) })
