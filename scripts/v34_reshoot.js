// ============================================================
// v34 «ПОДКОП»: пересъёмка для VLM-дефектовки — правильные
// ракурсы (вход с юга над двором, выход отвесно над колодцем),
// оружие убрано в «кулачный» слот, чтобы модель не закрывала
// кадр. Запуск: bun scripts/v34_reshoot.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const { spawn, spawnSync } = require('child_process')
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
function pkill(pattern) { spawnSync('pkill', ['-f', pattern], { stdio: 'ignore' }) }
async function main() {
  let dev = null
  try {
    if (await httpGet(PORT_URL) !== 200) {
      pkill('next de[v] -p 3000'); pkill('bun run de[v]'); await sleep(1500)
      const log = fs.openSync('/tmp/v34_reshoot.log', 'w')
      dev = spawn('bun', ['run', 'dev'], { cwd: ROOT, detached: true, stdio: ['ignore', log, log] })
      const t0 = Date.now()
      while (Date.now() - t0 < 180000) { if (await httpGet(PORT_URL) === 200) break; await sleep(800) }
    }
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
      g.weather.foggy = false
      g.weather.active = false
      if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
      g.matchTime = 100
      if (g.flashlight) g.toggleFlashlight()
      // оружие в «кулачный» слот — модель не закрывает кадр
      g.player.switchSlot(3)
      const st = document.createElement('style')
      st.textContent = '.snap-hide { display: none !important }'
      document.head.appendChild(st)
      for (const d of document.querySelectorAll('div')) {
        if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
          if (d.parentElement) d.parentElement.classList.add('snap-hide')
        }
      }
    })

    const place = (x, y, z, yaw, pitch) => page.evaluate(([x, y, z, yaw, pitch]) => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.pos.set(x, y, z); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = yaw; pl.pitch = pitch
      g.update()
    }, [x, y, z, yaw, pitch])

    // 1. ВХОД: с юга над двором — настил, проём с трапом, корпус за ним
    // (pitch ОТРИЦАТЕЛЬНЫЙ = вниз: положительный в этой игре смотрит ВВЕРХ)
    await place(-64, 12.3, 645.2, 0, -0.55)
    await sleep(900)
    await page.screenshot({ path: '/home/z/my-project/download/v34_yard_hatch.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v34_yard_hatch.jpg')

    // 2. ВЫХОД: под углом сверху-юга — настил, чёрный лаз, сеть, кусты
    await place(-64, 12.5, 692, 0, -0.55)
    await sleep(900)
    await page.screenshot({ path: '/home/z/my-project/download/v34_exit_top.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v34_exit_top.jpg')

    // 3. ОТ ЛЮКА НА ЮГ: поле, обрыв, море
    await place(-64, 9.25, 691.8, Math.PI, -0.05)
    await sleep(900)
    await page.screenshot({ path: '/home/z/my-project/download/v34_exit_field.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v34_exit_field.jpg')

    // 4. ТЬМА без фонаря (взгляд на север вдоль хода)
    await place(-64, 3.06, 663, 0, 0)
    await sleep(900)
    await page.screenshot({ path: '/home/z/my-project/download/v34_tunnel_dark.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v34_tunnel_dark.jpg')

    // 5. ХОД С ФОНАРЁМ: крепь, тачка, горка
    await page.evaluate(() => { window.__gameRef.current.toggleFlashlight() })
    await place(-64, 3.06, 656.5, 0, -0.04)
    await sleep(900)
    await page.screenshot({ path: '/home/z/my-project/download/v34_timber.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v34_timber.jpg')

    // 6. СХРОН у трапа выхода: ящики, лут, лампа
    await place(-63.9, 3.06, 689.3, 0.35, -0.3)
    await sleep(900)
    await page.screenshot({ path: '/home/z/my-project/download/v34_schron.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v34_schron.jpg')

    // 7. ФОНАРЬ В ХОДЕ (дубль после пересъёмки — тот же ракурс, что тьма)
    await place(-64, 3.06, 663, 0, 0)
    await sleep(900)
    await page.screenshot({ path: '/home/z/my-project/download/v34_tunnel_flash.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v34_tunnel_flash.jpg')

    await browser.close()
  } finally {
    if (dev) { try { process.kill(-dev.pid, 'SIGTERM') } catch {} }
  }
  console.log('=== ПЕРЕСЪЁМКА v34 ГОТОВА ===')
}
main()
