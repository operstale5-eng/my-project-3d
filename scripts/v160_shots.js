'use strict';
// v160_shots.js — прицельные скриншоты: (1) зебра/полицейский/знак
// у КАМЕНКИ вдоль дороги, (2) интерьер дома с мебелью и полом,
// (3) вход-пасть острова страха. Читает фактический yaw/поз через
// зонды, телепорт — через публичные поля (проверено: player.pos
// сеттится, camMode через toggleCamera()).
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function start(p) {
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
}

async function hideUi(p) {
  await p.evaluate(() => {
    // спрятать HUD-оверлеи: меню эфира, подсказки, захват мыши
    for (const d of document.querySelectorAll('div')) {
      const t = d.textContent || '';
      if ((t.includes('ЗАХВАТИТЬ МЫШЬ') || t.includes('ЭФИР ШТАБА')) && d.children.length <= 3) d.style.display = 'none';
    }
    document.querySelectorAll('canvas ~ div, div[class*="over"], div[class*="hud"]').forEach(e => { });
  });
  await sleep(400);
}

async function main() {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox', '--memory-pressure-off'] });
  const p = await b.newPage({ viewport: { width: 960, height: 600 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e).slice(0, 120)));
  await start(p);

  // дать АКМ, включить 3-е лицо
  await p.evaluate(async () => {
    const g = window.__gameRef.current;
    g.player.inv.slots[0] = { weaponId: 'akm', mag: 30, att: [] };
    g.player.inv.activeSlot = 0;
    await new Promise(r => setTimeout(r, 400));
    if (g.camMode !== 'tp') g.toggleCamera();
  });
  await sleep(1200);

  // ---- Shot 1: зебра перед КАМЕНКОЙ: встать НА дорогу у зебры, смотреть вдоль
  await p.evaluate(() => {
    const g = window.__gameRef.current, P = window.__probe155;
    const t = P.towns[0]; // КАМЕНКА
    let best = null, bd = 1e9;
    for (const o of P.towns) { const d = Math.hypot(o.x - t.x, o.z - t.z); if (d > 1 && d < bd) { bd = d; best = o } }
    const ux = (best.x - t.x) / bd, uz = (best.z - t.z) / bd;
    // зебра на radius+10 от центра, стоим на radius+16, смотрим В город
    const px = t.x + ux * (t.radius + 16), pz = t.z + uz * (t.radius + 16);
    g.player.pos.set(px, P.terrainH(px, pz) + 0.2, pz);
    g.player.yaw = Math.atan2(-ux, -uz); // лицом к городу (к зебре)
    g.player.pitch = -0.08;
  });
  await sleep(2500);
  await hideUi(p);
  await p.screenshot({ path: '/home/z/my-project/download/v160/shot1_zebra.jpg' });
  console.log('shot1 ok');

  // ---- Shot 2: интерьер дома в ЛУГОВОМ — телепорт ВНУТРЬ
  await p.evaluate(() => {
    const g = window.__gameRef.current, P = window.__probe155;
    // здания towns[0].buildings? — ищем house-здание в ЛУГОВОМ
    const t = P.towns.find(x => x.name.includes('ЛУГОВОЕ')) || P.towns[0];
    const b = (t.buildings || []).find(b => b.type === 'house' && b.w > 5.5 && b.d > 5.5) || (t.buildings || [])[0];
    if (b) {
      g.player.pos.set(b.cx, P.terrainH(b.cx, b.cz) + 0.3, b.cz);
      g.player.yaw = Math.PI; // на юг
      g.player.pitch = -0.25;
    } else {
      g.player.pos.set(t.x + 6, P.terrainH(t.x + 6, t.z + 6) + 0.2, t.z + 6);
    }
  });
  await sleep(2500);
  await hideUi(p);
  await p.screenshot({ path: '/home/z/my-project/download/v160/shot2_house.jpg' });
  console.log('shot2 ok');

  // ---- Shot 3: вход-пасть острова страха (запад, x548) — с воды
  await p.evaluate(() => {
    const g = window.__gameRef.current, P = window.__probe155;
    g.player.pos.set(537, 13, 620);
    g.player.yaw = Math.PI / 2; // +X — на вход
    g.player.pitch = -0.02;
  });
  await sleep(2500);
  await hideUi(p);
  await p.screenshot({ path: '/home/z/my-project/download/v160/shot3_fearisland.jpg' });
  console.log('shot3 ok');

  console.log('JS-ошибки:', errs.length, errs.slice(0, 3));
  await b.close();
}
main().catch(e => { console.error('FAIL', e); process.exit(1) });
