// v173 живой тест: фотореал-зона (Polyy.AI + freegameui) у Лугового
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fs = require('fs');
(async () => {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 960, height: 600 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)));
  p.on('console', m => { const t = m.text(); if (t.includes('[nature]') || t.includes('fail')) console.log('CONSOLE:', t.slice(0, 120)) });
  await p.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 300000 });
  for (let i = 0; i < 90; i++) { try { if (await p.evaluate(() => [...document.querySelectorAll('button')].some(x => /НАЧАТЬ МАТЧ/i.test(x.textContent)))) break } catch { } await sleep(2000) }
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /^БЫСТРАЯ$/i.test(x.textContent.trim()))?.click() });
  await sleep(700);
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /НАЧАТЬ МАТЧ/i.test(x.textContent))?.click() });
  for (let i = 0; i < 90; i++) { const ok = await p.evaluate(() => { const g = window.__gameRef?.current; return g?.phase === 'playing' && g?.player?.state === 'ground' }).catch(() => false); if (ok) break; await p.evaluate(() => { const g = window.__gameRef?.current; if (g?.jumpFromPlane && !g.planeJumped) g.jumpFromPlane() }).catch(() => { }); await sleep(2000) }
  await sleep(2000);

  // телепорт на край поляны, ждём загрузку 82МБ природы (до 3 мин)
  await p.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(-180, 0, -250 + 28)
  })
  let natOk = false
  for (let i = 0; i < 40; i++) {
    const st = await p.evaluate(() => {
      const g = window.__gameRef.current
      let cnt = 0
      g.scene.traverse(o => {
        if (Math.hypot(o.position.x + 180, o.position.z + 250) < 27 && o.type === 'Group') cnt++
      })
      return cnt
    }).catch(() => -1)
    if (st >= 25) { natOk = true; console.log('зона готова:', st, 'групп (итерация', i + ')'); break }
    await sleep(2000)
  }
  const info = await p.evaluate(() => {
    const g = window.__gameRef.current
    let cnt = 0, hi = 0
    g.scene.traverse(o => {
      if (Math.hypot(o.position.x + 180, o.position.z + 250) < 27 && o.type === 'Group') { cnt++; if (o.position.y > 15) hi++ }
    })
    return { groups: cnt, py: Math.round(g.player.pos.y) }
  }).catch(e => ({ crash: String(e).slice(0, 120) }))
  console.log('ЗОНА:', JSON.stringify(info), 'natOk:', natOk)

  fs.mkdirSync('/home/z/my-project/download/v173', { recursive: true })
  await sleep(1200)
  try { await p.screenshot({ path: '/home/z/my-project/download/v173/real_zone_far.jpg', type: 'jpeg', quality: 72, timeout: 90000 }) } catch (e) { console.log('shot1:', String(e).slice(0, 60)) }

  // внутри рощи
  await p.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(-180 + 8, 0, -250 + 10)
  })
  await sleep(1500)
  try { await p.screenshot({ path: '/home/z/my-project/download/v173/real_zone_close.jpg', type: 'jpeg', quality: 72, timeout: 90000 }) } catch (e) { console.log('shot2:', String(e).slice(0, 60)) }

  fs.writeFileSync('/home/z/my-project/download/v173/live.json', JSON.stringify({ info, natOk, errors: errs.slice(0, 5) }, null, 1))
  console.log('ERRORS:', errs.length ? errs.slice(0, 5) : 'нет')
  await b.close();
})().catch(e => { console.error('FAIL', String(e).slice(0, 300)); process.exit(1) });
