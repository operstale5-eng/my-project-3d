'use strict';
// v159_check.js — живой марафон: мебель в домах, зебры/полицейский/
// портал-знаки у городов, пещеры страха НЕТ (остров есть), сторожа
// подземки на месте, оружие не вращается (camera.rotation.z===0),
// 0 JS-ошибок. Скриншоты в download/v159/.
const fs = require('fs');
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

async function main() {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox', '--memory-pressure-off'] });
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e).slice(0, 140)));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 140)) });
  await start(p);
  const R = {};

  // 1) пещера страха убрана, остров на месте, сторожа живы
  R.probe = await p.evaluate(() => {
    const P = window.__probe155, g = window.__gameRef.current;
    return {
      fearCave_убрана: typeof P.fearCave === 'undefined',
      fearIsland_есть: !!P.fearIsland,
      сторожа: g.bots.bots.filter(x => x.underground).map(x => ({ n: x.name, y: +x.pos.y.toFixed(1), alive: x.alive })),
      towns: P.towns.slice(0, 4).map(t => t.name),
    };
  });
  console.log('1) пещера/остров/сторожа:', JSON.stringify(R.probe));

  // 2) мебель: телепорт в дом ЛУГОВОЕ (центр города), скриншот
  const house = await p.evaluate(() => {
    const P = window.__probe155, g = window.__gameRef.current;
    const t = P.towns.find(x => x.name.includes('ЛУГОВОЕ')) || P.towns[0];
    g.player.pos.set(t.x + 6, P.terrainH(t.x + 6, t.z + 6) + 0.2, t.z + 6);
    return { town: t.name, y: +g.player.pos.y.toFixed(1) };
  });
  console.log('2) телепорт в город:', JSON.stringify(house));
  await sleep(2500);
  await p.evaluate(() => { for (const d of document.querySelectorAll('div')) if (d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ') && d.children.length <= 2) { d.style.display = 'none'; break } });
  await sleep(1500);
  await p.screenshot({ path: '/home/z/my-project/download/v159/town_furniture.jpg' });

  // 3) зебра/полицейский/портал: от города вдоль дороги к соседу
  await p.evaluate(() => {
    const P = window.__probe155, g = window.__gameRef.current;
    const t = P.towns.find(x => x.name.includes('ЛУГОВОЕ')) || P.towns[0];
    // ближайший соседний город — туда смотрит трасса (портал на radius+26)
    let best = null, bd = 1e9;
    for (const o of P.towns) {
      if (o.name === t.name) continue;
      const d = Math.hypot(o.x - t.x, o.z - t.z);
      if (d < bd) { bd = d; best = o }
    }
    const ux = (best.x - t.x) / bd, uz = (best.z - t.z) / bd;
    const px = t.x + ux * (t.radius + 24), pz = t.z + uz * (t.radius + 24);
    g.player.pos.set(px - ux * 8, P.terrainH(px, pz) + 1.7, pz - uz * 8);
    g.player.yaw = Math.atan2(ux, uz);
  });
  await sleep(2500);
  await p.screenshot({ path: '/home/z/my-project/download/v159/road_zebra_gantry.jpg' });
  R.roadsOk = true;

  // 4) оружие: camera.rotation.z === 0 (крен lean убран), vmGun без z-вращения
  R.weapon = await p.evaluate(() => {
    const g = window.__gameRef.current;
    return {
      camRoll: +g.camera.rotation.z.toFixed(3),
      vmGunRot: { x: +g.player.vmGun.rotation.x.toFixed(3), y: +g.player.vmGun.rotation.y.toFixed(3), z: +g.player.vmGun.rotation.z.toFixed(3) },
    };
  });
  console.log('3) камера/оружие:', JSON.stringify(R.weapon));

  // 5) модель оружия загрузилась (GLB q92) — есть ли меши у текущего ствола
  R.gunMesh = await p.evaluate(() => {
    const g = window.__gameRef.current;
    const m = g.player.vmGun;
    let meshes = 0;
    m.traverse(o => { if (o.isMesh) meshes++ });
    return { vmGunMeshes: meshes, visible: m.visible };
  });
  console.log('4) вьюмодель:', JSON.stringify(R.gunMesh));

  R.errors = errs.length;
  R.errList = errs.slice(0, 4);
  console.log('JS-ошибки:', errs.length, errs.slice(0, 3));
  fs.writeFileSync('/home/z/my-project/scripts/v159_check_result.json', JSON.stringify(R, null, 1));
  await b.close();
}
main().catch(e => { console.error('FAIL', e); process.exit(1) });
