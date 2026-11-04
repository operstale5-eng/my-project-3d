// v26: диагностика камеры — что видит игрок после телепорта.
// Дампим позу/камеру и трассируем луч к корпусу санатория.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const { spawn } = require('child_process')
const http = require('http')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const ROOT = '/home/z/my-project'
const PORT_URL = 'http://localhost:3000'
function httpGet(url) {
  return new Promise(resolve => {
    const req = http.get(url, res => { res.resume(); resolve(res.statusCode || 0) })
    req.on('error', () => resolve(0))
    req.setTimeout(3000, () => { req.destroy(); resolve(0) })
  })
}
async function startDev() {
  if (await httpGet(PORT_URL) === 200) return null
  const log = fs.openSync('/tmp/v26_diag.log', 'w')
  const child = spawn('bun', ['run', 'dev'], { cwd: ROOT, detached: true, stdio: ['ignore', log, log] })
  const t0 = Date.now()
  while (Date.now() - t0 < 180000) {
    if (await httpGet(PORT_URL) === 200) return child
    await sleep(800)
  }
  throw new Error('dev не поднялся')
}
async function stopDev(child) {
  if (!child) return
  try { process.kill(-child.pid, 'SIGTERM') } catch {}
  await sleep(1500)
  try { process.kill(-child.pid, 'SIGKILL') } catch {}
}

