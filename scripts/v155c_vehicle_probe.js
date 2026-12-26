'use strict';
// v155c_vehicle_probe.js — микро-зонд: ПОЧЕМУ машины не едут в headless.
// Живая проверка физики транспорта на работающем марафоне (другая вкладка).
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox', '--memory-pressure-off'] });
  const p = await b.newPage({ viewport: { width: 480, height: 300 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e).slice(0, 100)));
  await p.goto('http://localhost:81', { waitUntil: 'domcontentloaded', timeout: 90000 });
  for (let i = 0; i < 50; i++) { try { if (await p.evaluate(() => window.__gameRef?.current?.phase) === 'menu') break } catch { } await sleep(2000) }
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'БЫСТРАЯ')?.click() });
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => x.textContent.includes('НАЧАТЬ МАТЧ'))?.click() });
  for (let i = 0; i < 30; i++) { if (await p.evaluate(() => window.__gameRef?.current?.phase).catch(() => null) === 'plane') break; await sleep(2000) }
  await p.evaluate(() => { window.__gameRef.current.jumpFromPlane() });
  for (let i = 0; i < 45; i++) { if (await p.evaluate(() => window.__gameRef?.current?.player?.state).catch(() => null) === 'ground') break; await sleep(2000) }
  await sleep(3000);

  const res = await p.evaluate(async () => {
    const g = window.__gameRef.current;
    const out = {};
    // 1) состояния UI (виновник?)
    let store = null;
    for (const k of Object.keys(window)) { if (k.startsWith('useGameStore') && window[k]?.getState) { store = window[k]; break } }
    out.uiGuess = store ? store.getState() : 'нет стора в window';
    // 2) вход и газ
    const v = g.vehicles.vehicles.find(x => !x.destroyed && !x.botDriver && x.kind === 'jeep');
    if (!v) return { ...out, noJeep: true };
    const h = g.probeRay(v.pos.x, v.pos.y + 3, v.pos.z, 0, -1, 0, 30);
    g.player.pos.set(v.pos.x + 1.7, (v.pos.y + 3 - (h ? h.dist : 2)) + 0.2, v.pos.z + 1.7);
    g.player.state = 'ground'; g.player.grounded = true;
    await new Promise(r => setTimeout(r, 300));
    out.enter = g.vehicles.enter(v, g.player);
    out.driving = g.player.driving;
    out.pstate = g.player.state;
    out.keysAfter = { ...g.player.keys };
    g.player.keys['KeyW'] = true;
    await new Promise(r => setTimeout(r, 3000));
    out.speedAfter3s = +(v.speed || 0).toFixed(2);
    out.posMoved = [+(v.pos.x - (v.spawnX ?? v.pos.x)).toFixed(1), 'см.ниже'];
    out.occupied = v.occupied;
    out.keysDuring = { W: !!g.player.keys['KeyW'] };
    out.vpos = [Math.round(v.pos.x), Math.round(v.pos.z)];
    delete g.player.keys['KeyW'];
    g.vehicles.exitPlayer(v, g.player);
    return out;
  }).catch(e => ({ fatal: String(e).slice(0, 200) }));

  console.log('РЕЗУЛЬТАТ:', JSON.stringify(res, null, 1).slice(0, 1200));
  console.log('JS-ошибок:', errs.length ? errs.slice(0, 3) : 0);
  await b.close();
}
main().catch(e => { console.log('FATAL:', String(e).slice(0, 200)); process.exit(1) });
