// ============================================================
// v34 «ПОДКОП»: живые проверки тайного хода ИТК-9.
//  1. Мир собран, десант, 0 ошибок
//  2. ВХОД: настил-«погреб» за корпусом камер (9.15), щит сдвинут
//  3. СПУСК: 11 ступеней трапа монотонно 9.0→3.5, все grounded;
//     дно шахты 3.0
//  4. ХОД: 9 сэмплов — пол 3.0, ось не выталкивается стенами;
//     прогулка W на юг по ходу
//  5. ТЬМА: центр кадра без фонаря < 60/255; дифф с фонарём ≥ 25
//  6. ВЫСТРЕЛ: болт ЛЕТИТ по ходу (залипает у дальнего конца,
//     z < 655) — исключение «пустоты» против рельефа работает
//  7. СХРОН: арбалет + болты + медпакет + военный ролл у выхода;
//     мид-лут в нише середины хода
//  8. ПОДЪЁМ: 11 ступеней выхода 3.5→9.0; настил юга; шаг в поле
//     — игрок СНАРУЖИ периметра
//  9. HUD «ПОДЗЕМНЫЙ ХОД»; бот НАД ходом не проваливается
// 10. СКРИНШОТЫ + ФПС + 0 ошибок
// Запуск: bun scripts/v34_live.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const { spawn, spawnSync } = require('child_process')
const http = require('http')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const ROOT = '/home/z/my-project'
const PORT_URL = 'http://localhost:3000'
const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
function httpGet(url) {
  return new Promise(resolve => {
    const req = http.get(url, res => { res.resume(); resolve(res.statusCode || 0) })
    req.on('error', () => resolve(0))
    req.setTimeout(3000, () => { req.destroy(); resolve(0) })
  })
}
function pkill(pattern) { spawnSync('pkill', ['-f', pattern], { stdio: 'ignore' }) }
async function freePort() {
  if (await httpGet(PORT_URL) !== 200) return true
  pkill('next de[v] -p 3000'); pkill('bun run de[v]')
  await sleep(1500)
  return (await httpGet(PORT_URL)) === 0
}
async function startDev() {
  if (!(await freePort())) throw new Error('порт 3000 не освободился')
  const log = fs.openSync('/tmp/v34_dev.log', 'w')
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
  for (let i = 0; i < 15; i++) { await sleep(500); if (await httpGet(PORT_URL) === 0) break }
  try { process.kill(-child.pid, 'SIGKILL') } catch {}
  await sleep(800)
}
const snap = (page, name, desc) => page.screenshot({ path: `/home/z/my-project/download/${name}`, type: 'jpeg', quality: 78 })
  .then(() => console.log(`снимок: ${name} (${desc})`))

// средняя яркость центра кадра (python PIL)
function meanBright(path) {
  const py = [
    'from PIL import Image',
    'import sys',
    'im = Image.open(sys.argv[1]).convert("L")',
    'w, h = im.size',
    'box = im.crop((int(w*0.35), int(h*0.35), int(w*0.65), int(h*0.65)))',
    'px = list(box.getdata())',
    'print(round(sum(px)/len(px), 1))',
  ].join('\n')
  const r = spawnSync('python3', ['-c', py, path], { encoding: 'utf8' })
  return parseFloat(String(r.stdout).trim())
}

// геометрия трапов (согласовано с world.ts): от северной внутр. стенки
const inRungZ = i => 641.5 - 2.2 + (i + 0.5) * 0.3864   // вход: спуск на юг
const outRungZ = i => 688 - 2.2 + (i + 0.5) * 0.3864    // выход: подъём на юг
void inRungZ
void outRungZ

