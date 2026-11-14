// v86_boxbots.js — ЯЩИК-боты ДО свапа в солдаты: размер ствола в руках.
// Если buildWeaponModel уже отдал анимированный FBX-прототип (кэш общий),
// а box-боты пишут gun.scale.setScalar(0.95) на корень — ствол ДОЛЖЕН
// раздуться (нормализация ~0.012 на FBX-корне затёрта). Проверяем в
// первые ~8 c после старта матча (до свапа).
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const LOG = '/tmp/v86_box.log'
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
  page.on('pageerror', e => log('PAGE: ' + e.message.slice(0, 150)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').includes('НАЧАТЬ МАТЧ'))
    if (b) b.click()
  })
  // сразу после входа в plane — снимаем box-ботов каждые ~0.7 c
  {
    const t0 = Date.now()
    while (Date.now() - t0 < 120000) {
      if (await page.evaluate(() => window.__gameRef?.current?.phase === 'plane')) break
      await sleep(250)
    }
  }
  for (let s = 0; s < 8; s++) {
    try {
      const t = await page.evaluate(() => {
        const g = window.__gameRef.current
        const out = { t: Math.round(performance.now()), soldiers: 0, rows: [] }
        for (const b of g.bots.bots) {
          out.soldiers += b.mesh.userData && b.mesh.userData.soldier ? 1 : 0
        }
        for (const b of g.bots.bots.slice(0, 6)) {
          const gun = b.mesh.getObjectByName('gun')
          if (!gun) continue
          const s0 = gun.scale.toArray()[0]
          // мировой габарит ствола
          let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], cnt = 0
          gun.updateMatrixWorld(true)
          gun.traverse(o => {
            if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return
            const arr = o.geometry.attributes.position.array
            const e = o.matrixWorld.elements
            const n = arr.length / 3
            for (let k = 0; k < n; k += 3) {
              const x = arr[k * 3] * e[0] + arr[k * 3 + 1] * e[4] + arr[k * 3 + 2] * e[8] + e[12]
              const y = arr[k * 3] * e[1] + arr[k * 3 + 1] * e[5] + arr[k * 3 + 2] * e[9] + e[13]
              const z = arr[k * 3] * e[2] + arr[k * 3 + 1] * e[6] + arr[k * 3 + 2] * e[10] + e[14]
              cnt++
              if (x < mn[0]) mn[0] = x; if (x > mx[0]) mx[0] = x
              if (y < mn[1]) mn[1] = y; if (y > mx[1]) mx[1] = y
              if (z < mn[2]) mn[2] = z; if (z > mx[2]) mx[2] = z
            }
          })
          out.rows.push({
            id: b.id, w: b.weaponId, sc: Math.round(s0 * 1000) / 1000,
            box: cnt ? [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]].map(v => Math.round(v * 100) / 100).join('/') : null,
            vis: b.mesh.visible ? 1 : 0, st: b.state,
          })
        }
        return out
      })
      log('S' + s + ' soldiers=' + t.soldiers + ' ' + JSON.stringify(t.rows.slice(0, 3)))
    } catch (e) {
      log('S' + s + ' ERR ' + String(e).slice(0, 100))
    }
    await sleep(700)
  }
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
