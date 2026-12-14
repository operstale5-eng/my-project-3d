'use strict';
// v155b_marathon.js — марафон-v2: ВСЯ карта, ВСЕ системы, живая игра.
// Без зависимости от __probe155 (координаты зашиты из исходников;
// probe155 используется как бонус, если чанк свежий). Высоты — probeRay.
// Результат пишется инкрементально в scripts/v155b_result.json —
// переживает любое прерывание. Кадры: download/v155b/.
// Запуск: node v155b_marathon.js [порт] [секундФазыB]
const fs = require('fs');
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = process.argv[2] || '81';
const B_SEC = parseInt(process.argv[3] || '0', 10);
const OUT = '/home/z/my-project/download/v155b';
const RES = '/home/z/my-project/scripts/v155b_result.json';
const LOG = '/home/z/my-project/scripts/v155b_marathon.log';
const t0 = Date.now();
const R = { stages: {}, jsErrors: [], started: new Date().toISOString() };
const save = () => fs.writeFileSync(RES, JSON.stringify(R, null, 1));
function log(s) {
  const line = `[${((Date.now() - t0) / 1000).toFixed(0)}с] ${s}`;
  console.log(line); fs.appendFileSync(LOG, line + '\n');
}
const shot = (p, n) => p.screenshot({ type: 'jpeg', quality: 58 })
  .then(b => { fs.writeFileSync(`${OUT}/${n}.jpg`, b); R.stages[n] = R.stages[n] || {}; R.stages[n].frame = true; save(); })
  .catch(e => log(`  !кадр ${n}: ${String(e).slice(0, 40)}`));

const LIB = () => {
  window._sleep = ms => new Promise(r => setTimeout(r, ms));
  window._g = () => { const g = window.__gameRef.current; if (!g) throw new Error('нет игры'); return g; };
  window._gy = (x, z) => { // высота земли через игровой луч
    const g = window._g();
    const h = g.probeRay(x, 300, z, 0, -1, 0, 400);
    return h ? 300 - h.dist : 5;
  };
  window._tp = async (x, z, yAbs) => {
    const g = window._g();
    const y = yAbs !== undefined ? yAbs : window._gy(x, z);
    g.player.pos.set(x, y + 0.4, z);
    g.player.state = 'ground'; g.player.grounded = true;
    g.player.vy = 0;
    await window._sleep(160);
    g.player.pos.y = (yAbs !== undefined ? yAbs : window._gy(x, z)) + 0.12;
    await window._sleep(200);
    return { x: +g.player.pos.x.toFixed(1), y: +g.player.pos.y.toFixed(1), z: +g.player.pos.z.toFixed(1) };
  };
  window._walk = async (sec, yaw) => {
    const g = window._g();
    if (yaw !== undefined) { g.player.yaw = yaw; g.player.freeYaw = 0; }
    g.player.keys['KeyW'] = true;
    await window._sleep(sec * 500);
    delete g.player.keys['KeyW'];
    await window._sleep(200);
  };
  window._st = () => {
    const g = window._g();
    const v = g.vehicles.current && g.vehicles.current();
    return {
      hp: Math.round(g.player.hp), st: g.player.state,
      pos: [Math.round(g.player.pos.x), Math.round(g.player.pos.y), Math.round(g.player.pos.z)],
      veh: v ? v.kind : null, bots: g.bots.bots.filter(b => b.alive).length,
    };
  };
  return 'ok';
};