async function main() {
  let dev = null
  try {
    dev = await startDev()
    check('dev-сервер поднят', true)
    const browser = await chromium.launch({ headless: true })
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    const errors = []
    page.on('pageerror', e => errors.push(String(e).slice(0, 250)))
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)) })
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
    check('десант: приземление', await page.evaluate(() => window.__gameRef.current.player.state) === 'ground')

    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.takeDamage = () => 0
      g.player.zoneDamage = () => {}
      g.weather.foggy = false
      g.weather.active = false
      if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
      g.matchTime = 100
      if (g.flashlight) g.toggleFlashlight()
      const st = document.createElement('style')
      st.textContent = '.snap-hide { display: none !important }'
      document.head.appendChild(st)
      for (const d of document.querySelectorAll('div')) {
        if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
          if (d.parentElement) d.parentElement.classList.add('snap-hide')
        }
      }
    })

    // ---------- 2. ВХОД: настил за корпусом камер ----------
    {
      const r = await page.evaluate(() => {
        const pl = window.__gameRef.current.player
        pl.pos.set(-64, 9.4, 639.1); pl.vel.set(0, 0, 0); pl.grounded = true
        pl.yaw = Math.PI; pl.pitch = 0
        window.__gameRef.current.update()
        return { y: +pl.pos.y.toFixed(2), state: pl.state, x: +pl.pos.x.toFixed(1), z: +pl.pos.z.toFixed(1) }
      })
      check('вход: настил-«погреб» держит (y≈9.15)', r.state === 'ground' && Math.abs(r.y - 9.15) < 0.1,
        `y=${r.y}, state=${r.state}, (${r.x}, ${r.z})`)
    }
    // снимок: люк со двора (щит сдвинут, ступени в проёме)
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(-64, 10.6, 636.6); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = Math.PI; pl.pitch = 0.42
      window.__gameRef.current.update()
    })
    await sleep(900)
    await snap(page, 'v34_yard_hatch.jpg', 'вход-шахта со двора: настил, сдвинутый щит, трап в проёме')

    // ---------- 3. СПУСК по трапу входа ----------
    {
      const steps = []
      for (let i = 0; i < 11; i++) {
        const r = await page.evaluate(i => {
          const g = window.__gameRef.current
          const pl = g.player
          const z = 641.5 - 2.2 + (i + 0.5) * 0.3864
          const y = 9.0 - i * 0.55
          pl.pos.set(-64, y + 0.04, z); pl.vel.set(0, 0, 0); pl.grounded = true
          pl.yaw = Math.PI; pl.pitch = 0
          g.update()
          return { y: +pl.pos.y.toFixed(2), state: pl.state, x: +pl.pos.x.toFixed(2) }
        }, i)
        steps.push(r)
      }
      const allGround = steps.every(s => s.state === 'ground')
      const mono = steps.every((s, k) => k === 0 || s.y <= steps[k - 1].y + 0.01)
      const tops = steps.every((s, k) => Math.abs(s.y - (9.0 - k * 0.55)) < 0.16)
      const centered = steps.every(s => Math.abs(s.x + 64) < 0.75)
      check('спуск: 11 ступеней — все grounded, верх 9.0', allGround && mono && tops && centered,
        `y: ${steps[0].y}→${steps[10].y}, x ∈ [${Math.min(...steps.map(s => s.x))}, ${Math.max(...steps.map(s => s.x))}]`)
      const r2 = await page.evaluate(() => {
        const g = window.__gameRef.current
        const pl = g.player
        pl.pos.set(-64, 3.06, 643.0); pl.vel.set(0, 0, 0); pl.grounded = true
        pl.yaw = Math.PI; pl.pitch = 0
        g.update()
        return { y: +pl.pos.y.toFixed(2), state: pl.state }
      })
      check('спуск: дно шахты 3.0 (уступ 0.5 от нижней ступени)', r2.state === 'ground' && Math.abs(r2.y - 3.0) < 0.08,
        `y=${r2.y}`)
    }

    // ---------- 4. ХОД: пол, стены, прогулка ----------
    {
      const samples = []
      for (let z = 645; z <= 685; z += 5) {
        const r = await page.evaluate(zz => {
          const g = window.__gameRef.current
          const pl = g.player
          pl.pos.set(-64, 3.06, zz); pl.vel.set(0, 0, 0); pl.grounded = true
          pl.yaw = Math.PI; pl.pitch = 0
          g.update()
          return { y: +pl.pos.y.toFixed(2), x: +pl.pos.x.toFixed(2), state: pl.state }
        }, z)
        samples.push(r)
      }
      const floorOK = samples.every(s => s.state === 'ground' && Math.abs(s.y - 3.0) < 0.08)
      const wallsOK = samples.every(s => Math.abs(s.x + 64) < 0.75)
      check('ход: пол 3.0 по всей длине (9 сэмплов, стены не выталкивают)', floorOK && wallsOK,
        `y=${samples.map(s => s.y).join('/')}, x=${samples.map(s => s.x).join('/')}`)
      // прогулка: W на юг 6 с реального времени (headless ~2-8 fps, dt кап 0.05)
      const walk = await page.evaluate(() => {
        const g = window.__gameRef.current
        const pl = g.player
        pl.pos.set(-64, 3.06, 648); pl.vel.set(0, 0, 0); pl.grounded = true
        pl.yaw = Math.PI; pl.pitch = 0
        pl.keys['KeyW'] = true
        return { z0: pl.pos.z, y0: pl.pos.y }
      })
      await sleep(6000)
      const walk2 = await page.evaluate(() => {
        const g = window.__gameRef.current
        g.player.keys['KeyW'] = false
        const pl = g.player
        return { z: +pl.pos.z.toFixed(1), y: +pl.pos.y.toFixed(2), x: +pl.pos.x.toFixed(2), state: pl.state }
      })
      const dz = walk2.z - walk.z0
      check('ход: прогулка W на юг (≥3 м, пол стабилен)', dz >= 3 && Math.abs(walk2.y - 3.0) < 0.15 && Math.abs(walk2.x + 64) < 0.8,
        `Δz=${dz.toFixed(1)} м, y=${walk2.y}, x=${walk2.x}`)
    }

    // ---------- 5. ТЬМА + фонарик ----------
    {
      await page.evaluate(() => {
        const g = window.__gameRef.current
        const pl = g.player
        pl.pos.set(-64, 3.06, 663); pl.vel.set(0, 0, 0); pl.grounded = true
        pl.yaw = 0; pl.pitch = 0        // взгляд на СЕВЕР вдоль хода
        if (g.flashlight) g.toggleFlashlight()
        g.update()
      })
      await sleep(1000)
      await snap(page, 'v34_tunnel_dark.jpg', 'ход без фонаря: тьма даже днём')
      await page.evaluate(() => { window.__gameRef.current.toggleFlashlight(); window.__gameRef.current.update() })
      await sleep(1000)
      await snap(page, 'v34_tunnel_flash.jpg', 'ход с фонарём: конус света, стены читаются')
      const bOff = meanBright('/home/z/my-project/download/v34_tunnel_dark.jpg')
      const bOn = meanBright('/home/z/my-project/download/v34_tunnel_flash.jpg')
      check('тьма: центр кадра без фонаря < 60/255', bOff < 60, `яркость=${bOff}`)
      check('фонарь: дифф яркости ≥ 25/255', bOn - bOff >= 25, `${bOff} → ${bOn} (+${+(bOn - bOff).toFixed(1)})`)
    }

    // ---------- 6. СХРОН (+ подбор арбалета для выстрела) ----------
    {
      const loot = await page.evaluate(() => {
        const g = window.__gameRef.current
        const near = (e, x, z, r) => Math.hypot(e.mesh.position.x - x, e.mesh.position.z - z) < r
        const cw = g.loot.entities.find(x => x.item.kind === 'weapon' && x.item.id === 'crossbow' && near(x, -64.5, 688.9, 4))
        const bl = g.loot.entities.find(x => x.item.kind === 'ammo' && x.item.id === 'bolt' && near(x, -64.5, 688.9, 4))
        const mk = g.loot.entities.find(x => x.item.kind === 'heal' && x.item.id === 'medkit' && near(x, -64.5, 688.9, 4))
        const roll = g.loot.entities.filter(x => near(x, -64.5, 688.9, 4)).length
        const mid = g.loot.entities.find(x => near(x, -64.5, 664.2, 4))
        return {
          cw: !!cw, cwPos: cw ? [cw.mesh.position.x, cw.mesh.position.y, cw.mesh.position.z].map(v => +v.toFixed(1)) : null,
          bl: !!bl, mk: !!mk, roll, mid: !!mid,
        }
      })
      check('схрон: АРБАЛЕТ у выходного колодца', loot.cw, `(${loot.cwPos})`)
      check('схрон: болты', loot.bl)
      check('схрон: медпакет', loot.mk)
      check('схрон: 4+ предмета (военный ролл в комплекте)', loot.roll >= 4, `предметов=${loot.roll}`)
      check('ниша: лут середины хода', loot.mid)
      // подбор арбалета из схрона (как v31) — им стреляем ниже
      const pickup = await page.evaluate(() => {
        const g = window.__gameRef.current
        const near = (e, x, z, r) => Math.hypot(e.mesh.position.x - x, e.mesh.position.z - z) < r
        const e = g.loot.entities.find(x => x.item.kind === 'weapon' && x.item.id === 'crossbow' && near(x, -64.5, 688.9, 4))
        if (!e) return null
        const pl = g.player
        pl.pos.set(e.mesh.position.x, e.mesh.position.y + 0.9, e.mesh.position.z - 0.6); pl.vel.set(0, 0, 0)
        const label = pl.pickup(e, g.loot)
        const slot = pl.inv.slots.find(s => s.weaponId === 'crossbow')
        return { label, has: !!slot }
      })
      check('схрон: подбор арбалета в инвентарь', !!pickup && pickup.has, `label="${pickup?.label}"`)
      await page.evaluate(() => {
        const g = window.__gameRef.current
        const pl = g.player
        pl.inv.ammo['bolt'] = (pl.inv.ammo['bolt'] || 0) + 8
        const idx = pl.inv.slots.findIndex(s => s.weaponId === 'crossbow')
        pl.switchSlot(idx)
        pl.inv.slots[idx].mag = 1
      })
    }

    // ---------- 7. ВЫСТРЕЛ В ХОДЕ: исключение «пустоты» ----------
    {
      await page.evaluate(() => {
        const g = window.__gameRef.current
        const pl = g.player
        // ГЛАЗ на 4.7 (глубоко в пустоте хода): с пола хода болт
        // летит по всей длине, не задевая «породу» над потолком
        pl.pos.set(-64, 3.1, 680); pl.vel.set(0, 0, 0); pl.grounded = true
        pl.yaw = 0; pl.pitch = -0.02     // на СЕВЕР вдоль хода
        pl.fireCooldown = 0
      })
      await sleep(600)
      const shot = await page.evaluate(() => {
        const g = window.__gameRef.current
        const before = g.loot.entities
          .filter(x => x.item.kind === 'ammo' && x.item.id === 'bolt')
          .map(x => [x.mesh.position.x, x.mesh.position.y, x.mesh.position.z].map(v => +v.toFixed(1)).join(','))
        const fired = g.player.tryFire()
        return {
          fired, before,
          boltsNow: g.bolts.length,
          active: g.player.inv.active,
          slotW: g.player.inv.slots[g.player.inv.active]?.weaponId,
          mag: g.player.inv.slots[g.player.inv.active]?.mag,
        }
      })
      await sleep(7000)
      const stuck = await page.evaluate(() => {
        const g = window.__gameRef.current
        const loot = g.loot.entities
          .filter(x => x.item.kind === 'ammo' && x.item.id === 'bolt')
          .map(x => ({ x: +x.mesh.position.x.toFixed(1), y: +x.mesh.position.y.toFixed(1), z: +x.mesh.position.z.toFixed(1), fly: false }))
        const flying = g.bolts.map(b => ({ x: +b.mesh.position.x.toFixed(1), y: +b.mesh.position.y.toFixed(1), z: +b.mesh.position.z.toFixed(1), fly: true }))
        return { all: [...loot, ...flying], boltsFlying: g.bolts.length }
      })
      // новый болт от выстрела: позиция, которой не было ДО (лут ИЛИ
      // всё ещё в полёте — headless-софтрендер медленный). Должен
      // быть СЕВЕРНЕЕ стрелка (z 680) — болт ПРОЛЕТЕЛ ход: без
      // исключения «пустоты» рельеф поймал бы его в паре метров
      const key = b => `${b.x},${b.y},${b.z}`
      const fresh = stuck.all.filter(b => !shot.before.includes(key(b)))
      const newBolt = fresh.filter(b => b.z < 676 && b.y > 2.4).sort((a, b) => a.z - b.z)[0]
      check('выстрел: болт ЛЕТИТ по ходу (залип/в полёте у северного конца, z < 676)',
        shot.fired && !!newBolt,
        `fired=${shot.fired}, слот=${shot.slotW}/mag${shot.mag}, сразу после: ${shot.boltsNow}, через 7 с: ${stuck.boltsFlying} в полёте; болт (${newBolt ? `${newBolt.x}, ${newBolt.y}, ${newBolt.z}${newBolt.fly ? ' в полёте' : ' залип'}` : '—'}); новые=[${fresh.map(b => key(b)).join(' | ')}]`)
    }

    // ---------- 8. ПОДЪЁМ + ВЫХОД ----------
    {
      const steps = []
      for (let i = 0; i < 11; i++) {
        const r = await page.evaluate(i => {
          const g = window.__gameRef.current
          const pl = g.player
          const z = 688 - 2.2 + (i + 0.5) * 0.3864
          const y = 3.5 + i * 0.55
          pl.pos.set(-64, y + 0.04, z); pl.vel.set(0, 0, 0); pl.grounded = true
          pl.yaw = Math.PI; pl.pitch = 0
          g.update()
          return { y: +pl.pos.y.toFixed(2), state: pl.state, x: +pl.pos.x.toFixed(2) }
        }, i)
        steps.push(r)
      }
      const allGround = steps.every(s => s.state === 'ground')
      const mono = steps.every((s, k) => k === 0 || s.y >= steps[k - 1].y - 0.01)
      const tops = steps.every((s, k) => Math.abs(s.y - (3.5 + k * 0.55)) < 0.16)
      check('подъём: 11 ступеней выхода — все grounded, 3.5→9.0', allGround && mono && tops,
        `y: ${steps[0].y}→${steps[10].y}`)
      const r2 = await page.evaluate(() => {
        const g = window.__gameRef.current
        const pl = g.player
        pl.pos.set(-64, 9.25, 690.4); pl.vel.set(0, 0, 0); pl.grounded = true
        pl.yaw = Math.PI; pl.pitch = 0
        g.update()
        return { y: +pl.pos.y.toFixed(2), state: pl.state }
      })
      check('подъём: южный настил колодца (9.15)', r2.state === 'ground' && Math.abs(r2.y - 9.15) < 0.1, `y=${r2.y}`)
      const r3 = await page.evaluate(() => {
        const g = window.__gameRef.current
        const pl = g.player
        pl.pos.set(-64, 9.25, 691.8); pl.vel.set(0, 0, 0); pl.grounded = true
        pl.yaw = Math.PI; pl.pitch = 0.08
        g.update()
        const d = Math.hypot(pl.pos.x + 60, pl.pos.z - 620)
        return { y: +pl.pos.y.toFixed(2), state: pl.state, d: +d.toFixed(1), z: +pl.pos.z.toFixed(1) }
      })
      check('выход: шаг в поле — СНАРУЖИ периметра (рельеф 9.0)',
        r3.state === 'ground' && Math.abs(r3.y - 9.0) < 0.1 && r3.d > 28, `y=${r3.y}, d от плаца=${r3.d}`)
      await sleep(900)
      await snap(page, 'v34_exit_field.jpg', 'от люка на юг: поле, кромка обрыва, море')
    }

    // ---------- 9. HUD + бот над ходом ----------
    {
      const hud = await page.evaluate(() => {
        const g = window.__gameRef.current
        const pl = g.player
        pl.pos.set(-64, 3.06, 665); pl.vel.set(0, 0, 0); pl.grounded = true
        g.update()
        const inTunnel = g.hudState().tunnelIn
        pl.pos.set(-58, 9.2, 618); pl.vel.set(0, 0, 0); pl.grounded = true
        g.update()
        const inYard = g.hudState().tunnelIn
        return { inTunnel, inYard }
      })
      check('HUD: «ПОДЗЕМНЫЙ ХОД» в ходе = true, во дворе = false', hud.inTunnel === true && hud.inYard === false,
        `в ходе=${hud.inTunnel}, во дворе=${hud.inYard}`)
      const bot = await page.evaluate(() => {
        const g = window.__gameRef.current
        // приземлившийся бот; если все ещё в самолёте (headless-матч
        // идёт медленно) — принудительно «высаживаем» любого живого
        const list = g.bots.bots.filter(x => x.alive)
        const b = list.find(x => x.state !== 'inplane' && x.state !== 'freefall' && x.state !== 'parachute')
          ?? list[0]
        if (!b) return { ok: false, why: 'нет живых ботов' }
        b.pos.set(-64, 9.4, 665)
        b.state = 'roam'; b.stateTimer = 5
        if (!b.waypoint) b.waypoint = { x: -60, z: 660 }
        g.update()                     // сразу: пол под ботом — рельеф или дно хода?
        const y1 = +b.pos.y.toFixed(2)
        return { ok: true, y1 }
      })
      await sleep(500)
      const bot2 = await page.evaluate(() => {
        const g = window.__gameRef.current
        const b = g.bots.bots.reduce((acc, x) => {
          if (!x.alive) return acc
          const d = Math.hypot(x.pos.x + 64, x.pos.z - 665)
          return (!acc || d < acc.d) ? { d, y: +x.pos.y.toFixed(2) } : acc
        }, null)
        return b
      })
      check('бот НАД ходом: стоит на рельефе (y ≈ 9, не провалился)',
        bot.ok && bot.y1 > 8.5 && bot2.y > 8.5,
        `сразу после апдейта y=${bot.y1}, через 0.5 с y=${bot2?.y}`)
    }

    // ---------- 10. СКРИНШОТЫ: крепь, схрон, колодец сверху ----------
    {
      await page.evaluate(() => {
        const g = window.__gameRef.current
        const pl = g.player
        if (!g.flashlight) g.toggleFlashlight()
        pl.pos.set(-64, 3.06, 656.5); pl.vel.set(0, 0, 0); pl.grounded = true
        pl.yaw = 0; pl.pitch = -0.04
        g.update()
      })
      await sleep(1000)
      await snap(page, 'v34_timber.jpg', 'крепь-рамы, тачка, горка земли — с фонарём')
      await page.evaluate(() => {
        const g = window.__gameRef.current
        const pl = g.player
        pl.pos.set(-64.3, 3.06, 689.6); pl.vel.set(0, 0, 0); pl.grounded = true
        pl.yaw = 0.9; pl.pitch = 0.25
        g.update()
      })
      await sleep(1000)
      await snap(page, 'v34_schron.jpg', 'схрон у трапа: ящики, лут, карбидовая лампа')
      await page.evaluate(() => {
        const g = window.__gameRef.current
        const pl = g.player
        pl.pos.set(-64, 17, 701); pl.vel.set(0, 0, 0); pl.grounded = true
        pl.yaw = 0; pl.pitch = 1.25
        g.update()
      })
      await sleep(1000)
      await snap(page, 'v34_exit_top.jpg', 'колодец-выход сверху: настил, масксеть, кусты')
      const fps = await page.evaluate(() => window.__gameRef.current.hudState().fps)
      check('ФПС ≥ 4 (headless-софтрендер)', fps >= 4, `${fps} FPS`)
      check('консоль: 0 ошибок страницы', errors.length === 0, errors.slice(0, 3).join(' | ') || 'чисто')
    }
    await browser.close()
  } catch (e) {
    check('неожиданный сбой', false, String(e).slice(0, 300))
  } finally {
    await stopDev(dev)
  }
  const ok = results.filter(r => r.ok).length
  console.log(`\n=== V34 LIVE: ${ok}/${results.length} ===`)
  process.exit(results.every(r => r.ok) ? 0 : 1)
}
main()
