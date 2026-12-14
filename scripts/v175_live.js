// v175 live: HQ-колесо «Припять» (вращение+посадка F), HQ-окна,
// Node_Art деревья, знак на обочине — пруфы, ошибки 0
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERROR: ' + String(e).slice(0, 120)));
  p.on('console', m => { if (m.type() === 'error' && !/GLTFLoader|texture|WebGL/i.test(m.text())) errs.push('CONSOLE: ' + m.text().slice(0, 120)) });
  const req404 = [];
  p.on('response', r => { if (r.status() >= 400 && /models/.test(r.url())) req404.push(r.url().split('/models/')[1]) });
  await p.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 300000 });
  for (let i = 0; i < 40; i++) { try { if (await p.evaluate(() => [...document.querySelectorAll('button')].some(x => /НАЧАТЬ МАТЧ/i.test(x.textContent)))) break } catch { } await sleep(1500) }
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /^БЫСТРАЯ$/i.test(x.textContent.trim()))?.click() });
  await sleep(700);
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /НАЧАТЬ МАТЧ/i.test(x.textContent))?.click() });
  for (let i = 0; i < 40; i++) { const ok = await p.evaluate(() => window.__gameRef?.current?.phase === 'playing').catch(() => false); if (ok) break; await p.evaluate(() => { const g = window.__gameRef?.current; if (g?.jumpFromPlane && !g.planeJumped) g.jumpFromPlane() }).catch(() => { }); await sleep(1500) }
  // ждём HQ-пропы (колесо: gondolas > 10, т.к. HQ даёт 19)
  let st = null
  for (let i = 0; i < 80; i++) {
    st = await p.evaluate(() => {
      const g = window.__gameRef.current
      const pa = g?.world?.parkAnim
      let wheelMeshes = 0
      if (pa?.wheel) pa.wheel.traverse(o => { if (o.isMesh) wheelMeshes++ })
      // HQ-окна: считаем меши с именем WINDOW* в сцене
      let hqWin = 0
      g?.scene?.traverse(o => { if (o.isMesh && /^WINDOW\d/.test(o.name)) hqWin++ })
      // Node_Art: скины/морфы в роще
      let nodeTrees = 0
      g?.scene?.traverse(o => { if ((o.isSkinnedMesh || o.morphTargetInfluences) && /^node_|oak_wind|tree_wind/.test(o.name || '')) nodeTrees++ })
      return {
        phase: g?.phase,
        gondolas: pa?.gondolas?.length ?? 0,
        wheelMeshes,
        wheelRotZ: pa ? +pa.wheel.rotation.z.toFixed(3) : null,
        hqWin, nodeTrees,
      }
    }).catch(e => ({ err: String(e).slice(0, 100) }))
    if (st && !st.err && st.gondolas >= 10 && st.wheelMeshes > 40 && st.hqWin > 0) break
    await sleep(1500)
  }
  console.log('STATE:', JSON.stringify(st))
  // вращение: ждём 3 с, повторяем rotZ
  await sleep(3000)
  const rot2 = await p.evaluate(() => {
    const pa = window.__gameRef.current.world.parkAnim
    return { rotZ: +pa.wheel.rotation.z.toFixed(3), gondRot0: +pa.gondolas[0].rotation.z.toFixed(3) }
  }).catch(e => ({ err: String(e).slice(0, 80) }))
  console.log('AFTER3s:', JSON.stringify(rot2))
  // ПОСАДКА: телепорт к нижней кабинке, boardable+board, едем 4 с, выходим
  const ride = await p.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    const rides = g.rides
    if (!rides) return { err: 'нет rides' }
    // ждём кабинку внизу
    for (let i = 0; i < 100; i++) {
      // Vector3 без THREE-импорта в консоли страницы
      const Vec3 = Object.getPrototypeOf(g.world.parkAnim.wheel.position).constructor
      const v = new Vec3(0, 0, 0)
      // нижняя кабинка: минимальный y сиденья
      let best = null, by = 1e9
      for (let k = 0; k < g.world.parkAnim.gondolas.length; k++) {
        rides.gondolaSeat(k, v)
        if (v.y < by) { by = v.y; best = new Vec3(v.x, v.y, v.z) }
      }
      if (best) {
        pl.pos.set(best.x + 0.5, by, best.z + 0.5)
        pl.setState('ground'); pl.grounded = true
        const t = rides.boardable(pl.pos)
        if (t) {
          const msg = rides.board(t, pl)
          // едем 4 с
          const y0 = pl.pos.y
          await new Promise(r => setTimeout(r, 4000))
          return { boarded: true, msg: msg.slice(0, 40), y0: +y0.toFixed(1), yAfter: +pl.pos.y.toFixed(1), riding: !!rides.riding }
        }
      }
      await new Promise(r => setTimeout(r, 300))
    }
    return { err: 'кабинка не пришла' }
  }).catch(e => ({ err: String(e).slice(0, 120) }))
  console.log('RIDE:', JSON.stringify(ride))
  // знак на обочине: замер коллайдеров знаков на дороге? проще — скриншот колеса
  await p.evaluate(() => {
    const g = window.__gameRef.current
    // камера на колесо: паркам (120, 490)
    g.camera.position.set(120 + 30, 9.2 + 14, 512 + 34)
    g.camera.lookAt(120, 9.2 + 10, 512)
    g.debugSkipRender = false
  }).catch(() => { })
  await sleep(700)
  await p.screenshot({ path: '/home/z/my-project/download/v175_wheel.jpg', quality: 72, type: 'jpeg' })
  console.log('MODELS_404:', req404.length ? [...new Set(req404)].join(', ') : 'нет')
  console.log('JS_ERRORS:', errs.length ? errs.slice(0, 5).join(' | ') : '0')
  await b.close();
})().catch(e => { console.error('FAIL', String(e).slice(0, 300)); process.exit(1) });
