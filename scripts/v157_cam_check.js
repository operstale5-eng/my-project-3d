'use strict';
// v157_cam_check.js — точечная живая проверка камеры-погони v149/v157
// после VLM-фикса (взгляд вдоль курса машины, lookAt вперёд от сиденья).
// Вход как в v157_live_probe.js (кнопки меню), парк (120,490), посадка,
// X → tp, зонд камеры, скриншот, VLM-вердикт примет основная сессия.
const fs = require('fs');
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox', '--memory-pressure-off'] });
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e).slice(0, 120)));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 120)) });

  console.log('загрузка...');
  await p.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 900000 });
  let menu = false;
  for (let i = 0; i < 90; i++) {
    try {
      if (await p.evaluate(() => [...document.querySelectorAll('button')].some(x => /НАЧАТЬ МАТЧ|НАЧАТЬ|СТАРТ/i.test(x.textContent)))) { menu = true; break }
    } catch { }
    await sleep(2000);
  }
  if (!menu) throw new Error('меню не появилось');
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /^БЫСТРАЯ$/i.test(x.textContent.trim()))?.click() });
  await sleep(1200);
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /НАЧАТЬ МАТЧ/i.test(x.textContent))?.click() });
  // ждём playing + прыжок из самолёта (как v157_live_probe.js)
  for (let i = 0; i < 40; i++) {
    const st = await p.evaluate(() => window.__gameRef?.current?.player?.state).catch(() => null);
    if (st === 'ground') break;
    await p.evaluate(() => { const g = window.__gameRef?.current; if (g?.jumpFromPlane && !g.planeJumped) g.jumpFromPlane(); }).catch(() => { });
    await sleep(2000);
  }
  for (let i = 0; i < 45; i++) { if (await p.evaluate(() => window.__gameRef?.current?.phase).catch(() => null) === 'playing') break; await sleep(2000); }
  await sleep(5000);
  console.log('фаза: ' + await p.evaluate(() => window.__gameRef?.current?.phase).catch(() => null));

  // телепорт в парк и посадка
  await p.evaluate(() => {
    const g = window.__gameRef.current;
    g.renderOff = false;
    const th = window.__probe155 ? window.__probe155.terrainH(120, 490) : 0;
    g.player.pos.set(120, th + 2, 490);
  });
  await sleep(1000);
  const entered = await p.evaluate(() => {
    const g = window.__gameRef.current;
    if (g.player.driving) return true;
    const v = g.vehicles.nearest(g.player.pos, 30);
    if (!v) return false;
    g.vehicles.enter(v, g.player);
    return g.player.driving;
  }).catch(e => 'ERR ' + e);
  await sleep(1200);
  console.log('за рулём: ' + JSON.stringify(entered));

  // X → третий план
  await p.keyboard.press('KeyX');
  await sleep(3000);
  const probe = await p.evaluate(() => {
    const g = window.__gameRef.current;
    const v = g.vehicles.current();
    const out = { camMode: g.camMode, veh: v ? v.kind : null, rpm: v ? Math.round(v.rpm) : null };
    if (v) {
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
      out.vehPos = [+v.pos.x.toFixed(1), +v.pos.y.toFixed(1), +v.pos.z.toFixed(1)];
      out.camPos = [+g.camera.position.x.toFixed(1), +g.camera.position.y.toFixed(1), +g.camera.position.z.toFixed(1)];
      out.camBehindDot = +((g.camera.position.x - v.pos.x) * fx + (g.camera.position.z - v.pos.z) * fz).toFixed(2);
      out.camHigher = +(g.camera.position.y - v.pos.y).toFixed(1);
      // куда смотрит камера: точка взгляда должна быть ВПЕРЕДИ машины
      // (THREE не в глобали — берём направление из матрицы камеры)
      const m = g.camera.matrixWorld.elements;
      const dx = -m[8], dz = -m[10]; // -колонка Z = вперёд
      out.lookAheadDot = +(dx * fx + dz * fz).toFixed(2); // >0 = вперёд по курсу
    }
    return out;
  }).catch(e => ({ ERR: String(e).slice(0, 160) }));
  console.log('после X: ' + JSON.stringify(probe));
  await sleep(3500);
  await p.screenshot({ path: '/home/z/my-project/download/v157/camera_x_driving_v2.jpg' });
  console.log('JS-ошибки: ' + errs.length + (errs.length ? ' | ' + errs.slice(0, 3).join(' ; ') : ''));
  await b.close();
  fs.writeFileSync('/home/z/my-project/scripts/v157_cam_result.json', JSON.stringify({ probe, errs }, null, 2));
}
main().catch(e => { console.error('FAIL', e); process.exit(1) });
