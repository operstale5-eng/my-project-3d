// v86_plane.js — телеметрия «мерцания» в САМОЛЁТЕ (фаза plane,
// репорт игрока: «мерцают глючат в самолете и вне его»).
// Собираем по кадрам: видимость mesh у ботов inplane, ствол в руках
// (visible + МИРОВОЙ габарит ствола — детектор раздувания), клип,
// draw calls; снимаем кадры салона.
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const LOG = '/tmp/v86_plane.log'
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')
const OUT = '/home/z/my-project/download/v86'
try { fs.mkdirSync(OUT, { recursive: true }) } catch {}

async function waitFor(page, fn, timeoutMs = 120000, step = 250) {
  const t0 = Date.now(); let last
  while (Date.now() - t0 < timeoutMs) { last = await fn(); if (last) return last; await sleep(step) }
  return last
}

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  const errors = []
  page.on('pageerror', e => errors.push('PAGE: ' + e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push('CON: ' + m.text()) })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await waitFor(page, () => page.evaluate(() => !!document.querySelector('button')))
  await sleep(25000)
  await page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')]
    const b = btns.find(x => (x.textContent || '').includes('НАЧАТЬ МАТЧ'))
    if (b) b.click()
  })
  await waitFor(page, () => page.evaluate(() => window.__gameRef?.current?.phase === 'plane'))
  log('phase=plane reached')
  await sleep(2500)

  // Телеметрия 70 кадров В САЛОНЕ (боты ещё inplane, до прыжка)
  const data = await page.evaluate(() => {
    const g = window.__gameRef.current
    const origUpdate = g.update.bind(g)
    const rec = { rows: [] }
    const gunBox = () => {
      const out = []
      // 8 ближайших inplane-ботов: габарит СТВОЛА в руках (мировой)
      let n = 0
      for (const b of g.bots.bots) {
        if (b.state !== 'inplane') continue
        if (n++ >= 8) break
        const sa = b.mesh.userData.soldier
        let size = null
        if (sa?.gun) {
          // габарит ствола без THREE: по мировой матрице мешей-потомков
          // (expanded: у анимированных стволов меш скелетный, обходим
          // setFromObject — берём деформацию bind-позы из geometry)
          let n2 = 0, mx = 0, mn = { x: 1e9, y: 1e9, z: 1e9 }, mxv = { x: -1e9, y: -1e9, z: -1e9 }
          sa.gun.traverse(o => {
            const m = o
            if (!m.isMesh || !m.geometry?.attributes?.position) return
            m.updateMatrixWorld(true)
            const p = m.geometry.attributes.position
            const arr = p.array
            for (let i = 0; i < p.count; i++) {
              const vx = arr[i * 3] * m.matrixWorld.elements[0] + arr[i * 3 + 1] * m.matrixWorld.elements[4] + arr[i * 3 + 2] * m.matrixWorld.elements[8] + m.matrixWorld.elements[12]
              const vy = arr[i * 3] * m.matrixWorld.elements[1] + arr[i * 3 + 1] * m.matrixWorld.elements[5] + arr[i * 3 + 2] * m.matrixWorld.elements[9] + m.matrixWorld.elements[13]
              const vz = arr[i * 3] * m.matrixWorld.elements[2] + arr[i * 3 + 1] * m.matrixWorld.elements[6] + arr[i * 3 + 2] * m.matrixWorld.elements[10] + m.matrixWorld.elements[14]
              // робастно: шаг 7 вершин (габарит не меняется от разрежения)
              i += 6
              n2++
              if (vx < mn.x) mn.x = vx; if (vx > mxv.x) mxv.x = vx
              if (vy < mn.y) mn.y = vy; if (vy > mxv.y) mxv.y = vy
              if (vz < mn.z) mn.z = vz; if (vz > mxv.z) mxv.z = vz
            }
          })
          size = n2 ? [
            Math.round((mxv.x - mn.x) * 100) / 100,
            Math.round((mxv.y - mn.y) * 100) / 100,
            Math.round((mxv.z - mn.z) * 100) / 100,
          ] : null
        }
        out.push({
          id: b.id, vis: b.mesh.visible ? 1 : 0,
          gun: sa?.gun?.visible ? 1 : 0,
          gunScale: sa?.gun ? sa.gun.scale.toArray().map(v => Math.round(v * 1000) / 1000).join('/') : '-',
          gunSize: size ? size.join('/') : null,
          clip: sa?.current ?? '-',
        })
      }
      return out
    }
    g.update = () => {
      const r = origUpdate()
      rec.rows.push({
        f: rec.rows.length,
        calls: g.renderer.info.render.calls,
        bots: gunBox(),
        char: {
          vis: g.playerChar?.visible ? 1 : 0,
          clip: g.playerCharAnim?.current ?? '-',
          vm: g.player.viewModel.visible ? 1 : 0,
        },
        fps: Math.round(g.fpsAvg),
      })
      return r
    }
    return new Promise(resolve => {
      let n = 0
      const step = () => {
        n++
        if (n < 70) requestAnimationFrame(step)
        else { g.update = origUpdate; resolve({ rows: rec.rows }) }
      }
      requestAnimationFrame(step)
    })
  })
  // сжатая сводка: уникальные строки по ботам (мерцание = прыгает vis/gun)
  const uniq = {}
  for (const r of data.rows) {
    for (const b of r.bots) {
      const k = b.id
      if (!uniq[k]) uniq[k] = new Set()
      uniq[k].add([b.vis, b.gun, b.clip, b.gunSize].join('|'))
    }
  }
  log('UNIQUE per bot (vis|gun|clip|gunSize XYZ):')
  for (const [k, v] of Object.entries(uniq)) {
    log('bot' + k + ': ' + [...v].slice(0, 6).join('  ///  '))
  }
  log('calls range: ' + Math.min(...data.rows.map(r => r.calls)) + '..' + Math.max(...data.rows.map(r => r.calls)))
  log('char: ' + JSON.stringify(data.rows[0].char) + ' .. ' + JSON.stringify(data.rows[data.rows.length - 1].char))
  log('fps: ' + data.rows.map(r => r.fps).slice(0, 10).join(','))

  // кадры салона
  await page.screenshot({ path: `${OUT}/v86_plane_cabin.png` })
  // вид от 3-го лица в салоне (если можно) — переключаем и снимаем
  await page.evaluate(() => { try { window.__gameRef.current.toggleCamera() } catch (e) { log('' + e) } })
  await sleep(1200)
  await page.screenshot({ path: `${OUT}/v86_plane_tp.png` })
  await page.evaluate(() => { try { window.__gameRef.current.toggleCamera() } catch (e) {} })
  log('errors: ' + JSON.stringify(errors.slice(0, 5)))
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