async function main() {
  let dev = null
  try {
    dev = await startDev()
    const browser = await chromium.launch({ headless: true })
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    await page.goto(PORT_URL, { waitUntil: 'domcontentloaded', timeout: 90000 })
    await sleep(5000)
    await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
    for (let i = 0; i < 240; i++) {
      if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
      await sleep(400)
    }
    await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
    for (let i = 0; i < 250; i++) {
      if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
      await sleep(300)
    }
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.takeDamage = () => 0
      g.player.zoneDamage = () => {}
    })
    // телепорт: пирс с возвышения + ЯСНАЯ погода + без баннера
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.weather.foggy = false
      g.weather.active = false
      if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
      const st = document.createElement('style')
      st.textContent = '.snap-hide { display: none !important }'
      document.head.appendChild(st)
      const hide = () => {
        for (const d of document.querySelectorAll('div')) {
          if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
            if (d.parentElement) d.parentElement.classList.add('snap-hide')
          }
        }
      }
      hide(); setInterval(hide, 2000)
      const pl = g.player
      pl.pos.set(178, 5.5, 195); pl.vel.set(0, 0, 0); pl.grounded = true
      const dx = 144 - 178, dz = 195 - 195
      pl.yaw = Math.atan2(-dx, -dz)
      pl.pitch = 0.12
    })
    await sleep(2000)
    const state = await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      const dir = pl.lookDir()
      // мировая матрица камеры: позиция (столбец 14) и взгляд (−Z)
      const e = g.camera.matrixWorld.elements
      const camPos = { x: e[12], y: e[13], z: e[14] }
      const len = Math.hypot(e[8], e[9], e[10])
      const camDir = { x: -e[8] / len, y: -e[9] / len, z: -e[10] / len }
      // вертикальный FOV и дистанция до корпуса (138, 15, 195)
      const distCorps = Math.hypot(138 - camPos.x, 15 - camPos.y, 195 - camPos.z)
      return {
        playerPos: { x: pl.pos.x, y: pl.pos.y, z: pl.pos.z },
        yaw: pl.yaw, pitch: pl.pitch,
        lookDir: { x: dir.x, y: dir.y, z: dir.z },
        camPos, camDir, distCorps,
        fov: g.camera.fov,
        renderScale: g.renderScale,
        fog: g.scene.fog ? { near: g.scene.fog.near, far: g.scene.fog.far } : null,
      }
    })
    console.log(JSON.stringify(state, null, 1))
    // проекция углов корпуса на экран + чтение пикселов
    const proj = await page.evaluate(() => {
      const g = window.__gameRef.current
      const cam = g.camera
      const W = 1280, H = 720
      const toScreen = (x, y, z) => {
        const v = new (Object.getPrototypeOf(cam.position).constructor)(x, y, z)
        v.project(cam)
        return { sx: Math.round((v.x + 1) / 2 * W), sy: Math.round((1 - v.y) / 2 * H), behind: v.z > 1 }
      }
      const corners = [
        toScreen(125, 8.7, 188), toScreen(151, 8.7, 188),
        toScreen(125, 15.3, 202), toScreen(151, 15.3, 202),
        toScreen(138, 18, 195),
      ]
      // пикселы по центру корпуса (через canvas в WebGL-режиме нельзя читать
      // напрямую — читаем через renderer.readPixels аналога: drawImage)
      return { corners }
    })
    console.log('проекция углов корпуса:', JSON.stringify(proj))
    // v26 topdown: проекция ключевых точек санатория
    const key = await page.evaluate(() => {
      const g = window.__gameRef.current
      const cam = g.camera
      const W = 1280, H = 720
      const toScreen = (x, y, z) => {
        const v = new (Object.getPrototypeOf(cam.position).constructor)(x, y, z)
        v.project(cam)
        return { sx: Math.round((v.x + 1) / 2 * W), sy: Math.round((1 - v.y) / 2 * H), behind: v.z > 1 }
      }
      return {
        corps: toScreen(138, 12, 195),
        pierMid: toScreen(230, 2.2, 195),
        pierHead: toScreen(246, 2.2, 195),
        boat: toScreen(250, 0.5, 202),
        gazebo: toScreen(160, 6.5, 218),
        shelf: toScreen(202, 3.4, 195),
      }
    })
    console.log('ключевые точки:', JSON.stringify(key))
    // есть ли в сцене геометрия корпуса? (трассировка по мешам)
    const corp = await page.evaluate(() => {
      const g = window.__gameRef.current
      const THREEv = g.scene.children[0] && null
      // ищем меши, чей bbox содержит точку внутри корпуса (138, 12, 195)
      const found = []
      const box = new (window.__three_box || class { constructor() {} })
      void box; void THREEv
      // вручную: перебираем direct-детей сцены (запечённые чанки)
      for (const child of g.scene.children) {
        const m = child
        if (!m.isMesh || !m.geometry || !m.geometry.attributes) continue
        const pos = m.geometry.attributes.position
        if (!pos) continue
        // bbox по миру (запечённые — матрица единичная)
        m.updateMatrixWorld?.()
        let minx = 1e9, miny = 1e9, minz = 1e9, maxx = -1e9, maxy = -1e9, maxz = -1e9
        const arr = pos.array
        for (let i = 0; i < arr.length; i += 3) {
          if (arr[i] < minx) minx = arr[i]
          if (arr[i] > maxx) maxx = arr[i]
          if (arr[i+1] < miny) miny = arr[i+1]
          if (arr[i+1] > maxy) maxy = arr[i+1]
          if (arr[i+2] < minz) minz = arr[i+2]
          if (arr[i+2] > maxz) maxz = arr[i+2]
        }
        // содержит ли точку (138, 12, 195)?
        if (minx <= 138 && maxx >= 138 && miny <= 12 && maxy >= 12 && minz <= 195 && maxz >= 195) {
          found.push({
            verts: pos.count,
            bbox: [minx.toFixed(0), miny.toFixed(0), minz.toFixed(0), maxx.toFixed(0), maxy.toFixed(0), maxz.toFixed(0)],
            visible: m.visible,
            color: m.material && m.material.color ? '#' + m.material.color.getHexString() : '?',
          })
        }
      }
      return found
    })
    console.log('меши, содержащие точку корпуса (138,12,195):', JSON.stringify(corp, null, 1))
    // прямой поиск: меши с материалом кремового цвета корпуса (0xded6c2)
    const cream = await page.evaluate(() => {
      const g = window.__gameRef.current
      const found = []
      for (const child of g.scene.children) {
        const m = child
        if (!m.isMesh || !m.material || !m.material.color) continue
        const hex = m.material.color.getHexString()
        if (['ded6c2', 'bfb49c', 'a89e88', '6e7f6a', 'e8e2d4'].includes(hex)) {
          const pos = m.geometry.attributes.position
          const arr = pos.array
          let minx = 1e9, miny = 1e9, minz = 1e9, maxx = -1e9, maxy = -1e9, maxz = -1e9
          for (let i = 0; i < arr.length; i += 3) {
            minx = Math.min(minx, arr[i]); maxx = Math.max(maxx, arr[i])
            miny = Math.min(miny, arr[i+1]); maxy = Math.max(maxy, arr[i+1])
            minz = Math.min(minz, arr[i+2]); maxz = Math.max(maxz, arr[i+2])
          }
          found.push({ hex, verts: pos.count, bbox: [minx.toFixed(0), miny.toFixed(1), minz.toFixed(0), maxx.toFixed(0), maxy.toFixed(1), maxz.toFixed(0)], visible: m.visible })
        }
      }
      return found
    })
    console.log('кремовые меши корпуса:', JSON.stringify(cream, null, 1))
    await page.screenshot({ path: '/home/z/my-project/download/v26_diag_cam.jpg', type: 'jpeg', quality: 80 })
    await browser.close()
  } finally {
    await stopDev(dev)
  }
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
