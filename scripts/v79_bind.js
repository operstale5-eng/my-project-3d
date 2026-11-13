// v79_bind.js — как стоит SWAT в БИНДЕ (без клипов): skeleton.pose()
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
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
    const b = g.bots.bots[3]
    const m = b.mesh
    // остановить анимацию и вернуть скелет в бинд
    const s = m.userData.soldier
    s.mixer.stopAllAction()
    let skel = null
    m.traverse(o => { if (o.isSkinnedMesh && !skel) skel = o.skeleton })
    skel.pose()
    m.updateMatrixWorld(true)
    const mp = m.getWorldPosition(new V())
    const at = name => {
      const o = m.getObjectByName(name)
      return o ? o.getWorldPosition(new V()).sub(mp).toArray().map(v => +v.toFixed(3)) : null
    }
    const bindPose = {
      hips: at('mixamorigHips'), head: at('mixamorigHead'), headTop: at('mixamorigHeadTop_End'),
      footL: at('mixamorigLeftFoot'), toeL: at('mixamorigLeftToeBase'),
      handL: at('mixamorigLeftHand'), handR: at('mixamorigRightHand'),
    }
    // и сравнение: hips-локаль в бинде
    const hipsNode = m.getObjectByName('mixamorigHips')
    const hipsBindLocal = hipsNode.position.toArray().map(v => +v.toFixed(2))
    // armature node scale
    let arm = hipsNode.parent
    const armInfo = { name: arm.name, scale: arm.scale.toArray().map(v => +v.toFixed(4)), translation: arm.position.toArray().map(v => +v.toFixed(2)) }
    return { bindPose, hipsBindLocal, armInfo }
  }).catch(e => ({ err: String(e).slice(0, 200) }))
  console.log(JSON.stringify(r, null, 1))
  await browser.close()
}
main().catch(e => { console.error('FATAL', String(e).slice(0, 300)); process.exit(1) })
