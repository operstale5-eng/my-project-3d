'use strict';
// v158_guard_check.js — живая проверка сторожей подземки (v113/v158):
// 1) после старта матча в bots есть 6 СТОРОЖ_N с underground=true, y≈−9
// 2) тост «М — ПОДЗЕМНЫЙ ГОРОД» при подходе к входу (12 м)
// 3) живой кадр: телепорт на этаж подземки, сторож в кадре, 0 JS-ошибок
const fs = require('fs');
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox', '--memory-pressure-off'] });
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e).slice(0, 140)));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 140)) });
  let toast = null;
  // ловим тост подземки в DOM (GameShell рендерит его как overlay)
  await p.exposeFunction('onUcToast', t => { toast = t });

  await p.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 900000 });
  for (let i = 0; i < 90; i++) {
    try { if (await p.evaluate(() => [...document.querySelectorAll('button')].some(x => /НАЧАТЬ МАТЧ/i.test(x.textContent)))) break } catch { }
    await sleep(2000);
  }
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /^БЫСТРАЯ$/i.test(x.textContent.trim()))?.click() });
  await sleep(1000);
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /НАЧАТЬ МАТЧ/i.test(x.textContent))?.click() });
  for (let i = 0; i < 40; i++) {
    const st = await p.evaluate(() => window.__gameRef?.current?.player?.state).catch(() => null);
    if (st === 'ground') break;
    await p.evaluate(() => { const g = window.__gameRef?.current; if (g?.jumpFromPlane && !g.planeJumped) g.jumpFromPlane(); }).catch(() => { });
    await sleep(2000);
  }
  for (let i = 0; i < 45; i++) { if (await p.evaluate(() => window.__gameRef?.current?.phase).catch(() => null) === 'playing') break; await sleep(2000); }
  await sleep(5000);
  await p.evaluate(() => { const g = window.__gameRef.current; g.renderOff = false; });
  console.log('фаза: ' + await p.evaluate(() => window.__gameRef.current.phase));

  // 1) сторожа заспавнились
  const guards = await p.evaluate(() => {
    const g = window.__gameRef.current;
    const gs = g.bots.bots.filter(b => b.underground);
    return {
      total: g.bots.bots.length,
      guards: gs.length,
      sample: gs.slice(0, 3).map(b => ({ name: b.name, y: +b.pos.y.toFixed(1), state: b.state, vest: b.vestLevel, helmet: b.helmetLevel, weapon: b.weaponId, alive: b.alive })),
      aliveCount: g.bots.aliveCount(),
    };
  }).catch(e => ({ ERR: String(e).slice(0, 150) }));
  console.log('СТОРОЖА:', JSON.stringify(guards, null, 1));

  // 2) тост: телепорт к входу подземки (первый), ждём 2.5 с
  await p.evaluate(() => {
    const g = window.__gameRef.current;
    const e = window.__probe155.undercityEntrances[0];
    g.player.pos.set(e.x, g.__probeH(e.x, e.z) || 30, e.z);
  }).catch(async () => {
    // fallback: входы знаем из probe155; высоту — через terrainH
    await p.evaluate(() => {
      const g = window.__gameRef.current;
      const e = window.__probe155.undercityEntrances[0];
      g.player.pos.set(e.x, window.__probe155.terrainH(e.x, e.z) + 2, e.z);
    });
  });
  await sleep(3000);
  const toastSeen = await p.evaluate(() => document.body.innerText.includes('ПОДЗЕМНЫЙ ГОРОД'));
  console.log('ТОСТ «М — ПОДЗЕМНЫЙ ГОРОД»: ' + toastSeen);

  // 3) кадр: телепорт на этаж −9 к первому сторожу
  const floor = await p.evaluate(() => {
    const g = window.__gameRef.current;
    const guard = g.bots.bots.find(b => b.underground && b.alive);
    if (!guard) return null;
    g.player.pos.set(guard.pos.x + 6, guard.pos.y + 1.7, guard.pos.z + 6);
    g.player.yaw = Math.atan2(guard.pos.x - g.player.pos.x, guard.pos.z - g.player.pos.z);
    return { guard: guard.name, gy: +guard.pos.y.toFixed(1), py: +g.player.pos.y.toFixed(1) };
  }).catch(e => ({ ERR: String(e).slice(0, 140) }));
  console.log('этаж подземки:', JSON.stringify(floor));
  await sleep(4000);
  // скрываем оверлей мыши
  await p.evaluate(() => {
    for (const d of document.querySelectorAll('div'))
      if (d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ') && d.children.length <= 2) { d.style.display = 'none'; break }
  });
  await sleep(2500);
  await p.screenshot({ path: '/home/z/my-project/download/v158/undercity_guards.jpg' });
  // сторож ещё жив и не ушёл наверх?
  const after = await p.evaluate(() => {
    const g = window.__gameRef.current;
    return g.bots.bots.filter(b => b.underground).map(b => ({ n: b.name, y: +b.pos.y.toFixed(1), st: b.state, alive: b.alive }));
  }).catch(() => null);
  console.log('СТОРОЖА ПОСЛЕ 10с:', JSON.stringify(after && after.slice(0, 6)));
  console.log('JS-ошибки: ' + errs.length + (errs.length ? ' | ' + errs.slice(0, 3).join(' ; ') : ''));
  fs.writeFileSync('/home/z/my-project/scripts/v158_guard_result.json', JSON.stringify({ guards, toastSeen, floor, after, errs }, null, 1));
  await b.close();
}
main().catch(e => { console.error('FAIL', e); process.exit(1) });
