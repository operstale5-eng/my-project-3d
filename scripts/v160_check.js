'use strict';
// v160_check.js — живой марафон фиксов v160:
// 1) рельеф острова страха (плато 12.5 на (560,620), не −3.6)
// 2) встречное вращение 3P-оружия: поворачиваем игрока на ±90°,
//    мировое направление ствола должно следовать за телом
// 3) GLB-модель в 3P-руках (не процедурный брусок): есть меши с
//    текстурами у 'gun' тела
// 4) зебра/полицейский/знак у города: полосы поперёк дороги
// 5) мебель + деревянный пол виден (фундамент ниже пола)
// 6) чердак с лазом
// Скриншоты в download/v160/.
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

  // 1) рельеф острова
  R.island = await p.evaluate(() => {
    const P = window.__probe155;
    const h = (x, z) => P.terrainH(x, z);
    return {
      центр: +h(560, 620).toFixed(1),
      вход_548: +h(548, 620).toFixed(1),
      кромка_640: +h(640, 620).toFixed(1),
      вода_680: +h(680, 620).toFixed(1),
    };
  });
  console.log('1) остров:', JSON.stringify(R.island));

  // 2+3) 3P: оружие в руках — GLB? вращение следует за телом?
  R.tp = await p.evaluate(async () => {
    const g = window.__gameRef.current;
    // вручную даём АКМ в слот 0 и активируем (updateViewModel
    // пересоберёт модель в следующем кадре сам)
    g.player.inv.slots[0] = { weaponId: 'akm', mag: 30, att: [] };
    g.player.inv.activeSlot = 0;
    await new Promise(r => setTimeout(r, 600));
    g.toggleCamera?.(); // в 3-е лицо
    await new Promise(r => setTimeout(r, 400));
    const ch = g.playerChar;
    if (!ch) return { err: 'нет playerChar' };
    const gun = ch.getObjectByName('gun');
    if (!gun) return { err: 'нет gun', weapon: g.player.activeWeapon?.()?.id };
    let meshes = 0, hasTex = false;
    gun.traverse(o => {
      if (o.isMesh) {
        meshes++;
        const m = o.material;
        if (m && m.map) hasTex = true;
      }
    });
    // направление ствола по МИРОВОЙ матрице: локальная -Z (дуло)
    const dirAt = async (yaw) => {
      g.player.yaw = yaw;
      await new Promise(r => setTimeout(r, 300));
      const gn = ch.getObjectByName('gun');
      gn.updateWorldMatrix(true, false);
      const e = gn.matrixWorld.elements;
      // -Z столбец матрицы: e[8], e[9], e[10]
      const L = Math.hypot(e[8], e[10]);
      return { x: +(e[8] / L).toFixed(2), z: +(e[10] / L).toFixed(2) };
    };
    const d0 = await dirAt(0);
    const d1 = await dirAt(Math.PI / 2);
    return {
      weapon: g.player.activeWeapon?.()?.id,
      meshes, hasTex,
      dir_yaw0: d0, dir_yaw90: d1,
      следует: Math.abs(d1.x - d0.x) > 0.5 || Math.abs(d1.z - d0.z) > 0.5,
      масштаб: +gun.scale.x.toFixed(2),
    };
  });
  console.log('2-3) 3P:', JSON.stringify(R.tp));

  // 4) зебра: полосы поперёк дороги у КАМЕНКИ (там ровно)
  try {
    R.zebra = await p.evaluate(() => {
      const g = window.__gameRef.current, P = window.__probe155;
      if (!g) throw new Error('gameRef null после TP-теста');
      const t = P.towns[0];
      let best = null, bd = 1e9;
      for (const o of P.towns) { const d = Math.hypot(o.x - t.x, o.z - t.z); if (d > 1 && d < bd) { bd = d; best = o } }
      const ux = (best.x - t.x) / bd, uz = (best.z - t.z) / bd;
      g.player.pos.set(t.x + ux * (t.radius + 12), P.terrainH(t.x, t.z) + 30, t.z + uz * (t.radius + 12));
      g.player.yaw = Math.atan2(ux, uz);
      g.camMode = 'tp';
      return { town: t.name };
    });
  } catch (e) { R.zebra = { err: String(e).slice(0, 120) }; console.log('ОШИБКИ К ЭТОМУ МОМЕНТУ:', JSON.stringify(errs.slice(0, 5))) }
  await sleep(2500);
  await p.evaluate(() => { for (const d of document.querySelectorAll('div')) if (d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ') && d.children.length <= 2) { d.style.display = 'none'; break } });
  await sleep(1200);
  await p.screenshot({ path: '/home/z/my-project/download/v160/road_zebra.jpg' });

  // 5) дом с мебелью и деревянным полом — телепорт в дом, взгляд вниз+вперёд
  try {
    await p.evaluate(() => {
      const g = window.__gameRef.current, P = window.__probe155;
      if (!g) throw new Error('gameRef null');
      const t = P.towns.find(x => x.name.includes('ЛУГОВОЕ')) || P.towns[0];
      g.player.pos.set(t.x + 6, P.terrainH(t.x + 6, t.z + 6) + 0.2, t.z + 6);
      g.player.yaw = Math.PI * 0.75;
      g.player.pitch = -0.35;
    });
  } catch (e) { console.log('блок дома:', String(e).slice(0, 100)) }
  await sleep(2500);
  await p.screenshot({ path: '/home/z/my-project/download/v160/house_floor_furniture.jpg' });

  // 6) остров: вид с воды на вход-пасть
  try {
    await p.evaluate(() => {
      const g = window.__gameRef.current, P = window.__probe155;
      if (!g) throw new Error('gameRef null');
      g.player.pos.set(536, 12, 620);
      g.player.yaw = Math.PI / 2; // смотреть на +X (вход)
    });
  } catch (e) { console.log('блок острова:', String(e).slice(0, 100)) }
  await sleep(2500);
  await p.screenshot({ path: '/home/z/my-project/download/v160/fear_island.jpg' });

  R.errors = errs.length;
  R.errList = errs.slice(0, 5);
  console.log('JS-ошибки:', errs.length, errs.slice(0, 4));
  fs.writeFileSync('/home/z/my-project/scripts/v160_check_result.json', JSON.stringify(R, null, 1));
  await b.close();
}
main().catch(e => { console.error('FAIL', e); process.exit(1) });
