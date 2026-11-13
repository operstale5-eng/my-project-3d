// v79_bind2.js — чистый бинд TEMPLATE (солдат-кит, без анимации)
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
      return g && g.bots.soldierKit ? true : false
    })
    if (ok) break
    await sleep(300)
  }
  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const kit = g.bots.soldierKit
    if (!kit?.template) return { err: 'no kit' }
    const V = g.player.pos.constructor
    const tpl = kit.template
    tpl.updateMatrixWorld(true)
    const origin = tpl.getWorldPosition(new V())
    const at = name => {
      const o = tpl.getObjectByName(name)
      return o ? o.getWorldPosition(new V()).sub(origin).toArray().map(v => +v.toFixed(3)) : null
    }
    const local = name => {
      const o = tpl.getObjectByName(name)
      return o ? o.position.toArray().map(v => +v.toFixed(3)) : null
    }
    return {
      world: {
        hips: at('mixamorigHips'), head: at('mixamorigHead'), headTop: at('mixamorigHeadTop_End'),
        footL: at('mixamorigLeftFoot'), toeL: at('mixamorigLeftToeBase'),
        handL: at('mixamorigLeftHand'), handR: at('mixamorigRightHand'),
        spine: at('mixamorigSpine'),
      },
      local: { hips: local('mixamorigHips'), footL: local('mixamorigLeftFoot'), head: local('mixamorigHead') },
      scaleTpl: tpl.scale.toArray().map(v => +v.toFixed(4)),
    }
  }).catch(e => ({ err: String(e).slice(0, 200) }))
  console.log(JSON.stringify(r, null, 1))
  await browser.close()
}
main().catch(e => { console.error('FATAL', String(e).slice(0, 300)); process.exit(1) })
