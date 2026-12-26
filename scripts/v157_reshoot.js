'use strict';
// v157_reshoot.js — пересъём ключевых кадров без центрального оверлея
// «КЛИКНИТЕ, ЧТОБЫ ЗАХВАТИТЬ МЫШЬ» (VLM: он перекрывал центр кадра).
// Кадр 1: слалом-трасса с конусами; Кадр 2: камера-погоня за рулём.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox', '--memory-pressure-off'] });
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e).slice(0, 120)));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 120)) });
  const hideOverlay = () => p.evaluate(() => {
    for (const d of document.querySelectorAll('div'))
      if (d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ') && d.children.length <= 2) { d.style.display = 'none'; return true }
    return false;
  }).catch(() => false);

  await p.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 900000 });
  for (let i = 0; i < 90; i++) {
    try { if (await p.evaluate(() => [...document.querySelectorAll('button')].some(x => /НАЧАТЬ МАТЧ/i.test(x.textContent)))) break } catch { }
    await sleep(2000);
  }
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /^БЫСТРАЯ$/i.test(x.textContent.trim()))?.click() });
  await sleep(1200);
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

  // ---- Кадр 1: слалом (старт, взгляд вдоль оси трассы) ----
  const slam = await p.evaluate(() => {
    const g = window.__gameRef.current, S = window.__probe155.slalom;
    const th = window.__probe155.terrainH(S.x, S.z);
    g.player.pos.set(S.x - S.dir.x * 8, th + 2.2, S.z - S.dir.z * 8);
    g.player.yaw = Math.atan2(-S.dir.x, -S.dir.z); // смотрим вдоль dir (конвенция lookDir: fwd=(-sin,-cos))
    g.player.pitch = 0.05;
    return { cones: g.cones.cones.length, standing: g.cones.cones.filter(c => !c.knocked).length };
  }).catch(e => ({ ERR: String(e).slice(0, 140) }));
  console.log('слалом: ' + JSON.stringify(slam));
  await sleep(1500); await hideOverlay(); await sleep(3000);
  await p.screenshot({ path: '/home/z/my-project/download/v157/slalom_cones_v2.jpg' });

  // ---- Кадр 2: камера-погоня (парк, посадка, X) ----
  await p.evaluate(() => {
    const g = window.__gameRef.current;
    g.player.pos.set(120, (window.__probe155.terrainH(120, 490) || 0) + 2, 490);
  });
  await sleep(1200);
  const entered = await p.evaluate(() => {
    const g = window.__gameRef.current;
    if (g.player.driving) return true;
    const v = g.vehicles.nearest(g.player.pos, 30);
    if (!v) return false;
    g.vehicles.enter(v, g.player);
    return g.player.driving;
  }).catch(() => false);
  await sleep(1200);
  await p.keyboard.press('KeyX');
  await sleep(3500);
  const cam = await p.evaluate(() => {
    const g = window.__gameRef.current, v = g.vehicles.current();
    if (!v) return { ERR: 'нет машины' };
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    const m = g.camera.matrixWorld.elements;
    // NDC-проекция центра машины: если |x|<1 и |y|<1 — ОНА В КАДРЕ
    // (THREE не в глобали; для перспективной камеры clip.x=P00·vx,
    // clip.y=P11·vy → ndc = p[0]·vx/w, p[5]·vy/w)
    const ndc = (() => {
      const p = g.camera.projectionMatrix.elements, mv = g.camera.matrixWorldInverse.elements;
      const cx = v.pos.x, cy = v.pos.y + 1, cz = v.pos.z;
      const vx = mv[0] * cx + mv[4] * cy + mv[8] * cz + mv[12];
      const vy = mv[1] * cx + mv[5] * cy + mv[9] * cz + mv[13];
      const vz = mv[2] * cx + mv[6] * cy + mv[10] * cz + mv[14];
      const w = mv[3] * cx + mv[7] * cy + mv[11] * cz + mv[15];
      const cxn = p[0] * vx / w, cyn = p[5] * vy / w;
      return { x: +cxn.toFixed(2), y: +cyn.toFixed(2), inFrame: Math.abs(cxn) < 1 && Math.abs(cyn) < 1 };
    })();
    return {
      camMode: g.camMode, veh: v.kind, rpm: Math.round(v.rpm), ndc,
      ndcLook: (() => { // точка взгляда ДОЛЖНА проецироваться в центр (0,0)
        const e = g.player.eyePos();
        const lx = e.x + fx * 4, ly = e.y - 0.5, lz = e.z + fz * 4;
        const P = g.camera.projectionMatrix.elements, M = g.camera.matrixWorldInverse.elements;
        const vx = M[0] * lx + M[4] * ly + M[8] * lz + M[12];
        const vy = M[1] * lx + M[5] * ly + M[9] * lz + M[13];
        const w = M[3] * lx + M[7] * ly + M[11] * lz + M[15];
        return { x: +(P[0] * vx / w).toFixed(2), y: +(P[5] * vy / w).toFixed(2) };
      })(),
      camPos: [+g.camera.position.x.toFixed(1), +g.camera.position.y.toFixed(1), +g.camera.position.z.toFixed(1)],
      vehPos: [+v.pos.x.toFixed(1), +v.pos.y.toFixed(1), +v.pos.z.toFixed(1)],
      behind: +((g.camera.position.x - v.pos.x) * fx + (g.camera.position.z - v.pos.z) * fz).toFixed(2),
      lookAhead: +((-m[8]) * fx + (-m[10]) * fz).toFixed(2),
    };
  }).catch(e => ({ ERR: String(e).slice(0, 140) }));
  console.log('камера: ' + JSON.stringify(cam) + ' за рулём: ' + entered);
  await hideOverlay(); await sleep(2500);
  await p.screenshot({ path: '/home/z/my-project/download/v157/camera_x_driving_v3.jpg' });
  console.log('JS-ошибки: ' + errs.length + (errs.length ? ' | ' + errs.slice(0, 3).join(' ; ') : ''));
  await b.close();
}
main().catch(e => { console.error('FAIL', e); process.exit(1) });
