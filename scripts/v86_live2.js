// v86_live2.js — приёмка по стадиям с НОВЫМ браузером на стадию
// (краш рендер-процесса на этапе прыжка не должен съедать всё).
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/home/z/my-project/download/v86'
try { fs.mkdirSync(OUT, { recursive: true }) } catch {}
const LOG = '/tmp/v86_live2.log'
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')

async function newStartedPage() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  const errors = []
  page.on('pageerror', e => errors.push('PAGE: ' + e.message.slice(0, 150)))
  page.on('crash', () => errors.push('CRASH'))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').includes('НАЧАТЬ МАТЧ'))
    if (b) b.click()
  })
  {
    const t0 = Date.now()
    while (Date.now() - t0 < 120000) {
      if (await page.evaluate(() => window.__gameRef?.current?.phase === 'plane')) break
      await sleep(250)
    }
  }
  return { browser, page, errors }
}

async function main() {
  // ---------- стадия 1: салон ----------
  {
    const { browser, page, errors } = await newStartedPage()
    {
      const t0 = Date.now()
      while (Date.now() - t0 < 25000) {
        if (await page.evaluate(() => {
          const g = window.__gameRef.current
          const b0 = g.bots.bots[0]
          return b0 && b0.mesh.userData && b0.mesh.userData.soldier
        })) break
        await sleep(500)
      }
    }
    await sleep(1500)
    const sizes = []
    for (let s = 0; s < 6; s++) {
      const t = await page.evaluate(() => {
        const g = window.__gameRef.current
        const out = []
        for (const b of g.bots.bots.slice(0, 3)) {
          const gun = b.mesh.getObjectByName('gun')
          if (!gun) continue
          let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]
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
              if (x < mn[0]) mn[0] = x; if (x > mx[0]) mx[0] = x
              if (y < mn[1]) mn[1] = y; if (y > mx[1]) mx[1] = y
              if (z < mn[2]) mn[2] = z; if (z > mx[2]) mx[2] = z
            }
          })
          out.push([mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]].map(v => Math.round(v * 100) / 100).join('/'))
        }
        return out
      })
      sizes.push(t.join(' '))
      await sleep(700)
    }
    log('A cabin gun sizes (стабильность = одинаковые строки):')
    sizes.forEach(s => log('  ' + s))
    await page.screenshot({ path: `${OUT}/v86_cabin.png` })
    log('stage1 errors: ' + JSON.stringify(errors.slice(0, 3)))
    await browser.close()
  }
  // ---------- стадия 2: прыжок → земля (отдельный браузер) ----------
  {
    const { browser, page, errors } = await newStartedPage()
    await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
    {
      const t0 = Date.now()
      while (Date.now() - t0 < 240000) {
        let st = null
        try {
          st = await page.evaluate(() => window.__gameRef.current.player.state)
        } catch (e) { log('poll err: ' + String(e).slice(0, 80)); break }
        if (st === 'ground') break
        await sleep(700)
      }
    }
    log('landed, errors: ' + JSON.stringify(errors.slice(0, 3)))
    try {
      await page.evaluate(() => {
        const g = window.__gameRef.current
        g.zone.timer = 99999
        const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
        g.player.pos.set(t.x, 2.2, t.z)
        g.player.setState('ground')
        g.player.yaw = 0; g.player.pitch = -0.05
        g.player.inv.slots[0] = { weaponId: 'akm', mag: 30, att: [] }
        g.player.inv.activeSlot = 0
        g.player.inv.ammo['762'] = 180
        let k = 0
        for (const b of g.bots.bots) {
          if (!b.alive) continue
          if (k >= 3) { b.pos.set(t.x + 300, 60, t.z + 300); b.waypoint = null; continue }
          const d = 8 + k * 5
          b.pos.set(t.x, 2.2, t.z - d)
          b.yaw = 0
          b.state = 'ground'
          b.hp = 100
          k++
        }
      })
      await sleep(2000)
      const vmBox = await page.evaluate(() => {
        const g = window.__gameRef.current
        const vm = g.player.viewModel
        let gun = null
        vm.traverse(o => { if (o.name === 'weapon_akm') gun = o })
        if (!gun) return null
        let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]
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
            if (x < mn[0]) mn[0] = x; if (x > mx[0]) mx[0] = x
            if (y < mn[1]) mn[1] = y; if (y > mx[1]) mx[1] = y
            if (z < mn[2]) mn[2] = z; if (z > mx[2]) mx[2] = z
          }
        })
        return [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]].map(v => Math.round(v * 100) / 100)
      })
      log('C FP akm world box: ' + JSON.stringify(vmBox))
      await page.screenshot({ path: `${OUT}/v86_fp_akm.png` })
      await page.evaluate(() => { window.__gameRef.current.tryFire() })
      await sleep(300)
      await page.screenshot({ path: `${OUT}/v86_fp_akm_fire.png` })
      await page.evaluate(() => { window.__gameRef.current.toggleCamera() })
      await sleep(1200)
      await page.screenshot({ path: `${OUT}/v86_tp_player.png` })
      const tpInfo = await page.evaluate(() => {
        const g = window.__gameRef.current
        const ch = g.playerChar
        const gun = ch.getObjectByName('gun')
        const sa = g.playerCharAnim
        return { charVis: ch.visible, gunVis: gun ? gun.visible : null, clip: sa.current, cam: g.camMode }
      })
      log('D TP: ' + JSON.stringify(tpInfo))
      const botGuns = await page.evaluate(() => {
        const g = window.__gameRef.current
        const out = []
        for (const b of g.bots.bots) {
          const d = Math.hypot(b.pos.x - g.player.pos.x, b.pos.z - g.player.pos.z)
          if (d > 30) continue
          const sa = b.mesh.userData.soldier
          out.push({ d: Math.round(d), w: b.weaponId, gun: sa?.gun?.visible ? 1 : 0, clip: sa?.current ?? '-' })
        }
        return out
      })
      log('E ground bots: ' + JSON.stringify(botGuns))
      await page.screenshot({ path: `${OUT}/v86_tp_bots.png` })
      await page.evaluate(() => {
        const g = window.__gameRef.current
        const e = g.loot.entities.find(x => x.item.kind === 'weapon')
        if (e) { g.player.pos.set(e.mesh.position.x, 2.2, e.mesh.position.z + 1.5) }
      })
      await sleep(800)
      await page.screenshot({ path: `${OUT}/v86_loot.png` })
    } catch (e) {
      log('stage2 inner err: ' + String(e).slice(0, 150))
    }
    log('stage2 errors: ' + JSON.stringify(errors.slice(0, 5)))
    await browser.close()
  }
  log('DONE')
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
