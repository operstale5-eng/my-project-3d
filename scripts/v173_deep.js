// v173 глубокий тест: скан-деревья вблизи + анимация травы
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fs = require('fs');
(async () => {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)));
  p.on('console', m => { const t = m.text(); if (t.includes('[nature]')) console.log('CONSOLE:', t.slice(0, 110)) });
  await p.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 300000 });
  for (let i = 0; i < 40; i++) { try { if (await p.evaluate(() => [...document.querySelectorAll('buttons')].some?.(() => false) || [...document.querySelectorAll('button')].some(x => /НАЧАТЬ МАТЧ/i.test(x.textContent)))) break } catch { } await sleep(1500) }
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /^БЫСТРАЯ$/i.test(x.textContent.trim()))?.click() });
  await sleep(700);
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /НАЧАТЬ МАТЧ/i.test(x.textContent))?.click() });
  for (let i = 0; i < 40; i++) { const ok = await p.evaluate(() => { const g = window.__gameRef?.current; return g?.phase === 'playing' }).catch(() => false); if (ok) break; await p.evaluate(() => { const g = window.__gameRef?.current; if (g?.jumpFromPlane && !g.planeJumped) g.jumpFromPlane() }).catch(() => { }); await sleep(1500) }
  await sleep(1500);

  // дневное время + полный рендер-скейл
  await p.evaluate(() => {
    const g = window.__gameRef.current
    if (g.dayTime !== undefined) g.dayTime = 0.35        // день
    if (g.renderScale !== undefined) { g.renderScale = 1; g.applyRenderScale?.() }
    if (g.setQuality) g.setQuality('high')
    g.player.pos.set(-180, 0, -250 + 24)
  })
  for (let i = 0; i < 40; i++) { const c = await p.evaluate(() => { const g = window.__gameRef.current; let n = 0; g.scene.traverse(o => { if (Math.hypot(o.position.x + 180, o.position.z + 250) < 27 && o.type === 'Group') n++ }); return n }).catch(() => -1); if (c >= 32) break; await sleep(1500) }

  // АНИМАЦИЯ ТРАВЫ: позиции мешей травы в 2 моментах
  const anim = await p.evaluate(async () => {
    const g = window.__gameRef.current
    const grass = []
    g.scene.traverse(o => {
      if (Math.hypot(o.position.x + 180, o.position.z + 250) < 27 && o.type === 'Group' && o.scale.x < 0.03) {
        let mesh = null
        o.traverse(c => { if (c.isMesh && !mesh) mesh = c })
        if (mesh) grass.push({ p: [mesh.position.x, mesh.position.y, mesh.position.z], q: [mesh.quaternion.x, mesh.quaternion.y] })
      }
    })
    const before = JSON.stringify(grass.slice(0, 8))
    await new Promise(r => setTimeout(r, 900))
    const after = []
    g.scene.traverse(o => {
      if (Math.hypot(o.position.x + 180, o.position.z + 250) < 27 && o.type === 'Group' && o.scale.x < 0.03) {
        let mesh = null
        o.traverse(c => { if (c.isMesh && !mesh) mesh = c })
        if (mesh) after.push({ p: [mesh.position.x, mesh.position.y, mesh.position.z], q: [mesh.quaternion.x, mesh.quaternion.y] })
      }
    })
    return { sampled: grass.length, same: before === JSON.stringify(after.slice(0, 8)) }
  }).catch(e => ({ err: String(e).slice(0, 100) }))
  console.log('АНИМАЦИЯ ТРАВЫ:', JSON.stringify(anim))

  fs.mkdirSync('/home/z/my-project/download/v173', { recursive: true })
  await sleep(900)
  // крупный план: стоим у кроны дуба-скана
  await p.evaluate(() => { const g = window.__gameRef.current; g.player.pos.set(-186, 0, -258) })
  await sleep(1300)
  await p.screenshot({ path: '/home/z/my-project/download/v173/scan_oak_closeup.jpg', type: 'jpeg', quality: 80, timeout: 90000 })
  await p.evaluate(() => { const g = window.__gameRef.current; g.player.pos.set(-172, 0, -244) })
  await sleep(1300)
  await p.screenshot({ path: '/home/z/my-project/download/v173/scan_trees_day.jpg', type: 'jpeg', quality: 80, timeout: 90000 })
  fs.writeFileSync('/home/z/my-project/download/v173/anim.json', JSON.stringify({ anim, errors: errs.slice(0, 4) }))
  console.log('ERRORS:', errs.length ? errs.slice(0, 4) : 'нет')
  await b.close();
})().catch(e => { console.error('FAIL', String(e).slice(0, 300)); process.exit(1) });
