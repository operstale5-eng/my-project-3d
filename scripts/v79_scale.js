// v79_scale.js — фактический размер солдата: проекция в пиксели + цепь scale
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r => ms))
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(15000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 200; i++) {
    const ok = await page.evaluate(() => {
      const g = window.__gameRef?.current
      return g && g.bots.bots[0] && g.bots.bots[0].mesh.userData.soldier ? true : false
    })
    if (ok) break
    await sleep(300)
  }
  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const V = g.player.pos.constructor
    // ставим бота в 5 м перед камерой и рендерим один кадр
    const b = g.bots.bots[3]
    b.alive = true
    const fwd = g.camera.getWorldDirection(new V())
    fwd.y = 0; fwd.normalize()
    b.pos.copy(g.player.pos).addScaledVector(fwd, 5)
    b.pos.y = g.player.pos.y
    b.yaw = Math.atan2(g.player.pos.x - b.pos.x, g.player.pos.z - b.pos.z)
    b.state = 'camp'; b.stateTimer = 90; b.waypoint = null
    b.mesh.visible = true
    g.update()
    // цепочка scale до мешей + мировые кости
    const m = b.mesh
    m.updateMatrixWorld(true)
    const chain = []
    let node = m.getObjectByName('mixamorigHips')
    while (node && node !== g.scene) {
      chain.push({ name: node.name, scale: node.scale.toArray().map(v => +v.toFixed(4)) })
      node = node.parent
    }
    const at = name => {
      const o = m.getObjectByName(name)
      if (!o) return null
      const p = o.getWorldPosition(new V()).project(g.camera)
      return { x: +(p.x * 512 + 512).toFixed(0), y: +(-p.y * 288 + 288).toFixed(0) }
    }
    const meshNodes = []
    m.traverse(o => {
      if (o.isSkinnedMesh) meshNodes.push({
        name: o.name, scale: o.scale.toArray().map(v => +v.toFixed(4)),
        bindMode: o.bindMode, frustumCulled: o.frustumCulled,
      })
    })
    return {
      headPx: at('mixamorigHead'), footPx: at('mixamorigLeftFoot'),
      hipsPx: at('mixamorigHips'),
      handRPx: at('mixamorigRightHand'),
      chainUpToScene: chain.slice(0, 5),
      meshNodes,
      gunPx: (() => {
        const s = m.userData.soldier
        if (!s.gun?.visible) return null
        const p = s.gun.getWorldPosition(new V()).project(g.camera)
        return { x: +(p.x * 512 + 512).toFixed(0), y: +(-p.y * 288 + 288).toFixed(0) }
      })(),
    }
  }).catch(e => ({ err: String(e).slice(0, 150) }))
  console.log(JSON.stringify(r, null, 1))
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