async function stage(p, name, fn) {
  log(name);
  const t = Date.now();
  try {
    R.stages[name] = await p.evaluate(fn);
  } catch (e) {
    R.stages[name] = { ERR: String(e).slice(0, 160) };
    log('  !!' + R.stages[name].ERR);
  }
  R.stages[name].ms = Date.now() - t;
  save();
  const NAMES = { 'Э1 ЛУТ': 'loot', 'Э2 СТОЛИЦА': 'capital', 'Э3 ТРАНСПОРТ': 'vehicles', 'Э4 СЛАЛОМ': 'slalom', 'Э5 ПОДЗЕМКА': 'undercity', 'Э6 РЫБАЛКА': 'fishing', 'Э7 ЗИПЛАЙН': 'zipline', 'Э8 ДРЕЗИНА': 'drezina', 'Э9 КАНАТКА': 'cablecar', 'Э10 РАДИО': 'radio', 'Э11 БОЙ': 'combat', 'Э12 ГРАНАТЫ': 'grenades', 'Э13 ЗОНА': 'zone', 'Э14 ПОГОДА': 'storm', 'Э15 НОЧЬ': 'night', 'Э16 ФАУНА': 'fauna', 'Э17 ОСТРОВ': 'fear_island', 'Э18 ПЕЩЕРА': 'fear_cave', 'Э19 ПАРК': 'park_tir', 'Э20 ТУРЕЛИ': 'turret' };
  await shot(p, name.slice(0, 2) + '_' + (NAMES[name] || 'x'));
  return R.stages[name];
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(LOG, `=== v155b ${new Date().toISOString()} порт ${PORT} фазаB=${B_SEC}с ===\n`);
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox', '--memory-pressure-off'] });
  const p = await b.newPage({ viewport: { width: 960, height: 600 } });
  p.on('pageerror', e => { R.jsErrors.push(String(e).slice(0, 140)); log('  !!JS: ' + String(e).slice(0, 100)) });
  p.on('console', m => { if (m.type() === 'error') R.jsErrors.push(m.text().slice(0, 140)) });

  log('загрузка игры');
  await p.goto(`http://localhost:${PORT}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  for (let i = 0; i < 50; i++) { try { if (await p.evaluate(() => window.__gameRef?.current?.phase) === 'menu') break } catch { } await sleep(2000) }
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'БЫСТРАЯ')?.click() });
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => x.textContent.includes('НАЧАТЬ МАТЧ'))?.click() });
  for (let i = 0; i < 30; i++) { if (await p.evaluate(() => window.__gameRef?.current?.phase).catch(() => null) === 'plane') break; await sleep(2000) }
  await p.evaluate(() => { window.__gameRef.current.jumpFromPlane() });
  for (let i = 0; i < 45; i++) { if (await p.evaluate(() => window.__gameRef?.current?.player?.state).catch(() => null) === 'ground') break; await sleep(2000) }
  await sleep(3500);
  await p.evaluate(LIB);
  R.boot = await p.evaluate(() => {
    const g = window._g();
    return {
      probe155: !!(window).__probe155, fishingHook: !!(window).__fishing,
      towns: ((window).__probe155 ? (window).__probe155.towns : g.world.towns).length,
      ...window._st(),
    };
  });
  save();
  log('посадка: ' + JSON.stringify(R.boot));

  // ===== Э1: лут/оружие =====
  await stage(p, 'Э1 ЛУТ', async () => {
    const g = window._g(); const out = { picked: [] };
    for (let i = 0; i < 12 && out.picked.length < 5; i++) {
      const pool = g.loot.entities.filter(x => x.alive);
      if (!pool.length) break;
      const w = pool.filter(x => x.item.kind === 'weapon');
      const e = (w.length ? w : pool).sort((a, c) => a.pos.distanceTo(g.player.pos) - c.pos.distanceTo(g.player.pos))[0];
      await window._tp(e.pos.x, e.pos.z, e.pos.y + 0.1);
      const l = g.interact();
      if (l) out.picked.push(l.slice(0, 34));
      await window._sleep(180);
    }
    g.player.switchSlot(0);
    out.slot0 = g.player.activeSlotData().weaponId;
    out.mag = g.player.activeSlotData().mag;
    return out;
  });

  // ===== Э2: столица =====
  await stage(p, 'Э2 СТОЛИЦА', async () => { await window._tp(0, 0); await window._walk(3, 0.7); return window._st(); });

  // ===== Э3: транспорт =====
  await stage(p, 'Э3 ТРАНСПОРТ', async () => {
    const g = window._g(); const out = { kinds: [] };
    for (const k of ['jeep', 'buggy', 'pickup', 'moto', 'bike', 'truck', 'boat', 'rowboat']) {
      const v = g.vehicles.vehicles.find(x => !x.destroyed && !x.botDriver && x.kind === k);
      if (!v) { out.kinds.push({ k, skip: 'нет на карте' }); continue }
      await window._tp(v.pos.x + 1.7, v.pos.z + 1.7, v.pos.y + 0.3);
      if (!g.vehicles.enter(v, g.player)) { out.kinds.push({ k, enter: false }); continue }
      g.player.yaw = v.yaw || 0;
      g.player.keys['KeyW'] = true;
      const x0 = v.pos.x, z0 = v.pos.z;
      await window._sleep(2400);
      delete g.player.keys['KeyW'];
      const dist = Math.round(Math.hypot(v.pos.x - x0, v.pos.z - z0));
      g.vehicles.exitPlayer(v, g.player);
      await window._sleep(300);
      out.kinds.push({ k, dist });
    }
    return out;
  });

  // ===== Э4: слалом =====
  await stage(p, 'Э4 СЛАЛОМ', async () => {
    const g = window._g(); const out = {};
    const S = (window).__probe155 ? (window).__probe155.slalom : { x: 406, z: 132, dir: { x: 0.5571, z: -0.8304 } };
    out.cones = g.cones.cones.length;
    const v = g.vehicles.vehicles.find(x => !x.destroyed && !x.botDriver && ['jeep', 'pickup', 'buggy'].includes(x.kind));
    if (v) {
      await window._tp(v.pos.x + 1.7, v.pos.z + 1.7, v.pos.y + 0.3);
      if (g.vehicles.enter(v, g.player)) {
        const st = g.slalom.start(g.player.pos);
        out.start = st ? st.slice(0, 40) : 'уже идёт';
        g.player.yaw = Math.atan2(S.dir.x, S.dir.z);
        g.player.keys['KeyW'] = true;
        await window._sleep(3200); out.progMid = Math.round(g.slalom.progress * 100);
        await window._sleep(3200); out.progEnd = Math.round(g.slalom.progress * 100);
        delete g.player.keys['KeyW'];
        g.vehicles.exitPlayer(v, g.player);
      }
    }
    out.finished = g.slalom.finished;
    const kc = g.cones.kickable(g.player.pos);
    if (kc) { g.cones.kick(kc, 1, 0); out.coneKicked = true }
    return out;
  });

  // ===== Э5: подземка =====
  await stage(p, 'Э5 ПОДЗЕМКА', async () => {
    const g = window._g(); const out = {};
    out.entrances = 3; // (-60,100) (-36,154.6) (-80,40) — исходник undercity.ts
    await window._tp(-60 + 3.4, 100); // у рычага лифта
    out.lift1 = g.interact();
    await window._sleep(7000);
    out.yAfter = Math.round(g.player.pos.y);
    if (out.yAfter < 5) {
      g.player.keys['KeyW'] = true; await window._sleep(2000); delete g.player.keys['KeyW'];
      out.belowWalk = window._st();
    }
    out.lift2 = g.interact();
    await window._sleep(7000);
    out.yTop = Math.round(g.player.pos.y);
    return out;
  });

  // ===== Э6: рыбалка =====
  await stage(p, 'Э6 РЫБАЛКА', async () => {
    const g = window._g(); const out = {};
    const spots = (window).__fishing || ((window).__probe155 && (window).__probe155.fishSpots) || [];
    out.spots = spots.length;
    if (spots.length) {
      const s = spots[0];
      await window._tp(s.x, s.z, s.y + 0.05);
      out.rod = g.interact();
      for (let i = 0; i < 16; i++) {
        await window._sleep(1000);
        const ph = g.fishing.phase;
        if (ph === 'bite') { out.biteAt = i + 1; out.hook = g.fishing.action(g.player); break }
        if (ph === 'idle' || ph === 'result') break;
      }
      out.phaseEnd = g.fishing.phase;
      if (g.fishing.active) g.fishing.action(g.player);
    }
    return out;
  });

  // ===== Э7: зиплайн =====
  await stage(p, 'Э7 ЗИПЛАЙН', async () => {
    const g = window._g(); const out = {};
    let z = null;
    if ((window).__probe155 && (window).__probe155.ziplines.length) z = (window).__probe155.ziplines[0];
    if (z) {
      out.lines = (window).__probe155.ziplines.length;
      await window._tp(z.ax, z.az, z.ay - 1.3);
      const idx = g.zipline.boardable(g.player.pos);
      out.idx = idx;
      if (idx >= 0) {
        out.msg = g.zipline.board(g.player, idx);
        await window._sleep(2400); out.ridingMid = g.zipline.riding;
        await window._sleep(2400);
        out.ridingEnd = g.zipline.riding; out.y = Math.round(g.player.pos.y);
        if (g.zipline.riding) g.zipline.exit(g.player);
      }
    } else out.skip = 'нет координат (чанк без probe155)';
    return out;
  });

  // ===== Э8: дрезина + ультралайт =====
  await stage(p, 'Э8 ДРЕЗИНА', async () => {
    const g = window._g(); const out = {};
    // станция ж/д — город kind railway
    const towns = (window).__probe155 ? (window).__probe155.towns : g.world.towns;
    const st = towns.find(t => t.kind === 'railway');
    out.station = st ? st.name : null;
    if (st) {
      const ex = 92, ez = 283; // RAILWAY (исходник world.ts:1455)
      const len = Math.hypot(ex - st.x, ez - st.z);
      const ux = (ex - st.x) / len, uz = (ez - st.z) / len;
      const sx = st.x + ux * 9, sz = st.z + uz * 9;
      await window._tp(sx + 1, sz + 1);
      for (let i = 0; i < 5 && !g.drezina.boardable(g.player.pos); i++) { await window._sleep(500); await window._tp(sx + 1, sz + 1) }
      if (g.drezina.boardable(g.player.pos)) {
        out.drez = g.drezina.board(g.player);
        g.player.keys['KeyW'] = true; await window._sleep(2600); delete g.player.keys['KeyW'];
        out.ride = g.drezina.riding;
        g.drezina.exit(g.player);
      } else out.drez = 'не подобрался';
    }
    await window._tp(655, -48); // стоянка трика (ultralight.ts TRIKE)
    for (let i = 0; i < 4 && !g.trike.boardable(g.player.pos); i++) { await window._sleep(450); await window._tp(655, -48) }
    if (g.trike.boardable(g.player.pos)) {
      out.trike = g.trike.board(g.player);
      g.player.keys['KeyW'] = true; await window._sleep(4600);
      out.air = !g.player.grounded; out.y = Math.round(g.player.pos.y);
      delete g.player.keys['KeyW'];
      g.trike.exit(g.player);
    } else out.trike = 'не подобрался';
    return out;
  });

  // ===== Э9: канатка =====
  await stage(p, 'Э9 КАНАТКА', async () => {
    const g = window._g(); const out = {};
    await window._tp(105, 245); // станция А (world.ts CABLECAR)
    for (let i = 0; i < 10; i++) {
      const cab = g.cable.cabinNear(g.player.pos);
      if (cab && g.cable.board(cab, g.player)) {
        out.boarded = true;
        await window._sleep(5500);
        out.y = Math.round(g.player.pos.y);
        out.pos = [Math.round(g.player.pos.x), Math.round(g.player.pos.z)];
        g.cable.exit(g.player);
        break;
      }
      await window._sleep(1100);
    }
    return out;
  });

  // ===== Э10: радио-штаб =====
  await stage(p, 'Э10 РАДИО', async () => {
    const out = { fetches: 0, lines: [] };
    const of = window.fetch;
    window.fetch = (...a) => { if (String(a[0]).includes('/api/ai')) out.fetches++; return of(...a) };
    for (const code of ['Numpad1', 'Numpad3', 'Numpad5']) {
      window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      await window._sleep(7000);
    }
    window.fetch = of;
    const m = document.body.innerText.match(/(АРХИВАРИУС|ЛАНДЫШ|ФИЛИН|ГРОЗА|СТРИЖ|ГОЛОС СТАНЦИИ)[^\n]{0,70}/g);
    out.lines = m ? m.slice(-5) : [];
    return out;
  });

  // ===== Э11: бой =====
  await stage(p, 'Э11 БОЙ', async () => {
    const g = window._g(); const out = {};
    g.player.hp = 100;
    const bot = g.bots.bots.filter(x => x.alive).sort((a, c) => a.pos.distanceTo(g.player.pos) - c.pos.distanceTo(g.player.pos))[0];
    if (!bot) return { noBots: true };
    await window._tp(bot.pos.x + 15, bot.pos.z + 15);
    g.player.yaw = Math.atan2(bot.pos.x - g.player.pos.x, bot.pos.z - g.player.pos.z);
    g.player.pitch = -0.04; g.player.freePitch = 0;
    out.weapon = g.player.activeSlotData().weaponId;
    out.botHp0 = Math.round(bot.hp);
    g.player.firing = true;
    await window._sleep(3000);
    g.player.firing = false;
    out.botHp1 = Math.round(bot.hp);
    out.botAlive = bot.alive;
    out.mag = g.player.activeSlotData().mag;
    return out;
  });

  // ===== Э12: гранаты/мина/дрон =====
  await stage(p, 'Э12 ГРАНАТЫ', async () => {
    const g = window._g(); const out = {};
    const t = (k, fn) => { try { const r = fn(); out[k] = r === undefined ? 'ок' : String(r).slice(0, 26) } catch (e) { out[k] = 'ERR' } };
    t('grenade', () => g.throwGrenade()); await window._sleep(1200);
    t('smoke', () => g.throwSmoke()); await window._sleep(1200);
    t('molotov', () => g.throwMolotov()); await window._sleep(1200);
    t('flash', () => g.throwFlash()); await window._sleep(1400);
    t('mine', () => g.placeMine()); await window._sleep(700);
    t('drone', () => g.toggleDrone());
    await window._sleep(2200);
    out.droneActive = g.drone.active;
    await window._sleep(3000);
    try { g.toggleDrone() } catch { }
    return out;
  });

  // ===== Э13: зона =====
  await stage(p, 'Э13 ЗОНА', async () => {
    const g = window._g(); const out = {};
    out.st0 = g.zone.state;
    g.zone.state = 'waiting'; g.zone.timer = 0.01;
    await window._sleep(4500);
    out.st1 = g.zone.state;
    const r0 = Math.round(g.zone.radius); out.radius = r0;
    g.zone.radius = 60;
    await window._tp(g.zone.center.x + 140, g.zone.center.y);
    await window._sleep(4200);
    out.hpOutside = Math.round(g.player.hp);
    g.player.hp = 100; g.zone.radius = r0;
    return out;
  });

  // ===== Э14: погода =====
  await stage(p, 'Э14 ПОГОДА', async () => {
    const g = window._g(); const out = {};
    g.weather.rainK = 1; g.weather.stormK = 0.8; g.weather.fogK = 0.85;
    await window._sleep(1600);
    out.active = g.weather.active; out.foggy = g.weather.foggy;
    return out;
  });

  // ===== Э15: ночь/ПНВ =====
  await stage(p, 'Э15 НОЧЬ', async () => {
    const g = window._g(); const out = {};
    g.weather.rainK = 0; g.weather.fogK = 0; g.weather.stormK = 0;
    g.matchTime = 380;
    await window._sleep(1400);
    try { g.toggleNV(); out.nv = 'вкл' } catch { out.nv = 'ERR' }
    await window._sleep(1000);
    try { g.toggleFlashlight(); out.flash = 'вкл' } catch { out.flash = 'ERR' }
    await window._sleep(1000);
    return out;
  });

  // ===== Э16: фауна =====
  await stage(p, 'Э16 ФАУНА', async () => {
    const g = window._g(); const out = { kinds: {} };
    out.count = g.fauna.animals.length;
    for (const a of g.fauna.animals) out.kinds[a.kind] = (out.kinds[a.kind] || 0) + 1;
    const a = g.fauna.animals[0];
    if (a) { await window._tp(a.pos.x + 9, a.pos.z + 9); await window._sleep(700); out.near = a.kind }
    return out;
  });

  // ===== Э17: остров страха =====
  await stage(p, 'Э17 ОСТРОВ', async () => {
    const g = window._g();
    const fi = (window).__probe155 ? (window).__probe155.fearIsland : { x: 560, z: 620 };
    await window._tp(fi.x, fi.z);
    await window._walk(2.5, 1.2);
    return window._st();
  });

  // ===== Э18: пещера страха =====
  await stage(p, 'Э18 ПЕЩЕРА', async () => {
    const g = window._g();
    const fc = (window).__probe155 ? (window).__probe155.fearCave : { x: 450, z: -150 };
    await window._tp(fc.x, fc.z);
    await window._walk(2.5, 2.2);
    return window._st();
  });

  // ===== Э19: парк+ТИР =====
  await stage(p, 'Э19 ПАРК', async () => {
    const g = window._g(); const out = {};
    await window._tp(120, 490);
    g.player.switchSlot(0);
    g.player.firing = true; await window._sleep(2000); g.player.firing = false;
    out.tirHits = typeof g.tir.hitsTotal === 'number' ? g.tir.hitsTotal : null;
    out.parkAnim = !!g.world.parkAnim;
    return out;
  });

  // ===== Э20: турели =====
  await stage(p, 'Э20 ТУРЕЛИ', async () => {
    const g = window._g(); const out = {};
    let t0 = null;
    if ((window).__probe155 && (window).__probe155.turrets.length) t0 = (window).__probe155.turrets[0];
    else if (g.turrets && g.turrets.length) {
      const v = g.turrets[0];
      t0 = v.pos || (v.mesh && v.mesh.position) || null;
      if (!t0 && v.head) { const wp = new THREE.Vector3(); v.head.getWorldPosition(wp); t0 = wp }
    }
    out.found = !!t0;
    if (t0) {
      await window._tp(t0.x, t0.z + 2, t0.y + 0.5);
      out.man = g.interact();
      await window._sleep(1000);
      out.manning = !!g.player.manning;
      if (g.player.manning) {
        g.player.firing = true; await window._sleep(1500); g.player.firing = false;
        g.interact();
        out.fired = true;
      }
    }
    return out;
  });

  // ===== Фаза B: долгий прогон (сколько влезет) =====
  if (B_SEC > 0) {
    log(`ФАЗА B: ${B_SEC}с — обход городов`);
    const tEnd = Date.now() + B_SEC * 1000;
    let i = 0;
    R.phaseB = [];
    while (Date.now() < tEnd) {
      i++;
      const t = await p.evaluate(idx => {
        const g = window._g();
        const towns = (window).__probe155 ? (window).__probe155.towns : g.world.towns;
        return towns[(idx * 7) % towns.length];
      }, i).catch(() => null);
      if (!t) break;
      const rec = { town: t.name, kind: t.kind };
      await p.evaluate(async (tx, tz, ri) => {
        const g = window._g();
        g.player.hp = Math.max(g.player.hp, 60); g.player.state = 'ground';
        await window._tp(tx, tz);
        await window._walk(2.5, Math.random() * 6.28);
        g.player.firing = true; await window._sleep(900); g.player.firing = false;
        window.dispatchEvent(new KeyboardEvent('keydown', { code: ['Numpad1', 'Numpad2', 'Numpad3', 'Numpad4', 'Numpad5'][ri % 5], bubbles: true }));
      }, t.x, t.z, i).catch(e => { rec.err = String(e).slice(0, 60) });
      await shot(p, `B${String(i).padStart(2, '0')}_${t.name.replace(/[^A-Za-zА-Яа-я0-9]/g, '')}`);
      if (i % 3 === 0) rec.st = await p.evaluate(() => window._st()).catch(() => null);
      R.phaseB.push(rec); save();
      log(`  B${i}: ${t.name} [${t.kind}] ` + (rec.st ? JSON.stringify(rec.st) : ''));
      if (R.jsErrors.length > 200) { log('!СТОП >200 ошибок'); break }
      await sleep(Math.min(25000, Math.max(0, tEnd - Date.now())));
    }
  }

  R.final = await p.evaluate(() => {
    const g = window._g();
    return {
      ...window._st(), matchTime: Math.round(g.matchTime),
      veh: g.vehicles.vehicles.length, vehDead: g.vehicles.vehicles.filter(v => v.destroyed).length,
      cones: g.cones.cones.length, animals: g.fauna.animals.length,
      heapMB: window.performance && window.performance.memory ? Math.round(window.performance.memory.usedJSHeapSize / 1048576) : null,
    };
  }).catch(e => ({ ERR: String(e).slice(0, 120) }));
  R.minutes = +((Date.now() - t0) / 60000).toFixed(1);
  R.jsErrorCount = R.jsErrors.length;
  save();
  await shot(p, '99_final');
  log(`ГОТОВО: ${R.minutes}м, этапов: ${Object.keys(R.stages).length}, JS-ошибок: ${R.jsErrors.length}`);
  if (R.jsErrors.length) log('ошибки: ' + JSON.stringify(R.jsErrors.slice(0, 5)));
  await b.close();
}
main().catch(e => { log('FATAL: ' + String(e).slice(0, 200)); R.fatal = String(e).slice(0, 200); save(); process.exit(1) });
