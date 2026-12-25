'use strict';
// v157_live_probe.js — живая проверка СТАЛЬНОГО РЕВЕРСА после отката
// (порт 3000, дев-сервер уже поднят). 7 проверок + сбор JS-ошибок.
// Скриншоты: download/v157/*.jpg, числа — в консоль и в R (JSON).
// Запуск: node /home/z/my-project/scripts/v157_live_probe.js
const fs = require('fs');
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OUT = '/home/z/my-project/download/v157';
const RES = '/home/z/my-project/scripts/v157_result.json';
const t0 = Date.now();
const R = { checks: {}, jsErrors: [], started: new Date().toISOString() };
const save = () => fs.writeFileSync(RES, JSON.stringify(R, null, 1));
function log(s) { console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}с] ${s}`); }
const shot = (p, n) => p.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 82 })
  .then(() => { R.checks[n] = R.checks[n] || {}; R.checks[n].frame = true; save(); })
  .catch(e => log(`  !кадр ${n}: ${String(e).slice(0, 60)}`));

// helpers внутри страницы (как v155b)
const LIB = () => {
  window._sleep = ms => new Promise(r => setTimeout(r, ms));
  window._g = () => { const g = window.__gameRef.current; if (!g) throw new Error('нет игры'); return g; };
  window._gy = (x, z) => { // высота земли: probeRay вниз, фолбэк terrainH
    const g = window._g();
    try {
      const h = g.probeRay(x, 400, z, 0, -1, 0, 500);
      if (h) return 400 - h.dist;
    } catch { }
    return window.__probe155.terrainH(x, z);
  };
  window._tp = async (x, z, yAbs) => {
    const g = window._g();
    const y = yAbs !== undefined ? yAbs : window._gy(x, z);
    g.player.pos.set(x, y + 0.4, z);
    g.player.state = 'ground'; g.player.grounded = true; g.player.vy = 0;
    if (g.renderOff) g.renderOff = false; // скриншотам нужен рендер
    await window._sleep(180);
    g.player.pos.y = (yAbs !== undefined ? yAbs : window._gy(x, z)) + 0.12;
    await window._sleep(200);
    return { x: +g.player.pos.x.toFixed(1), y: +g.player.pos.y.toFixed(1), z: +g.player.pos.z.toFixed(1) };
  };
  return 'ok';
};

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox', '--memory-pressure-off'] });
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  p.on('pageerror', e => { R.jsErrors.push('PAGEERROR: ' + String(e).slice(0, 200)); log('  !!JS: ' + String(e).slice(0, 120)); });
  p.on('console', m => { if (m.type() === 'error') R.jsErrors.push('CONSOLE: ' + m.text().slice(0, 200)); });

  // ---------- вход в игру ----------
  // ВАЖНО (v157): в текущей версии GamePhase = 'plane'|'playing'|'over',
  // фазы 'menu' НЕТ — меню это React-экран, Game создаётся только по
  // кнопке «НАЧАТЬ МАТЧ». Ждём готовности КНОПОК меню, не phase.
  log('загрузка http://localhost:3000 ...');
  await p.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 900000 });
  let menu = false;
  for (let i = 0; i < 90; i++) {
    try {
      if (await p.evaluate(() => [...document.querySelectorAll('button')].some(x => /НАЧАТЬ МАТЧ|НАЧАТЬ|СТАРТ/i.test(x.textContent)))) { menu = true; break }
    } catch { }
    await sleep(2000);
  }
  log('меню: ' + menu);
  if (!menu) throw new Error('меню с кнопкой НАЧАТЬ МАТЧ не появилось');
  const btns = await p.evaluate(() => [...document.querySelectorAll('button')].map(x => x.textContent.trim()).filter(Boolean).slice(0, 12));
  log('кнопки меню: ' + JSON.stringify(btns));

  // БЫСТРАЯ (графика low — меньше грузит GPU) → НАЧАТЬ МАТЧ
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /^БЫСТРАЯ$/i.test(x.textContent.trim()))?.click() });
  await sleep(600);
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /НАЧАТЬ МАТЧ/i.test(x.textContent))?.click() });
  let phase = null;
  for (let i = 0; i < 40; i++) { phase = await p.evaluate(() => window.__gameRef?.current?.phase).catch(() => null); if (phase === 'plane' || phase === 'playing') break; await sleep(2000); }
  log('фаза после НАЧАТЬ: ' + phase);
  // прыжок из самолёта (если БР)
  for (let i = 0; i < 40; i++) {
    const st = await p.evaluate(() => window.__gameRef?.current?.player?.state).catch(() => null);
    if (st === 'ground') break;
    await p.evaluate(() => { const g = window.__gameRef?.current; if (g?.jumpFromPlane && !g.planeJumped) g.jumpFromPlane(); }).catch(() => { });
    await sleep(2000);
  }
  for (let i = 0; i < 45; i++) { if (await p.evaluate(() => window.__gameRef?.current?.phase).catch(() => null) === 'playing') break; await sleep(2000); }
  await sleep(5000); // прогрузка чанков/ассетов
  await p.evaluate(LIB).catch(e => log('LIB err: ' + e));
  R.boot = await p.evaluate(() => {
    const g = window._g();
    return {
      phase: g.phase, hp: Math.round(g.player.hp),
      pos: [Math.round(g.player.pos.x), Math.round(g.player.pos.y), Math.round(g.player.pos.z)],
      probe155: !!window.__probe155,
      vehicles: g.vehicles.vehicles.length,
      cones: g.cones.cones.length,
      botsAlive: g.bots.bots.filter(x => x.alive).length,
      renderOff: !!g.renderOff,
    };
  }).catch(e => ({ ERR: String(e).slice(0, 150) }));
  save();
  log('посадка: ' + JSON.stringify(R.boot));
  // рендер обязан быть включён для скриншотов
  await p.evaluate(() => { const g = window.__gameRef.current; if (g.renderOff) g.renderOff = false; }).catch(() => { });

  // ---------- ПРОВЕРКА 1: слалом ----------
  log('1: слалом');
  try {
    R.checks.slalom_cones = await p.evaluate(async () => {
      const g = window._g(); const out = {};
      const S = window.__probe155.slalom;
      out.track = { x: S.x, z: S.z, dir: S.dir, len: S.len };
      out.conesTotal = g.cones.cones.length;
      out.slalomCones = g.cones.cones.filter(c => c.slalom).length;
      out.standing0 = g.cones.cones.filter(c => c.state === 'standing').length;
      out.counters0 = { ...g.cones.counters };
      // телепорт на старт трассы, лицом вдоль оси
      await window._tp(S.x, S.z);
      g.player.yaw = Math.atan2(S.dir.x, S.dir.z);
      g.player.freeYaw = 0; g.player.pitch = 0; g.player.freePitch = 0;
      await window._sleep(600);
      // ближайший стоячий конус — шаг внутрь него (на 1 шаг, дистанция < 1.6 м)
      const near = g.cones.cones
        .filter(c => c.state === 'standing')
        .sort((a, c) => ((a.x - g.player.pos.x) ** 2 + (a.z - g.player.pos.z) ** 2) - ((c.x - g.player.pos.x) ** 2 + (c.z - g.player.pos.z) ** 2))[0];
      out.nearestCone = near ? { x: +near.x.toFixed(1), z: +near.z.toFixed(1), slalom: near.slalom } : null;
      if (near) {
        const d = Math.hypot(near.x - g.player.pos.x, near.z - g.player.pos.z) || 1;
        const k = (d - 0.6) / d; // шаг внутрь: дистанция до конуса ~0.6 м
        g.player.pos.set(g.player.pos.x + (near.x - g.player.pos.x) * k, g.player.pos.y, g.player.pos.z + (near.z - g.player.pos.z) * k);
        await window._sleep(250);
        const kc = g.cones.kickable(g.player.pos);
        out.kickableAfterStep = !!kc;
        const msg = g.interact(); // [F] — пинок
        out.interactMsg = msg;
      }
      await window._sleep(1400); // конус кувыркается → lying
      out.counters1 = { ...g.cones.counters };
      out.standing1 = g.cones.cones.filter(c => c.state === 'standing').length;
      out.lying = g.cones.cones.filter(c => c.state === 'lying').length;
      out.playerPos = [Math.round(g.player.pos.x), Math.round(g.player.pos.y), Math.round(g.player.pos.z)];
      return out;
    });
  } catch (e) { R.checks.slalom_cones = { ERR: String(e).slice(0, 160) }; }
  save(); log('  ' + JSON.stringify(R.checks.slalom_cones).slice(0, 300));
  await shot(p, 'slalom_cones');

  // ---------- ПРОВЕРКА 2: подземка ----------
  log('2: подземка');
  try {
    R.checks.undercity = await p.evaluate(async () => {
      const g = window._g(); const out = {};
      out.entrances = window.__probe155.undercityEntrances.length;
      out.lifts = window.__probe155.lifts;
      const e0 = window.__probe155.undercityEntrances[0];
      out.entrance0 = e0;
      await window._tp(e0.x, e0.z);
      out.y = +g.player.pos.y.toFixed(1);
      return out;
    });
  } catch (e) { R.checks.undercity = { ERR: String(e).slice(0, 160) }; }
  save(); log('  ' + JSON.stringify(R.checks.undercity).slice(0, 300));
  await sleep(3000); // рендер
  await shot(p, 'undercity');

  // ---------- ПРОВЕРКА 3: остров страха ----------
  log('3: остров страха');
  try {
    R.checks.fear_island = await p.evaluate(async () => {
      const g = window._g(); const out = {};
      const fi = window.__probe155.fearIsland;
      out.island = fi;
      await window._tp(fi.x, fi.z);
      out.y = +g.player.pos.y.toFixed(1);
      out.hp = Math.round(g.player.hp);
      return out;
    });
  } catch (e) { R.checks.fear_island = { ERR: String(e).slice(0, 160) }; }
  save(); log('  ' + JSON.stringify(R.checks.fear_island).slice(0, 300));
  await sleep(3000);
  await shot(p, 'fear_island');

  // ---------- ПРОВЕРКА 4: радиопанель ----------
  log('4: радио (Numpad1)');
  try {
    // игра слушает keydown на window — жмём через CDP-совместимый ввод страницы
    await p.focus('body').catch(() => { });
    await p.keyboard.press('Numpad1');
    await sleep(4000);
    // если клавиша не дошла (headless без фокуса) — дублируем событием на window
    await p.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Numpad1', bubbles: true })));
    await sleep(6000);
    R.checks.radio = await p.evaluate(() => {
      const out = {};
      const txt = document.body.innerText;
      out.hasHeader = txt.includes('ЭФИР ШТАБА');
      out.agentLine = (txt.match(/(АРХИВАРИУС|ЛАНДЫШ|ФИЛИН|ГРОЗА|СТРИЖ|ГОЛОС СТАНЦИИ)[^\n]{0,80}/g) || []).slice(-3);
      out.numButtons = [...document.querySelectorAll('button')].filter(b => /^Num[1-6]$/.test(b.textContent.trim())).length;
      return out;
    });
  } catch (e) { R.checks.radio = { ERR: String(e).slice(0, 160) }; }
  save(); log('  ' + JSON.stringify(R.checks.radio).slice(0, 300));
  await shot(p, 'radio');

  // ---------- ПРОВЕРКА 5: парк машин + GLB ----------
  log('5: парк машин, GLB, посадка');
  let entered = false;
  try {
    R.checks.glb_jeep = await p.evaluate(async () => {
      const g = window._g(); const out = {};
      const pk = window.__probe155.park;
      out.park = pk;
      await window._tp(pk.x, pk.z);
      out.pos = [Math.round(g.player.pos.x), Math.round(g.player.pos.y), Math.round(g.player.pos.z)];
      // все машины в 60 м от парка
      const near = g.vehicles.vehicles
        .filter(v => !v.destroyed && !v.botDriver)
        .map(v => ({ v, d: Math.hypot(v.pos.x - g.player.pos.x, v.pos.z - g.player.pos.z) }))
        .sort((a, b) => a.d - b.d);
      out.vehiclesTotal = g.vehicles.vehicles.length;
      out.nearKinds = near.slice(0, 6).map(x => `${x.v.kind}@${Math.round(x.d)}м`);
      const cand = near[0];
      if (!cand) { out.err = 'нет машин рядом'; return out; }
      const v = cand.v;
      out.target = { kind: v.kind, pos: [Math.round(v.pos.x), Math.round(v.pos.y), Math.round(v.pos.z)], hp: v.hp };
      // GLB-признаки: у меша есть дочерние меши, часть с текстурой (map !== null)
      let meshes = 0, texMeshes = 0, matNames = [];
      v.mesh.traverse(o => {
        if (o.isMesh) {
          meshes++;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if (m && m.map) { texMeshes++; matNames.push(o.name || '(noname)'); }
          }
        }
      });
      out.meshStats = { childMeshes: meshes, texturedMeshes: texMeshes, texNames: [...new Set(matNames)].slice(0, 8) };
      out.isGLB = texMeshes > 0;
      // сесть: подходим на 2 м и g.interact() ([F] рядом с машиной)
      const ang = Math.atan2(v.pos.x - g.player.pos.x, v.pos.z - g.player.pos.z);
      const tx = v.pos.x - Math.sin(ang) * 2.0, tz = v.pos.z - Math.cos(ang) * 2.0;
      await window._tp(tx, tz, v.pos.y + 0.2);
      out.enterMsg = g.interact();
      out.driving = !!g.player.driving;
      out.vehCurrent = g.vehicles.current() ? g.vehicles.current().kind : null;
      if (out.driving) {
        g.player.yaw = v.yaw; g.player.freeYaw = 0;
        g.player.pitch = 0; g.player.freePitch = 0;
      }
      return out;
    });
    entered = await p.evaluate(() => window.__gameRef.current.player.driving).catch(() => false);
  } catch (e) { R.checks.glb_jeep = { ERR: String(e).slice(0, 160) }; }
  save(); log('  ' + JSON.stringify(R.checks.glb_jeep).slice(0, 400));
  await sleep(3500);
  await shot(p, 'glb_jeep');

  // ---------- ПРОВЕРКА 6: X за рулём (камера-погоня) ----------
  log('6: X за рулём (главная проверка v149/v157)');
  try {
    if (!entered) {
      // повторная попытка сесть
      entered = await p.evaluate(() => {
        const g = window.__gameRef.current;
        if (g.player.driving) return true;
        const v = g.vehicles.nearest(g.player.pos, 3.4);
        if (!v) return false;
        g.vehicles.enter(v, g.player);
        return g.player.driving;
      }).catch(() => false);
      await sleep(1500);
    }
    R.checks.camera_x_driving = { entered: !!entered };
    if (entered) {
      await p.keyboard.press('KeyX');
      await sleep(2500);
      R.checks.camera_x_driving.afterX = await p.evaluate(() => {
        const g = window.__gameRef.current;
        const v = g.vehicles.current();
        const out = {
          camMode: g.camMode,
          driving: !!g.player.driving,
          veh: v ? v.kind : null,
          camPos: null, vehPos: null, camBehindDot: null,
        };
        if (v) {
          out.vehPos = [+v.pos.x.toFixed(1), +v.pos.y.toFixed(1), +v.pos.z.toFixed(1)];
          out.camPos = [+g.camera.position.x.toFixed(1), +g.camera.position.y.toFixed(1), +g.camera.position.z.toFixed(1)];
          // камера позади по курсу: вектор (камера-машина) · вперёд машины < 0
          const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
          out.vehYaw = +v.yaw.toFixed(2);
          out.camBehindDot = +((g.camera.position.x - v.pos.x) * fx + (g.camera.position.z - v.pos.z) * fz).toFixed(2);
          out.camHigher = +(g.camera.position.y - v.pos.y).toFixed(1);
        }
        // повторный вызов toggleCamera напрямую — что возвращает (не отказ ли)
        const before = g.camMode;
        const label = g.toggleCamera();
        out.secondToggleLabel = label;
        out.secondToggleChanged = g.camMode !== before;
        out.camModeAfterSecond = g.camMode;
        // вернуть tp для скриншота, если второй вызов увёл в fp
        if (g.camMode === 'fp') { const l2 = g.toggleCamera(); out.restoredTo = g.camMode; out.restoreLabel = l2; }
        return out;
      }).catch(e => ({ ERR: String(e).slice(0, 160) }));
    }
  } catch (e) { R.checks.camera_x_driving = { ERR: String(e).slice(0, 160) }; }
  save(); log('  ' + JSON.stringify(R.checks.camera_x_driving).slice(0, 400));
  await sleep(3500);
  await shot(p, 'camera_x_driving');
  // X ещё раз — вернуть fp (как просит ТЗ)
  await p.evaluate(() => { const g = window.__gameRef.current; if (g.camMode === 'tp') g.toggleCamera(); }).catch(() => { });
  R.checks.camera_x_driving.finalCamMode = await p.evaluate(() => window.__gameRef.current.camMode).catch(() => null);
  save();

  // ---------- ПРОВЕРКА 7: общий вид мира ----------
  log('7: общий вид с высоты');
  try {
    R.checks.world_overview = await p.evaluate(async () => {
      const g = window._g(); const out = {};
      // выйти из машины, если сидим — телепорт в воздух
      const v = g.vehicles.current();
      if (v) { g.vehicles.exitPlayer(v, g.player); await window._sleep(400); }
      const pk = window.__probe155.park;
      const y = window._gy(pk.x, pk.z) + 80;
      g.player.pos.set(pk.x, y, pk.z);
      g.player.state = 'ground'; g.player.grounded = true; g.player.vy = 0;
      g.player.yaw = -0.5; g.player.freeYaw = 0; g.player.pitch = -0.32; g.player.freePitch = 0;
      if (g.renderOff) g.renderOff = false;
      out.pos = [Math.round(g.player.pos.x), Math.round(g.player.pos.y), Math.round(g.player.pos.z)];
      out.towns = window.__probe155.towns.length;
      return out;
    });
    // подождать: гравитация может тянуть вниз — держим высоту повторно
    await sleep(2500);
    await p.evaluate(() => {
      const g = window.__gameRef.current;
      const pk = window.__probe155.park;
      const y = window.__probe155.terrainH(pk.x, pk.z) + 80;
      if (g.player.pos.y < y - 5) { g.player.pos.set(pk.x, y, pk.z); g.player.vy = 0; }
    }).catch(() => { });
    await sleep(1500);
  } catch (e) { R.checks.world_overview = { ERR: String(e).slice(0, 160) }; }
  save(); log('  ' + JSON.stringify(R.checks.world_overview).slice(0, 300));
  await shot(p, 'world_overview');

  // ---------- финал ----------
  R.final = await p.evaluate(() => {
    const g = window.__gameRef.current;
    return {
      phase: g.phase, camMode: g.camMode, hp: Math.round(g.player.hp),
      driving: !!g.player.driving,
      botsAlive: g.bots.bots.filter(x => x.alive).length,
    };
  }).catch(e => ({ ERR: String(e).slice(0, 120) }));
  R.jsErrorCount = R.jsErrors.length;
  R.minutes = +((Date.now() - t0) / 60000).toFixed(1);
  save();
  log(`ГОТОВО за ${R.minutes}м; JS-ошибок: ${R.jsErrorCount}`);
  if (R.jsErrors.length) log('первые ошибки: ' + JSON.stringify(R.jsErrors.slice(0, 5)));
  await b.close();
}
main().catch(e => { log('FATAL: ' + String(e).slice(0, 300)); R.fatal = String(e).slice(0, 300); R.jsErrorCount = R.jsErrors.length; save(); process.exit(1); });
