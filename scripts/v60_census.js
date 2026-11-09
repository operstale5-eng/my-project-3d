// v60_census.js — почему bake не склеил: перепись сцены
// считаем меши по материалам (uuid), по родителях-группах, типах, тенях
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(6000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(300)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'
    p.pos.set(140, window.__terr(140, 473) + 0.1, 473)
  })
  await sleep(3000)
  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const scene = g.scene
    const mats = new Map()
    const topChildren = []
    let meshN = 0, lineN = 0, castN = 0
    scene.traverse(o => {
      if (o.isMesh) {
        meshN++
        if (o.castShadow) castN++
        const k = o.material.uuid
        if (!mats.has(k)) mats.set(k, { n: 0, type: o.material.type, col: o.material.color ? '#' + o.material.color.getHexString() : '' })
        mats.get(k).n++
      }
      if (o.isLine || o.isLineSegments) lineN++
    })
    for (const c of scene.children) {
      let cnt = 0
      c.traverse(o => { if (o.isMesh) cnt++ })
      if (cnt > 0) topChildren.push({ name: c.name || c.type, meshes: cnt, cast: c.traverse ? undefined : undefined })
    }
    const top = [...mats.values()].sort((a, b) => b.n - a.n)
    const byType = {}
    for (const m of mats.values()) byType[m.type] = (byType[m.type] || 0) + m.n
    return {
      meshN, lineN, castN, distinctMats: mats.size,
      matsByType: byType,
      topMats: top.slice(0, 15),
      sceneChildren: scene.children.map(c => ({ name: (c.name || c.type).slice(0, 40), meshes: (() => { let n = 0; c.traverse(o => { if (o.isMesh) n++ }); return n })() })).sort((a, b) => b.meshes - a.meshes).slice(0, 15),
    }
  })
  console.log(JSON.stringify(r, null, 1))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
