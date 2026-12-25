var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// node_modules/simplex-noise/dist/esm/simplex-noise.js
function createNoise2D(random = Math.random) {
  const perm = buildPermutationTable(random);
  const permGrad2x = new Float64Array(perm).map((v) => grad2[v % 12 * 2]);
  const permGrad2y = new Float64Array(perm).map((v) => grad2[v % 12 * 2 + 1]);
  return function noise2D2(x, y) {
    let n0 = 0;
    let n1 = 0;
    let n2 = 0;
    const s = (x + y) * F2;
    const i = fastFloor(x + s);
    const j = fastFloor(y + s);
    const t = (i + j) * G2;
    const X0 = i - t;
    const Y0 = j - t;
    const x0 = x - X0;
    const y0 = y - Y0;
    let i1, j1;
    if (x0 > y0) {
      i1 = 1;
      j1 = 0;
    } else {
      i1 = 0;
      j1 = 1;
    }
    const x1 = x0 - i1 + G2;
    const y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2;
    const y2 = y0 - 1 + 2 * G2;
    const ii = i & 255;
    const jj = j & 255;
    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 >= 0) {
      const gi0 = ii + perm[jj];
      const g0x = permGrad2x[gi0];
      const g0y = permGrad2y[gi0];
      t0 *= t0;
      n0 = t0 * t0 * (g0x * x0 + g0y * y0);
    }
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 >= 0) {
      const gi1 = ii + i1 + perm[jj + j1];
      const g1x = permGrad2x[gi1];
      const g1y = permGrad2y[gi1];
      t1 *= t1;
      n1 = t1 * t1 * (g1x * x1 + g1y * y1);
    }
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 >= 0) {
      const gi2 = ii + 1 + perm[jj + 1];
      const g2x = permGrad2x[gi2];
      const g2y = permGrad2y[gi2];
      t2 *= t2;
      n2 = t2 * t2 * (g2x * x2 + g2y * y2);
    }
    return 70 * (n0 + n1 + n2);
  };
}
function buildPermutationTable(random) {
  const tableSize = 512;
  const p = new Uint8Array(tableSize);
  for (let i = 0; i < tableSize / 2; i++) {
    p[i] = i;
  }
  for (let i = 0; i < tableSize / 2 - 1; i++) {
    const r = i + ~~(random() * (256 - i));
    const aux = p[i];
    p[i] = p[r];
    p[r] = aux;
  }
  for (let i = 256; i < tableSize; i++) {
    p[i] = p[i - 256];
  }
  return p;
}
var SQRT3, SQRT5, F2, G2, F3, G3, F4, G4, fastFloor, grad2;
var init_simplex_noise = __esm({
  "node_modules/simplex-noise/dist/esm/simplex-noise.js"() {
    SQRT3 = /* @__PURE__ */ Math.sqrt(3);
    SQRT5 = /* @__PURE__ */ Math.sqrt(5);
    F2 = 0.5 * (SQRT3 - 1);
    G2 = (3 - SQRT3) / 6;
    F3 = 1 / 3;
    G3 = 1 / 6;
    F4 = (SQRT5 - 1) / 4;
    G4 = (5 - SQRT5) / 20;
    fastFloor = (x) => Math.floor(x) | 0;
    grad2 = /* @__PURE__ */ new Float64Array([
      1,
      1,
      -1,
      1,
      1,
      -1,
      -1,
      -1,
      1,
      0,
      -1,
      0,
      1,
      0,
      -1,
      0,
      0,
      1,
      0,
      -1,
      0,
      1,
      0,
      -1
    ]);
  }
});

// src/lib/game/gltfLoaders.ts
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
var init_gltfLoaders = __esm({
  "src/lib/game/gltfLoaders.ts"() {
    "use strict";
  }
});

// src/lib/game/wrecks3d.ts
import * as THREE2 from "three";
function wrecksReady() {
  return protos.size > 0;
}
function buildWreckModel(kind) {
  const proto = protos.get(kind);
  if (!proto) return null;
  const g = new THREE2.Group();
  g.name = "wreck";
  for (const p of proto.parts) {
    const m = new THREE2.Mesh(p.geo, p.mat);
    m.name = "wreckPart";
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}
function wreckKinds() {
  return [...protos.keys()];
}
var protos;
var init_wrecks3d = __esm({
  "src/lib/game/wrecks3d.ts"() {
    "use strict";
    init_gltfLoaders();
    protos = /* @__PURE__ */ new Map();
  }
});

// src/lib/game/constants.ts
var MAP_SIZE, ISLAND_RADIUS, TURRET, TURRET_WPN;
var init_constants = __esm({
  "src/lib/game/constants.ts"() {
    "use strict";
    MAP_SIZE = 1600;
    ISLAND_RADIUS = 720;
    TURRET = {
      /** урон в тело (×2.0 голова): 2 пули — труп без жилета ур.3 */
      damage: 95,
      headMul: 2,
      /** 0.115 с ≈ 520 выстр/мин — давит очередь, но не лазер */
      rof: 0.115,
      /** лента: 50 патронов, смена 6 с (короб вниз-вверх) */
      belt: 50,
      beltReload: 6,
      /** нагрев: +1/38 за выстрел (38 подряд = раскалён) */
      heatPerShot: 1 / 38,
      /** остывание на ходу 0.16/с (холодный цикл ~6.3 с) */
      coolIdle: 0.16,
      /** в вентиляции после перегрева — быстрее (0.30/с) */
      coolLocked: 0.3,
      /** перегрев при 1.0 → блок до 0.45 (стравливание ~1.8 с) */
      lockAt: 1,
      unlockAt: 0.45,
      /** разброс: холодный ствол почти точен, раскалённый «ведёт» */
      spreadBase: 9e-3,
      spreadHeat: 0.016,
      /** подброс камеры за выстрел — компенсируется мышью */
      recoilPitch: 75e-4,
      /** тряска камеры очередью (эффект мощности) */
      shakeAmp: 0.05,
      /** эффективная дальность (фаллоф от 800 м) */
      range: 800,
      /** ОЧЕРЕДЬ СЛЫШНА ЗА 900 М — всё живое идёт проверять */
      hearRadius: 900,
      /** радиус, откуда можно сесть за пулемёт */
      mountR: 1.75,
      /** вспышка 12.7 мм демаскирует: ×1.6 к заметности на 3 с */
      visMul: 1.6,
      visT: 3
    };
    TURRET_WPN = {
      id: "turret_utyes",
      name: "\u041D\u0421\u0412-12,7 \xAB\u0423\u0422\u0401\u0421\xBB",
      cls: "lmg",
      ammo: null,
      damage: TURRET.damage,
      headMul: TURRET.headMul,
      rof: TURRET.rof,
      magSize: TURRET.belt,
      reloadTime: TURRET.beltReload,
      bulletSpeed: 890,
      adsZoom: 1.15,
      spread: TURRET.spreadBase,
      recoil: TURRET.recoilPitch,
      range: TURRET.range,
      tier: "military"
    };
  }
});

// src/lib/game/textures.ts
import * as THREE3 from "three";
function makeCanvas(w, h = w) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  return [cv, cv.getContext("2d")];
}
function rnd(a, b) {
  return a + Math.random() * (b - a);
}
function toTexture(cv, aniso = 4) {
  const t = new THREE3.CanvasTexture(cv);
  t.wrapS = THREE3.RepeatWrapping;
  t.wrapT = THREE3.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}
function makeBrickTexture() {
  const [cv, g] = makeCanvas(256);
  g.fillStyle = "#8a8a8a";
  g.fillRect(0, 0, 256, 256);
  const rows = 8;
  const bh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 * 32;
    for (let bx = -32; bx < 256; bx += 64) {
      const x = bx + off;
      const y = r * bh;
      const v = Math.round(rnd(178, 235));
      const grad = g.createLinearGradient(0, y, 0, y + bh);
      const vt = Math.min(255, v + 24);
      grad.addColorStop(0, `rgb(${vt},${vt},${vt})`);
      grad.addColorStop(0.5, `rgb(${v},${v},${v})`);
      grad.addColorStop(1, `rgb(${v - 30},${v - 30},${v - 30})`);
      g.fillStyle = grad;
      g.fillRect(x + 2, y + 2, 60, bh - 4);
      g.fillStyle = "rgba(255,255,255,0.14)";
      g.fillRect(x + 2, y + 2, 60, 2);
      g.fillStyle = "rgba(0,0,0,0.20)";
      g.fillRect(x + 2, y + 2, 2, bh - 4);
      g.fillRect(x + 60, y + 2, 2, bh - 4);
      for (let i = 0; i < 14; i++) {
        const dv = Math.round(rnd(-22, 22));
        g.fillStyle = `rgba(${dv > 0 ? 255 : 0},${dv > 0 ? 255 : 0},${dv > 0 ? 255 : 0},${Math.abs(dv) / 255})`;
        g.fillRect(x + 2 + rnd(0, 56), r * bh + 2 + rnd(0, bh - 6), rnd(2, 7), rnd(1, 3));
      }
      if (Math.random() < 0.28) {
        const cx = Math.random() < 0.5 ? x + 3 : x + 59;
        g.fillStyle = "rgba(0,0,0,0.25)";
        g.beginPath();
        g.moveTo(cx, y + 3);
        g.lineTo(cx + (cx < x + 30 ? 5 : -5), y + 3);
        g.lineTo(cx, y + 9);
        g.closePath();
        g.fill();
      }
    }
    g.fillStyle = "rgba(0,0,0,0.16)";
    g.fillRect(0, r * bh + bh - 4, 256, 4);
  }
  for (let i = 0; i < 5; i++) {
    g.fillStyle = `rgba(0,0,0,${rnd(0.04, 0.1)})`;
    g.fillRect(rnd(0, 240), rnd(0, 40), rnd(3, 10), rnd(60, 190));
  }
  return toTexture(cv);
}
function makePlankTexture() {
  const [cv, g] = makeCanvas(256);
  const boards = 6;
  const bh = 256 / boards;
  for (let b = 0; b < boards; b++) {
    const v = Math.round(rnd(185, 235));
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(0, b * bh, 256, bh);
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = `rgba(0,0,0,${rnd(0.03, 0.12)})`;
      g.lineWidth = rnd(0.5, 1.6);
      const y = b * bh + rnd(1, bh - 1);
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(64, y + rnd(-3, 3), 192, y + rnd(-3, 3), 256, y + rnd(-2, 2));
      g.stroke();
    }
    if (Math.random() < 0.55) {
      const kx = rnd(30, 226), ky = b * bh + bh / 2;
      g.fillStyle = "rgba(0,0,0,0.28)";
      g.beginPath();
      g.ellipse(kx, ky, rnd(3, 6), rnd(2, 4), rnd(0, 3), 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "rgba(0,0,0,0.4)";
      g.beginPath();
      g.ellipse(kx, ky, 1.6, 2.2, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = "rgba(0,0,0,0.42)";
    g.fillRect(0, b * bh, 256, 2);
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.beginPath();
    g.arc(rnd(8, 20), b * bh + bh / 2, 1.6, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(rnd(236, 248), b * bh + bh / 2, 1.6, 0, Math.PI * 2);
    g.fill();
  }
  return toTexture(cv);
}
function makePlasterTexture() {
  const [cv, g] = makeCanvas(256);
  g.fillStyle = "#d8d8d8";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const v = Math.round(rnd(175, 255));
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(rnd(0, 255), rnd(0, 255), rnd(1, 3), rnd(1, 3));
  }
  for (let c = 0; c < 3; c++) {
    g.strokeStyle = "rgba(0,0,0,0.18)";
    g.lineWidth = 1;
    let x = rnd(0, 256), y = rnd(0, 256);
    g.beginPath();
    g.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += rnd(-28, 28);
      y += rnd(-28, 28);
      g.lineTo(x, y);
    }
    g.stroke();
  }
  return toTexture(cv);
}
function makeMetalTexture() {
  const [cv, g] = makeCanvas(256);
  const period = 32;
  for (let x = 0; x < 256; x++) {
    const v = Math.round(196 + 44 * Math.sin(x / period * Math.PI * 2));
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(x, 0, 1, 256);
  }
  g.fillStyle = "rgba(0,0,0,0.16)";
  g.fillRect(0, 52, 256, 3);
  g.fillRect(0, 196, 256, 3);
  for (let y = 20; y < 256; y += 48) {
    for (let x = 16; x < 256; x += period) {
      g.fillStyle = "rgba(0,0,0,0.30)";
      g.beginPath();
      g.arc(x, y, 2.1, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "rgba(255,255,255,0.25)";
      g.beginPath();
      g.arc(x - 0.7, y - 0.7, 0.9, 0, Math.PI * 2);
      g.fill();
    }
  }
  for (let i = 0; i < 9; i++) {
    const x = rnd(0, 252);
    const grad = g.createLinearGradient(0, rnd(0, 120), 0, 256);
    grad.addColorStop(0, "rgba(150,96,60,0.16)");
    grad.addColorStop(1, "rgba(150,96,60,0)");
    g.fillStyle = grad;
    g.fillRect(x, rnd(0, 90), rnd(3, 9), rnd(80, 170));
  }
  return toTexture(cv);
}
function makeShingleTexture() {
  const [cv, g] = makeCanvas(512);
  g.fillStyle = "#8f8f8f";
  g.fillRect(0, 0, 512, 512);
  const rows = 6;
  const rh = 512 / rows;
  const tw = 85;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 * (tw / 2);
    for (let x = -tw; x < 512; x += tw) {
      const px = x + off, py = r * rh;
      const v = Math.round(rnd(140, 250));
      const grad = g.createLinearGradient(0, py, 0, py + rh);
      grad.addColorStop(0, `rgb(${v},${Math.round(v * 0.955)},${Math.round(v * 0.9)})`);
      grad.addColorStop(0.55, `rgb(${v - 18},${Math.round((v - 18) * 0.92)},${Math.round((v - 18) * 0.85)})`);
      grad.addColorStop(1, `rgb(${v - 62},${Math.round((v - 62) * 0.9)},${Math.round((v - 62) * 0.82)})`);
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(px, py + 1);
      g.lineTo(px + tw, py + 1);
      g.lineTo(px + tw, py + rh - 6);
      g.quadraticCurveTo(px + tw / 2, py + rh + 10, px, py + rh - 6);
      g.closePath();
      g.fill();
      g.fillStyle = "rgba(0,0,0,0.25)";
      g.fillRect(px, py + 2, 3, rh - 12);
      g.strokeStyle = "rgba(0,0,0,0.30)";
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(px + 24, py + 2);
      g.quadraticCurveTo(px + 24, py + rh - 10, px + 16, py + rh - 4);
      g.stroke();
      g.beginPath();
      g.moveTo(px + 60, py + 2);
      g.quadraticCurveTo(px + 60, py + rh - 10, px + 68, py + rh - 4);
      g.stroke();
      g.fillStyle = "rgba(255,255,255,0.12)";
      g.fillRect(px + 2, py + 2, tw - 4, 4);
      if (Math.random() < 0.18) {
        g.fillStyle = "rgba(58,72,40,0.12)";
        g.beginPath();
        g.ellipse(px + rnd(8, 76), py + rh - rnd(6, 14), rnd(4, 10), rnd(2, 4), 0, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  for (let r = 0; r < rows; r++) {
    const off = r % 2 * (tw / 2);
    for (let x = -tw; x < 512; x += tw) {
      const px = x + off, py = r * rh;
      g.beginPath();
      g.moveTo(px, py + rh - 7);
      g.quadraticCurveTo(px + tw / 2, py + rh + 10, px + tw, py + rh - 7);
      g.lineWidth = 15;
      g.strokeStyle = "rgba(0,0,0,0.48)";
      g.stroke();
    }
  }
  return toTexture(cv);
}
function makeConcreteTexture() {
  const [cv, g] = makeCanvas(256);
  g.fillStyle = "#c9c9c9";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const v = Math.round(rnd(168, 245));
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(rnd(0, 255), rnd(0, 255), rnd(1, 3), rnd(1, 2));
  }
  g.fillStyle = "rgba(0,0,0,0.30)";
  g.fillRect(0, 0, 256, 2);
  g.fillRect(0, 128, 256, 2);
  g.fillRect(0, 254, 256, 2);
  for (let i = 0; i < 6; i++) {
    const x = rnd(0, 220), y = rnd(0, 60);
    const grad = g.createLinearGradient(0, y, 0, y + 150);
    grad.addColorStop(0, "rgba(70,80,72,0.13)");
    grad.addColorStop(1, "rgba(70,80,72,0)");
    g.fillStyle = grad;
    g.fillRect(x, y, rnd(14, 44), 150);
  }
  return toTexture(cv);
}
function resolvePhotoUrl(file) {
  const stem = file.replace(/\.(webp|jpg|png)$/i, "");
  const mapped = V190_MAP[stem];
  if (mapped && mapped !== stem) return V190_DIR + mapped + ".webp";
  if (mapped === stem) return V187_DIR + file;
  return V190_DIR + file;
}
function loadPhotoTexture(file, fallback, aniso = 8) {
  if (file === "dirt_ground_diff.webp") {
    return makeGrassDetailTexture(aniso);
  }
  const url = resolvePhotoUrl(file);
  if (photoTexCache.has(url)) return photoTexCache.get(url);
  const tex = texLoader.load(
    url,
    (t) => {
      t.wrapS = THREE3.RepeatWrapping;
      t.wrapT = THREE3.RepeatWrapping;
      t.anisotropy = aniso;
      t.colorSpace = THREE3.NoColorSpace;
    },
    void 0,
    () => {
    }
  );
  tex.wrapS = THREE3.RepeatWrapping;
  tex.wrapT = THREE3.RepeatWrapping;
  tex.anisotropy = aniso;
  photoTexCache.set(url, tex);
  void fallback;
  return tex;
}
function drawGrassDetailStrokes(g, S, photoBase) {
  const nBlades = photoBase ? 560 : 640;
  for (let i = 0; i < nBlades; i++) {
    const x = rnd(0, S), y0 = rnd(0, S);
    const h = rnd(8, 24);
    const w = rnd(2, 3);
    const lean = rnd(-0.45, 0.45);
    const dry = Math.random() < 0.15;
    const hue = dry ? rnd(46, 62) : rnd(78, 110);
    const sat = dry ? rnd(0.35, 0.55) : rnd(0.25, 0.45);
    const lit = rnd(0.52, 0.78);
    const cTip = `hsl(${hue.toFixed(0)},${(sat * 100).toFixed(0)}%,${(lit * 100).toFixed(0)}%)`;
    const cRoot = `hsla(${hue.toFixed(0)},${(sat * 100).toFixed(0)}%,${Math.max(18, lit * 42).toFixed(0)}%,0.55)`;
    let px = x, py = y0;
    const segs = 3;
    for (let s2 = 0; s2 < segs; s2++) {
      const t0 = s2 / segs, t1 = (s2 + 1) / segs;
      const sy = y0 - h * t1;
      const curve = lean * h * (t1 * t1 - t0 * t0);
      const sx = x + lean * h * t1 * t1;
      const lw = Math.max(1, w * (1 - t0 * 0.55));
      g.strokeStyle = s2 === segs - 1 ? cTip : `hsla(${hue.toFixed(0)},${(sat * 100).toFixed(0)}%,${(lit * 74).toFixed(0)}%,0.85)`;
      g.lineWidth = lw;
      g.beginPath();
      g.moveTo(px, py);
      g.quadraticCurveTo(px + curve * 0.5, (py + sy) / 2, sx, sy);
      g.stroke();
      px = sx;
      py = sy;
    }
    g.strokeStyle = cRoot;
    g.lineWidth = Math.max(1, w * 0.8);
    g.beginPath();
    g.moveTo(x, y0);
    g.lineTo(x + lean * 2, y0 - h * 0.25);
    g.stroke();
  }
  for (let i = 0; i < nBlades * 0.05; i++) {
    const v = Math.round(rnd(120, 200));
    g.fillStyle = `rgba(${v},${v},${Math.round(v * 0.96)},${rnd(0.35, 0.7).toFixed(2)})`;
    g.fillRect(rnd(0, S - 2), rnd(0, S - 2), rnd(1, 2), rnd(1, 2));
  }
}
function makeGrassDetailTexture(aniso = 8) {
  const S = 512;
  const [cv, g] = makeCanvas(S);
  const grad = g.createLinearGradient(0, S, 0, 0);
  grad.addColorStop(0, "#6f6250");
  grad.addColorStop(0.5, "#8d8468");
  grad.addColorStop(1, "#93987a");
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  drawGrassDetailStrokes(g, S, false);
  const tex = toTexture(cv, aniso);
  tex.colorSpace = THREE3.NoColorSpace;
  if (!grassDetailDrawn) {
    grassDetailDrawn = true;
    const url = resolvePhotoUrl("dirt_ground_diff.webp");
    texLoader.load(url, (photo) => {
      const im = photo.image;
      if (!im || !im.width) return;
      g.globalAlpha = 0.7;
      g.drawImage(im, 0, 0, S, S);
      g.globalAlpha = 1;
      drawGrassDetailStrokes(g, S, true);
      tex.needsUpdate = true;
    }, void 0, () => {
    });
  }
  return tex;
}
function makeGroundDetailTexture() {
  const [cv, g] = makeCanvas(128);
  g.fillStyle = "#c4c4c4";
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 2400; i++) {
    const v = Math.round(rnd(120, 255));
    g.fillStyle = `rgb(${v},${Math.round(v * 0.99)},${Math.round(v * 0.9)})`;
    g.fillRect(rnd(0, 127), rnd(0, 127), rnd(1, 2), rnd(1, 2));
  }
  return toTexture(cv, 8);
}
function applyWorldTexture(mat, tex, scale, strength = 0.5, mode = "triplanar") {
  const frag = mode === "xz" ? "vec3 dcol = texture2D(uDetailMap, vWPos.xz * uDetailScale).rgb;" : `vec3 an = abs(vWNorm);
        vec2 duv;
        if (an.x >= an.y && an.x >= an.z) duv = vWPos.zy;
        else if (an.y >= an.z) duv = vWPos.xz;
        else duv = vWPos.xy;
        vec3 dcol = texture2D(uDetailMap, duv * uDetailScale).rgb;`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDetailMap = { value: tex };
    shader.uniforms.uDetailScale = { value: scale };
    shader.vertexShader = "varying vec3 vWPos;\nvarying vec3 vWNorm;\n" + shader.vertexShader.replace(
      "#include <beginnormal_vertex>",
      "#include <beginnormal_vertex>\n	vWNorm = normalize(mat3(modelMatrix) * objectNormal);"
    ).replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\n	vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;"
    );
    shader.fragmentShader = "uniform sampler2D uDetailMap;\nuniform float uDetailScale;\nvarying vec3 vWPos;\nvarying vec3 vWNorm;\n" + shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
        {
          ${frag}
          diffuseColor.rgb *= mix(vec3(1.0), dcol, ${strength.toFixed(3)});
        }`
    );
  };
  mat.__detail = true;
  mat.customProgramCacheKey = () => `wtex_${tex.uuid}_${scale.toFixed(3)}_${strength.toFixed(3)}_${mode}`;
  return mat;
}
function makeWaterfallTexture() {
  const [cv, g] = makeCanvas(256);
  g.clearRect(0, 0, 256, 256);
  g.fillStyle = "rgba(214,232,242,0.32)";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 64; i++) {
    const x = Math.round(rnd(0, 255));
    const w = rnd(2, 8);
    const top = rnd(0, 30);
    const len = rnd(150, 256);
    const a = rnd(0.72, 1);
    g.fillStyle = `rgba(${Math.round(rnd(225, 255))},${Math.round(rnd(235, 255))},255,${a.toFixed(2)})`;
    g.fillRect(x, top, w, Math.min(len, 256 - top));
  }
  for (let i = 0; i < 10; i++) {
    const x = Math.round(rnd(0, 240));
    g.fillStyle = `rgba(238,248,252,${rnd(0.5, 0.8).toFixed(2)})`;
    g.fillRect(x, 216, rnd(8, 26), 40);
  }
  for (let i = 0; i < 60; i++) {
    const x = Math.round(rnd(0, 255)), y = Math.round(rnd(0, 255));
    g.fillStyle = `rgba(255,255,255,${rnd(0.25, 0.7).toFixed(2)})`;
    g.fillRect(x, y, rnd(1, 3), rnd(2, 6));
  }
  const tex = new THREE3.CanvasTexture(cv);
  tex.wrapS = THREE3.RepeatWrapping;
  tex.wrapT = THREE3.RepeatWrapping;
  return tex;
}
var texLoader, photoTexCache, V190_DIR, V187_DIR, V190_MAP, grassDetailDrawn;
var init_textures = __esm({
  "src/lib/game/textures.ts"() {
    "use strict";
    texLoader = new THREE3.TextureLoader();
    photoTexCache = /* @__PURE__ */ new Map();
    V190_DIR = "/assets/v191/textures/";
    V187_DIR = "/assets/v187/textures/";
    V190_MAP = {
      concrete_diff: "concrete_painted_diff",
      dirt_ground_diff: "dry_grass_diff",
      asphalt_diff: "asphalt_dark_diff",
      plastered_wall_diff: "plaster_white_diff",
      // v191: белая штукатурка 1536/q85 (была v187 1024)
      planks_diff: "planks_oak_diff",
      brick_wall02_diff: "brick_red_diff",
      corrugated_iron_diff: "metal_painted_diff",
      weathered_planks_diff: "wood_wall_diff",
      roof_shingle_diff: "roof_tiles_diff",
      rusty_metal_diff: "metal_grate_diff",
      rock_face_diff: "cobblestone_diff",
      metal_plate_diff: "diamond_plate_diff"
    };
    grassDetailDrawn = false;
  }
});

// src/lib/game/winter.ts
import * as THREE4 from "three";
function isWinter() {
  return WINTER;
}
function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = Math.imul(s, 1664525) + 1013904223 >>> 0;
    return s / 4294967296;
  };
}
function makeIceTexture() {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 512;
  const g = cv.getContext("2d");
  const r = lcg(2391);
  g.fillStyle = "#a9c3d4";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 150; i++) {
    const x = r() * 512, y = r() * 512, rad = 18 + r() * 90;
    const grad = g.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, r() < 0.55 ? "rgba(224,237,246,0.30)" : "rgba(96,132,158,0.22)");
    grad.addColorStop(1, "rgba(170,200,220,0)");
    g.fillStyle = grad;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  const crack = (x, y, a, depth) => {
    g.beginPath();
    g.moveTo(x, y);
    let cx = x, cy = y, ca = a;
    const n = 5 + Math.floor(r() * 12);
    for (let i = 0; i < n; i++) {
      ca += (r() - 0.5) * 0.9;
      cx += Math.cos(ca) * (8 + r() * 16);
      cy += Math.sin(ca) * (8 + r() * 16);
      g.lineTo(cx, cy);
      if (depth < 2 && r() < 0.14) crack(cx, cy, ca + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6), depth + 1);
    }
    g.stroke();
  };
  g.lineCap = "round";
  g.strokeStyle = "rgba(58,92,122,0.55)";
  g.lineWidth = 1.3;
  for (let i = 0; i < 22; i++) crack(r() * 512, r() * 512, r() * Math.PI * 2, 0);
  g.strokeStyle = "rgba(236,246,252,0.35)";
  g.lineWidth = 0.7;
  for (let i = 0; i < 14; i++) crack(r() * 512, r() * 512, r() * Math.PI * 2, 1);
  for (let i = 0; i < 220; i++) {
    g.fillStyle = `rgba(240,248,252,${(0.15 + r() * 0.35).toFixed(2)})`;
    g.beginPath();
    g.arc(r() * 512, r() * 512, 0.6 + r() * 2.2, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE4.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE4.RepeatWrapping;
  tex.colorSpace = THREE4.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
function makeIcicleTexture() {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const g = cv.getContext("2d");
  const r = lcg(771);
  g.fillStyle = "#a8c9dc";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    const x = r() * 256, w = 2 + r() * 12;
    g.fillStyle = `rgba(${Math.round(214 + r() * 40)},${Math.round(232 + r() * 22)},255,${(0.25 + r() * 0.6).toFixed(2)})`;
    g.fillRect(x, 0, w, 256);
  }
  for (let i = 0; i < 26; i++) {
    const x = r() * 256, w = 1 + r() * 3;
    g.fillStyle = `rgba(70,110,140,${(0.25 + r() * 0.4).toFixed(2)})`;
    g.fillRect(x, r() * 80, w, 120 + r() * 136);
  }
  const tex = new THREE4.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE4.RepeatWrapping;
  tex.colorSpace = THREE4.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
function patchIceMaterial(mat, iceTex) {
  ;
  mat.__noSnow = true;
  applyWorldTexture(mat, iceTex, 1 / 26, 1, "xz");
  const prevCompile = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = (shader, renderer) => {
    prevCompile.call(mat, shader, renderer);
    shader.uniforms.uSnowColor = SNOW_UNIFORMS.uSnowColor;
    shader.fragmentShader = "uniform vec3 uSnowColor;\n" + NOISE_GLSL + shader.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        {
          float icN = snNoise(vWPos.xz * 0.045) * 0.7 + snNoise(vWPos.xz * 0.16) * 0.3;
          diffuseColor.rgb = mix(diffuseColor.rgb, uSnowColor, smoothstep(0.44, 0.70, icN));
        }`);
  };
  mat.customProgramCacheKey = () => `${prevKey.call(mat)}|ice`;
  return mat;
}
var WINTER, ICE_T, SNOW_UNIFORMS, NOISE_GLSL, LAYER0, UP, _m, _q, _qT, _qY, _p, _s, _n, _c, _wA;
var init_winter = __esm({
  "src/lib/game/winter.ts"() {
    "use strict";
    init_textures();
    WINTER = false;
    ICE_T = 0.14;
    SNOW_UNIFORMS = {
      uSnowColor: { value: new THREE4.Color(15265526) }
    };
    NOISE_GLSL = /* glsl */
    `
float snHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float snNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(snHash(i), snHash(i + vec2(1.0, 0.0)), f.x),
             mix(snHash(i + vec2(0.0, 1.0)), snHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;
    LAYER0 = new THREE4.Layers();
    UP = new THREE4.Vector3(0, 1, 0);
    _m = new THREE4.Matrix4();
    _q = new THREE4.Quaternion();
    _qT = new THREE4.Quaternion();
    _qY = new THREE4.Quaternion();
    _p = new THREE4.Vector3();
    _s = new THREE4.Vector3();
    _n = new THREE4.Vector3();
    _c = new THREE4.Color();
    _wA = new THREE4.Color();
  }
});

// src/lib/game/bridges.ts
import * as THREE5 from "three";
function shoreExtension(a, ux, uz, waterEdgeD, dir, buildings, roadLen) {
  let d = waterEdgeD;
  let walked = 0;
  for (let i = 0; i < 22; i++) {
    const nd = d + dir * 2;
    if (nd < 8 || nd > roadLen - 8) break;
    const dh = terrainHeight(a.x + ux * nd, a.z + uz * nd) - terrainHeight(a.x + ux * d, a.z + uz * d);
    if (dh < 0.22) break;
    let blocked = false;
    for (const b of buildings) {
      const s = (b.cx - a.x) * ux + (b.cz - a.z) * uz;
      if (s < Math.min(nd, waterEdgeD) - 6 || s > Math.max(nd, waterEdgeD) + 6) continue;
      const p = (b.cx - a.x) * -uz + (b.cz - a.z) * ux;
      const half = Math.max(b.w, b.d) / 2;
      if (Math.abs(p) < HALF_W + half + 3) {
        blocked = true;
        break;
      }
    }
    if (blocked) break;
    d = nd;
    walked += 2;
  }
  return Math.max(20, walked);
}
function detectBridges(towns) {
  BRIDGES.length = 0;
  const seen = {};
  const buildings = [];
  if (towns) {
    for (const t of towns) for (const b of t.buildings) buildings.push(b);
  }
  ROAD_LINKS.forEach(([ai, bi], k) => {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
    const STEP = 2;
    const raw = [];
    let cur = null;
    for (let d = 0; d <= len; d += STEP) {
      const wet = terrainHeight(a.x + ux * d, a.z + uz * d) < 0.5;
      if (wet && !cur) cur = { d0: d };
      if (!wet && cur) {
        cur.d1 = d;
        raw.push(cur);
        cur = null;
      }
    }
    if (cur) {
      cur.d1 = len;
      raw.push(cur);
    }
    const intervals = [];
    for (const iv of raw) {
      if (iv.d1 - iv.d0 < 8) continue;
      const last = intervals[intervals.length - 1];
      if (last && iv.d0 - last.d1 < 30) last.d1 = iv.d1;
      else intervals.push({ ...iv });
    }
    for (const iv of intervals) {
      const ext0 = shoreExtension(a, ux, uz, iv.d0, -1, buildings, len);
      const ext1 = shoreExtension(a, ux, uz, iv.d1, 1, buildings, len);
      const d0 = Math.max(8, iv.d0 - ext0);
      const d1 = Math.min(len - 8, iv.d1 + ext1);
      const span = d1 - d0;
      if (span < 18) continue;
      const x0 = a.x + ux * d0, z0 = a.z + uz * d0;
      const h0 = terrainHeight(x0, z0);
      const h1 = terrainHeight(a.x + ux * d1, a.z + uz * d1);
      const deckY = Math.max(3.1, h0 + 0.25, h1 + 0.25);
      const rampWant0 = Math.max(26, (deckY - h0) * 12);
      const rampWant1 = Math.max(26, (deckY - h1) * 12);
      const room = span - 8;
      let rampLen0 = Math.min(rampWant0, room * 0.62);
      let rampLen1 = Math.min(rampWant1, room * 0.62);
      let fullSpanProfile = false;
      if (rampWant0 + rampWant1 > room) {
        const wA = Math.max(0, iv.d0 - d0);
        const wB = Math.min(span, iv.d1 - d0);
        let ok = true;
        for (let s = wA; s <= wB + 1e-3; s += Math.max(1, (wB - wA) / 10)) {
          if (h0 + (h1 - h0) * smooth(s / span) < 2.8) {
            ok = false;
            break;
          }
        }
        if (ok) {
          fullSpanProfile = true;
          rampLen0 = span;
          rampLen1 = span;
        } else {
          if (rampWant0 > rampWant1) {
            rampLen0 = Math.max(26, room - 26);
            rampLen1 = 26;
          } else {
            rampLen1 = Math.max(26, room - 26);
            rampLen0 = 26;
          }
        }
      }
      const rampLen = Math.max(rampLen0, rampLen1);
      const nCells = Math.max(2, Math.round(span / NODE_STEP));
      const cellLen = span / nCells;
      const profile = [];
      const terrainMin = [];
      for (let i = 0; i < nCells; i++) {
        const s = (i + 0.5) * cellLen;
        let y;
        if (fullSpanProfile) {
          y = h0 + (h1 - h0) * smooth(s / span);
        } else if (s < rampLen0) y = h0 + (deckY - h0) * smooth(s / rampLen0);
        else if (s > span - rampLen1) y = h1 + (deckY - h1) * smooth((span - s) / rampLen1);
        else y = deckY;
        profile.push(y);
        terrainMin.push(terrainHeight(x0 + ux * s, z0 + uz * s) + 0.03);
      }
      const nodes = profile.map((y, i) => Math.max(y, terrainMin[i] + 0.04));
      for (let pass = 0; pass < 3; pass++) {
        for (let i = 1; i < nCells - 1; i++) {
          const avg = (nodes[i - 1] + nodes[i + 1]) / 2;
          if (nodes[i] > avg + 0.02) {
            nodes[i] = Math.max(profile[i], terrainMin[i], avg + (nodes[i] - avg) * 0.3);
          }
        }
      }
      const occ = seen[k] ?? 0;
      seen[k] = occ + 1;
      const base = BRIDGE_NAMES[k];
      const nm = base ? base[occ] ?? `${base[0]}-${occ + 1}` : `\u041C\u041E\u0421\u0422 \u0420-${k + 1}`;
      const bridgeName = base ? `${nm} \u041C\u041E\u0421\u0422` : nm;
      BRIDGES.push({
        name: bridgeName,
        route: `\u0420-${k + 1}`,
        ai,
        bi,
        x0,
        z0,
        x1: a.x + ux * d1,
        z1: a.z + uz * d1,
        len: span,
        ux,
        uz,
        px: -uz,
        pz: ux,
        halfW: HALF_W,
        deckY,
        h0,
        h1,
        rampLen,
        nodes,
        nodeStep: cellLen,
        water0: iv.d0,
        water1: iv.d1
      });
    }
  });
  bridgesDetected = true;
}
function ensureDetected() {
  if (!bridgesDetected && BRIDGES.length === 0) detectBridges();
}
function bridgeAt(x, z) {
  if (BRIDGES.length === 0) return null;
  for (let i = 0; i < BRIDGES.length; i++) {
    const b = BRIDGES[i];
    const dx = x - b.x0, dz = z - b.z0;
    const s = dx * b.ux + dz * b.uz;
    if (s < 0 || s > b.len) continue;
    const p = dx * b.px + dz * b.pz;
    if (p <= b.halfW + 0.4 && p >= -b.halfW - 0.4) return b;
  }
  return null;
}
function bridgeDeckY(b, x, z) {
  const s = (x - b.x0) * b.ux + (z - b.z0) * b.uz;
  const n = b.nodes.length;
  const u = s / b.nodeStep - 0.5;
  if (u <= 0) return b.nodes[0];
  if (u >= n - 1) return b.nodes[n - 1];
  const i = Math.floor(u);
  const t = u - i;
  return b.nodes[i] + (b.nodes[i + 1] - b.nodes[i]) * t;
}
function setTerrainMeshSampler(fn) {
  terrainMeshSample = fn;
}
function groundHeight(x, z, feetY) {
  const t = tunnelAt(x, z);
  if (t && feetY !== void 0 && feetY < t.ceilY) return t.floorY;
  const b = bridgeAt(x, z);
  let th = terrainHeight(x, z);
  if (terrainMeshSample) {
    const mh = terrainMeshSample(x, z);
    if (isFinite(mh)) th = Math.max(th, mh);
  }
  const iceTop = iceTopAt(x, z);
  if (iceTop !== null && iceTop > th) th = iceTop;
  if (!b) return th;
  const deck = bridgeDeckY(b, x, z);
  if (feetY !== void 0 && feetY < deck - 0.9) return th;
  return Math.max(deck, th);
}
function roadSurfaceY(x, z) {
  const b = bridgeAt(x, z);
  if (!b) return null;
  return Math.max(bridgeDeckY(b, x, z), terrainHeight(x, z)) + 0.05;
}
function buildBridges(staticRoot2, colliders, hi) {
  ensureDetected();
  const concreteMat = new THREE5.MeshLambertMaterial({ color: 9407878 });
  applyWorldTexture(concreteMat, loadPhotoTexture("concrete_diff.webp", makeConcreteTexture), 0.24, 0.34, "xz");
  const deckMat = new THREE5.MeshLambertMaterial({ color: 10131343 });
  applyWorldTexture(deckMat, loadPhotoTexture("concrete_diff.webp", makeConcreteTexture), 0.3, 0.4, "xz");
  const steelMat = new THREE5.MeshLambertMaterial({ color: 4608604 });
  const railMat = new THREE5.MeshLambertMaterial({ color: 11844030 });
  const lampPoleMat = new THREE5.MeshLambertMaterial({ color: 4869972 });
  const lampGlowMat = new THREE5.MeshBasicMaterial({ color: 16771504 });
  const box = (w, h, d) => new THREE5.BoxGeometry(w, h, d);
  const postGeo = box(0.09, 1.02, 0.09);
  const lampPoleGeo = new THREE5.CylinderGeometry(0.09, 0.11, 4.4, 6);
  const lampHeadGeo = box(0.36, 0.13, 0.52);
  const lampArmGeo = box(0.07, 0.07, 1.15);
  const capGeo = box(8, 0.45, 1.5);
  const girderGeo = box(0.45, 0.62, 1);
  const curbGeo = box(0.34, 0.26, 1);
  const railGeo = box(0.08, 0.08, 1);
  const railMidGeo = box(0.06, 0.06, 1);
  const slabGeo = box(HALF_W * 2, 0.55, 1);
  const pierGeo = box(1.15, 1, 1.6);
  for (const b of BRIDGES) {
    const yaw = Math.atan2(b.ux, b.uz);
    const nCells = b.nodes.length;
    const cellLen = b.nodeStep;
    for (let i = 0; i < nCells; i++) {
      const s = (i + 0.5) * cellLen;
      const y = b.nodes[i];
      const i0 = Math.max(0, i - 1), i1 = Math.min(nCells - 1, i + 1);
      const slope = (b.nodes[i1] - b.nodes[i0]) / ((i1 - i0) * cellLen);
      const tilt = -Math.atan2(slope, 1);
      const cx = b.x0 + b.ux * s;
      const cz = b.z0 + b.uz * s;
      const L = cellLen + 0.06;
      const slab2 = new THREE5.Mesh(slabGeo, deckMat);
      slab2.scale.set(1, 1, L);
      slab2.position.set(cx, y - 0.275, cz);
      slab2.rotation.order = "YXZ";
      slab2.rotation.y = yaw;
      slab2.rotation.x = tilt;
      slab2.castShadow = hi;
      slab2.receiveShadow = hi;
      staticRoot2.add(slab2);
      for (const off of [-2.5, 2.5]) {
        const g = new THREE5.Mesh(girderGeo, concreteMat);
        g.scale.set(1, 1, L);
        g.position.set(cx + b.px * off, y - 0.86, cz + b.pz * off);
        g.rotation.order = "YXZ";
        g.rotation.y = yaw;
        g.rotation.x = tilt;
        staticRoot2.add(g);
      }
      for (const side of [-1, 1]) {
        const rx = cx + b.px * side * (HALF_W - 0.32);
        const rz = cz + b.pz * side * (HALF_W - 0.32);
        const curb = new THREE5.Mesh(curbGeo, concreteMat);
        curb.scale.set(1, 1, L);
        curb.position.set(rx, y + 0.13, rz);
        curb.rotation.order = "YXZ";
        curb.rotation.y = yaw;
        curb.rotation.x = tilt;
        curb.receiveShadow = hi;
        staticRoot2.add(curb);
        const top = new THREE5.Mesh(railGeo, railMat);
        top.scale.set(1, 1, L);
        top.position.set(rx, y + 1.12, rz);
        top.rotation.order = "YXZ";
        top.rotation.y = yaw;
        top.rotation.x = tilt;
        staticRoot2.add(top);
        const mid = new THREE5.Mesh(railMidGeo, steelMat);
        mid.scale.set(1, 1, L);
        mid.position.set(rx, y + 0.66, rz);
        mid.rotation.order = "YXZ";
        mid.rotation.y = yaw;
        mid.rotation.x = tilt;
        staticRoot2.add(mid);
        for (let p = 0; p < 2; p++) {
          const ps = s - cellLen / 2 + (p + 0.5) * (cellLen / 2);
          const pxp = b.x0 + b.ux * ps + b.px * side * (HALF_W - 0.32);
          const pzp = b.z0 + b.uz * ps + b.pz * side * (HALF_W - 0.32);
          const py = bridgeDeckY(b, pxp, pzp);
          const post = new THREE5.Mesh(postGeo, steelMat);
          post.position.set(pxp, py + 0.64, pzp);
          post.castShadow = hi;
          staticRoot2.add(post);
          colliders.push({ kind: "cylinder", cx: pxp, cz: pzp, y0: py - 0.05, y1: py + 1.14, r: 0.5 });
        }
      }
      const hx = Math.abs(b.ux) * (cellLen / 2 + 0.1) + Math.abs(b.px) * (HALF_W - 0.1);
      const hz = Math.abs(b.uz) * (cellLen / 2 + 0.1) + Math.abs(b.pz) * (HALF_W - 0.1);
      colliders.push({ kind: "box", cx, cz, y0: y - 0.62, y1: y + 0.06, hx, hz, deck: true });
    }
    for (let i = 4; i < nCells; i += 4) {
      const s = i * cellLen;
      const cx = b.x0 + b.ux * s;
      const cz = b.z0 + b.uz * s;
      const ground = terrainHeight(cx, cz);
      if (ground > 0.9) continue;
      const topY = Math.min(b.nodes[i - 1], b.nodes[i]) - 0.58;
      const botY = ground - 0.6;
      if (topY - botY < 1.6) continue;
      const pier = new THREE5.Mesh(pierGeo, concreteMat);
      pier.scale.set(1, topY - botY, 1);
      pier.position.set(cx, (topY + botY) / 2, cz);
      pier.rotation.y = yaw;
      pier.castShadow = hi;
      pier.receiveShadow = hi;
      staticRoot2.add(pier);
      const cap = new THREE5.Mesh(capGeo, concreteMat);
      cap.position.set(cx, topY + 0.2, cz);
      cap.rotation.y = yaw;
      cap.castShadow = hi;
      staticRoot2.add(cap);
      const hx = 0.8 * Math.abs(b.ux) + 0.62 * Math.abs(b.px);
      const hz = 0.8 * Math.abs(b.uz) + 0.62 * Math.abs(b.pz);
      colliders.push({ kind: "box", cx, cz, y0: botY, y1: topY, hx, hz });
    }
    for (const end of [0, 1]) {
      const s = end === 0 ? 1.6 : b.len - 1.6;
      const cx = b.x0 + b.ux * s;
      const cz = b.z0 + b.uz * s;
      const yTop = (end === 0 ? b.nodes[0] : b.nodes[nCells - 1]) - 0.58;
      const ground = terrainHeight(cx, cz);
      if (yTop - ground < 0.9) continue;
      const abut = new THREE5.Mesh(pierGeo, concreteMat);
      abut.scale.set(1.25, yTop - ground + 0.4, 1);
      abut.position.set(cx, (yTop + ground) / 2 + 0.2, cz);
      abut.rotation.y = yaw;
      abut.receiveShadow = hi;
      staticRoot2.add(abut);
    }
    for (let i = 0; i < nCells; i += 4) {
      const s = (i + 0.5) * cellLen;
      const cx = b.x0 + b.ux * s;
      const cz = b.z0 + b.uz * s;
      const ground = terrainHeight(cx, cz);
      if (ground < 0.9) continue;
      const yBot = b.nodes[i] - 0.55;
      if (yBot - ground < 1.3) continue;
      const col = new THREE5.Mesh(pierGeo, concreteMat);
      col.scale.set(0.62, yBot - ground + 0.3, 0.9);
      col.position.set(cx, (yBot + ground) / 2 + 0.15, cz);
      col.rotation.y = yaw;
      col.castShadow = hi;
      staticRoot2.add(col);
      const hx = 0.45 * Math.abs(b.ux) + 0.4 * Math.abs(b.px);
      const hz = 0.45 * Math.abs(b.uz) + 0.4 * Math.abs(b.pz);
      colliders.push({ kind: "box", cx, cz, y0: ground, y1: yBot, hx, hz });
    }
    for (const endS of [9, b.len - 9]) {
      const lx0 = b.x0 + b.ux * endS + b.px * (HALF_W - 0.55);
      const lz0 = b.z0 + b.uz * endS + b.pz * (HALF_W - 0.55);
      const y = bridgeDeckY(b, lx0, lz0);
      for (const side of [-1, 1]) {
        const lx = b.x0 + b.ux * endS + b.px * side * (HALF_W - 0.55);
        const lz = b.z0 + b.uz * endS + b.pz * side * (HALF_W - 0.55);
        const pole = new THREE5.Mesh(lampPoleGeo, lampPoleMat);
        pole.position.set(lx, y + 2.2, lz);
        pole.castShadow = hi;
        staticRoot2.add(pole);
        const arm = new THREE5.Mesh(lampArmGeo, lampPoleMat);
        arm.position.set(lx - b.px * side * 0.55, y + 4.32, lz - b.pz * side * 0.55);
        arm.rotation.y = yaw;
        staticRoot2.add(arm);
        const head = new THREE5.Mesh(lampHeadGeo, lampGlowMat);
        head.position.set(lx - b.px * side * 1.05, y + 4.26, lz - b.pz * side * 1.05);
        staticRoot2.add(head);
        colliders.push({ kind: "cylinder", cx: lx, cz: lz, y0: y, y1: y + 4.4, r: 0.16 });
      }
    }
  }
}
var BRIDGES, NODE_STEP, HALF_W, BRIDGE_NAMES, smooth, bridgesDetected, terrainMeshSample, BOAT_SPOTS;
var init_bridges = __esm({
  "src/lib/game/bridges.ts"() {
    "use strict";
    init_world();
    init_textures();
    BRIDGES = [];
    NODE_STEP = 3.5;
    HALF_W = 4.2;
    BRIDGE_NAMES = {
      0: ["\u041A\u0410\u041C\u0415\u041D\u0421\u041A\u0418\u0419"],
      // Р-1 Каменка — Центральный (главный, 336 м воды)
      2: ["\u0414\u0423\u0411\u041A\u041E\u0412\u0421\u041A\u0418\u0419"],
      // Р-3 Дубки — Центральный
      3: ["\u0416\u0415\u041B\u0415\u0417\u041D\u042B\u0419"],
      // Р-4 Железногорск — Центральный
      8: ["\u0417\u0410\u0422\u041E\u041D\u0421\u041A\u0418\u0419"],
      // Р-9 Порт «Затон» — Дубки
      10: ["\u0424\u041E\u0420\u0422\u041E\u0412\u042B\u0419"],
      // Р-11 Старый Форт — Приморск
      11: ["\u041B\u0423\u0413\u041E\u0412\u041E-\u041B\u0415\u0421\u041D\u041E\u0419"],
      // Р-12 Луговое — Пилорама (пролив с отмелью)
      14: ["\u0420\u0423\u041C\u0411\u041E\u0412\u0421\u041A\u0418\u0419"],
      // v21: Р-15 Луговое — Маяк «Румб»
      15: ["\u041F\u041E\u041B\u0414\u0415\u041D\u0421\u041A\u0418\u0419"],
      // v22: Р-16 Разъезд «Полдень» — Центральный (северная бухта)
      20: ["\u041B\u0423\u0427\u0415\u0417\u0410\u0420\u041D\u042B\u0419"]
      // v44: Р-21 Парк «ЛУЧ» — Железногорск (впадина залива у южного берега)
    };
    smooth = (t) => t * t * (3 - 2 * t);
    bridgesDetected = false;
    terrainMeshSample = null;
    BOAT_SPOTS = [
      { x: 724, z: 90, yaw: Math.PI / 2 },
      // у дока порта «Затон» — носом в бухту
      { x: -292, z: 317, yaw: 2.32 },
      // Каменский мост (Р-1), вдоль оси
      { x: 257, z: -307, yaw: -0.79 },
      // Дубковский мост (Р-3), вдоль оси
      { x: 436, z: -230, yaw: 0.2 }
      // Затонский мост (Р-9), вдоль оси
    ];
  }
});

// src/lib/game/physics.ts
import * as THREE6 from "three";
function buildColliderGrid(colliders) {
  colliderGrid = /* @__PURE__ */ new Map();
  for (const c of colliders) {
    const ext = Math.max(c.hx ?? 0, c.hz ?? 0, c.r ?? 0.5) + 2;
    const gx0 = Math.floor((c.cx - ext) / CELL), gx1 = Math.floor((c.cx + ext) / CELL);
    const gz0 = Math.floor((c.cz - ext) / CELL), gz1 = Math.floor((c.cz + ext) / CELL);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const key = (gx + 50) * 1e3 + (gz + 50);
        let arr = colliderGrid.get(key);
        if (!arr) {
          arr = [];
          colliderGrid.set(key, arr);
        }
        arr.push(c);
      }
    }
  }
}
function collidersNear(x, z) {
  const key = (Math.floor(x / CELL) + 50) * 1e3 + (Math.floor(z / CELL) + 50);
  return colliderGrid.get(key) ?? [];
}
function applyCollider(c, pos, radius, height, feetY, groundY) {
  if (c.kind === "box") {
    const hx = c.hx, hz = c.hz;
    const px = pos.x - c.cx, pz = pos.z - c.cz;
    if (feetY + height < c.y0 || feetY > c.y1 - 0.05) {
      return false;
    }
    const dx2 = px - Math.max(-hx, Math.min(hx, px));
    const dz2 = pz - Math.max(-hz, Math.min(hz, pz));
    const distSq2 = dx2 * dx2 + dz2 * dz2;
    if (distSq2 < radius * radius) {
      if (c.y1 - c.y0 <= 0.25 && c.y0 > feetY + 1.05) return false;
      const small = radius <= 0.5;
      const stepUpMax = c.stair ? 1.25 : 0.8;
      if (c.deck && c.y1 <= feetY + 0.35) return false;
      if (c.bump) return false;
      if (small && c.y1 <= feetY + stepUpMax && c.y1 > groundY) {
        return false;
      }
      if (distSq2 > 1e-6) {
        const dist = Math.sqrt(distSq2);
        const push = (radius - dist) / dist;
        pos.x += dx2 * push;
        pos.z += dz2 * push;
      } else {
        if (small && c.stair) return false;
        const ox = hx - Math.abs(px), oz = hz - Math.abs(pz);
        if (ox < oz) pos.x += Math.sign(px || 1) * (ox + radius);
        else pos.z += Math.sign(pz || 1) * (oz + radius);
      }
      return true;
    }
    return false;
  }
  const r = c.r + radius;
  const dx = pos.x - c.cx, dz = pos.z - c.cz;
  const distSq = dx * dx + dz * dz;
  if (distSq < r * r && feetY < c.y1 && feetY + height > c.y0) {
    if (radius <= 0.5 && c.y1 <= feetY + 0.8 && c.y1 > groundY) return false;
    const dist = Math.max(1e-3, Math.sqrt(distSq));
    pos.x += dx / dist * (r - dist);
    pos.z += dz / dist * (r - dist);
    return true;
  }
  return false;
}
function resolveCollisions(pos, radius, height, feetY, exclude) {
  let hit = false;
  const groundY = groundHeight(pos.x, pos.z, feetY);
  __rcDbg.length = 0;
  for (const c of collidersNear(pos.x, pos.z)) {
    if (applyCollider(c, pos, radius, height, feetY, groundY)) {
      hit = true;
      __rcDbg.push(c);
    }
  }
  for (const c of dynamicColliders) {
    if (c === exclude) continue;
    if (Math.abs(pos.x - c.cx) > 30 || Math.abs(pos.z - c.cz) > 30) continue;
    if (applyCollider(c, pos, radius, height, feetY, groundY)) {
      hit = true;
      __rcDbg.push(c);
    }
  }
  return { hit, groundY };
}
function floorHeight(x, z, feetY) {
  let best = groundHeight(x, z, feetY);
  const check = (c) => {
    if (c.kind === "box") {
      const hx = c.hx, hz = c.hz;
      if (Math.abs(x - c.cx) < hx && Math.abs(z - c.cz) < hz) {
        if (c.y1 <= feetY + 0.7 && c.y1 > best) best = c.y1;
      }
    } else {
      const rr = c.r;
      const dx = x - c.cx, dz = z - c.cz;
      if (dx * dx + dz * dz < rr * rr && c.y1 <= feetY + 0.7 && c.y1 > best) best = c.y1;
    }
  };
  for (const c of collidersNear(x, z)) check(c);
  for (const c of dynamicColliders) {
    if (Math.abs(x - c.cx) > 30 || Math.abs(z - c.cz) > 30) continue;
    check(c);
  }
  return best;
}
function rayBoxT(o, d, c) {
  const hx = c.hx ?? 0, hz = c.hz ?? 0;
  let tmin = 0;
  let tmax = 1e9;
  if (Math.abs(d.x) < 1e-9) {
    if (o.x < c.cx - hx || o.x > c.cx + hx) return null;
  } else {
    let t1 = (c.cx - hx - o.x) / d.x;
    let t2 = (c.cx + hx - o.x) / d.x;
    if (t1 > t2) {
      const s = t1;
      t1 = t2;
      t2 = s;
    }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  if (Math.abs(d.y) < 1e-9) {
    if (o.y < c.y0 || o.y > c.y1) return null;
  } else {
    let t1 = (c.y0 - o.y) / d.y;
    let t2 = (c.y1 - o.y) / d.y;
    if (t1 > t2) {
      const s = t1;
      t1 = t2;
      t2 = s;
    }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  if (Math.abs(d.z) < 1e-9) {
    if (o.z < c.cz - hz || o.z > c.cz + hz) return null;
  } else {
    let t1 = (c.cz - hz - o.z) / d.z;
    let t2 = (c.cz + hz - o.z) / d.z;
    if (t1 > t2) {
      const s = t1;
      t1 = t2;
      t2 = s;
    }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  if (tmax < 0) return null;
  return tmin > 0 ? tmin : 0.01;
}
function rayCylinderT(o, d, c) {
  const r = c.r ?? 0.1;
  const ox = o.x - c.cx, oz = o.z - c.cz;
  const a = d.x * d.x + d.z * d.z;
  if (a < 1e-10) {
    if (ox * ox + oz * oz > r * r) return null;
    if (o.y < c.y0 || o.y > c.y1) return null;
    return 0.01;
  }
  const b = 2 * (ox * d.x + oz * d.z);
  const cc = ox * ox + oz * oz - r * r;
  const disc = b * b - 4 * a * cc;
  if (disc < 0) return null;
  const sq = Math.sqrt(disc);
  let t = (-b - sq) / (2 * a);
  if (t < 0) t = (-b + sq) / (2 * a);
  if (t < 0) return null;
  const y = o.y + d.y * t;
  if (y < c.y0 || y > c.y1) return null;
  return t;
}
function hitNormal(c, point, dir) {
  if (c.kind === "cylinder") {
    const n = new THREE6.Vector3(point.x - c.cx, 0, point.z - c.cz);
    if (n.lengthSq() < 1e-8) n.set(-dir.x, 0, -dir.z);
    return n.normalize();
  }
  const hx = c.hx ?? 0.1, hz = c.hz ?? 0.1;
  const hY = c.y1 - c.y0 || 1;
  const rx = (point.x - c.cx) / hx;
  const ry = (point.y - c.y0) / hY * 2 - 1;
  const rz = (point.z - c.cz) / hz;
  const ax = Math.abs(rx), ay = Math.abs(ry), az = Math.abs(rz);
  if (ay >= ax && ay >= az) return new THREE6.Vector3(0, ry >= 0 ? 1 : -1, 0);
  if (ax >= az) return new THREE6.Vector3(rx >= 0 ? 1 : -1, 0, 0);
  return new THREE6.Vector3(0, 0, rz >= 0 ? 1 : -1);
}
function raycastColliders(origin, dir, maxDist) {
  const limit = Math.min(maxDist, 620);
  const seen = /* @__PURE__ */ new Set();
  let bestT = limit;
  let bestC = null;
  const step = 12;
  for (let d = 0; d <= limit + step; d += step) {
    const cd = Math.min(d, limit);
    const x = origin.x + dir.x * cd;
    const z = origin.z + dir.z * cd;
    const cell = collidersNear(x, z);
    for (let i = 0; i < cell.length; i++) {
      const c = cell[i];
      if (seen.has(c)) continue;
      seen.add(c);
      const t = c.kind === "cylinder" ? rayCylinderT(origin, dir, c) : rayBoxT(origin, dir, c);
      if (t !== null && t < bestT) {
        bestT = t;
        bestC = c;
      }
    }
    if (bestC && bestT < d) break;
  }
  for (const c of dynamicColliders) {
    if (c.vehicle) continue;
    const t = c.kind === "cylinder" ? rayCylinderT(origin, dir, c) : rayBoxT(origin, dir, c);
    if (t !== null && t < bestT) {
      bestT = t;
      bestC = c;
    }
  }
  if (!bestC) return null;
  const point = origin.clone().addScaledVector(dir, bestT);
  return { point, dist: bestT, normal: hitNormal(bestC, point, dir), collider: bestC };
}
var dynamicColliders, CELL, colliderGrid, __rcDbg;
var init_physics = __esm({
  "src/lib/game/physics.ts"() {
    "use strict";
    init_bridges();
    dynamicColliders = [];
    CELL = 40;
    colliderGrid = /* @__PURE__ */ new Map();
    __rcDbg = [];
  }
});

// src/lib/game/staticmerge.ts
import * as THREE7 from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
function matSignature(mat) {
  const any = mat;
  const parts = [mat.type];
  if (any.color) parts.push("c" + any.color.getHexString());
  if (any.map) parts.push("map" + any.map.uuid);
  if (any.transparent) parts.push("tr");
  if (any.opacity !== void 0 && any.opacity !== 1) parts.push("o" + any.opacity);
  if (any.side !== THREE7.FrontSide) parts.push("s" + any.side);
  if (any.alphaTest) parts.push("at" + any.alphaTest);
  if (any.fog === false) parts.push("nf");
  if (any.emissive && any.emissive.getHex() !== 0) parts.push("em");
  if (any.depthWrite === false) parts.push("dw0");
  if (any.blending !== THREE7.NormalBlending) parts.push("bl");
  return parts.join("|");
}
function canVertexColor(mat) {
  const any = mat;
  if (mat.type !== "MeshLambertMaterial" && mat.type !== "MeshBasicMaterial") return false;
  if (any.map || any.alphaMap) return false;
  if (mat.transparent || mat.opacity !== void 0 && mat.opacity !== 1) return false;
  if (mat.vertexColors) return false;
  if (mat.blending !== THREE7.NormalBlending || !mat.depthWrite) return false;
  if (mat.side !== THREE7.FrontSide) return false;
  if (mat.alphaTest) return false;
  if (any.polygonOffset) return false;
  if (any.fog === false) return false;
  if (any.emissive && any.emissive.getHex() !== 0) return false;
  if (!(any.color instanceof THREE7.Color)) return false;
  return true;
}
function mergeStaticGroup(root) {
  root.updateMatrixWorld(true);
  const buckets = /* @__PURE__ */ new Map();
  const vcLambert = mergeStaticVC.lambert;
  const vcBasic = mergeStaticVC.basic;
  const remove = [];
  const inst = new THREE7.Matrix4();
  const world = new THREE7.Matrix4();
  const add = (src, geo) => {
    const n = geo.attributes.position.count;
    if (!geo.index) geo.setIndex(Array.from({ length: n }, (_, i) => i));
    if (!geo.attributes.uv) geo.setAttribute("uv", new THREE7.BufferAttribute(new Float32Array(n * 2), 2));
    const mat = src.material;
    let key, bucketMat;
    if (canVertexColor(mat)) {
      if (!geo.attributes.normal) geo.computeVertexNormals();
      const c = mat.color;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        arr[i * 3] = c.r;
        arr[i * 3 + 1] = c.g;
        arr[i * 3 + 2] = c.b;
      }
      geo.setAttribute("color", new THREE7.BufferAttribute(arr, 3));
      const isLam = mat.type === "MeshLambertMaterial";
      key = `VC${isLam ? "L" : "B"}|${src.castShadow ? 1 : 0}|${src.receiveShadow ? 1 : 0}|${cellOf(src)}`;
      bucketMat = isLam ? vcLambert : vcBasic;
    } else {
      const attrs = Object.keys(geo.attributes).sort().join("+");
      key = `${matSignature(mat)}|${src.castShadow ? 1 : 0}|${src.receiveShadow ? 1 : 0}|${cellOf(src)}|${attrs}`;
      bucketMat = mat;
    }
    let b = buckets.get(key);
    if (!b) {
      b = { mat: bucketMat, cast: src.castShadow, recv: src.receiveShadow, geos: [] };
      buckets.set(key, b);
    }
    b.geos.push(geo);
  };
  root.traverse((o) => {
    const m = o;
    if (!m.isMesh) return;
    if (!m.geometry?.attributes?.position) return;
    if (Array.isArray(m.material)) return;
    remove.push(m);
    const im = m;
    if (im.isInstancedMesh && im.instanceMatrix) {
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, inst);
        world.multiplyMatrices(m.matrixWorld, inst);
        const g = m.geometry.clone().applyMatrix4(world);
        if (world.determinant() < 0 && g.index) flipWinding(g);
        add(m, g);
      }
      return;
    }
    add(m, m.geometry.clone().applyMatrix4(m.matrixWorld));
  });
  for (const o of remove) o.parent?.remove(o);
  const out = [];
  for (const b of buckets.values()) {
    if (!b.geos.length) continue;
    const merged = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
    if (!merged) {
      for (const g of b.geos) {
        const mesh2 = new THREE7.Mesh(g, b.mat);
        mesh2.castShadow = b.cast;
        mesh2.receiveShadow = b.recv;
        mesh2.matrixAutoUpdate = false;
        out.push(mesh2);
      }
      continue;
    }
    const mesh = new THREE7.Mesh(merged, b.mat);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.recv;
    mesh.matrixAutoUpdate = false;
    out.push(mesh);
  }
  return out;
}
function cellOf(m) {
  const e = m.matrixWorld.elements;
  return (Math.floor(e[12] / CH) + 8) * 64 + (Math.floor(e[14] / CH) + 8);
}
function flipWinding(g) {
  const idx = g.index;
  if (!idx) return;
  const a = idx.array;
  for (let i = 0; i + 2 < a.length; i += 3) {
    const t = a[i + 1];
    a[i + 1] = a[i + 2];
    a[i + 2] = t;
  }
  idx.needsUpdate = true;
}
var CH, mergeStaticVC;
var init_staticmerge = __esm({
  "src/lib/game/staticmerge.ts"() {
    "use strict";
    CH = 320;
    mergeStaticVC = {
      lambert: new THREE7.MeshLambertMaterial({ vertexColors: true }),
      basic: new THREE7.MeshBasicMaterial({ vertexColors: true })
    };
  }
});

// src/lib/game/fearisland.ts
import * as THREE8 from "three";
function slab(root, colliders, mat, cx, cy, cz, hx, hy, hz, stair = false) {
  const m = new THREE8.Mesh(new THREE8.BoxGeometry(hx * 2, hy * 2, hz * 2), mat);
  m.position.set(cx, cy, cz);
  root.add(m);
  colliders.push({ kind: "box", cx, cz, y0: cy - hy, y1: cy + hy, hx, hz, ...stair ? { stair: true } : {} });
  return m;
}
function coneVis(root, mat, x, y, z, r, h, flip = false) {
  const m = new THREE8.Mesh(new THREE8.ConeGeometry(r, h, 6), mat);
  m.position.set(x, y, z);
  if (flip) m.rotation.x = Math.PI;
  root.add(m);
  return m;
}
function boulder(root, colliders, x, z, baseY, h, w) {
  for (let i = 0; i < 3; i++) {
    const t = i / 3;
    const sw = w * (1 - t * 0.26);
    const sh = h / 3;
    slab(
      root,
      colliders,
      i === 2 ? MAT.rockDark : MAT.rock,
      x + (i - 1) * w * 0.06,
      baseY + sh * (i + 0.5),
      z + (i % 2 ? 1 : -1) * w * 0.05,
      sw / 2,
      sh / 2,
      sw / 2
    );
  }
}
function palm(root, colliders, x, z, y, s) {
  const g = new THREE8.Group();
  const tr = new THREE8.Mesh(new THREE8.CylinderGeometry(0.14 * s, 0.2 * s, 4.5 * s, 6), MAT.trunk);
  tr.position.set(x, y + 2.2 * s, z);
  tr.rotation.z = 0.1;
  g.add(tr);
  for (let i = 0; i < 6; i++) {
    const leaf = new THREE8.Mesh(new THREE8.PlaneGeometry(2.6 * s, 0.8 * s), MAT.green);
    const a = i / 6 * Math.PI * 2;
    leaf.position.set(x + Math.cos(a) * 1.1 * s, y + 4.4 * s, z + Math.sin(a) * 1.1 * s);
    leaf.rotation.y = -a + Math.PI / 2;
    leaf.rotation.z = -0.45;
    g.add(leaf);
  }
  root.add(g);
  colliders.push({ kind: "cylinder", cx: x, cz: z, y0: y, y1: y + 4.5 * s, r: 0.25 * s });
}
function vine(root, x, y, z, h) {
  const v = new THREE8.Mesh(new THREE8.BoxGeometry(0.18, h, 0.18), MAT.greenDark);
  v.position.set(x, y + h / 2, z);
  root.add(v);
  for (let i = 0; i < 3; i++) {
    const lf = new THREE8.Mesh(new THREE8.PlaneGeometry(0.6, 0.3), MAT.green);
    lf.position.set(x + 0.3, y + h * (0.3 + i * 0.25), z);
    lf.rotation.y = Math.PI / 3;
    root.add(lf);
  }
}
function chain(root, x, yTop, z, links) {
  for (let i = 0; i < links; i++) {
    const link = new THREE8.Mesh(new THREE8.TorusGeometry(0.11, 0.045, 5, 8), MAT.chain);
    link.position.set(x, yTop - 0.18 - i * 0.3, z);
    link.rotation.y = i % 2 * Math.PI / 2;
    root.add(link);
  }
}
function bannerPost(root, colliders, x, z, y, rotY) {
  slab(root, colliders, MAT.rockDark, x, y + 0.5, z, 0.5, 0.5, 0.5);
  const pole = new THREE8.Mesh(new THREE8.CylinderGeometry(0.08, 0.08, 5.6, 6), MAT.wood);
  pole.position.set(x, y + 3.3, z);
  root.add(pole);
  colliders.push({ kind: "cylinder", cx: x, cz: z, y0: y + 1, y1: y + 6.1, r: 0.14 });
  const cloth = new THREE8.Mesh(new THREE8.PlaneGeometry(1.7, 3.4), MAT.banner);
  cloth.position.set(x, y + 4.1, z);
  cloth.rotation.y = rotY;
  root.add(cloth);
  const eye = new THREE8.Mesh(new THREE8.CircleGeometry(0.42, 10), MAT.emblem);
  eye.position.set(x + Math.sin(rotY) * 0.02, y + 4.4, z + Math.cos(rotY) * 0.02);
  eye.rotation.y = rotY;
  root.add(eye);
}
function flamePlinth(root, colliders, x, z, y) {
  slab(root, colliders, MAT.rockDark, x, y + 0.55, z, 0.42, 0.55, 0.42);
  const fire = new THREE8.Mesh(new THREE8.SphereGeometry(0.48, 8, 6), new THREE8.MeshBasicMaterial({ color: 16757248 }));
  fire.position.set(x, y + 1.35, z);
  fire.scale.y = 1.5;
  root.add(fire);
  const light = new THREE8.PointLight(16752688, 2, 26, 1.6);
  light.position.set(x, y + 1.6, z);
  root.add(light);
}
function stud(root, mat, x, y, z) {
  const s = new THREE8.Mesh(new THREE8.CylinderGeometry(0.3, 0.3, 0.16, 10), mat);
  s.position.set(x, y, z);
  root.add(s);
}
function buildFearIsland(scene2, groundY) {
  const root = new THREE8.Group();
  root.name = "fearisland";
  const colliders = [];
  const loot = [];
  const mx = 548, mz = CZ;
  slab(root, colliders, MAT.rock, mx, FLOOR + 2.6, mz - 3.2, 1.6, 2.6, 1);
  slab(root, colliders, MAT.rock, mx, FLOOR + 2.6, mz + 3.2, 1.6, 2.6, 1);
  slab(root, colliders, MAT.rock, mx, FLOOR + 5, mz, 1.6, 1, 2.2);
  slab(root, colliders, MAT.rockDark, mx - 1, FLOOR + 7, mz, 3.2, 1.6, 3.6);
  slab(root, colliders, MAT.rockDark, mx - 0.5, FLOOR + 9.2, mz, 2.4, 1.2, 2.8);
  slab(root, colliders, MAT.rock, mx + 0.5, FLOOR + 11, mz, 1.5, 0.9, 1.9);
  for (const dz of [-2.2, 2.2]) {
    const eye = new THREE8.Mesh(new THREE8.SphereGeometry(1.05, 12, 10), MAT.eye);
    eye.position.set(mx - 4.6, FLOOR + 7.2, mz + dz);
    root.add(eye);
    slab(root, colliders, MAT.rockDark, mx - 3.4, FLOOR + 8.5, mz + dz, 0.6, 0.28, 0.9);
  }
  for (const [dz, dy] of [[-2, 4.6], [2, 4.6], [-1.2, 4.9], [1.2, 4.9]]) {
    coneVis(root, MAT.white, mx - 1.6, FLOOR + dy, mz + dz, 0.22, 1.3, true);
  }
  slab(root, colliders, MAT.purple, mx + 1.5, FLOOR + 2.2, mz - 3.2, 0.25, 1.8, 0.5);
  slab(root, colliders, MAT.purple, mx + 1.5, FLOOR + 2.2, mz + 3.2, 0.25, 1.8, 0.5);
  for (const dz of [-7.5, 7.5]) {
    bannerPost(root, colliders, mx - 4.5, mz + dz, FLOOR, 0);
    flamePlinth(root, colliders, mx - 7.5, mz + dz * 0.6, FLOOR);
  }
  slab(root, colliders, MAT.tan, mx - 2.2, FLOOR - 0.1, mz, 1.4, 0.12, 2.6);
  for (let i = 0; i < 5; i++) {
    const tx = 548 + i * 3.5;
    slab(root, colliders, MAT.rockDark, tx, FLOOR + 3, mz - 2.9, 1.75, 3, 0.35);
    slab(root, colliders, MAT.rockDark, tx, FLOOR + 3, mz + 2.9, 1.75, 3, 0.35);
    slab(root, colliders, MAT.rock, tx, FLOOR + 6, mz, 1.75, 0.3, 2.9);
  }
  slab(root, colliders, MAT.rock, 586, FLOOR - 0.15, 615, 24, 0.15, 12);
  slab(root, colliders, MAT.rock, 566, FLOOR - 0.15, 632, 4, 0.15, 5);
  slab(root, colliders, MAT.rock, 604, FLOOR - 0.15, 632, 6, 0.15, 5);
  slab(root, colliders, MAT.rock, 584, FLOOR - 0.15, 636.7, 14, 0.15, 0.35);
  slab(root, colliders, MAT.rockDark, 584, FLOOR - 4.3, 632, 14, 0.3, 5);
  const lava = new THREE8.Mesh(new THREE8.PlaneGeometry(28, 9.4), MAT.lava);
  lava.rotation.x = -Math.PI / 2;
  lava.position.set(584, FLOOR - 4, 632);
  root.add(lava);
  const lavaCore = new THREE8.Mesh(new THREE8.PlaneGeometry(26, 8.4), MAT.lavaCore);
  lavaCore.rotation.x = -Math.PI / 2;
  lavaCore.position.set(584, FLOOR - 1.4, 632);
  root.add(lavaCore);
  {
    const heatMat = new THREE8.MeshBasicMaterial({ color: 16747546, fog: false, toneMapped: false, transparent: true, opacity: 0.35, depthWrite: false, side: THREE8.DoubleSide, blending: THREE8.AdditiveBlending });
    for (let i = 0; i < 5; i++) {
      const hx = 572 + i * 6;
      for (const ry of [0, Math.PI / 2]) {
        const quad = new THREE8.Mesh(new THREE8.PlaneGeometry(4.5, 2.4), heatMat);
        quad.position.set(hx, FLOOR - 0.7, 632);
        quad.rotation.y = ry;
        root.add(quad);
      }
    }
  }
  const br0 = { x: 566, z: 624 }, br1 = { x: 600, z: 628 };
  const NB = 9;
  for (let i = 0; i < NB; i++) {
    const t = i / (NB - 1);
    const bx = br0.x + (br1.x - br0.x) * t;
    const bz = br0.z + (br1.z - br0.z) * t;
    slab(root, colliders, MAT.tan, bx, FLOOR + 0.12, bz, 1.9, 0.12, 1.4, true);
    if (i % 2 === 0) {
      slab(root, colliders, MAT.purple, bx, FLOOR + 0.62, bz - 1.5, 0.14, 0.5, 0.14);
      slab(root, colliders, MAT.purple, bx, FLOOR + 0.62, bz + 1.5, 0.14, 0.5, 0.14);
    }
  }
  slab(root, colliders, MAT.purpleDark, 583, FLOOR + 1.05, 626.5, 17, 0.07, 0.07);
  slab(root, colliders, MAT.purpleDark, 583, FLOOR + 1.05, 629.5, 17, 0.07, 0.07);
  slab(root, colliders, MAT.rock, 576, FLOOR - 1.5, 626, 0.6, 2.7, 0.6);
  slab(root, colliders, MAT.rock, 592, FLOOR - 1.5, 627.5, 0.6, 2.7, 0.6);
  for (let i = 0; i < 16; i++) {
    const wx = 562 + i * 3;
    if (wx > 580 && wx < 588) continue;
    slab(root, colliders, MAT.rock, wx, FLOOR + 5, 603, 1.5, 5, 0.8);
  }
  slab(root, colliders, MAT.rock, 584.5, FLOOR + 9.2, 603, 2.5, 1.2, 0.8);
  slab(root, colliders, MAT.purple, 582.2, FLOOR + 1.6, 603, 0.25, 1.6, 0.3);
  slab(root, colliders, MAT.purple, 587.8, FLOOR + 1.6, 603, 0.25, 1.6, 0.3);
  for (let i = 0; i < 16; i++) {
    const wx = 562 + i * 3;
    slab(root, colliders, MAT.rock, wx, FLOOR + 5, 637, 1.5, 5, 0.8);
  }
  for (const [wz, why] of [[603.4, 6.5], [610, 6.5], [630, 6.5], [637.4, 6.5]]) {
    slab(root, colliders, MAT.rock, 562, FLOOR + why / 2 + 1.5, wz, 0.8, why / 2 + 1.5, 3.2);
  }
  slab(root, colliders, MAT.rock, 562, FLOOR + 6.2, 620, 0.8, 0.8, 3.2);
  slab(root, colliders, MAT.rock, 562, FLOOR + 8, 620, 0.8, 2, 3.2);
  for (const wz of [603.4, 606.5, 620, 626, 630, 633.4, 637.4]) {
    slab(root, colliders, MAT.rock, 610, FLOOR + 4.5, wz, 0.8, 4.5, 1.9);
  }
  slab(root, colliders, MAT.rock, 610, FLOOR + 6.5, 612, 0.8, 1.5, 4.5);
  for (let i = 0; i < 5; i++) {
    if (i === 1) {
      slab(root, colliders, MAT.rockDark, 572.4, FLOOR + 9.5 + 0.6, 620, 2.62, 0.35, 17);
    } else if (i === 2) {
      slab(root, colliders, MAT.rockDark, 589.9, FLOOR + 9.5, 620, 2.87, 0.35, 17);
    } else {
      const px = 564 + i * 11.5;
      slab(root, colliders, MAT.rockDark, px, FLOOR + 9.5 + i % 2 * 0.6, 620, 5.75, 0.35, 17);
    }
  }
  {
    slab(root, colliders, MAT.rockDark, 575.5, FLOOR + 9.2, 620, 0.4, 0.4, 13);
    slab(root, colliders, MAT.rockDark, 586.5, FLOOR + 9.2, 620, 0.4, 0.4, 13);
    const beam1 = new THREE8.Mesh(new THREE8.PlaneGeometry(9.5, 13.5), MAT.moon);
    beam1.position.set(580.5, FLOOR + 4.6, 627.5);
    beam1.rotation.set(-Math.PI / 2.28, 0, 0.5);
    root.add(beam1);
    const beam2 = beam1.clone();
    beam2.rotation.set(-Math.PI / 2.28, 0, -0.5);
    root.add(beam2);
    const spot = new THREE8.Mesh(new THREE8.CircleGeometry(2.6, 14), new THREE8.MeshBasicMaterial({ color: 13623551, transparent: true, opacity: 0.1, depthWrite: false }));
    spot.rotation.x = -Math.PI / 2;
    spot.position.set(580.5, FLOOR + 0.28, 626);
    root.add(spot);
  }
  const chainSpots = [
    [568, 610, 4],
    [574, 606.5, 3],
    [596, 606, 5],
    [600, 611, 3],
    [566, 622, 4],
    [604, 620, 5],
    [588, 634, 3],
    [598, 633, 4]
  ];
  for (const [cx, cz, links] of chainSpots) {
    chain(root, cx, FLOOR + 9.3, cz, links);
  }
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    const sx = 585 + Math.cos(a) * 14;
    const sz = 626 + Math.sin(a) * 8;
    const len = 1.8 + i % 4 * 0.7;
    coneVis(root, MAT.rockDark, sx, FLOOR + 9.2 - len / 2, sz, 0.5, len, true);
  }
  {
    const px = 585, pz = 610.5;
    const py = FLOOR;
    const S = 5;
    const wallBox = (wx, wz, ry, yBase, h) => {
      const m = new THREE8.Mesh(new THREE8.BoxGeometry(3, h, 0.4), MAT.legoRed);
      m.position.set(wx, yBase + h / 2, wz);
      m.rotation.y = ry;
      root.add(m);
      colliders.push({ kind: "box", cx: wx, cz: wz, y0: yBase, y1: yBase + h, hx: ry ? 0.2 : 1.5, hz: ry ? 1.5 : 0.2 });
    };
    for (const [wz, ry] of [[pz - S, 0], [pz + S, 0]]) {
      wallBox(px - 3.5, wz, ry, py + 0.7, 2.6);
      wallBox(px + 3.5, wz, ry, py + 0.7, 2.6);
      if (wz < pz) wallBox(px, wz, ry, py + 0.7, 2.6);
    }
    for (const wx of [px - S, px + S]) {
      wallBox(wx, pz - 3.5, Math.PI / 2, py + 0.7, 2.6);
      wallBox(wx, pz + 3.5, Math.PI / 2, py + 0.7, 2.6);
      wallBox(wx, pz, Math.PI / 2, py + 0.7, 2.6);
    }
    slab(root, colliders, MAT.legoBlack, px, py + 0.35, pz, 5.3, 0.35, 5.3);
    slab(root, colliders, MAT.legoBlack, px, py + 0.24, pz + 5.85, 5.3, 0.24, 0.55);
    slab(root, colliders, MAT.legoBlack, px, py + 0.1, pz + 6.5, 5.3, 0.1, 0.6);
    for (const [wx, wz, ry] of [
      [px, pz - S, 0],
      [px, pz + S, 0],
      [px - S, pz, Math.PI / 2],
      [px + S, pz, Math.PI / 2]
    ]) {
      const win = new THREE8.Mesh(new THREE8.BoxGeometry(3.2, 1.6, 0.34), MAT.legoWindow);
      win.position.set(wx, py + 2, wz);
      win.rotation.y = ry;
      root.add(win);
      const frame = new THREE8.Mesh(new THREE8.BoxGeometry(3.6, 2, 0.3), MAT.legoBlack);
      frame.position.set(wx, py + 2, wz);
      frame.rotation.y = ry;
      root.add(frame);
    }
    const roofY = py + 3.4;
    for (const [rx, rz, ry, tilt] of [
      [px, pz - 5.75, 0, -0.78],
      [px, pz + 5.75, 0, 0.78],
      [px - 5.75, pz, Math.PI / 2, -0.78],
      [px + 5.75, pz, Math.PI / 2, 0.78]
    ]) {
      const slope = new THREE8.Mesh(new THREE8.BoxGeometry(11.4, 0.3, 3.2), MAT.legoDarkRed);
      slope.position.set(rx, roofY + 0.8, rz);
      slope.rotation.set(0, ry, 0);
      slope.rotateX(tilt);
      root.add(slope);
      for (const cx of [-5, 5]) {
        const corner = new THREE8.Mesh(new THREE8.BoxGeometry(1.2, 0.24, 2.4), MAT.legoDarkRed);
        corner.position.set(rx + (ry ? 0 : cx), roofY + 1.8, rz + (ry ? cx : 0));
        corner.rotation.set(0, ry, 0);
        corner.rotateX(tilt * 1.65);
        root.add(corner);
      }
    }
    for (let i = 0; i < 8; i++) {
      stud(root, MAT.legoDarkRed, px - 4.55 + i * 1.3, roofY + 1.5, pz - 4.55);
      stud(root, MAT.legoDarkRed, px - 4.55 + i * 1.3, roofY + 1.5, pz + 4.55);
    }
    for (let i = 0; i < 6; i++) {
      stud(root, MAT.legoDarkRed, px - 4.55, roofY + 1.5, pz - 3.9 + i * 1.3);
      stud(root, MAT.legoDarkRed, px + 4.55, roofY + 1.5, pz - 3.9 + i * 1.3);
    }
    slab(root, colliders, MAT.legoDarkRed, px, py + 4.1, pz, 3.6, 0.22, 3.6);
    for (const [wz] of [[pz - 2.8], [pz + 2.8]]) {
      wallBox(px - 2.5, wz, 0, py + 4.2, 1.8);
      wallBox(px + 2.5, wz, 0, py + 4.2, 1.8);
    }
    for (const wx of [px - 2.8, px + 2.8]) {
      wallBox(wx, pz, Math.PI / 2, py + 4.2, 1.8);
      wallBox(wx, pz - 2.5, Math.PI / 2, py + 4.2, 1.8);
      wallBox(wx, pz + 2.5, Math.PI / 2, py + 4.2, 1.8);
    }
    for (const [wx, wz, ry] of [
      [px, pz - 2.8, 0],
      [px, pz + 2.8, 0],
      [px - 2.8, pz, Math.PI / 2],
      [px + 2.8, pz, Math.PI / 2]
    ]) {
      const trim = new THREE8.Mesh(new THREE8.BoxGeometry(6, 0.16, 0.18), MAT.legoGold);
      trim.position.set(wx, py + 5.85, wz);
      trim.rotation.y = ry;
      root.add(trim);
    }
    const roof2Y = py + 6;
    for (const [rx, rz, ry, tilt] of [
      [px, pz - 3.55, 0, -0.78],
      [px, pz + 3.55, 0, 0.78],
      [px - 3.55, pz, Math.PI / 2, -0.78],
      [px + 3.55, pz, Math.PI / 2, 0.78]
    ]) {
      const slope = new THREE8.Mesh(new THREE8.BoxGeometry(7.2, 0.28, 2.6), MAT.legoDarkRed);
      slope.position.set(rx, roof2Y + 0.7, rz);
      slope.rotation.set(0, ry, 0);
      slope.rotateX(tilt);
      root.add(slope);
      for (const cx of [-3.2, 3.2]) {
        const corner = new THREE8.Mesh(new THREE8.BoxGeometry(1, 0.22, 2), MAT.legoDarkRed);
        corner.position.set(rx + (ry ? 0 : cx), roof2Y + 1.5, rz + (ry ? cx : 0));
        corner.rotation.set(0, ry, 0);
        corner.rotateX(tilt * 1.65);
        root.add(corner);
      }
    }
    const spire = new THREE8.Mesh(new THREE8.CylinderGeometry(0.14, 0.26, 1.1, 8), MAT.legoGold);
    spire.position.set(px, roof2Y + 1.6, pz);
    root.add(spire);
    const orb = new THREE8.Mesh(new THREE8.SphereGeometry(0.36, 10, 8), MAT.legoGold);
    orb.position.set(px, roof2Y + 2.35, pz);
    root.add(orb);
    const pagodaLight = new THREE8.PointLight(16758861, 1.6, 16, 1.5);
    pagodaLight.position.set(px, py + 3, pz);
    root.add(pagodaLight);
    for (let i = 0; i < 8; i++) {
      stud(root, MAT.legoRed, px - 4.55 + i * 1.3, py + 0.58, pz - 4.55);
      stud(root, MAT.legoRed, px - 4.55 + i * 1.3, py + 0.58, pz + 4.55);
    }
    loot.push({ x: px, y: FLOOR + 0.5, z: pz, tier: "military", inside: true });
  }
  {
    const swx = 594, swz = 631;
    const pedestal = new THREE8.Mesh(new THREE8.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), MAT.legoBlack);
    pedestal.position.set(swx, FLOOR - 2.4, swz);
    root.add(pedestal);
    const hilt = new THREE8.Mesh(new THREE8.CylinderGeometry(0.12, 0.12, 1, 8), MAT.legoBlack);
    hilt.position.set(swx, FLOOR - 1.4, swz);
    root.add(hilt);
    const guard = new THREE8.Mesh(new THREE8.BoxGeometry(0.7, 0.14, 0.2), MAT.legoGold);
    guard.position.set(swx, FLOOR - 0.85, swz);
    root.add(guard);
    const blade = new THREE8.Mesh(new THREE8.BoxGeometry(0.7, 3.2, 0.24), MAT.legoGoldHi);
    blade.position.set(swx, FLOOR + 0.4, swz);
    root.add(blade);
    const bladeTip = new THREE8.Mesh(new THREE8.ConeGeometry(0.48, 0.9, 4), MAT.legoGoldHi);
    bladeTip.position.set(swx, FLOOR + 2.45, swz);
    root.add(bladeTip);
    const haloMat = new THREE8.MeshBasicMaterial({ color: 16765534, fog: false, toneMapped: false, transparent: true, opacity: 0.45, depthWrite: false, side: THREE8.DoubleSide, blending: THREE8.AdditiveBlending });
    const halo = new THREE8.Mesh(new THREE8.CylinderGeometry(0.55, 0.55, 4.6, 12, 1, true), haloMat);
    halo.position.set(swx, FLOOR + 0.9, swz);
    root.add(halo);
    const swordLight = new THREE8.PointLight(16765534, 60, 14, 1.5);
    swordLight.position.set(swx, FLOOR + 1.5, swz);
    root.add(swordLight);
  }
  {
    const lanternSpots = [
      [566, 621.5],
      [599, 629.5],
      [578.5, 624.3],
      [589, 626.6]
    ];
    for (const [lx, lz] of lanternSpots) {
      stud(root, MAT.legoBlack, lx, FLOOR + 0.24, lz);
      const post = new THREE8.Mesh(new THREE8.CylinderGeometry(0.14, 0.14, 2.5, 8), MAT.legoBlack);
      post.position.set(lx, FLOOR + 1.45, lz);
      root.add(post);
      colliders.push({ kind: "cylinder", cx: lx, cz: lz, y0: FLOOR, y1: FLOOR + 2.7, r: 0.18 });
      const lampCube = new THREE8.Mesh(new THREE8.BoxGeometry(0.6, 0.6, 0.6), MAT.legoWindow);
      lampCube.position.set(lx, FLOOR + 2.95, lz);
      root.add(lampCube);
      const cap = new THREE8.Mesh(new THREE8.BoxGeometry(0.7, 0.16, 0.7), MAT.legoBlack);
      cap.position.set(lx, FLOOR + 3.35, lz);
      root.add(cap);
      const ll = new THREE8.PointLight(16758861, 1.1, 9, 1.6);
      ll.position.set(lx, FLOOR + 3, lz);
      root.add(ll);
    }
    for (const [bx2, bz2] of [[566.5, 619.5], [600.5, 622.5]]) {
      for (let i = 0; i < 5; i++) {
        const sk = new THREE8.Mesh(new THREE8.SphereGeometry(0.32, 8, 6), MAT.white);
        sk.position.set(bx2 + i % 3 * 0.55 - 0.5, FLOOR + 0.3 + Math.floor(i / 3) * 0.5, bz2 + Math.floor(i / 3) * 0.4);
        root.add(sk);
      }
      for (const d of [-0.3, 0.3]) {
        const rb = new THREE8.Mesh(new THREE8.BoxGeometry(1.1, 0.09, 0.09), MAT.white);
        rb.position.set(bx2 + d, FLOOR + 0.25, bz2 + 0.9);
        rb.rotation.y = 0.6;
        root.add(rb);
      }
    }
    const treeX = 565.5, treeZ = 633.5;
    const trunk2 = new THREE8.Mesh(new THREE8.CylinderGeometry(0.22, 0.3, 3, 8), MAT.trunk);
    trunk2.position.set(treeX, FLOOR + 1.5, treeZ);
    root.add(trunk2);
    colliders.push({ kind: "cylinder", cx: treeX, cz: treeZ, y0: FLOOR, y1: FLOOR + 3, r: 0.3 });
    for (const [dx, dy, dz, r] of [[-0.9, 3.2, 0.4, 1.3], [0.8, 3.5, -0.5, 1.5], [0, 4.3, 0.3, 1.1]]) {
      const blossom = new THREE8.Mesh(new THREE8.SphereGeometry(r, 10, 8), MAT.legoPink);
      blossom.position.set(treeX + dx, FLOOR + dy, treeZ + dz);
      root.add(blossom);
    }
    const rackX = 564.5, rackZ = 615.5;
    const rack = new THREE8.Mesh(new THREE8.BoxGeometry(1.6, 0.18, 0.5), MAT.legoBlack);
    rack.position.set(rackX, FLOOR + 0.4, rackZ);
    root.add(rack);
    for (const [dx, mat] of [[-0.5, MAT.legoGoldHi], [0, MAT.legoBlack], [0.5, MAT.legoSteel]]) {
      const k = new THREE8.Mesh(new THREE8.BoxGeometry(0.09, 2.2, 0.09), mat);
      k.position.set(rackX + dx, FLOOR + 1.5, rackZ);
      k.rotation.z = dx * 0.5;
      root.add(k);
    }
  }
  {
    const PX = 585;
    const tz0 = 603, tz1 = 587;
    for (let i = 0; i < 6; i++) {
      const cz = tz0 - 1.5 - i * 2.7;
      slab(root, colliders, MAT.rock, PX - 2.5, FLOOR + 3, cz, 0.4, 3, 1.35);
      slab(root, colliders, MAT.rock, PX + 2.5, FLOOR + 3, cz, 0.4, 3, 1.35);
      slab(root, colliders, MAT.rockDark, PX, FLOOR + 6, cz, 2.5, 0.3, 1.35);
    }
    slab(root, colliders, MAT.rock, PX, FLOOR - 0.15, (tz0 + tz1) / 2, 2.5, 0.15, (tz0 - tz1) / 2 + 1);
    slab(root, colliders, MAT.rock, PX, FLOOR + 3, tz1 - 0.5, 2.5, 3, 0.4);
    const pool = new THREE8.Mesh(new THREE8.PlaneGeometry(3.4, 2.2), MAT.acid);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(PX, FLOOR + 0.06, tz1 + 1.8);
    root.add(pool);
    slab(root, colliders, MAT.rockDark, PX, FLOOR + 0.12, tz1 + 0.9, 1.7, 0.12, 0.2);
    slab(root, colliders, MAT.rockDark, PX, FLOOR + 0.12, tz1 + 2.8, 1.7, 0.12, 0.2);
    const cageY = FLOOR + 3.2;
    const cz2 = tz0 - 4.5;
    chain(root, PX, FLOOR + 5.8, cz2, 6);
    for (const [dx, dz] of [[-0.7, -0.7], [-0.7, 0.7], [0.7, -0.7], [0.7, 0.7]]) {
      slab(root, colliders, MAT.chain, PX + dx, cageY + 0.9, cz2 + dz, 0.06, 0.9, 0.06);
    }
    slab(root, colliders, MAT.chain, PX, cageY + 1.8, cz2, 0.76, 0.05, 0.76);
    slab(root, colliders, MAT.chain, PX, cageY, cz2, 0.76, 0.05, 0.76);
    for (let i = 0; i < 4; i++) {
      const o = -0.55 + i * 0.37;
      slab(root, colliders, MAT.chain, PX + o, cageY + 0.9, cz2 - 0.7, 0.035, 0.85, 0.035);
      slab(root, colliders, MAT.chain, PX + o, cageY + 0.9, cz2 + 0.7, 0.035, 0.85, 0.035);
      slab(root, colliders, MAT.chain, PX - 0.7, cageY + 0.9, cz2 + o, 0.035, 0.85, 0.035);
      slab(root, colliders, MAT.chain, PX + 0.7, cageY + 0.9, cz2 + o, 0.035, 0.85, 0.035);
    }
    const skz = tz0 - 2.2;
    const skullM = new THREE8.Mesh(new THREE8.SphereGeometry(0.22, 8, 6), MAT.bone);
    skullM.position.set(PX - 1.8, FLOOR + 0.55, skz);
    root.add(skullM);
    slab(root, colliders, MAT.bone, PX - 1.8, FLOOR + 0.28, skz, 0.14, 0.28, 0.1);
    for (let r = 0; r < 3; r++) {
      slab(root, colliders, MAT.bone, PX - 1.6, FLOOR + 0.35 + r * 0.12, skz, 0.05, 0.05, 0.3 + r * 0.06);
    }
    const acidLight = new THREE8.PointLight(3800926, 1.9, 17, 1.6);
    acidLight.position.set(PX, FLOOR + 1.4, tz1 + 1.8);
    root.add(acidLight);
    loot.push({ x: PX + 1.2, y: FLOOR + 0.35, z: tz1 + 1.2, tier: "mid", inside: true });
  }
  const TX = 622, TZ = 614;
  slab(root, colliders, MAT.rock, TX, FLOOR - 0.15, TZ, 12, 0.15, 8);
  slab(root, colliders, MAT.rock, TX, FLOOR + 4.5, TZ - 8, 12, 4.5, 0.8);
  slab(root, colliders, MAT.rock, TX, FLOOR + 4.5, TZ + 8, 12, 4.5, 0.8);
  slab(root, colliders, MAT.rock, TX - 12, FLOOR + 4.5, TZ, 0.8, 4.5, 8);
  slab(root, colliders, MAT.rock, TX + 12, FLOOR + 4.5, TZ, 0.8, 4.5, 8);
  slab(root, colliders, MAT.purple, 610.5, FLOOR + 5.2, 612, 0.3, 0.5, 4.6);
  slab(root, colliders, MAT.rockDark, TX, FLOOR + 8.2, TZ, 12, 0.35, 8);
  for (const [dx, dz] of [[-8, -5.5], [-8, 0], [-8, 5.5], [8, -5.5], [8, 0], [8, 5.5]]) {
    slab(root, colliders, MAT.tan, TX + dx, FLOOR + 2.8, TZ + dz, 0.45, 2.8, 0.45);
    slab(root, colliders, MAT.purple, TX + dx, FLOOR + 5.6, TZ + dz, 0.6, 0.25, 0.6);
  }
  for (const [dx, dz] of [[-8, -5.5], [8, 5.5]]) {
    vine(root, TX + dx + 0.5, FLOOR, TZ + dz + 0.5, 5.2);
  }
  slab(root, colliders, MAT.tan, TX + 7.5, FLOOR + 0.25, TZ, 3.4, 0.25, 3.6);
  slab(root, colliders, MAT.tan, TX + 8.4, FLOOR + 0.55, TZ, 2.2, 0.05, 2.6, true);
  slab(root, colliders, MAT.rock, TX + 10.4, FLOOR + 1.7, TZ, 0.5, 1.4, 1.5);
  slab(root, colliders, MAT.purple, TX + 10.1, FLOOR + 2.6, TZ, 0.3, 0.45, 0.9);
  const gem = new THREE8.Mesh(new THREE8.ConeGeometry(0.5, 1.2, 5), MAT.purple);
  gem.position.set(TX + 9.9, FLOOR + 3.6, TZ);
  root.add(gem);
  for (const dz of [-1, 1]) {
    slab(root, colliders, MAT.purple, TX + 10.4, FLOOR + 2.9, TZ + dz * 1.2, 0.2, 1.2, 0.2);
  }
  {
    const hx = TX + 11.6, hz = TZ, hy = FLOOR + 5.6;
    slab(root, colliders, MAT.rockDark, hx, hy, hz, 0.35, 2.6, 3.4);
    slab(root, colliders, MAT.rock, hx - 0.85, hy + 0.5, hz, 0.7, 1.1, 1.5);
    slab(root, colliders, MAT.rock, hx - 1.35, hy - 0.6, hz, 0.55, 0.9, 1.1);
    for (const dz of [-0.75, 0.75]) {
      const eye = new THREE8.Mesh(new THREE8.SphereGeometry(0.5, 10, 8), MAT.eye);
      eye.position.set(hx - 1.9, hy + 0.7, hz + dz);
      root.add(eye);
    }
    for (const dz of [-0.5, 0, 0.5]) {
      coneVis(root, MAT.white, hx - 1.75, hy - 0.5, hz + dz * 0.9, 0.14, 0.7, true);
    }
  }
  {
    const ex = TX + 2.2, ez = TZ;
    const disc = new THREE8.Mesh(new THREE8.CircleGeometry(1.7, 18), MAT.emblem);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(ex, FLOOR + 0.28, ez);
    root.add(disc);
    const ring = new THREE8.Mesh(new THREE8.RingGeometry(1.7, 2.15, 18), new THREE8.MeshBasicMaterial({ color: 2564126, side: THREE8.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(ex, FLOOR + 0.27, ez);
    root.add(ring);
  }
  for (const dz of [-5.5, 5.5]) {
    const px = TX + 7.5, pz = TZ + dz;
    slab(root, colliders, MAT.rockDark, px, FLOOR + 0.5, pz, 0.6, 0.5, 0.6);
    for (const [dx, h, tilt] of [[-0.35, 1.6, 0.16], [0.05, 2.4, -0.06], [0.42, 1.2, 0.22]]) {
      const shard = new THREE8.Mesh(new THREE8.ConeGeometry(0.26, h, 5), MAT.gemPurple);
      shard.position.set(px + dx, FLOOR + 1 + h / 2, pz + dx * 0.5);
      shard.rotation.z = tilt;
      root.add(shard);
    }
  }
  const fireMat = new THREE8.MeshBasicMaterial({ color: 16751136 });
  for (const [dx, dz] of [[-4, -6.5], [-4, 6.5], [3, -6.5], [3, 6.5]]) {
    slab(root, colliders, MAT.rockDark, TX + dx, FLOOR + 0.9, TZ + dz, 0.16, 0.9, 0.16);
    const fire = new THREE8.Mesh(new THREE8.SphereGeometry(0.42, 8, 6), fireMat);
    fire.position.set(TX + dx, FLOOR + 2, TZ + dz);
    root.add(fire);
    const torch = new THREE8.PointLight(16752688, 1.3, 10, 1.6);
    torch.position.set(TX + dx, FLOOR + 2.2, TZ + dz);
    root.add(torch);
  }
  const lavaLight = new THREE8.PointLight(16749824, 120, 45, 1.5);
  lavaLight.position.set(584, FLOOR - 2.5, 632);
  root.add(lavaLight);
  const throneLight = new THREE8.PointLight(10181119, 2.2, 26, 1.5);
  throneLight.position.set(TX + 8, FLOOR + 3.2, TZ);
  root.add(throneLight);
  const reliefLight = new THREE8.PointLight(16760954, 2.6, 15, 1.4);
  reliefLight.position.set(TX + 8.6, FLOOR + 5.2, TZ);
  root.add(reliefLight);
  const emblemLight = new THREE8.PointLight(12722722, 1.3, 10, 1.5);
  emblemLight.position.set(TX + 2.2, FLOOR + 1.6, TZ);
  root.add(emblemLight);
  const mawLight = new THREE8.PointLight(16724753, 2.6, 26, 1.4);
  mawLight.position.set(mx - 2, FLOOR + 7.2, mz);
  root.add(mawLight);
  {
    const glowMat = new THREE8.MeshBasicMaterial({ color: 16734752, fog: false, transparent: true, opacity: 0.9, depthWrite: false });
    for (const dz of [-2.2, 2.2]) {
      const quad = new THREE8.Mesh(new THREE8.CircleGeometry(1.6, 12), glowMat);
      quad.position.set(mx - 5, FLOOR + 7.2, mz + dz);
      quad.lookAt(mx - 60, FLOOR + 7.2, mz + dz);
      root.add(quad);
    }
    const halo = new THREE8.Mesh(
      new THREE8.CircleGeometry(6, 16),
      new THREE8.MeshBasicMaterial({ color: 16738864, fog: false, transparent: true, opacity: 0.35, depthWrite: false })
    );
    halo.position.set(mx - 2, FLOOR + 16, mz);
    halo.lookAt(mx - 2, FLOOR + 60, mz - 40);
    root.add(halo);
  }
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2 + 0.3;
    const px = 560 + Math.cos(a) * 105;
    const pz = 620 + Math.sin(a) * 105;
    palm(root, colliders, px, pz, groundY(px, pz) - 0.2, 1.1 + i % 3 * 0.12);
  }
  for (const [bx, bz, bh, bw] of [
    [470, 620, 16, 8],
    [620, 545, 14, 7],
    [545, 715, 15, 8],
    [655, 680, 17, 9],
    [505, 545, 13, 6]
  ]) {
    boulder(root, colliders, bx, bz, groundY(bx, bz) - 0.5, bh, bw);
  }
  loot.push(
    { x: TX + 8.4, y: FLOOR + 0.6, z: TZ, tier: "military", inside: true },
    // у трона
    { x: 583, y: FLOOR + 0.3, z: 628, tier: "military", inside: true },
    // центр моста
    { x: 570, y: FLOOR + 0.3, z: 610, tier: "mid", inside: true },
    // грот
    { x: mx - 1, y: FLOOR + 0.3, z: mz - 1.5, tier: "mid", inside: true }
    // у входа
  );
  {
    const merged = mergeStaticGroup(root);
    for (const m of merged) {
      m.layers.set(0);
      scene2.add(m);
    }
  }
  return { colliders, lootSpots: loot };
}
var MAT, CZ, FLOOR;
var init_fearisland = __esm({
  "src/lib/game/fearisland.ts"() {
    "use strict";
    init_staticmerge();
    MAT = {
      rock: new THREE8.MeshLambertMaterial({ color: 7106152 }),
      // LEGO Dark Bluish Gray (было 0x3b3f46)
      rockDark: new THREE8.MeshLambertMaterial({ color: 5264474 }),
      // серый темнее (было 0x272b31)
      tan: new THREE8.MeshLambertMaterial({ color: 9800307 }),
      // LEGO Dark Tan: мост/порог (было 0xb59a6a)
      purple: new THREE8.MeshLambertMaterial({ color: 6962590 }),
      // фиолет змеиных деталей
      purpleDark: new THREE8.MeshLambertMaterial({ color: 4861296 }),
      white: new THREE8.MeshLambertMaterial({ color: 14276302 }),
      // клыки/кости
      // v127 «ЛАВА ВИДНА»: всем светящимся MeshBasic — fog:false + toneMapped:false.
      // fog:false — не тонут в серо-голубом тумане с 140+ м (жалоба «нигде не
      // видел»: из окна купола и с подхода лава растворялась на 25-100%; прецедент —
      // fog:false-квады глаз пасти v125, fearisland.ts:924). toneMapped:false —
      // ACESFilmicToneMapping (game.ts:903, exposure 1.22) десатурировал 0xff9500
      // в грязно-оранжевый вблизи; теперь цвет = ровно hex.
      eye: new THREE8.MeshBasicMaterial({ color: 16722432, fog: false, toneMapped: false }),
      // глаза-свет
      lava: new THREE8.MeshBasicMaterial({ color: 16749824, side: THREE8.DoubleSide, fog: false, toneMapped: false }),
      // лава-«корка» LEGO Trans Orange
      lavaCore: new THREE8.MeshBasicMaterial({ color: 16747546, side: THREE8.DoubleSide, fog: false, toneMapped: false }),
      // ядро — сочный КРАСНО-оранжевый (v127-3: 0xffa824 VLM звала «жёлтым ковром»; ядро на y 9.9 заслоняет корку с берега)
      wood: new THREE8.MeshLambertMaterial({ color: 9071421 }),
      // настилы
      green: new THREE8.MeshLambertMaterial({ color: 3042106 }),
      // листья пальм/лианы
      greenDark: new THREE8.MeshLambertMaterial({ color: 2050602 }),
      trunk: new THREE8.MeshLambertMaterial({ color: 8019e3 }),
      // v118 «КАК НА ФОТО»: доп-палитра референса
      banner: new THREE8.MeshLambertMaterial({ color: 9049112, side: THREE8.DoubleSide }),
      // змеиные знамёна
      chain: new THREE8.MeshLambertMaterial({ color: 3817286 }),
      // ржавые цепи/клетка
      acid: new THREE8.MeshBasicMaterial({ color: 3800926, side: THREE8.DoubleSide, fog: false, toneMapped: false }),
      // кислотная лужа (v127: светится сквозь туман)
      bone: new THREE8.MeshLambertMaterial({ color: 15262416 }),
      // скелет
      gemPurple: new THREE8.MeshBasicMaterial({ color: 11103231, fog: false, toneMapped: false }),
      // фиолет кристаллы (свет)
      emblem: new THREE8.MeshBasicMaterial({ color: 12722722, fog: false, toneMapped: false }),
      // красный диск-эмблема на полу
      moon: new THREE8.MeshBasicMaterial({ color: 12571903, transparent: true, opacity: 0.14, depthWrite: false, side: THREE8.DoubleSide }),
      // лунный луч
      // v126 LEGO NINJAGO «ХРАМ ОГАЯ» (Fire Temple 2507)
      legoRed: new THREE8.MeshLambertMaterial({ color: 13179401 }),
      // Bright Red — стены пагоды
      legoDarkRed: new THREE8.MeshLambertMaterial({ color: 7474703 }),
      // Dark Red — крыши 45°
      legoBlack: new THREE8.MeshLambertMaterial({ color: 1780276 }),
      // Black — трим/окна/стойки
      legoGold: new THREE8.MeshBasicMaterial({ color: 13409323, fog: false, toneMapped: false }),
      // Pearl Gold — шпиль (v127: сквозь туман)
      legoGoldHi: new THREE8.MeshBasicMaterial({ color: 14396468, fog: false, toneMapped: false }),
      // золото-блик — Меч Огня (v127: без ACES-десатурации)
      legoWindow: new THREE8.MeshBasicMaterial({ color: 16758861, fog: false, toneMapped: false }),
      // тёплое свечение «расписных» окон (v127)
      legoPink: new THREE8.MeshLambertMaterial({ color: 12873855 }),
      // сакура
      legoSteel: new THREE8.MeshLambertMaterial({ color: 10265512 })
      // катана-сталь
    };
    CZ = 620;
    FLOOR = 12.5;
  }
});

// src/lib/game/world.ts
var world_exports = {};
__export(world_exports, {
  ARTESIAN_PATH: () => ARTESIAN_PATH,
  BICYCLE_SPOTS: () => BICYCLE_SPOTS,
  BOAT_SPOTS: () => BOAT_SPOTS,
  BRIDGES: () => BRIDGES,
  BUMP_SPOTS: () => BUMP_SPOTS,
  BUSH_SPOTS: () => BUSH_SPOTS,
  BUS_STOPS: () => BUS_STOPS,
  CABLECAR: () => CABLECAR,
  CABLE_LEN: () => CABLE_LEN,
  CABLE_TOWERS: () => CABLE_TOWERS,
  CHAPEL: () => CHAPEL,
  CHIMNEY_SPOTS: () => CHIMNEY_SPOTS,
  DIRT_ROAD_PTS: () => DIRT_ROAD_PTS,
  ELEVATOR: () => ELEVATOR,
  ELEVATOR_ANIM: () => ELEVATOR_ANIM,
  FIELDS: () => FIELDS,
  FISHING_SPOTS: () => FISHING_SPOTS,
  GARAGES: () => GARAGES,
  GARAGE_SPOTS: () => GARAGE_SPOTS,
  GAS_STATION: () => GAS_STATION,
  GES: () => GES,
  GES_PATH: () => GES_PATH,
  GRASS_SPOTS: () => GRASS_SPOTS,
  HAMLET_PADS: () => HAMLET_PADS,
  HAYSTACKS: () => HAYSTACKS,
  HOISTS: () => HOISTS,
  ICICLE_HOMES: () => ICICLE_HOMES,
  ISLAND_K: () => ISLAND_K,
  ISLETS: () => ISLETS,
  METEO: () => METEO,
  MUSHROOMS: () => MUSHROOMS,
  MUSHROOM_GLADE: () => MUSHROOM_GLADE,
  NATURE_SPOTS: () => NATURE_SPOTS,
  NEW_PROPS: () => NEW_PROPS,
  NEW_SPOTS: () => NEW_SPOTS,
  OBSERVATORY: () => OBSERVATORY,
  OILFIELD: () => OILFIELD,
  OILFIELD_PATH: () => OILFIELD_PATH,
  PARK: () => PARK,
  PICKUP_SPOTS: () => PICKUP_SPOTS,
  POWER_WIRE_PTS: () => POWER_WIRE_PTS,
  PRISON: () => PRISON,
  PRISON_TOWER_SPOTS: () => PRISON_TOWER_SPOTS,
  PRISON_WIRE: () => PRISON_WIRE,
  QUARRY: () => QUARRY,
  RAILWAY: () => RAILWAY,
  RAIL_LEN: () => RAIL_LEN,
  RAIL_UX: () => RAIL_UX,
  RAIL_UZ: () => RAIL_UZ,
  RESERVOIR: () => RESERVOIR,
  ROAD_AXES: () => ROAD_AXES,
  ROAD_GRID: () => ROAD_GRID,
  ROAD_LINKS: () => ROAD_LINKS,
  ROAD_PTS: () => ROAD_PTS,
  ROWBOAT_SPOT: () => ROWBOAT_SPOT,
  SAFES: () => SAFES,
  SANATORIUM: () => SANATORIUM,
  SIGNAL: () => SIGNAL,
  SLED_SPOTS: () => SLED_SPOTS,
  SUN_DIR: () => SUN_DIR,
  TIR: () => TIR,
  TOWNS_LAYOUT: () => TOWNS_LAYOUT,
  TRUCK_SPOTS: () => TRUCK_SPOTS,
  TUNNEL: () => TUNNEL,
  TURRET_SPOTS: () => TURRET_SPOTS,
  V46_DEBUG: () => V46_DEBUG,
  WASH_ZONE: () => WASH_ZONE,
  WATERTOWER: () => WATERTOWER,
  WELL_SPOTS: () => WELL_SPOTS,
  WINDFARM: () => WINDFARM,
  WRECK_SPOTS: () => WRECK_SPOTS,
  ZIPLINE: () => ZIPLINE,
  ZIPLINES: () => ZIPLINES,
  __rcDbg: () => __rcDbg,
  animatedWorldNodes: () => animatedWorldNodes,
  autoOpenDoorsNear: () => autoOpenDoorsNear,
  bridgeAt: () => bridgeAt,
  buildWorld: () => buildWorld,
  buildingOnRoad: () => buildingOnRoad,
  cabinFloorAt: () => cabinFloorAt,
  cablePoint: () => cablePoint,
  cableRopeY: () => cableRopeY,
  collidersNear: () => collidersNear,
  distToSeg2D: () => distToSeg2D,
  dynamicColliders: () => dynamicColliders,
  floorHeight: () => floorHeight,
  generateTowns: () => generateTowns,
  groundHeight: () => groundHeight,
  hoistCallNext: () => hoistCallNext,
  iceTopAt: () => iceTopAt,
  inTunnelVoid: () => inTunnelVoid,
  isWater: () => isWater,
  nearestDoor: () => nearestDoor,
  nearestElevatorLever: () => nearestElevatorLever,
  nearestHoist: () => nearestHoist,
  nearestSafe: () => nearestSafe,
  openWaterSurfaceAt: () => openWaterSurfaceAt,
  planFence: () => planFence,
  quarryTint: () => quarryTint,
  railPoint: () => railPoint,
  railYAt: () => railYAt,
  raycastColliders: () => raycastColliders,
  renderMinimap: () => renderMinimap,
  resolveCollisions: () => resolveCollisions,
  roadGates: () => roadGates,
  roadSurfaceY: () => roadSurfaceY,
  terrainHeight: () => terrainHeight,
  toggleDoor: () => toggleDoor,
  tunnelAt: () => tunnelAt,
  updateDoors: () => updateDoors,
  updateElevatorAnim: () => updateElevatorAnim,
  updateHoists: () => updateHoists,
  upgradeWrecksToGLB: () => upgradeWrecksToGLB,
  waterLevelAt: () => waterLevelAt,
  waterSurfaceAt: () => waterSurfaceAt,
  worldStaticRoot: () => worldStaticRoot
});
import * as THREE9 from "three";
import { mergeGeometries as mergeGeometries2 } from "three/examples/jsm/utils/BufferGeometryUtils.js";
function worldStaticRoot() {
  return staticRoot;
}
function animatedWorldNodes() {
  const live = /* @__PURE__ */ new Set();
  for (const d of DOORS) live.add(d.pivot);
  for (const h of HOISTS) live.add(h.cage);
  for (const g of ELEVATOR_ANIM.grains) live.add(g);
  return live;
}
function nearestDoor(x, z, y, maxD) {
  let best = null;
  let bd = maxD * maxD;
  for (const d of DOORS) {
    if (Math.abs(y - d.y0) > 3) continue;
    const dd = (x - d.cx) ** 2 + (z - d.cz) ** 2;
    if (dd < bd) {
      bd = dd;
      best = d;
    }
  }
  return best;
}
function toggleDoor(d) {
  d.open = !d.open;
}
function nearestSafe(x, z, y, maxD) {
  let best = null;
  let bd = maxD * maxD;
  for (const s of SAFES) {
    if (Math.abs(y - s.y) > 3) continue;
    const dd = (x - s.x) ** 2 + (z - s.z) ** 2;
    if (dd < bd) {
      bd = dd;
      best = s;
    }
  }
  return best;
}
function nearestElevatorLever(x, z, y, maxD) {
  const lx = ELEVATOR.x + ELEVATOR.leverDx, lz = ELEVATOR.z + ELEVATOR.leverDz;
  const ly = ELEVATOR.baseH + 1;
  if (Math.abs(y - ly) > 2.5) return false;
  const dd = (x - lx) ** 2 + (z - lz) ** 2;
  return dd < maxD * maxD;
}
function updateElevatorAnim(dt) {
  const a = ELEVATOR_ANIM;
  if (a.runT > 0) a.runT = Math.max(0, a.runT - dt);
  if (a.beltTex) a.beltTex.offset.x += dt * 1.35 * (a.runT > 0 ? 1 : 0.25);
  for (let i = 0; i < a.grains.length; i++) {
    const g = a.grains[i];
    const phase = i * 0.13 % 1;
    if (a.runT > 0) {
      const p = (performance.now() * 1e-3 * 1.6 + phase) % 1;
      g.visible = true;
      g.position.y = ELEVATOR.grainY0 - p * ELEVATOR.grainDrop;
      g.rotation.y = phase * 6.28;
    } else {
      g.visible = false;
    }
  }
}
function nearestHoist(x, z, y) {
  for (const h of HOISTS) {
    if (Math.abs(y - h.cageY) > 2.4) continue;
    const dd = (x - h.x) ** 2 + (z - h.z) ** 2;
    if (dd < 2.4 * 2.4) return h;
  }
  return null;
}
function hoistCallNext(h) {
  if (h.moving) return -1;
  let ni = h.stopIdx + h.dir;
  if (ni < 0 || ni >= h.stops.length) {
    h.dir = h.dir === 1 ? -1 : 1;
    ni = h.stopIdx + h.dir;
  }
  h.moving = true;
  h.targetY = h.stops[ni];
  return h.floors[ni];
}
function syncHoistColliders(h) {
  const y = h.cageY;
  h.floorCol.y0 = y - 0.26;
  h.floorCol.y1 = y;
  h.railCol.y0 = y;
  h.railCol.y1 = y + 1.08;
  h.curbColW.y0 = y;
  h.curbColW.y1 = y + 0.34;
  h.curbColE.y0 = y;
  h.curbColE.y1 = y + 0.34;
}
function updateHoists(dt) {
  for (const h of HOISTS) {
    if (!h.moving) continue;
    const remain = h.targetY - h.cageY;
    const step = Math.min(h.speed * dt, Math.abs(remain));
    h.cageY += Math.sign(remain) * step;
    if (Math.abs(h.targetY - h.cageY) < 5e-3) {
      h.cageY = h.targetY;
      h.moving = false;
      h.stopIdx = h.stops.indexOf(h.targetY);
      if (h.stopIdx === 0) h.dir = 1;
      if (h.stopIdx === h.stops.length - 1) h.dir = -1;
    }
    h.cage.position.y = h.cageY;
    syncHoistColliders(h);
  }
}
function autoOpenDoorsNear(x, z, r) {
  for (const d of DOORS) {
    if (!d.open && Math.abs(x - d.cx) < r && Math.abs(z - d.cz) < r) d.open = true;
  }
}
function updateDoors(dt) {
  for (const d of DOORS) {
    const target = d.open ? d.openSign * 1.92 : 0;
    d.angle += (target - d.angle) * Math.min(1, dt * 5);
    d.pivot.rotation.y = d.baseRot + d.angle;
    const shouldCollide = Math.abs(d.angle) < 0.35;
    if (shouldCollide && !d.inColliders) {
      dynamicColliders.push(d.collider);
      d.inColliders = true;
    } else if (!shouldCollide && d.inColliders) {
      const i = dynamicColliders.indexOf(d.collider);
      if (i >= 0) dynamicColliders.splice(i, 1);
      d.inColliders = false;
    }
  }
}
function distToRoadAxis(x, z) {
  let best = Infinity;
  for (let k = 0; k < ROAD_LINKS.length; k++) {
    const a = TOWNS_LAYOUT[ROAD_LINKS[k][0]], b = TOWNS_LAYOUT[ROAD_LINKS[k][1]];
    const abx = b.x - a.x, abz = b.z - a.z;
    const L2 = abx * abx + abz * abz || 1e-9;
    const t = ((x - a.x) * abx + (z - a.z) * abz) / L2;
    const tt = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = x - (a.x + abx * tt), dz = z - (a.z + abz * tt);
    const d2 = dx * dx + dz * dz;
    if (d2 < best) best = d2;
  }
  return Math.sqrt(best);
}
function terrainHeight(x, z) {
  const dist = Math.sqrt(x * x + z * z);
  const falloff = Math.max(0, 1 - Math.pow(dist / ISLAND_RADIUS, 3));
  let h = 0;
  h += noise2D(x * 16e-4, z * 16e-4) * 26;
  h += noise2D(x * 6e-3 + 100, z * 6e-3 + 100) * 7;
  h += noise2D(x * 0.02 + 500, z * 0.02 + 500) * 1.6;
  h = h * falloff;
  h += falloff * 6;
  h -= (1 - falloff) * 3.6;
  if (h < 2.2 && h > 0) h = Math.min(h, 2.2 * Math.max(0, h / 2.2 + 0.15));
  for (const t of TOWNS_LAYOUT) {
    const d = Math.sqrt((x - t.x) ** 2 + (z - t.z) ** 2);
    if (d < t.flat) {
      const band = Math.max(14, t.flat - t.radius);
      const k = Math.min(1, Math.max(0, (t.flat - d) / band));
      h = h * (1 - k) + t.baseH * k;
    }
  }
  {
    const dq = Math.sqrt((x - QUARRY.x) ** 2 + (z - QUARRY.z) ** 2);
    if (dq < QUARRY.rimR + 26) {
      if (dq >= QUARRY.rimR) {
        const s = ss01((QUARRY.rimR + 26 - dq) / 26);
        h = h * (1 - s) + QUARRY.rimH * s;
      } else {
        let target = quarryProfileAt(dq);
        const sp = spiralNearest(x, z);
        if (sp.d2 < 4.6 * 4.6) {
          const w = 1 - ss01((Math.sqrt(sp.d2) - 1.4) / 3.2);
          target += (sp.h - target) * w;
        }
        h = target;
      }
    }
  }
  {
    const S = SANATORIUM;
    const core = Math.hypot((x - S.shelfX) / S.shelfRX, (z - S.shelfZ) / S.shelfRZ);
    if (core < 1.9) {
      const w = core <= 1 ? 1 : 1 - ss01((core - 1) / 0.9);
      h = h * (1 - w) + S.shelfH * w;
    }
  }
  for (const isl of ISLETS) {
    const d = Math.hypot(x - isl.x, z - isl.z);
    if (d < isl.r * 1.8) {
      const w = d <= isl.r ? 1 : 1 - ss01((d - isl.r) / (isl.r * 0.8));
      h = h * (1 - w) + isl.h * w;
    }
  }
  {
    const FI = { x: 560, z: 620, core: 60, r: 130, top: 12.5 };
    const d = Math.hypot(x - FI.x, z - FI.z);
    if (d < FI.r) {
      const w = d <= FI.core ? 1 : 1 - ss01((d - FI.core) / (FI.r - FI.core));
      h = h * (1 - w) + FI.top * w;
    }
  }
  {
    const R = RESERVOIR;
    const d = Math.hypot((x - R.cx) / R.rx, (z - R.cz) / R.rz);
    if (d < 1.25) {
      const prof = d <= 0.5 ? R.bed : R.bed + (R.rim - R.bed) * ss01((d - 0.5) / 0.5);
      const w = d <= 1 ? 1 : 1 - ss01((d - 1) / 0.25);
      h = h * (1 - w) + prof * w;
    }
  }
  {
    const dI = Math.hypot(x - ISLAND_K.cx, z - ISLAND_K.cz);
    if (dI < ISLAND_K.blend) {
      const w = dI <= ISLAND_K.r ? 1 : 1 - ss01((dI - ISLAND_K.r) / (ISLAND_K.blend - ISLAND_K.r));
      h = h * (1 - w) + ISLAND_K.h * w;
    }
  }
  {
    const G = GES;
    if (x > G.chX0 - 6 && x < G.chX1 + 6 && z > G.chZ0 - 8 && z < G.chZ1) {
      const inX = Math.max(0, Math.max(G.chX0 - x, x - G.chX1));
      const inZ = Math.max(0, Math.max(G.chZ0 - z, z - G.chZ1));
      const w = Math.min(1 - inX / 6, 1 - inZ / 8);
      if (w > 0) h = h * (1 - w) + G.chBed * w;
    }
  }
  {
    const G = GES;
    if (x > G.hallCx - G.hallW / 2 - 5 && x < G.hallCx + G.hallW / 2 + 5 && z > G.hallCz - G.hallD / 2 - 4 && z < G.hallCz + G.hallD / 2 + 5) {
      const dx2 = Math.max(0, Math.max(G.hallCx - G.hallW / 2 - x, x - (G.hallCx + G.hallW / 2)));
      const dz2 = Math.max(0, Math.max(G.hallCz - G.hallD / 2 - z, z - (G.hallCz + G.hallD / 2)));
      const w = Math.max(0, 1 - Math.max(dx2 / 5, dz2 / 4));
      if (w > 0) h = h * (1 - w) + G.hallFloor * w;
    }
  }
  {
    const G = GES;
    if (x > G.spillX0 - 3 && x < G.spillX1 + 3 && z > G.axisZ + 2 && z < G.axisZ + 11) {
      const inX = Math.max(0, Math.max(G.spillX0 - 3 - x, x - (G.spillX1 + 3)));
      const inZ = Math.max(0, Math.max(G.axisZ + 2 - z, z - (G.axisZ + 11)));
      const w = Math.max(0, 1 - Math.max(inX / 5, inZ / 5));
      if (w > 0) h = h * (1 - w) + -1.6 * w;
    }
  }
  {
    const dz = Math.abs(z - 195);
    if (x >= 210 && x < 224 && dz < 11) {
      let target;
      if (x <= 215) target = 3.2 + (1.25 - 3.2) * (x - 210) / 5;
      else if (x <= 220) target = 1.25;
      else target = 1.25 + (h - 1.25) * Math.min(1, (x - 220) / 4);
      const w = dz <= 7 ? 1 : Math.max(0, 1 - (dz - 7) / 4);
      h = h * (1 - w) + target * w;
    }
  }
  {
    const dA = Math.hypot(x - CABLECAR.ax, z - CABLECAR.az);
    if (dA < CABLECAR.aPadR + 16) {
      const w = dA <= CABLECAR.aPadR ? 1 : 1 - ss01((dA - CABLECAR.aPadR) / 16);
      h = h * (1 - w) + CABLECAR.aPadH * w;
    }
    const dB = Math.hypot(x - CABLECAR.bx, z - CABLECAR.bz);
    if (dB < CABLECAR.bPadR + 16) {
      const w = dB <= CABLECAR.bPadR ? 1 : 1 - ss01((dB - CABLECAR.bPadR) / 16);
      h = h * (1 - w) + CABLECAR.bPadH * w;
    }
  }
  let roadNear = 8.5;
  if (ROAD_PTS) {
    const gcx = Math.floor(x / ROAD_CELL) + 20, gcz = Math.floor(z / ROAD_CELL) + 20;
    let bd2 = 72.25, bi = -1;
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      const cell = ROAD_GRID.get((gcx + ox) * 41 + (gcz + oz));
      if (!cell) continue;
      for (let k = 0; k < cell.length; k++) {
        const pi = cell[k] * 3;
        const dx = x - ROAD_PTS[pi], dz = z - ROAD_PTS[pi + 1];
        const d2 = dx * dx + dz * dz;
        if (d2 < bd2) {
          bd2 = d2;
          bi = pi;
        }
      }
    }
    roadNear = Math.sqrt(bd2);
    if (bi >= 0) {
      let dist2 = Math.sqrt(bd2);
      if (dist2 > 3.5 && (ROAD_PTS[bi + 2] < h || h > 0.6)) {
        const dAx = distToRoadAxis(x, z);
        if (dAx < dist2) dist2 = dAx;
      }
      const w = dist2 <= 3.5 ? 1 : 1 - ss01((dist2 - 3.5) / 5);
      if (w > 0) {
        let prof = ROAD_PTS[bi + 2];
        const qx = x - ROAD_PTS[bi], qz = z - ROAD_PTS[bi + 1];
        let bt = -1, bh = 0;
        for (const no of [bi - 3, bi + 3]) {
          if (no < 0 || no >= ROAD_PTS.length) continue;
          const vx = ROAD_PTS[no] - ROAD_PTS[bi], vz = ROAD_PTS[no + 1] - ROAD_PTS[bi + 1];
          const L2 = vx * vx + vz * vz;
          if (L2 < 4 || L2 > 81) continue;
          const t = (qx * vx + qz * vz) / L2;
          if (t <= 0.02 || t > 1) continue;
          const per = Math.abs(qx * vz - qz * vx) / Math.sqrt(L2);
          if (per > 4.5) continue;
          if (t > bt) {
            bt = t;
            bh = ROAD_PTS[no + 2];
          }
        }
        if (bt > 0) prof += (bh - prof) * bt;
        h = h * (1 - w) + prof * w;
      }
    }
  }
  if (HAMLET_PADS.length) {
    for (const p of HAMLET_PADS) {
      const adx = Math.abs(x - p.x), adz = Math.abs(z - p.z);
      if (adx < p.hw + 4 && adz < p.hd + 4) {
        let w = (adx <= p.hw ? 1 : Math.max(0, 1 - (adx - p.hw) / 4)) * (adz <= p.hd ? 1 : Math.max(0, 1 - (adz - p.hd) / 4));
        if (w > 0 && roadNear < 6) w *= Math.max(0, (roadNear - 3.8) / 2.2);
        if (w > 0) h = h * (1 - w) + p.h * w;
      }
    }
  }
  return h;
}
function nearRoadSample(x, z, R) {
  if (!ROAD_PTS) return false;
  const r2 = R * R;
  const gcx = Math.floor(x / ROAD_CELL) + 20, gcz = Math.floor(z / ROAD_CELL) + 20;
  for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
    const cell = ROAD_GRID.get((gcx + ox) * 41 + (gcz + oz));
    if (!cell) continue;
    for (const k of cell) {
      const dx = x - ROAD_PTS[k * 3], dz = z - ROAD_PTS[k * 3 + 1];
      if (dx * dx + dz * dz < r2) return true;
    }
  }
  return false;
}
function tunnelAt(x, z) {
  const hx = TUNNEL.clearW / 2;
  if (Math.abs(x - TUNNEL.x) > hx) return null;
  const z0 = TUNNEL.inZ - TUNNEL.shaftHalfZ, z1 = TUNNEL.inZ + TUNNEL.shaftHalfZ;
  const z2 = TUNNEL.outZ - TUNNEL.shaftHalfZ, z3 = TUNNEL.outZ + TUNNEL.shaftHalfZ;
  if (z >= z0 && z <= z1) return { floorY: TUNNEL.floorY, ceilY: TUNNEL.hatchCeil };
  if (z >= TUNNEL.tubeZ0 && z <= TUNNEL.tubeZ1) return { floorY: TUNNEL.floorY, ceilY: TUNNEL.ceilY };
  if (z >= z2 && z <= z3) return { floorY: TUNNEL.floorY, ceilY: TUNNEL.hatchCeil };
  return null;
}
function inTunnelVoid(x, y, z) {
  const t = tunnelAt(x, z);
  return !!t && y > t.floorY - 0.6 && y < t.ceilY + 0.5;
}
function railYAt(s) {
  return Math.max(terrainHeight(RAILWAY.sx + RAIL_UX * s, RAILWAY.sz + RAIL_UZ * s), 0.4) + 0.09;
}
function railPoint(s, side = 0, out) {
  const px = -RAIL_UZ, pz = RAIL_UX;
  const x = RAILWAY.sx + RAIL_UX * s + px * side;
  const z = RAILWAY.sz + RAIL_UZ * s + pz * side;
  const y = railYAt(s);
  if (out) return out.set(x, y, z);
  return new THREE9.Vector3(x, y, z);
}
function sagOf(span) {
  return Math.min(3.2, span * 0.014);
}
function ropeOffAt(d) {
  const t = Math.min(d, CABLE_LEN - d);
  if (t >= 12) return CABLECAR.ropeOff;
  const k = Math.max(0, (t - 1.5) / 10.5);
  const s = k * k * (3 - 2 * k);
  return 0.55 + (CABLECAR.ropeOff - 0.55) * s;
}
function cableRopeY(d) {
  if (d <= 0) return ROPE_SUPPORTS[0].y;
  const n = ROPE_SUPPORTS.length;
  if (d >= CABLE_LEN) return ROPE_SUPPORTS[n - 1].y;
  for (let i = 0; i < n - 1; i++) {
    const a = ROPE_SUPPORTS[i], b = ROPE_SUPPORTS[i + 1];
    if (d >= a.d && d <= b.d) {
      const span = b.d - a.d;
      const t = (d - a.d) / span;
      return a.y + (b.y - a.y) * t - sagOf(span) * 4 * t * (1 - t);
    }
  }
  return ROPE_SUPPORTS[0].y;
}
function cablePoint(d, side, out) {
  const o = out ?? new THREE9.Vector3();
  const off = ropeOffAt(d) * side;
  o.set(CABLECAR.ax + CABLE_UX * d + CABLE_PX * off, cableRopeY(d), CABLECAR.az + CABLE_UZ * d + CABLE_PZ * off);
  return o;
}
function cabinFloorAt(d, side, out) {
  const o = cablePoint(d, side, out);
  o.y -= CABLECAR.cabDrop;
  return o;
}
function spiralNearest(x, z) {
  let bd2 = Infinity, bh = 0;
  for (let i = 0; i < SPIRAL.length; i += 3) {
    const dx = x - SPIRAL[i], dz = z - SPIRAL[i + 1];
    const d2 = dx * dx + dz * dz;
    if (d2 < bd2) {
      bd2 = d2;
      bh = SPIRAL[i + 2];
    }
  }
  return { d2: bd2, h: bh };
}
function quarryProfileAt(dq) {
  const Q = QUARRY;
  if (dq >= Q.b1R + 2) return Q.rimH;
  if (dq >= Q.b1R - 2) return Q.b1H + (Q.rimH - Q.b1H) * ss01((dq - (Q.b1R - 2)) / 4);
  if (dq >= Q.b2R + 2) return Q.b1H;
  if (dq >= Q.b2R - 2) return Q.b2H + (Q.b1H - Q.b2H) * ss01((dq - (Q.b2R - 2)) / 4);
  if (dq >= Q.poolR) return Q.b2H;
  if (dq >= Q.poolR - 13) return Q.floorH + (Q.b2H - Q.floorH) * ss01((dq - (Q.poolR - 13)) / 13);
  return Q.floorH;
}
function quarryTint(x, z) {
  const dq = Math.hypot(x - QUARRY.x, z - QUARRY.z);
  if (dq > QUARRY.rimR + 20) return null;
  const sp = spiralNearest(x, z);
  if (sp.d2 < 4.6 * 4.6) return [122, 116, 106];
  if (Math.abs(dq - QUARRY.b1R) < 2.6 || Math.abs(dq - QUARRY.b2R) < 2.6) {
    const n2 = noise2D(x * 0.09 + 900, z * 0.09 + 900);
    return [104 + n2 * 10, 99 + n2 * 9, 92 + n2 * 8];
  }
  if (Math.abs(dq - QUARRY.poolR) < 5) return [186, 168, 122];
  const n = noise2D(x * 0.06 + 900, z * 0.06 + 900);
  const band = Math.floor(dq / 4) % 2 === 0;
  let base = band ? [146, 121, 89] : [131, 108, 80];
  if (n > 0.3) base = [base[0] + 8, base[1] + 7, base[2] + 6];
  if (dq > QUARRY.rimR) {
    const k = Math.min(1, (dq - QUARRY.rimR) / 20);
    return [base[0] + (93 - base[0]) * k, base[1] + (118 - base[1]) * k, base[2] + (66 - base[2]) * k];
  }
  return base;
}
function isWater(x, z) {
  return openWaterSurfaceAt(x, z) !== null;
}
function waterSurfaceAt(x, z) {
  if (isWinter()) return null;
  return openWaterSurfaceAt(x, z);
}
function openWaterSurfaceAt(x, z) {
  const R = RESERVOIR;
  const d = Math.hypot((x - R.cx) / R.rx, (z - R.cz) / R.rz);
  if (d < 0.99) {
    return terrainHeight(x, z) < R.water - 0.15 ? R.water : null;
  }
  const G = GES;
  if (x > G.chX0 && x < G.chX1 && z > G.chZ0 && z < G.chZ1 + 1) {
    return terrainHeight(x, z) < R.water - 0.15 ? R.water : null;
  }
  return terrainHeight(x, z) <= 0.15 ? 0 : null;
}
function iceTopAt(x, z) {
  if (!isWinter()) return null;
  const w = openWaterSurfaceAt(x, z);
  return w === null ? null : w + ICE_T;
}
function waterLevelAt(x, z) {
  return isWinter() ? iceTopAt(x, z) : openWaterSurfaceAt(x, z);
}
function distToSeg2D(px, pz, ax, az, bx, bz) {
  const abx = bx - ax, abz = bz - az;
  const L2 = abx * abx + abz * abz || 1e-9;
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / L2));
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t));
}
function buildingOnRoad(cx, cz, w, d, margin) {
  const hw = w / 2, hd = d / 2;
  const halfDiag = Math.hypot(hw, hd);
  for (const r of ROAD_AXES) {
    if (distToSeg2D(cx, cz, r.ax, r.az, r.bx, r.bz) >= r.hw + halfDiag + margin) continue;
    const edges = [
      [cx - hw, cz - hd, cx + hw, cz - hd],
      [cx - hw, cz + hd, cx + hw, cz + hd],
      [cx - hw, cz - hd, cx - hw, cz + hd],
      [cx + hw, cz - hd, cx + hw, cz + hd]
    ];
    for (const [x0, z0, x1, z1] of edges) {
      const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.5));
      for (let i = 0; i <= n; i++) {
        const px = x0 + (x1 - x0) * i / n, pz = z0 + (z1 - z0) * i / n;
        if (distToSeg2D(px, pz, r.ax, r.az, r.bx, r.bz) < r.hw + margin) return true;
      }
    }
  }
  return false;
}
function mulberry32(seed) {
  return function() {
    let t = seed += 1831565813;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function hamletOnRoadOrTown(x, z) {
  for (const t of TOWNS_LAYOUT) {
    if (Math.hypot(x - t.x, z - t.z) < t.radius) return true;
  }
  if (Math.hypot(x - QUARRY.x, z - QUARRY.z) < QUARRY.rimR + 4) return true;
  if (x > 176 && x < 226 && z > 176 && z < 214) return true;
  {
    const rx = x - CABLECAR.ax, rz = z - CABLECAR.az;
    const s = rx * CABLE_UX + rz * CABLE_UZ;
    if (s > -10 && s < CABLE_LEN + 10 && Math.abs(-rx * CABLE_UZ + rz * CABLE_UX) < 9) return true;
    if (Math.hypot(rx, rz) < CABLECAR.aPadR + 14) return true;
    if (Math.hypot(x - CABLECAR.bx, z - CABLECAR.bz) < CABLECAR.bPadR + 14) return true;
  }
  for (const r of ROAD_AXES) {
    if (r.hw > 2 && distToSeg2D(x, z, r.ax, r.az, r.bx, r.bz) < 7) return true;
  }
  if (Math.abs(x - 655) < 24 && Math.abs(z + 80) < 98) return true;
  for (let s = 0; s < ARTESIAN_PATH.length - 1; s++) {
    if (distToSeg2D(x, z, ARTESIAN_PATH[s][0], ARTESIAN_PATH[s][1], ARTESIAN_PATH[s + 1][0], ARTESIAN_PATH[s + 1][1]) < 5) return true;
  }
  return false;
}
function hamletSpots() {
  const rand3 = mulberry32(9090);
  const out = [];
  let placedLone = 0;
  let guardLone = 0;
  while (placedLone < 10 && guardLone < 400) {
    guardLone++;
    const [ai, bi] = ROAD_LINKS[Math.floor(rand3() * ROAD_LINKS.length)];
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi];
    const t = 0.15 + rand3() * 0.7;
    const x = a.x + (b.x - a.x) * t + (rand3() - 0.5) * 26;
    const z = a.z + (b.z - a.z) * t + (rand3() - 0.5) * 26;
    let nearTown = false;
    for (const tt of TOWNS_LAYOUT) {
      if (Math.hypot(x - tt.x, z - tt.z) < tt.radius + 35) {
        nearTown = true;
        break;
      }
    }
    if (nearTown) continue;
    const y0 = terrainHeight(x, z);
    if (y0 < 2.5) continue;
    if (hamletOnRoadOrTown(x, z)) continue;
    const slope = Math.max(
      Math.abs(terrainHeight(x + 4, z) - y0),
      Math.abs(terrainHeight(x - 4, z) - y0),
      Math.abs(terrainHeight(x, z + 4) - y0),
      Math.abs(terrainHeight(x, z - 4) - y0)
    );
    if (slope > 1.1) continue;
    const type = rand3() < 0.55 ? "shed" : rand3() < 0.75 ? "house" : "barn";
    const w = type === "house" ? 6.5 + rand3() * 2 : type === "barn" ? 8 + rand3() * 2 : 3.8 + rand3();
    const d = type === "house" ? 5.5 + rand3() * 1.5 : type === "barn" ? 6.5 : 3.2 + rand3();
    if (buildingOnRoad(x, z, w, d, 2.6)) continue;
    const h = type === "house" ? 3.4 : type === "barn" ? 4.6 : 2.6;
    const doorSide = Math.floor(rand3() * 4);
    const shed = type === "house" && rand3() < 0.6;
    out.push({ x, z, w, d, h, type, doorSide, shed });
    placedLone++;
  }
  return out;
}
function rand01(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function pickType(kind, rand2) {
  const r = rand2();
  switch (kind) {
    case "military":
      return r < 0.45 ? "warehouse" : r < 0.75 ? "twostory" : "shed";
    case "airstrip":
      return r < 0.6 ? "warehouse" : "shed";
    case "port":
      return r < 0.55 ? "warehouse" : "house";
    case "ruins":
      return r < 0.7 ? "ruin" : "shed";
    case "sawmill":
      return r < 0.5 ? "warehouse" : r < 0.8 ? "shed" : "house";
    case "farm":
      return r < 0.35 ? "barn" : r < 0.6 ? "house" : "shed";
    case "radio":
      return r < 0.5 ? "warehouse" : r < 0.8 ? "shed" : "twostory";
    // v22: разъезд — вокзальный домик, сарай-депо, амбар
    case "railway":
      return r < 0.45 ? "house" : r < 0.8 ? "shed" : "barn";
    // v24: карьер — бытовки/склад ГСМ (ставятся вручную в buildWorld)
    case "quarry":
      return r < 0.6 ? "shed" : "warehouse";
    // v25: обсерватория — лабораторный корпус/домик (ставятся вручную)
    case "observatory":
      return r < 0.5 ? "house" : r < 0.8 ? "shed" : "warehouse";
    // v26: санаторий — дачи и кладовая (ставятся вручную)
    case "sanatorium":
      return r < 0.7 ? "house" : "shed";
    // v30: ветропарк — мастерская/склад (ставятся вручную в buildWorld)
    case "windfarm":
      return r < 0.6 ? "shed" : "warehouse";
    case "prison":
      return "shed";
    // v31 «ЗАСОВ» (buildingCount 0 — вручную)
    case "park":
      return "shed";
    // v44 «ЛУЧ» (buildingCount 0 — весь реквизит вручную)
    case "signal":
      return "shed";
    // v62 «ФАКЕЛ» (buildingCount 0 — башня вручную)
    case "camp":
      return "shed";
    // v63 «ВЁСНА» (buildingCount 0 — корпуса вручную)
    case "elevator":
      return "shed";
    // v68 «КОЛОС» (buildingCount 0 — элеватор вручную)
    case "highrise":
      return "shed";
    // v65 «ВЫСОТКА» (buildingCount 0 — высотка вручную)
    case "town":
      return r < 0.28 ? "house" : r < 0.52 ? "twostory" : r < 0.76 ? "townhouse" : r < 0.9 ? "warehouse" : "shed";
    default:
      return r < 0.6 ? "house" : r < 0.75 ? "shed" : r < 0.9 ? "barn" : "twostory";
  }
}
function generateTowns() {
  const towns = [];
  let seed = 1234;
  for (const layout of TOWNS_LAYOUT) {
    const rand2 = mulberry32(seed++);
    const buildings = [];
    const placed = [];
    let attempts = 0;
    while (buildings.length < layout.buildingCount && attempts < 400) {
      attempts++;
      const ang = rand2() * Math.PI * 2;
      const type = pickType(layout.kind, rand2);
      let w, d, h;
      switch (type) {
        case "warehouse":
          w = 14 + rand2() * 5;
          d = 10 + rand2() * 3;
          h = 5.6;
          break;
        case "twostory":
          w = 9 + rand2() * 3;
          d = 8 + rand2() * 2;
          h = 6.4;
          break;
        case "townhouse":
          w = 8.5 + rand2() * 2;
          d = 7 + rand2() * 2;
          h = 6.6;
          break;
        case "barn":
          w = 9 + rand2() * 2;
          d = 7 + rand2() * 1.5;
          h = 4.6;
          break;
        case "shed":
          w = 3.6 + rand2() * 1;
          d = 3 + rand2() * 1;
          h = 2.6;
          break;
        case "ruin":
          w = 6 + rand2() * 2;
          d = 6 + rand2() * 2;
          h = 2.2;
          break;
        default:
          w = 7 + rand2() * 5;
          d = 6 + rand2() * 3;
          h = 3.4 + rand2() * 0.4;
      }
      const halfDiag = Math.hypot(w, d) / 2;
      const milFenceR = layout.kind === "military" ? 95 : Infinity;
      const dist = 18 + rand2() * Math.max(6, Math.min(layout.radius, milFenceR - halfDiag - 5) - 22 - halfDiag);
      const bx = layout.x + Math.cos(ang) * dist;
      const bz = layout.z + Math.sin(ang) * dist;
      let ok = true;
      for (const p of placed) {
        if (Math.hypot(p.x - bx, p.z - bz) < p.r + Math.max(w, d) + 4) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      const transpose = rand2() < 0.45;
      if (buildingOnRoad(bx, bz, transpose ? d : w, transpose ? w : d, 0.8)) continue;
      {
        const rr = Math.hypot(w, d) / 2 + 3;
        const yb = terrainHeight(bx, bz);
        let dev = 0;
        for (let q = 0; q < 12; q++) {
          const aa = q / 12 * Math.PI * 2;
          dev = Math.max(dev, Math.abs(terrainHeight(bx + Math.cos(aa) * rr, bz + Math.sin(aa) * rr) - yb));
        }
        if (dev > 0.8) continue;
      }
      placed.push({ x: bx, z: bz, r: Math.max(w, d) });
      buildings.push({
        cx: bx,
        cz: bz,
        w: transpose ? d : w,
        d: transpose ? w : d,
        h,
        rot: 0,
        doorSide: Math.floor(rand2() * 4),
        type
      });
    }
    towns.push({ name: layout.name, x: layout.x, z: layout.z, radius: layout.radius, tier: layout.tier, kind: layout.kind, buildings });
  }
  {
    const st = towns.find((t) => t.kind === "railway");
    if (st) {
      const ex = 92, ez = 283;
      const rlen = Math.hypot(ex - st.x, ez - st.z);
      const ux = (ex - st.x) / rlen, uz = (ez - st.z) / rlen;
      st.buildings = st.buildings.filter((b) => {
        const dx = b.cx - st.x, dz = b.cz - st.z;
        const s = dx * ux + dz * uz;
        const p = -dx * uz + dz * ux;
        const half = Math.max(b.w, b.d) / 2;
        if (s > -6 && s < rlen - 2 && Math.abs(p) < 7 + half) return false;
        if (Math.hypot(b.cx - (st.x + 16), b.cz - (st.z - 20)) < 9 + half) return false;
        if (Math.hypot(b.cx - (st.x + 21.5), b.cz - (st.z - 16.5)) < 5 + half) return false;
        return true;
      });
    }
  }
  {
    const q = towns.find((t) => t.kind === "quarry");
    if (q) {
      q.buildings.length = 0;
      const addB = (dx, dz, w, d, h, type, doorSide) => {
        q.buildings.push({ cx: QUARRY.x + dx, cz: QUARRY.z + dz, w, d, h, rot: 0, doorSide, type });
      };
      addB(95.5, -52.7, 7.5, 6, 3.4, "house", 1);
      addB(67, -90.4, 13, 9.5, 5.6, "warehouse", 1);
      addB(89.6, -67.4, 4, 3.4, 2.6, "shed", 2);
    }
  }
  {
    const j = towns.find((t) => t.kind === "junkyard");
    if (j) {
      j.buildings.length = 0;
      j.buildings.push({ cx: -586, cz: 84, w: 6, d: 5, h: 3, rot: 0, doorSide: 3, type: "house" });
      j.buildings.push({ cx: -614, cz: 73.5, w: 4.6, d: 3.4, h: 2.6, rot: 0, doorSide: 1, type: "shed" });
    }
  }
  {
    const gsc = towns.find((t) => t.kind === "garages");
    if (gsc) {
      gsc.buildings.length = 0;
      gsc.buildings.push({ cx: -635.5, cz: -121.5, w: 3.6, d: 2.8, h: 2.5, rot: 0, doorSide: 1, type: "house" });
      gsc.buildings.push({ cx: -635.5, cz: -98.2, w: 4.2, d: 3.2, h: 2.6, rot: 0, doorSide: 1, type: "shed" });
    }
  }
  {
    const o = towns.find((t) => t.kind === "observatory");
    if (o) {
      o.buildings.length = 0;
      const addB = (dx, dz, w, d, h, type, doorSide) => {
        o.buildings.push({ cx: o.x + dx, cz: o.z + dz, w, d, h, rot: 0, doorSide, type });
      };
      addB(-17, 18, 12, 9, 6.4, "twostory", 0);
      addB(22, 12, 7, 6, 3.4, "house", 3);
      addB(6, 26, 4, 3.4, 2.6, "shed", 0);
    }
  }
  {
    const s = towns.find((t) => t.kind === "sanatorium");
    if (s) {
      s.buildings.length = 0;
      const addB = (dx, dz, w, d, h, type, doorSide) => {
        s.buildings.push({ cx: s.x + dx, cz: s.z + dz, w, d, h, rot: 0, doorSide, type });
      };
      addB(15, -34, 8, 7, 3.4, "house", 1);
      addB(-33, 12, 8, 7, 3.4, "house", 1);
      addB(-25, -24, 7.5, 6.5, 3.4, "house", 1);
      addB(21, 17, 4.5, 3.5, 2.6, "shed", 2);
    }
  }
  {
    const air = towns.find((t) => t.kind === "airstrip");
    if (air) {
      air.buildings.length = 0;
      const addB = (dx, dz, w, d, h, type, doorSide) => {
        air.buildings.push({ cx: air.x + dx, cz: air.z + dz, w, d, h, rot: 0, doorSide, type });
      };
      addB(25, -60, 16, 11, 5.6, "warehouse", 1);
      addB(25, -25, 16, 11, 5.6, "warehouse", 1);
      addB(-20, 20, 10, 8.5, 6.4, "twostory", 2);
      addB(25, 8, 4, 3.4, 2.6, "shed", 1);
      addB(-20, -30, 4, 3.4, 2.6, "shed", 2);
    }
  }
  return towns;
}
function lam(color, opts = {}) {
  const key = `${opts.basic ? "B" : "L"}|${color}|${opts.emissive ?? 0}|${opts.transparent ? 1 : 0}|${opts.opacity ?? 1}|${opts.side ?? 0}`;
  let m = _lamCache.get(key);
  if (!m) {
    if (opts.basic) {
      const p = { color };
      if (opts.transparent !== void 0) p.transparent = opts.transparent;
      if (opts.opacity !== void 0) p.opacity = opts.opacity;
      if (opts.side !== void 0) p.side = opts.side;
      m = new THREE9.MeshBasicMaterial(p);
    } else {
      const p = { color };
      if (opts.emissive !== void 0) p.emissive = opts.emissive;
      if (opts.transparent !== void 0) p.transparent = opts.transparent;
      if (opts.opacity !== void 0) p.opacity = opts.opacity;
      if (opts.side !== void 0) p.side = opts.side;
      m = new THREE9.MeshLambertMaterial(p);
    }
    _lamCache.set(key, m);
  }
  return m;
}
function roadGates(cx, cz, R, w) {
  const gates = [];
  for (const [ai, bi] of ROAD_LINKS) {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi];
    const dx = b.x - a.x, dz = b.z - a.z;
    if (dz !== 0) {
      const sN = (cz - R - a.z) / dz;
      if (sN > 0.02 && sN < 0.98) {
        const at = a.x + sN * dx;
        if (Math.abs(at - cx) <= R) gates.push({ side: 0, at, w });
      }
      const sS = (cz + R - a.z) / dz;
      if (sS > 0.02 && sS < 0.98) {
        const at = a.x + sS * dx;
        if (Math.abs(at - cx) <= R) gates.push({ side: 2, at, w });
      }
    }
    if (dx !== 0) {
      const sE = (cx + R - a.x) / dx;
      if (sE > 0.02 && sE < 0.98) {
        const at = a.z + sE * dz;
        if (Math.abs(at - cz) <= R) gates.push({ side: 1, at, w });
      }
      const sW = (cx - R - a.x) / dx;
      if (sW > 0.02 && sW < 0.98) {
        const at = a.z + sW * dz;
        if (Math.abs(at - cz) <= R) gates.push({ side: 3, at, w });
      }
    }
  }
  return gates;
}
function planFence(cx, cz, R, style, gates, step = 3) {
  const concrete = style === "concrete";
  const Hvis = concrete ? 2.4 : 1.15;
  const bury = concrete ? 0.5 : 0.35;
  const segs = [];
  const postKeys = /* @__PURE__ */ new Set();
  function runNodes(ax, az, bx, bz) {
    const out = [];
    const rec = (ax2, az2, bx2, bz2, depth) => {
      const mx = (ax2 + bx2) / 2, mz = (az2 + bz2) / 2;
      const ha = terrainHeight(ax2, az2), hb = terrainHeight(bx2, bz2);
      const hm = terrainHeight(mx, mz);
      const split = depth < 4 && Math.hypot(bx2 - ax2, bz2 - az2) > 0.9 && Math.abs(hm - (ha + hb) / 2) > 0.22;
      if (split) {
        rec(ax2, az2, mx, mz, depth + 1);
        rec(mx, mz, bx2, bz2, depth + 1);
      } else out.push({ x: ax2, z: az2 });
    };
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(len / step));
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      rec(ax + (bx - ax) * t0, az + (bz - az) * t0, ax + (bx - ax) * t1, az + (bz - az) * t1, 0);
    }
    out.push({ x: bx, z: bz });
    return out;
  }
  for (let side = 0; side < 4; side++) {
    const horiz = side === 0 || side === 2;
    const fixed = side === 0 ? cz - R : side === 2 ? cz + R : side === 1 ? cx + R : cx - R;
    const base = horiz ? cx : cz;
    const ints = gates.filter((g) => g.side === side).map((g) => [g.at - base - g.w / 2, g.at - base + g.w / 2]).sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const iv of ints) {
      const last = merged[merged.length - 1];
      if (last && iv[0] <= last[1] + 0.5) last[1] = Math.max(last[1], iv[1]);
      else merged.push([iv[0], iv[1]]);
    }
    const spans = [];
    let cur = -R;
    for (const [g0, g1] of merged) {
      const c0 = Math.max(g0, -R), c1 = Math.min(g1, R);
      if (c0 > cur + 0.01) spans.push([cur, c0]);
      cur = Math.max(cur, c1);
    }
    if (cur < R - 0.01) spans.push([cur, R]);
    for (const [s0, s1] of spans) {
      const ax = horiz ? cx + s0 : fixed, az = horiz ? fixed : cz + s0;
      const bx = horiz ? cx + s1 : fixed, bz = horiz ? fixed : cz + s1;
      const pts = runNodes(ax, az, bx, bz);
      for (let i = 0; i + 1 < pts.length; i++) {
        const p = pts[i], q = pts[i + 1];
        const ya = terrainHeight(p.x, p.z), yb = terrainHeight(q.x, q.z);
        const dx = q.x - p.x, dz = q.z - p.z, dy = yb - ya;
        const len2 = Math.hypot(dx, dz);
        const len3 = Math.hypot(len2, dy);
        const mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2, my = (ya + yb) / 2;
        if (concrete) {
          segs.push({
            x: mx,
            y: my + (Hvis - bury) / 2,
            z: mz,
            sx: len3 + 0.04,
            sy: Hvis + bury,
            sz: 0.26,
            dir: [dx / len3, dy / len3, dz / len3],
            mat: "panel",
            col: {
              y0: Math.min(ya, yb) - 0.3,
              y1: Math.max(ya, yb) + Hvis - 0.05,
              hx: Math.abs(dx) / 2 + 0.18,
              hz: Math.abs(dz) / 2 + 0.18
            }
          });
        } else {
          for (const off of [0.38, 0.88]) {
            segs.push({
              x: mx,
              y: my + off,
              z: mz,
              sx: len3 + 0.12,
              sy: 0.16,
              sz: 0.07,
              dir: [dx / len3, dy / len3, dz / len3],
              mat: "panel"
            });
          }
          segs.push({
            x: mx,
            z: mz,
            y: 0,
            sx: 0,
            sy: 0,
            sz: 0,
            mat: "panel",
            col: {
              y0: Math.min(ya, yb) - 0.3,
              y1: Math.max(ya, yb) + 1.05,
              hx: Math.abs(dx) / 2 + 0.18,
              hz: Math.abs(dz) / 2 + 0.18
            }
          });
        }
      }
      for (const n of pts) {
        const key = `${n.x.toFixed(1)}_${n.z.toFixed(1)}`;
        if (postKeys.has(key)) continue;
        postKeys.add(key);
        const ny = terrainHeight(n.x, n.z);
        if (concrete) {
          segs.push({ x: n.x, y: ny + (Hvis - 0.05) / 2, z: n.z, sx: 0.3, sy: Hvis + 0.75, sz: 0.3, mat: "post" });
        } else {
          segs.push({ x: n.x, y: ny + 0.4, z: n.z, sx: 0.15, sy: 1.5, sz: 0.15, mat: "post" });
        }
      }
    }
  }
  for (const g of gates) {
    const horiz = g.side === 0 || g.side === 2;
    const fixed = g.side === 0 ? cz - R : g.side === 2 ? cz + R : g.side === 1 ? cx + R : cx - R;
    const pa = horiz ? { x: g.at - g.w / 2, z: fixed } : { x: fixed, z: g.at - g.w / 2 };
    const pb = horiz ? { x: g.at + g.w / 2, z: fixed } : { x: fixed, z: g.at + g.w / 2 };
    const yA = terrainHeight(pa.x, pa.z), yB = terrainHeight(pb.x, pb.z);
    const beamY = Math.max(yA, yB) + (concrete ? 3.1 : 1.95);
    for (const p of [pa, pb]) {
      const gy = terrainHeight(p.x, p.z);
      const bot = gy - 0.6;
      segs.push({
        x: p.x,
        y: (bot + beamY + 0.12) / 2,
        z: p.z,
        sx: concrete ? 0.45 : 0.22,
        sy: beamY + 0.12 - bot,
        sz: concrete ? 0.45 : 0.22,
        mat: "post",
        // столбы ворот — твёрдые (машина не проезжает сквозь)
        col: { y0: bot, y1: beamY + 0.12, hx: 0.24, hz: 0.24 }
      });
    }
    if (concrete) {
      const n = Math.max(4, Math.round(g.w / 1.8));
      const sw = g.w / n;
      for (let i = 0; i < n; i++) {
        const t = g.at - g.w / 2 + sw * (i + 0.5);
        segs.push({
          x: horiz ? t : fixed,
          y: beamY,
          z: horiz ? fixed : t,
          sx: horiz ? sw + 0.01 : 0.3,
          sy: 0.3,
          sz: horiz ? 0.3 : sw + 0.01,
          mat: i % 2 ? "stripeDark" : "stripeLight"
        });
      }
      segs.push({
        x: horiz ? g.at : fixed,
        y: 0,
        z: horiz ? fixed : g.at,
        sx: 0,
        sy: 0,
        sz: 0,
        mat: "panel",
        col: {
          y0: beamY - 0.15,
          y1: beamY + 0.15,
          hx: horiz ? g.w / 2 : 0.16,
          hz: horiz ? 0.16 : g.w / 2
        }
      });
    } else {
      segs.push({
        x: horiz ? g.at : fixed,
        y: beamY,
        z: horiz ? fixed : g.at,
        sx: horiz ? g.w + 0.5 : 0.14,
        sy: 0.14,
        sz: horiz ? 0.14 : g.w + 0.5,
        mat: "panel"
      });
    }
  }
  return segs;
}
function materialSignature(m) {
  const any = m;
  const col = any.color && any.color.getHexString ? any.color.getHexString() : "-";
  const emi = any.emissive && any.emissive.getHexString ? any.emissive.getHexString() : "-";
  const map = any.map ? any.map.uuid : "-";
  const alphaMap = any.alphaMap ? any.alphaMap.uuid : "-";
  return `${m.type}|${col}|${emi}|${map}|${alphaMap}|${m.vertexColors ? 1 : 0}|${m.transparent ? 1 : 0}|${m.opacity ?? 1}|${m.side}|${m.blending}|${m.depthWrite ? 1 : 0}|${m.alphaTest ?? 0}|${any.fog === false ? "nf" : "f"}|${m.customProgramCacheKey()}`;
}
function bakeStaticRoot(root, scene2, noMerge) {
  root.updateMatrixWorld(true);
  const CH2 = 320;
  const vcLambert = new THREE9.MeshLambertMaterial({ vertexColors: true });
  const vcBasic = new THREE9.MeshBasicMaterial({ vertexColors: true });
  const canVertexColor2 = (mat) => {
    if (noMerge.has(mat)) return false;
    const any = mat;
    if (mat.type !== "MeshLambertMaterial" && mat.type !== "MeshBasicMaterial") return false;
    if (any.map || any.alphaMap) return false;
    if (mat.transparent || mat.opacity !== void 0 && mat.opacity !== 1) return false;
    if (mat.vertexColors) return false;
    if (mat.blending !== THREE9.NormalBlending || !mat.depthWrite) return false;
    if (mat.side !== THREE9.FrontSide) return false;
    if (mat.alphaTest) return false;
    if (any.polygonOffset) return false;
    if (any.fog === false) return false;
    if (any.__detail) return false;
    if (any.emissive && any.emissive.getHex() !== 0) return false;
    if (!(any.color instanceof THREE9.Color)) return false;
    return true;
  };
  const buckets = /* @__PURE__ */ new Map();
  const meshes = [];
  root.traverse((o) => {
    const m = o;
    if (m.isMesh) meshes.push(m);
  });
  for (const m of meshes) {
    const geo = m.geometry.clone().applyMatrix4(m.matrixWorld);
    const n = geo.attributes.position.count;
    if (!geo.index) geo.setIndex(Array.from({ length: n }, (_, i) => i));
    if (!geo.attributes.uv) geo.setAttribute("uv", new THREE9.BufferAttribute(new Float32Array(n * 2), 2));
    const e = m.matrixWorld.elements;
    const ci = (Math.floor(e[12] / CH2) + 8) * 64 + (Math.floor(e[14] / CH2) + 8);
    const mat = m.material;
    let key;
    let bucketMat;
    if (canVertexColor2(mat)) {
      if (!geo.attributes.normal) geo.computeVertexNormals();
      const c = mat.color;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        arr[i * 3] = c.r;
        arr[i * 3 + 1] = c.g;
        arr[i * 3 + 2] = c.b;
      }
      geo.setAttribute("color", new THREE9.BufferAttribute(arr, 3));
      const isLam = mat.type === "MeshLambertMaterial";
      key = `VC${isLam ? "L" : "B"}|${m.castShadow ? 1 : 0}|${m.receiveShadow ? 1 : 0}|${ci}`;
      bucketMat = isLam ? vcLambert : vcBasic;
    } else {
      const attrs = Object.keys(geo.attributes).sort().join("+");
      key = `${noMerge.has(mat) ? "x" + mat.uuid : materialSignature(mat)}|${m.castShadow ? 1 : 0}|${m.receiveShadow ? 1 : 0}|${ci}|${attrs}`;
      bucketMat = mat;
    }
    let b = buckets.get(key);
    if (!b) {
      b = { mat: bucketMat, cast: m.castShadow, recv: m.receiveShadow, geos: [] };
      buckets.set(key, b);
    }
    b.geos.push(geo);
  }
  const out = [];
  for (const b of buckets.values()) {
    if (!b.geos.length) continue;
    const merged = b.geos.length === 1 ? b.geos[0] : mergeGeometries2(b.geos, false);
    if (!merged) {
      for (const g of b.geos) {
        const mesh2 = new THREE9.Mesh(g, b.mat);
        mesh2.castShadow = b.cast;
        mesh2.receiveShadow = b.recv;
        mesh2.matrixAutoUpdate = false;
        scene2.add(mesh2);
        out.push(mesh2);
      }
      continue;
    }
    const mesh = new THREE9.Mesh(merged, b.mat);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.recv;
    mesh.matrixAutoUpdate = false;
    scene2.add(mesh);
    out.push(mesh);
  }
  scene2.remove(root);
  for (const m of meshes) m.geometry.dispose();
  return out;
}
function upgradeWrecksToGLB(scene2) {
  if (!wrecksReady()) return 0;
  let upgraded = 0;
  const doomed = [];
  scene2.traverse((o) => {
    if (o.__wreck) doomed.push(o);
  });
  for (const d of doomed) {
    try {
      d.removeFromParent();
    } catch {
    }
  }
  for (const w of WRECK_SPOTS) {
    try {
      const kinds = wreckKinds();
      if (!kinds.length) continue;
      const kind = kinds[Math.floor(Math.random() * kinds.length)];
      const g = buildWreckModel(kind);
      if (!g) continue;
      g.scale.setScalar(0.92 + Math.random() * 0.16);
      g.rotation.z = (Math.random() - 0.5) * 0.1;
      g.position.set(w.x, terrainHeight(w.x, w.z), w.z);
      g.rotation.y = w.rotY;
      g.__wreck = true;
      scene2.add(g);
      upgraded++;
    } catch {
    }
  }
  return upgraded;
}
function buildWorld(scene2, quality) {
  const colliders = [];
  const lootSpots = [];
  NEW_SPOTS.benches.length = 0;
  NEW_SPOTS.jacks.length = 0;
  NEW_SPOTS.fences.length = 0;
  NEW_SPOTS.lamps.length = 0;
  NEW_SPOTS.powerpoles.length = 0;
  NEW_SPOTS.hays.length = 0;
  NEW_SPOTS.tanks.length = 0;
  const benchSpot = (x, y, z, rotY, colY0, colY1, half = 0.85, depth = 0.3) => {
    NEW_SPOTS.benches.push({ x, y, z, yaw: rotY });
    const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
    colliders.push({ kind: "box", cx: x, cz: z, y0: colY0, y1: colY1, hx: half * c + depth * s, hz: half * s + depth * c });
  };
  const towns = generateTowns();
  const hi = quality !== "low";
  const ultra = quality === "ultra";
  FIELDS.length = 0;
  POWER_WIRE_PTS.length = 0;
  FISHING_SPOTS.length = 0;
  V46_DEBUG.boothY = 0;
  V46_DEBUG.towerWx = 0;
  V46_DEBUG.towerWz = 0;
  V46_DEBUG.pierDeckY = 0;
  HAYSTACKS.length = 0;
  CHIMNEY_SPOTS.length = 0;
  ICICLE_HOMES.length = 0;
  MUSHROOMS.length = 0;
  MUSHROOM_GLADE.found = false;
  if (BOAT_SPOTS.length > 4) BOAT_SPOTS.length = 4;
  DOORS.length = 0;
  SAFES.length = 0;
  ELEVATOR_ANIM.runT = 0;
  ELEVATOR_ANIM.grains.length = 0;
  HOISTS.length = 0;
  dynamicColliders.length = 0;
  staticRoot = new THREE9.Group();
  scene2.add(staticRoot);
  const SEG = ultra ? 208 : hi ? 176 : 112;
  const geo = new THREE9.PlaneGeometry(MAP_SIZE, MAP_SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cSand = new THREE9.Color(12759680);
  const cDeep = new THREE9.Color(4543066);
  const cGrass = new THREE9.Color(6126148);
  const cGrass2 = new THREE9.Color(7178830);
  const cGrass3 = new THREE9.Color(5337155);
  const cDirt = new THREE9.Color(9073493);
  const cRock = new THREE9.Color(9276813);
  const qtColor = new THREE9.Color();
  function vertH(x, z) {
    let h = terrainHeight(x, z);
    let paint = h;
    if (Math.hypot(x - QUARRY.x, z - QUARRY.z) < QUARRY.rimR + 30) {
      h -= 6;
      paint = h + 6;
    } else if (x > 188 && x < 225 && z > 183 && z < 207) {
      h -= 6;
      paint = h + 6;
    }
    return { h, paint };
  }
  function paintAt(x, z, hPaint) {
    let c;
    if (hPaint < -1.1) c = cDeep;
    else if (hPaint < 2.4) c = cSand;
    else if (hPaint > 30) c = cRock;
    else {
      const n = noise2D(x * 0.01, z * 0.01);
      const n2 = noise2D(x * 0.035 + 300, z * 0.035 + 300);
      c = n > 0.25 ? cGrass2 : n < -0.45 ? cDirt : n2 > 0.3 ? cGrass3 : cGrass;
      if (hPaint > 24) c = c.clone().lerp(cRock, (hPaint - 24) / 8);
    }
    if (hPaint > -1.1) {
      const qt = quarryTint(x, z);
      if (qt) c = qtColor.setRGB(qt[0] / 255, qt[1] / 255, qt[2] / 255);
    }
    return c;
  }
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const v = vertH(x, z);
    pos.setY(i, v.h);
    const c = paintAt(x, z, v.paint);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE9.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const terrainMat = new THREE9.MeshLambertMaterial({ vertexColors: true });
  applyWorldTexture(terrainMat, loadPhotoTexture("dirt_ground_diff.webp", makeGroundDetailTexture), 0.05, 0.3, "xz");
  let terrainMesh;
  {
    const BAND = 9;
    const MAX_DEPTH = 2;
    const RP = ROAD_PTS;
    const segs = [];
    for (let k = 0; k + 3 < RP.length; k += 3) {
      const x0 = RP[k], z0 = RP[k + 1];
      const x1 = RP[k + 3], z1 = RP[k + 4];
      if (Math.hypot(x1 - x0, z1 - z0) < 5) segs.push(x0, z0, x1, z1);
    }
    {
      const R = RESERVOIR;
      const N = 56;
      let pvx = 0, pvz = 0;
      for (let i = 0; i <= N; i++) {
        const a = i / N * Math.PI * 2;
        const nx = R.cx + Math.cos(a) * R.rx * 0.9;
        const nz = R.cz + Math.sin(a) * R.rz * 0.9;
        if (i > 0) segs.push(pvx, pvz, nx, nz);
        pvx = nx;
        pvz = nz;
      }
      segs.push(GES.x0 - 4, GES.axisZ, GES.x1 + 4, GES.axisZ);
      segs.push(GES.chX0, GES.chZ0, GES.chX0, GES.chZ1);
      segs.push(GES.chX1, GES.chZ0, GES.chX1, GES.chZ1);
      segs.push(GES.chX0, GES.chZ0, GES.chX1, GES.chZ0);
      segs.push(GES.hallCx - GES.hallW / 2 - 4, GES.hallCz, GES.hallCx + GES.hallW / 2 + 4, GES.hallCz);
      segs.push(GES.spillX0 - 3, GES.axisZ + 2, GES.spillX1 + 3, GES.axisZ + 2);
      segs.push(GES.spillX0 - 3, GES.axisZ + 11, GES.spillX1 + 3, GES.axisZ + 11);
      {
        const NI = 28;
        let ivx = ISLAND_K.cx + ISLAND_K.r + 5, ivz = ISLAND_K.cz;
        for (let i = 0; i <= NI; i++) {
          const a = i / NI * Math.PI * 2;
          const nx = ISLAND_K.cx + Math.cos(a) * (ISLAND_K.r + 5);
          const nz = ISLAND_K.cz + Math.sin(a) * (ISLAND_K.r + 5);
          if (i > 0) segs.push(ivx, ivz, nx, nz);
          ivx = nx;
          ivz = nz;
        }
      }
    }
    const segCell = 40;
    const segHash = /* @__PURE__ */ new Map();
    for (let s = 0; s < segs.length; s += 4) {
      const cx0 = Math.floor(Math.min(segs[s], segs[s + 2]) / segCell), cx1 = Math.floor(Math.max(segs[s], segs[s + 2]) / segCell);
      const cz0 = Math.floor(Math.min(segs[s + 1], segs[s + 3]) / segCell), cz1 = Math.floor(Math.max(segs[s + 1], segs[s + 3]) / segCell);
      for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
        const key = cx * 4096 + cz;
        let arr = segHash.get(key);
        if (!arr) {
          arr = [];
          segHash.set(key, arr);
        }
        arr.push(s);
      }
    }
    const cross2 = (ax, az, bx, bz, cx, cz) => (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
    const ptSeg2 = (px, pz, x0, z0, x1, z1) => {
      const abx = x1 - x0, abz = z1 - z0;
      const L2 = abx * abx + abz * abz || 1e-9;
      const t = Math.max(0, Math.min(1, ((px - x0) * abx + (pz - z0) * abz) / L2));
      return Math.hypot(px - (x0 + abx * t), pz - (z0 + abz * t));
    };
    const segSeg2 = (ax, az, bx, bz, cx, cz, dx, dz) => {
      const d1 = cross2(ax, az, bx, bz, cx, cz), d2 = cross2(ax, az, bx, bz, dx, dz);
      const d3 = cross2(cx, cz, dx, dz, ax, az), d4 = cross2(cx, cz, dx, dz, bx, bz);
      if (d1 > 0 !== d2 > 0 && d3 > 0 !== d4 > 0) return 0;
      return Math.min(
        ptSeg2(ax, az, cx, cz, dx, dz),
        ptSeg2(bx, bz, cx, cz, dx, dz),
        ptSeg2(cx, cz, ax, az, bx, bz),
        ptSeg2(dx, dz, ax, az, bx, bz)
      );
    };
    const ptInTri = (px, pz, ax, az, bx, bz, cx, cz) => {
      const d1 = cross2(ax, az, bx, bz, px, pz), d2 = cross2(bx, bz, cx, cz, px, pz), d3 = cross2(cx, cz, ax, az, px, pz);
      return !((d1 < -1e-7 || d2 < -1e-7 || d3 < -1e-7) && (d1 > 1e-7 || d2 > 1e-7 || d3 > 1e-7));
    };
    const triSegDist = (ax, az, bx, bz, cx, cz, sx0, sz0, sx1, sz1) => {
      if (ptInTri(sx0, sz0, ax, az, bx, bz, cx, cz)) return 0;
      if (ptInTri(sx1, sz1, ax, az, bx, bz, cx, cz)) return 0;
      return Math.min(
        segSeg2(ax, az, bx, bz, sx0, sz0, sx1, sz1),
        segSeg2(bx, bz, cx, cz, sx0, sz0, sx1, sz1),
        segSeg2(cx, cz, ax, az, sx0, sz0, sx1, sz1)
      );
    };
    const nrmA = geo.attributes.normal;
    const idxA = geo.index.array;
    const triCount = idxA.length / 3;
    const cornerOf = (i) => [
      pos.getX(i),
      pos.getY(i),
      pos.getZ(i),
      nrmA.getX(i),
      nrmA.getY(i),
      nrmA.getZ(i),
      colors[i * 3],
      colors[i * 3 + 1],
      colors[i * 3 + 2]
    ];
    const candsOf = (minx, minz, maxx, maxz) => {
      const out = [];
      const cx0 = Math.floor((minx - BAND) / segCell), cx1 = Math.floor((maxx + BAND) / segCell);
      const cz0 = Math.floor((minz - BAND) / segCell), cz1 = Math.floor((maxz + BAND) / segCell);
      for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
        const arr = segHash.get(cx * 4096 + cz);
        if (arr) {
          for (const s of arr) if (!out.includes(s)) out.push(s);
        }
      }
      return out;
    };
    const triNear = (a, b, c, cands) => {
      const minx = Math.min(a[0], b[0], c[0]), maxx = Math.max(a[0], b[0], c[0]);
      const minz = Math.min(a[2], b[2], c[2]), maxz = Math.max(a[2], b[2], c[2]);
      for (const s of cands) {
        const sx0 = segs[s], sz0 = segs[s + 1], sx1 = segs[s + 2], sz1 = segs[s + 3];
        if (Math.max(sx0, sx1) < minx - BAND || Math.min(sx0, sx1) > maxx + BAND) continue;
        if (Math.max(sz0, sz1) < minz - BAND || Math.min(sz0, sz1) > maxz + BAND) continue;
        if (triSegDist(a[0], a[2], b[0], b[2], c[0], c[2], sx0, sz0, sx1, sz1) <= BAND) return true;
      }
      return false;
    };
    const refined = new Uint8Array(triCount);
    for (let t = 0; t < triCount; t++) {
      const a = cornerOf(idxA[t * 3]), b = cornerOf(idxA[t * 3 + 1]), c = cornerOf(idxA[t * 3 + 2]);
      const cands = candsOf(Math.min(a[0], b[0], c[0]), Math.min(a[2], b[2], c[2]), Math.max(a[0], b[0], c[0]), Math.max(a[2], b[2], c[2]));
      if (cands.length === 0) continue;
      if (triNear(a, b, c, cands)) refined[t] = 1;
    }
    const edgePeer = /* @__PURE__ */ new Map();
    for (let t = 0; t < triCount; t++) {
      for (let e = 0; e < 3; e++) {
        const i0 = idxA[t * 3 + e], i1 = idxA[t * 3 + (e + 1) % 3];
        const key = i0 < i1 ? i0 * 1e5 + i1 : i1 * 1e5 + i0;
        let arr = edgePeer.get(key);
        if (!arr) {
          arr = [];
          edgePeer.set(key, arr);
        }
        arr.push(t);
      }
    }
    const pinnedEdge = (i0, i1, t) => {
      const key = i0 < i1 ? i0 * 1e5 + i1 : i1 * 1e5 + i0;
      const peers = edgePeer.get(key);
      if (!peers) return false;
      for (const p of peers) if (p !== t && !refined[p]) return true;
      return false;
    };
    const outPos = [], outNrm = [], outCol = [];
    const emitTri = (a, b, c) => {
      for (const v of [a, b, c]) {
        outPos.push(v[0], v[1], v[2]);
        outNrm.push(v[3], v[4], v[5]);
        outCol.push(v[6], v[7], v[8]);
      }
    };
    const midpoint = (a, b, pinned) => {
      const x = (a[0] + b[0]) / 2, z = (a[2] + b[2]) / 2;
      let nx = (a[3] + b[3]) / 2, ny = (a[4] + b[4]) / 2, nz = (a[5] + b[5]) / 2;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl;
      ny /= nl;
      nz /= nl;
      if (pinned) {
        return [x, (a[1] + b[1]) / 2, z, nx, ny, nz, (a[6] + b[6]) / 2, (a[7] + b[7]) / 2, (a[8] + b[8]) / 2];
      }
      const v = vertH(x, z);
      const col = paintAt(x, z, v.paint);
      return [x, v.h, z, nx, ny, nz, col.r, col.g, col.b];
    };
    const refine = (a, b, c, pinAB, pinBC, pinCA, depth) => {
      if (depth >= MAX_DEPTH) {
        emitTri(a, b, c);
        return;
      }
      const mAB = midpoint(a, b, pinAB), mBC = midpoint(b, c, pinBC), mCA = midpoint(c, a, pinCA);
      refine(a, mAB, mCA, pinAB, false, pinCA, depth + 1);
      refine(mAB, b, mBC, pinAB, pinBC, false, depth + 1);
      refine(mCA, mBC, c, false, pinBC, pinCA, depth + 1);
      refine(mAB, mBC, mCA, false, false, false, depth + 1);
    };
    for (let t = 0; t < triCount; t++) {
      if (!refined[t]) {
        emitTri(cornerOf(idxA[t * 3]), cornerOf(idxA[t * 3 + 1]), cornerOf(idxA[t * 3 + 2]));
        continue;
      }
      const i0 = idxA[t * 3], i1 = idxA[t * 3 + 1], i2 = idxA[t * 3 + 2];
      refine(
        cornerOf(i0),
        cornerOf(i1),
        cornerOf(i2),
        pinnedEdge(i0, i1, t),
        pinnedEdge(i1, i2, t),
        pinnedEdge(i2, i0, t),
        0
      );
    }
    const fineGeo = new THREE9.BufferGeometry();
    fineGeo.setAttribute("position", new THREE9.Float32BufferAttribute(outPos, 3));
    fineGeo.setAttribute("normal", new THREE9.Float32BufferAttribute(outNrm, 3));
    fineGeo.setAttribute("color", new THREE9.Float32BufferAttribute(outCol, 3));
    terrainMesh = new THREE9.Mesh(fineGeo, terrainMat);
  }
  terrainMesh.receiveShadow = hi;
  scene2.add(terrainMesh);
  const gridStep = MAP_SIZE / SEG;
  const gridN = SEG + 1;
  const gridH = new Float32Array(gridN * gridN);
  {
    const pp = geo.attributes.position;
    for (let row = 0; row < gridN; row++) {
      for (let col = 0; col < gridN; col++) {
        gridH[row * gridN + col] = pp.getY(row * gridN + col);
      }
    }
  }
  function meshHeight(x, z) {
    const dq = Math.hypot(x - QUARRY.x, z - QUARRY.z);
    if (dq < QUARRY.rimR + 28) return terrainHeight(x, z) + 0.13;
    if (x > 188 && x < 225 && z > 183 && z < 207) return terrainHeight(x, z) + 0.13;
    if (nearRoadSample(x, z, 10)) return vertH(x, z).h;
    const cf = Math.max(0, Math.min(gridN - 1.001, (x + MAP_SIZE / 2) / gridStep));
    const rf = Math.max(0, Math.min(gridN - 1.001, (z + MAP_SIZE / 2) / gridStep));
    const c0 = Math.floor(cf), r0 = Math.floor(rf);
    const tc = cf - c0, tr = rf - r0;
    const h00 = gridH[r0 * gridN + c0];
    const h10 = gridH[r0 * gridN + c0 + 1];
    const h01 = gridH[(r0 + 1) * gridN + c0];
    const h11 = gridH[(r0 + 1) * gridN + c0 + 1];
    return (h00 * (1 - tc) + h10 * tc) * (1 - tr) + (h01 * (1 - tc) + h11 * tc) * tr;
  }
  {
    const CAP_R = QUARRY.rimR + 30;
    const CAP_LIFT = 0.13;
    const SKIRT_R = CAP_R + 5;
    const RINGS = [
      0,
      8,
      16,
      24,
      30,
      34,
      36.5,
      39.5,
      43,
      46.5,
      49.5,
      54,
      59,
      64,
      68,
      71.5,
      73,
      74.5,
      76,
      78,
      82,
      87,
      92,
      93.5,
      95,
      96.5,
      98,
      100,
      104,
      108,
      113,
      118,
      122,
      127,
      133,
      140,
      CAP_R
    ];
    const ANG = 144;
    const vArr = [];
    const cArr = [];
    const iArr = [];
    const push = (x, z, y) => {
      vArr.push(x, y, z);
      let c;
      if (y < -1.1) c = cDeep;
      else if (y < 2.4) c = cSand;
      else if (y > 30) c = cRock;
      else {
        const n = noise2D(x * 0.01, z * 0.01);
        const n2 = noise2D(x * 0.035 + 300, z * 0.035 + 300);
        c = n > 0.25 ? cGrass2 : n < -0.45 ? cDirt : n2 > 0.3 ? cGrass3 : cGrass;
        if (y > 24) c = c.clone().lerp(cRock, (y - 24) / 8);
      }
      if (y > -1.1) {
        const qt = quarryTint(x, z);
        if (qt) c = qtColor.setRGB(qt[0] / 255, qt[1] / 255, qt[2] / 255);
      }
      cArr.push(c.r, c.g, c.b);
      return vArr.length / 3 - 1;
    };
    push(QUARRY.x, QUARRY.z, terrainHeight(QUARRY.x, QUARRY.z) + CAP_LIFT);
    const ringStart = [];
    for (const r of RINGS) {
      ringStart.push(vArr.length / 3);
      for (let j = 0; j < ANG; j++) {
        const a = j / ANG * Math.PI * 2;
        const x = QUARRY.x + Math.cos(a) * r;
        const z = QUARRY.z + Math.sin(a) * r;
        push(x, z, terrainHeight(x, z) + CAP_LIFT);
      }
    }
    const skirtStart = vArr.length / 3;
    for (let j = 0; j < ANG; j++) {
      const a = j / ANG * Math.PI * 2;
      const x = QUARRY.x + Math.cos(a) * SKIRT_R;
      const z = QUARRY.z + Math.sin(a) * SKIRT_R;
      push(x, z, terrainHeight(x, z) - 6.2);
    }
    const c0i = 0;
    for (let j = 0; j < ANG; j++) {
      const a = ringStart[0] + j, b = ringStart[0] + (j + 1) % ANG;
      iArr.push(c0i, b, a);
    }
    for (let ri = 0; ri < RINGS.length - 1; ri++) {
      const s0 = ringStart[ri], s1 = ringStart[ri + 1];
      for (let j = 0; j < ANG; j++) {
        const jn = (j + 1) % ANG;
        iArr.push(s0 + j, s1 + jn, s1 + j);
        iArr.push(s0 + j, s0 + jn, s1 + jn);
      }
    }
    {
      const s0 = ringStart[RINGS.length - 1];
      for (let j = 0; j < ANG; j++) {
        const jn = (j + 1) % ANG;
        iArr.push(s0 + j, skirtStart + jn, skirtStart + j);
        iArr.push(s0 + j, s0 + jn, skirtStart + jn);
      }
    }
    const capGeo = new THREE9.BufferGeometry();
    capGeo.setAttribute("position", new THREE9.Float32BufferAttribute(vArr, 3));
    capGeo.setAttribute("color", new THREE9.Float32BufferAttribute(cArr, 3));
    capGeo.setIndex(iArr);
    capGeo.computeVertexNormals();
    const capMesh = new THREE9.Mesh(capGeo, terrainMat);
    capMesh.receiveShadow = hi;
    scene2.add(capMesh);
  }
  {
    const X0 = 188, X1 = 225, Z0 = 183, Z1 = 207;
    const ST = 2.5;
    const NC = Math.round((X1 - X0) / ST), NR = Math.round((Z1 - Z0) / ST);
    const CAP_LIFT = 0.13;
    const paintCap = (y, x, z) => y < -1.1 ? cDeep : y < 2.4 ? cSand : y > 30 ? cRock : (() => {
      const n = noise2D(x * 0.01, z * 0.01);
      const n2 = noise2D(x * 0.035 + 300, z * 0.035 + 300);
      let c = n > 0.25 ? cGrass2 : n < -0.45 ? cDirt : n2 > 0.3 ? cGrass3 : cGrass;
      if (y > 24) c = c.clone().lerp(cRock, (y - 24) / 8);
      return c;
    })();
    const vArr = [], cArr = [], iArr = [];
    const push = (x, z, y) => {
      vArr.push(x, y, z);
      const c = paintCap(y, x, z);
      cArr.push(c.r, c.g, c.b);
      return vArr.length / 3 - 1;
    };
    const idx = (r, c) => r * (NC + 1) + c;
    for (let r = 0; r <= NR; r++) {
      for (let c = 0; c <= NC; c++) {
        push(X0 + c * ST, Z0 + r * ST, terrainHeight(X0 + c * ST, Z0 + r * ST) + CAP_LIFT);
      }
    }
    for (let r = 0; r < NR; r++) {
      for (let c = 0; c < NC; c++) {
        iArr.push(idx(r, c), idx(r + 1, c), idx(r + 1, c + 1));
        iArr.push(idx(r, c), idx(r + 1, c + 1), idx(r, c + 1));
      }
    }
    const skirtStart = vArr.length / 3;
    const SK = 5;
    const perim = [];
    for (let c = 0; c <= NC; c++) perim.push([X0 + c * ST, Z0]);
    for (let r = 1; r <= NR; r++) perim.push([X1, Z0 + r * ST]);
    for (let c = NC - 1; c >= 0; c--) perim.push([X0 + c * ST, Z1]);
    for (let r = NR - 1; r >= 1; r--) perim.push([X0, Z0 + r * ST]);
    const outer = perim.map(([px, pz]) => {
      const ox2 = Math.max(0, Math.min(1, (px - X0) / (X1 - X0))) * 2 - 1;
      const oz2 = Math.max(0, Math.min(1, (pz - Z0) / (Z1 - Z0))) * 2 - 1;
      const dxOut = Math.abs(px - X0) < Math.abs(px - X1) ? -1 : 1;
      const dzOut = Math.abs(pz - Z0) < Math.abs(pz - Z1) ? -1 : 1;
      return [px + Math.abs(ox2) >= Math.abs(oz2) ? dxOut * SK : 0, pz + Math.abs(oz2) > Math.abs(ox2) ? dzOut * SK : 0];
    });
    for (const [px, pz] of outer) push(px, pz, terrainHeight(px, pz) - 6.2);
    const topIdxOf = (k) => {
      const [px, pz] = perim[k];
      const c = Math.round((px - X0) / ST), r = Math.round((pz - Z0) / ST);
      return idx(r, c);
    };
    for (let k = 0; k < perim.length; k++) {
      const k2 = (k + 1) % perim.length;
      iArr.push(topIdxOf(k), skirtStart + k2, skirtStart + k);
      iArr.push(topIdxOf(k), topIdxOf(k2), skirtStart + k2);
    }
    const scapGeo = new THREE9.BufferGeometry();
    scapGeo.setAttribute("position", new THREE9.Float32BufferAttribute(vArr, 3));
    scapGeo.setAttribute("color", new THREE9.Float32BufferAttribute(cArr, 3));
    scapGeo.setIndex(iArr);
    scapGeo.computeVertexNormals();
    const scapMesh = new THREE9.Mesh(scapGeo, terrainMat);
    scapMesh.receiveShadow = hi;
    scene2.add(scapMesh);
  }
  const waterGeo = new THREE9.PlaneGeometry(MAP_SIZE * 2, MAP_SIZE * 2, hi ? 200 : 130, hi ? 200 : 130);
  waterGeo.rotateX(-Math.PI / 2);
  const winterIce = isWinter();
  const waterMat = winterIce ? patchIceMaterial(new THREE9.MeshPhongMaterial({ color: 16777215, specular: 9417932, shininess: 42 }), makeIceTexture()) : new THREE9.MeshPhongMaterial({
    color: 1919587,
    shininess: 160,
    specular: 15398655,
    transparent: true,
    opacity: 0.94
  });
  const waterUniforms = {
    uTime: { value: 0 },
    // v29 «ЗАКАТ»: тон отражения неба у горизонта (днём синева,
    // на закате — медь) — обновляется из daycycle каждый кадр
    uSkyTint: { value: new THREE9.Color(7049144) }
  };
  if (!winterIce) waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime;
    shader.uniforms.uSkyTint = waterUniforms.uSkyTint;
    shader.vertexShader = "uniform float uTime;\nvarying vec3 vWavePos;\nvarying float vWaveH;\n" + shader.vertexShader.replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
        float wavA = sin(position.x * 0.085 + uTime * 1.15);
        float wavB = sin(position.z * 0.12 + uTime * 0.85);
        float wavC = sin((position.x + position.z) * 0.05 + uTime * 0.6);
        // v283: \u0430\u043C\u043F\u043B\u0438\u0442\u0443\u0434\u044B \u0432\u044B\u0448\u0435 (0.5/0.6/0.3 \u2192 0.8/0.9/0.4) \u2014 \u0432\u043E\u043B\u043D\u044B
        // \u0447\u0438\u0442\u0430\u044E\u0442\u0441\u044F \u0441\u0438\u043B\u0443\u044D\u0442\u043E\u043C \u0443 \u0431\u0435\u0440\u0435\u0433\u0430, SSS/\u043F\u0435\u043D\u0430 \u043D\u0430 \u043D\u0438\u0445 \u0441\u0440\u0430\u0431\u0430\u0442\u044B\u0432\u0430\u044E\u0442
        vWaveH = wavA * 0.8 + wavB * 0.9 + wavC * 0.4;
        float dA = 0.085 * cos(position.x * 0.085 + uTime * 1.15) * 0.5;
        float dB = 0.12 * cos(position.z * 0.12 + uTime * 0.85) * 0.6;
        float dC = 0.05 * cos((position.x + position.z) * 0.05 + uTime * 0.6) * 0.3;
        objectNormal = normalize(vec3(-(dA + dC), 1.0, -(dB + dC)));`).replace("#include <begin_vertex>", `#include <begin_vertex>
        transformed.y += vWaveH;
        vWavePos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = "uniform float uTime;\nuniform vec3 uSkyTint;\nvarying vec3 vWavePos;\nvarying float vWaveH;\n" + shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
        // \u0441\u0440\u0435\u0434\u043D\u0438\u0435 \u0432\u043E\u043B\u043D\u044B \u2014 \u0432\u0438\u0434\u0438\u043C\u0430\u044F \xAB\u0433\u0440\u0435\u0431\u0451\u043D\u043A\u0430\xBB \u043D\u0430 \u043F\u043E\u0432\u0435\u0440\u0445\u043D\u043E\u0441\u0442\u0438
        float m1 = sin(vWavePos.x * 0.35 + uTime * 1.4);
        float m2 = sin(vWavePos.z * 0.42 + uTime * 1.1);
        float m3 = sin((vWavePos.x + vWavePos.z) * 0.27 + uTime * 0.8);
        float med = m1 * 0.5 + m2 * 0.35 + m3 * 0.4;
        // v42 \xAB\u041F\u0415\u0420\u0415\u0421\u041C\u041E\u0422\u0420\xBB: \u043C\u0443\u0430\u0440 \u0443 \u0433\u043E\u0440\u0438\u0437\u043E\u043D\u0442\u0430 \u2014 \u0441\u0440\u0435\u0434\u043D\u0438\u0435 \u0432\u043E\u043B\u043D\u044B \u0441 \u0447\u0430\u0441\u0442\u043E\u0442\u043E\u0439
        // 0.35..0.42 1/\u043C \u043D\u0430 \u0434\u0438\u0441\u0442\u0430\u043D\u0446\u0438\u0438 400+ \u043C \u0430\u043B\u0438\u0430\u0441\u044F\u0442\u0441\u044F \u0432 \xAB\u043A\u043B\u0435\u0442\u043A\u0443\xBB
        // (VLM: \xAB\u043A\u043B\u0435\u0442\u0447\u0430\u0442\u044B\u0439 \u0443\u0437\u043E\u0440 \u0438\u0437 \u0442\u043E\u0447\u0435\u043A/\u043B\u0438\u043D\u0438\u0439 \u2014 \u0442\u0438\u043F\u0438\u0447\u043D\u044B\u0439 \u0434\u0435\u0444\u0435\u043A\u0442
        // \u043C\u0438\u043F\u043C\u0430\u043F\u043E\u0432\xBB). \u0413\u0430\u0441\u0438\u043C \u043C\u043E\u0434\u0443\u043B\u044F\u0446\u0438\u044E \u0446\u0432\u0435\u0442\u0430 \u0441 \u0434\u0438\u0441\u0442\u0430\u043D\u0446\u0438\u0435\u0439 \u043A\u0430\u043C\u0435\u0440\u044B
        float medFade = clamp(1.0 - (length(vViewPosition) - 150.0) / 420.0, 0.0, 1.0);
        diffuseColor.rgb *= (0.90 + (0.13 * med + 0.06 * vWaveH) * medFade);
        // v283 \xABSSS\xBB: \u0433\u0440\u0435\u0431\u043D\u0438 \u0432\u043E\u043B\u043D \u043F\u0440\u043E\u0441\u0432\u0435\u0447\u0438\u0432\u0430\u044E\u0442 \u0441\u043E\u043B\u043D\u0446\u0435\u043C \u043D\u0430\u0441\u043A\u0432\u043E\u0437\u044C \u2014
        // \u0442\u0451\u043F\u043B\u043E\u0435 \u0431\u0438\u0440\u044E\u0437\u043E\u0432\u043E\u0435 \u0441\u0432\u0435\u0447\u0435\u043D\u0438\u0435 \u0442\u0430\u043C, \u0433\u0434\u0435 \u0432\u043E\u043B\u043D\u0430 \u0412\u042B\u0421\u041E\u041A\u0410\u042F \u0438 \u043A\u0430\u043C\u0435\u0440\u0430
        // \u043F\u0440\u043E\u0442\u0438\u0432 \u0441\u0432\u0435\u0442\u0430 (\u0434\u0435\u0448\u0451\u0432\u0430\u044F \u0438\u043C\u0438\u0442\u0430\u0446\u0438\u044F subsurface scattering)
        float crest = smoothstep(0.35, 1.4, vWaveH);
        vec3 sssTint = vec3(0.18, 0.55, 0.50) * uSkyTint.g;
        diffuseColor.rgb += sssTint * crest * 0.35 * medFade;
        // v283 \xAB\u041F\u0415\u041D\u0410\xBB: \u0432\u0435\u0440\u0445\u0443\u0448\u043A\u0438 \u0433\u0440\u0435\u0431\u043D\u0435\u0439 (\u0432\u044B\u0441\u043E\u0442\u0430 + \u043F\u0440\u043E\u0438\u0437\u0432\u043E\u0434\u043D\u0430\u044F) \u2014
        // \u0431\u0435\u043B\u044B\u0435 \u0431\u0430\u0440\u0430\u0448\u043A\u0438, \u0433\u0430\u0441\u043D\u0443\u0442 \u0441 \u0434\u0438\u0441\u0442\u0430\u043D\u0446\u0438\u0435\u0439 \u043A\u0430\u043A \u0438 \u0440\u044F\u0431\u044C
        float foamLine = smoothstep(1.05, 1.75, vWaveH + med * 0.45);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.96, 0.98), foamLine * 0.65 * medFade);`).replace("#include <normal_fragment_begin>", `#include <normal_fragment_begin>
        {
          // \u0440\u044F\u0431\u044C + \u0441\u0440\u0435\u0434\u043D\u0438\u0435 \u0432\u043E\u043B\u043D\u044B \u0432 \u043D\u043E\u0440\u043C\u0430\u043B\u044F\u0445 \u2014 \u0431\u043B\u0438\u043A\u0438 \u0438 \u0431\u043B\u0451\u0441\u0442\u043A\u0438;
          // v42: \u0440\u044F\u0431\u044C \u0441 \u0447\u0430\u0441\u0442\u043E\u0442\u043E\u0439 1.2..1.4 1/\u043C \u0432\u0438\u0434\u043D\u0430 \u0434\u043E ~150 \u043C, \u0434\u0430\u043B\u044C\u0448\u0435
          // \u043F\u0440\u0435\u0432\u0440\u0430\u0449\u0430\u0435\u0442\u0441\u044F \u0432 \u043F\u0438\u043A\u0441\u0435\u043B\u044C\u043D\u044B\u0439 \u0448\u0443\u043C \u2014 \u0433\u0430\u0441\u0438\u043C \u043F\u043E \u0434\u0438\u0441\u0442\u0430\u043D\u0446\u0438\u0438
          float ripFade = clamp(1.0 - (length(vViewPosition) - 80.0) / 240.0, 0.0, 1.0);
          vec3 rip = vec3(
            (sin(vWavePos.x * 1.4 + uTime * 2.2) * 0.14 + sin((vWavePos.x + vWavePos.z) * 0.8 + uTime * 1.5) * 0.10 + m3 * 0.22) * ripFade,
            0.0,
            (cos(vWavePos.z * 1.2 + uTime * 1.9) * 0.14 + cos((vWavePos.x - vWavePos.z) * 0.9 + uTime * 1.2) * 0.10 + m2 * 0.20) * ripFade
          );
          normal = normalize(normal + rip);
          // \u0444\u0440\u0435\u043D\u0435\u043B\u044C: \u0443 \u0433\u043E\u0440\u0438\u0437\u043E\u043D\u0442\u0430 \u0432\u043E\u0434\u0430 \u043E\u0442\u0440\u0430\u0436\u0430\u0435\u0442 \u043D\u0435\u0431\u043E (v29: \u0442\u043E\u043D \u2014 uSkyTint);
          // v283: \u043F\u043E\u043A\u0430\u0437\u0430\u0442\u0435\u043B\u044C 3\u21924 \u0438 \u0432\u0435\u0441 0.55\u21920.7 \u2014 \u043E\u0442\u0440\u0430\u0436\u0435\u043D\u0438\u0435 \u043D\u0435\u0431\u0430 \u0443
          // \u0433\u043E\u0440\u0438\u0437\u043E\u043D\u0442\u0430 \u0437\u0430\u043C\u0435\u0442\u043D\u0435\u0435, \xAB\u043C\u043E\u043B\u043E\u043A\u043E\xBB \u0443 \u0441\u0430\u043C\u044B\u0445 \u043D\u043E\u0433 \u043C\u0435\u043D\u044C\u0448\u0435
          float fres = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 4.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, uSkyTint, fres * 0.70);
        }`);
  };
  const waterMesh = new THREE9.Mesh(waterGeo, waterMat);
  waterMesh.position.y = winterIce ? ICE_T : 0;
  scene2.add(waterMesh);
  {
    const lakeShape = new THREE9.Shape();
    lakeShape.absellipse(RESERVOIR.cx, -RESERVOIR.cz, RESERVOIR.rx * 0.96, RESERVOIR.rz * 0.96, 0, Math.PI * 2);
    const lakeGeo = new THREE9.ShapeGeometry(lakeShape, 48);
    lakeGeo.rotateX(-Math.PI / 2);
    const lakeMesh = new THREE9.Mesh(lakeGeo, waterMat);
    lakeMesh.position.y = RESERVOIR.water + (winterIce ? ICE_T : 0);
    scene2.add(lakeMesh);
    const chGeo = new THREE9.PlaneGeometry(GES.chX1 - GES.chX0 + 2, GES.chZ1 - GES.chZ0 + 2);
    chGeo.rotateX(-Math.PI / 2);
    const chMesh = new THREE9.Mesh(chGeo, waterMat);
    chMesh.position.set((GES.chX0 + GES.chX1) / 2, RESERVOIR.water - 0.015 + (winterIce ? ICE_T + 0.015 : 0), (GES.chZ0 + GES.chZ1) / 2);
    scene2.add(chMesh);
  }
  const skyUniforms = {
    topColor: { value: new THREE9.Color(6264783) },
    bottomColor: { value: new THREE9.Color(14280428) },
    /** v185: направление на солнце (day.sunRawDir, каждый кадр) */
    uSunDir: { value: new THREE9.Vector3(0.4, 0.8, -0.3).normalize() },
    /** v185: цвет/яркость солнца (day.sun × sunI) */
    uSunCol: { value: new THREE9.Color(1, 1, 1) },
    /** v185: ночь 0..1 (гасим гало) */
    uNightK: { value: 0 },
    /** v185: облачность фронта 0..1 (циррус уступает вате) */
    uCloudK: { value: 0.15 },
    /** v185: дождь 0..1 */
    uRain: { value: 0 },
    /** v185: время (с) — ветер тащит циррус */
    uTime: { value: 0 },
    /** v185: позиция камеры — циррус заякорен в МИР (параллакс) */
    uCamPos: { value: new THREE9.Vector3() }
  };
  const skyMat = new THREE9.ShaderMaterial({
    side: THREE9.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: `varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `uniform vec3 topColor;
      uniform vec3 bottomColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunCol;
      uniform float uNightK;
      uniform float uCloudK;
      uniform float uRain;
      uniform float uTime;
      uniform vec3 uCamPos;
      varying vec3 vDir;
      // ---- \u0448\u0443\u043C (\u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435 + fbm) \u0434\u043B\u044F \u0434\u0440\u0435\u0439\u0444\u0443\u044E\u0449\u0435\u0433\u043E \u0446\u0438\u0440\u0440\u0443\u0441\u0430 ----
      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
                  mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * vnoise(p);
          p = p * 2.03 + vec2(19.7, 7.3);
          a *= 0.5;
        }
        return v;
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -1.0, 1.0);
        float t = pow(clamp(h + 0.06, 0.0, 1.0), 0.62);
        vec3 sky = mix(bottomColor, topColor, t);
        // ---- \u043C\u0438-\u0440\u0430\u0441\u0441\u0435\u044F\u043D\u0438\u0435: \u0433\u0430\u043B\u043E \u0432\u043E\u043A\u0440\u0443\u0433 \u0441\u043E\u043B\u043D\u0446\u0430, \u0415\u0414\u0415\u0422 \u0437\u0430 \u043D\u0438\u043C \u043F\u043E \u043D\u0435\u0431\u0443;
        // \u043D\u0430 \u043D\u0438\u0437\u043A\u043E\u043C \u0441\u043E\u043B\u043D\u0446\u0435 \u2014 \u0442\u0451\u043F\u043B\u0430\u044F \u043A\u0440\u0430\u0441\u043A\u0430 (\u0437\u0430\u043A\u0430\u0442\u043D\u044B\u0439 \u0432\u043E\u0437\u0434\u0443\u0445) ----
        float cosSun = dot(d, uSunDir);
        float sunUp = clamp(uSunDir.y * 2.2, 0.0, 1.0);
        float glow = pow(max(cosSun, 0.0), 6.0) * 0.22 + pow(max(cosSun, 0.0), 48.0) * 0.6;
        vec3 warm = mix(uSunCol * 1.3 + vec3(0.30, 0.08, -0.04), uSunCol, sunUp);
        sky += warm * glow * (1.0 - uNightK * 0.85);
        // ---- \u0446\u0438\u0440\u0440\u0443\u0441 650 \u043C: \u0442\u043E\u043D\u043A\u0438\u0439 \u0441\u043B\u043E\u0439, \u0434\u0440\u0435\u0439\u0444\u0443\u0435\u0442 \u0432\u0435\u0442\u0440\u043E\u043C; \u043F\u0440\u0438 \u0444\u0440\u043E\u043D\u0442\u0435
        // (\u0432\u0430\u0442\u0430 \u0438\u0437 world.ts) \u0441\u043B\u043E\u0439 \u0440\u0435\u0434\u0435\u0435\u0442, \u0432 \u0433\u0440\u043E\u0437\u0443 \u2014 \u0438\u0441\u0447\u0435\u0437\u0430\u0435\u0442 ----
        if (d.y > 0.015) {
          float dist = (650.0 - uCamPos.y) / d.y;
          vec2 wp = (uCamPos + d * dist).xz;
          vec2 uv = wp * 0.0016 + vec2(uTime * 0.006, uTime * 0.0023);
          float n = fbm(uv * 3.0 + fbm(uv) * 0.6);
          float clearK = clamp(1.0 - uCloudK * 1.8 - uRain * 0.8, 0.0, 1.0);
          float cirr = smoothstep(0.5, 0.78, n) * 0.55 * clearK;
          float band = smoothstep(0.015, 0.12, d.y);
          vec3 cirCol = mix(bottomColor * 1.25 + vec3(0.05), uSunCol * 0.6 + topColor * 0.75, sunUp);
          cirCol *= (1.0 - 0.45 * uNightK);
          sky = mix(sky, cirCol, cirr * band);
        }
        // \u0434\u0438\u0437\u0435\u0440\u0438\u043D\u0433 \u2014 \u0433\u0430\u0441\u0438\u0442 \u0431\u0430\u043D\u0434\u0438\u043D\u0433 \u043D\u0430 \u043F\u043B\u0430\u0432\u043D\u044B\u0445 \u043F\u0435\u0440\u0435\u0445\u043E\u0434\u0430\u0445
        sky += vec3(hash21(d.xz * 211.0 + d.zy * 137.0) - 0.5) * 0.004;
        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const skyMesh = new THREE9.Mesh(new THREE9.SphereGeometry(1500, 32, 20), skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -100;
  scene2.add(skyMesh);
  const sunGroup = new THREE9.Group();
  {
    const core = new THREE9.Mesh(
      new THREE9.CircleGeometry(42, 24),
      new THREE9.MeshBasicMaterial({ color: 16774876, fog: false })
    );
    const halo1 = new THREE9.Mesh(
      new THREE9.CircleGeometry(95, 24),
      new THREE9.MeshBasicMaterial({ color: 16772542, transparent: true, opacity: 0.32, fog: false, depthWrite: false })
    );
    const halo2 = new THREE9.Mesh(
      new THREE9.CircleGeometry(175, 24),
      new THREE9.MeshBasicMaterial({ color: 16771504, transparent: true, opacity: 0.13, fog: false, depthWrite: false })
    );
    sunGroup.add(halo2, halo1, core);
    sunGroup.position.copy(SUN_DIR).multiplyScalar(1250);
    sunGroup.lookAt(0, 0, 0);
  }
  scene2.add(sunGroup);
  const moonGroup = new THREE9.Group();
  const moonMats = [];
  {
    const mkMoonMat = (color, base) => {
      const m = new THREE9.MeshBasicMaterial({ color, transparent: true, opacity: 0, fog: false, depthWrite: false });
      m.userData.baseOpacity = base;
      moonMats.push(m);
      return m;
    };
    const core = new THREE9.Mesh(new THREE9.CircleGeometry(46, 28), mkMoonMat(15660282, 0.98));
    core.renderOrder = 3;
    const seaMat = mkMoonMat(5859452, 0.82);
    for (const [mx, my, mr] of [[-12, 10, 13], [10, -4, 9.5], [2, -13, 8]]) {
      const sea = new THREE9.Mesh(new THREE9.CircleGeometry(mr, 16), seaMat);
      sea.position.set(mx, my, 0.05);
      sea.renderOrder = 4;
      moonGroup.add(sea);
    }
    const halo1 = new THREE9.Mesh(new THREE9.CircleGeometry(92, 28), mkMoonMat(13162732, 0.24));
    const halo2 = new THREE9.Mesh(new THREE9.CircleGeometry(165, 28), mkMoonMat(12373996, 0.09));
    halo1.position.z = -0.1;
    halo2.position.z = -0.2;
    halo1.renderOrder = 2;
    halo2.renderOrder = 1;
    moonGroup.add(halo2, halo1, core);
    moonGroup.visible = false;
  }
  scene2.add(moonGroup);
  const starsMat = new THREE9.PointsMaterial({
    color: 16777215,
    size: 2.4,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE9.AdditiveBlending,
    fog: false,
    vertexColors: true
  });
  const milkyMat = new THREE9.PointsMaterial({
    color: 14674166,
    size: 3.4,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE9.AdditiveBlending,
    fog: false,
    vertexColors: true
  });
  const stars = (() => {
    const N = 900, R = 1400;
    const pos2 = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const dir = new THREE9.Vector3();
    let placed = 0;
    while (placed < N) {
      do {
        dir.set(Math.random() * 2 - 1, Math.random(), Math.random() * 2 - 1);
      } while (dir.lengthSq() > 1 || dir.y < 0.05);
      dir.normalize();
      if (dir.y < 0.04) continue;
      const bright = 0.3 + Math.random() * 0.7;
      const warm = Math.random();
      pos2[placed * 3] = dir.x * R;
      pos2[placed * 3 + 1] = dir.y * R;
      pos2[placed * 3 + 2] = dir.z * R;
      col[placed * 3] = bright * (warm > 0.85 ? 1 : 0.86 + Math.random() * 0.14);
      col[placed * 3 + 1] = bright * 0.92;
      col[placed * 3 + 2] = bright * (warm < 0.12 ? 1 : 0.82 + Math.random() * 0.18);
      placed++;
    }
    const geo2 = new THREE9.BufferGeometry();
    geo2.setAttribute("position", new THREE9.BufferAttribute(pos2, 3));
    geo2.setAttribute("color", new THREE9.BufferAttribute(col, 3));
    const pts = new THREE9.Points(geo2, starsMat);
    pts.frustumCulled = false;
    pts.renderOrder = -99;
    pts.visible = false;
    return pts;
  })();
  scene2.add(stars);
  const milky = (() => {
    const MILKY = 620, R = 1400;
    const pos2 = new Float32Array(MILKY * 3);
    const col = new Float32Array(MILKY * 3);
    const dir = new THREE9.Vector3();
    const bandN = new THREE9.Vector3(0.55, 0.35, 0.75).normalize();
    const bandU = new THREE9.Vector3(1, 0, 0).cross(bandN).normalize();
    const bandV = new THREE9.Vector3().crossVectors(bandN, bandU);
    let placed = 0;
    while (placed < MILKY) {
      const t = Math.random() * Math.PI * 2;
      const off = (Math.random() + Math.random() + Math.random() - 1.5) * 0.13;
      dir.copy(bandU).multiplyScalar(Math.cos(t)).addScaledVector(bandV, Math.sin(t)).addScaledVector(bandN, off).normalize();
      if (dir.y < 0.04) continue;
      const bright = 0.2 + Math.random() * 0.28;
      pos2[placed * 3] = dir.x * R;
      pos2[placed * 3 + 1] = dir.y * R;
      pos2[placed * 3 + 2] = dir.z * R;
      col[placed * 3] = bright;
      col[placed * 3 + 1] = bright * 0.95;
      col[placed * 3 + 2] = bright;
      placed++;
    }
    const geo2 = new THREE9.BufferGeometry();
    geo2.setAttribute("position", new THREE9.BufferAttribute(pos2, 3));
    geo2.setAttribute("color", new THREE9.BufferAttribute(col, 3));
    const pts = new THREE9.Points(geo2, milkyMat);
    pts.frustumCulled = false;
    pts.renderOrder = -98;
    pts.visible = false;
    return pts;
  })();
  scene2.add(milky);
  const aurora = new THREE9.Group();
  const auroraMats = [];
  const auroraTexs = [];
  {
    const mkAuroraTex = (seed) => {
      const cv = document.createElement("canvas");
      cv.width = 1024;
      cv.height = 512;
      const g = cv.getContext("2d");
      const grad = g.createLinearGradient(0, 512, 0, 0);
      grad.addColorStop(0, "rgba(40,255,110,0)");
      grad.addColorStop(0.05, "rgba(70,255,120,0.60)");
      grad.addColorStop(0.14, "rgba(80,240,190,0.42)");
      grad.addColorStop(0.45, "rgba(90,190,240,0.22)");
      grad.addColorStop(0.8, "rgba(120,120,255,0.14)");
      grad.addColorStop(1, "rgba(150,130,255,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 1024, 512);
      g.globalCompositeOperation = "lighter";
      let s = seed % 2147483647;
      if (s <= 0) s = 1;
      const rnd2 = () => {
        s = s * 16807 % 2147483647;
        return s / 2147483647;
      };
      for (let i = 0; i < 96; i++) {
        const x = rnd2() * 1024;
        const w = 4 + rnd2() * 22;
        const a = 0.1 + rnd2() * 0.3;
        for (const xx of [x, x - 1024, x + 1024]) {
          const rg = g.createLinearGradient(0, 512, 0, 0);
          rg.addColorStop(0, `rgba(170,255,200,${a.toFixed(3)})`);
          rg.addColorStop(0.1, `rgba(50,255,140,${a.toFixed(3)})`);
          rg.addColorStop(0.55, `rgba(70,210,200,${(a * 0.4).toFixed(3)})`);
          rg.addColorStop(1, "rgba(110,110,255,0)");
          g.fillStyle = rg;
          g.fillRect(xx - w / 2, 0, w, 512);
        }
      }
      g.globalCompositeOperation = "destination-out";
      g.beginPath();
      g.moveTo(0, 512);
      for (let x = 0; x <= 1024; x += 16) {
        const y = 500 - Math.sin(x / 1024 * Math.PI * 4 + seed) * 9 - Math.sin(x / 1024 * Math.PI * 9) * 5;
        g.lineTo(x, y);
      }
      g.lineTo(1024, 512);
      g.closePath();
      g.fill();
      const tex = new THREE9.CanvasTexture(cv);
      tex.wrapS = THREE9.RepeatWrapping;
      tex.anisotropy = 2;
      return tex;
    };
    const mkArc = (tex, radius, height, yMid, thetaLen, rotY, base) => {
      const mat = new THREE9.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0,
        blending: THREE9.AdditiveBlending,
        depthWrite: false,
        fog: false,
        side: THREE9.DoubleSide
      });
      mat.userData.base = base;
      const geo2 = new THREE9.CylinderGeometry(
        radius,
        radius,
        height,
        48,
        1,
        true,
        Math.PI - thetaLen / 2,
        thetaLen
      );
      const mesh = new THREE9.Mesh(geo2, mat);
      mesh.position.y = yMid;
      mesh.rotation.y = rotY;
      mesh.frustumCulled = false;
      mesh.renderOrder = -96;
      auroraMats.push(mat);
      auroraTexs.push(tex);
      aurora.add(mesh);
    };
    mkArc(mkAuroraTex(11), 900, 480, 400, 2.6, 0, 0.85);
    mkArc(mkAuroraTex(97), 800, 360, 330, 1.8, 0.42, 0.55);
    aurora.visible = false;
    scene2.add(aurora);
  }
  const meteorPool = [];
  {
    const cv = document.createElement("canvas");
    cv.width = 128;
    cv.height = 16;
    const g = cv.getContext("2d");
    const grad = g.createLinearGradient(0, 0, 128, 0);
    grad.addColorStop(0, "rgba(120,200,255,0)");
    grad.addColorStop(0.55, "rgba(160,220,255,0.55)");
    grad.addColorStop(0.9, "rgba(255,255,255,0.95)");
    grad.addColorStop(1, "rgba(255,255,255,1)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 16);
    const tex = new THREE9.CanvasTexture(cv);
    const geo2 = new THREE9.PlaneGeometry(110, 5);
    for (let i = 0; i < 3; i++) {
      const mat = new THREE9.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0,
        blending: THREE9.AdditiveBlending,
        depthWrite: false,
        fog: false,
        side: THREE9.DoubleSide
      });
      const mesh = new THREE9.Mesh(geo2, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = -94;
      mesh.visible = false;
      meteorPool.push({ mesh, mat, start: new THREE9.Vector3(), end: new THREE9.Vector3(), life: 1, t: 1 });
    }
  }
  const fireflies = [];
  {
    const FF_AT = [
      [-180, -160, 34],
      // ЛУГОВОЕ (деревня + поле спуска «СТРЕЛА»)
      [120, 490, 30],
      // ПАРК «ЛУЧ»
      [145, 178, 26]
      // САНАТОРИЙ «СОСНОВЫЙ» (луг у бухты)
    ];
    const rnd2 = Math.random;
    let ci = 0;
    for (const [cx, cz, r] of FF_AT) {
      const N = 64;
      const pos2 = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) {
        const a = rnd2() * Math.PI * 2;
        const d = Math.sqrt(rnd2()) * r;
        const x = cx + Math.cos(a) * d;
        const z = cz + Math.sin(a) * d;
        pos2[i * 3] = x;
        pos2[i * 3 + 1] = terrainHeight(x, z) + 0.5 + rnd2() * 1.7;
        pos2[i * 3 + 2] = z;
      }
      const geo2 = new THREE9.BufferGeometry();
      geo2.setAttribute("position", new THREE9.BufferAttribute(pos2, 3));
      const mat = new THREE9.PointsMaterial({
        color: 14221216,
        size: 0.34,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE9.AdditiveBlending
      });
      const pts = new THREE9.Points(geo2, mat);
      pts.frustumCulled = false;
      pts.renderOrder = -93;
      pts.visible = false;
      fireflies.push({ pts, mat, phase: ci * 2.1, speed: 1.3 + ci * 0.4 });
      scene2.add(pts);
      ci++;
    }
  }
  const clouds = new THREE9.Group();
  const cloudMat = new THREE9.MeshLambertMaterial({ color: 16185594, transparent: true, opacity: 0.88 });
  {
    const puffGeo = new THREE9.SphereGeometry(1, 8, 6);
    for (let i = 0; i < 14; i++) {
      const blob = new THREE9.Group();
      const n = 3 + Math.floor(Math.random() * 3);
      const parts = [];
      for (let j = 0; j < n; j++) {
        const s = 16 + Math.random() * 30;
        const cg = puffGeo.clone();
        cg.scale(s, s * 0.42, s * 0.75);
        cg.translate((Math.random() - 0.5) * 70, (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 46);
        parts.push(cg);
      }
      const blobMesh = new THREE9.Mesh(mergeGeometries2(parts, false), cloudMat);
      blob.add(blobMesh);
      blob.position.set((Math.random() - 0.5) * 2400, 240 + Math.random() * 110, (Math.random() - 0.5) * 2400);
      blob.userData.speed = 2 + Math.random() * 3.5;
      clouds.add(blob);
    }
    scene2.add(clouds);
  }
  detectBridges(towns);
  buildBridges(staticRoot, colliders, hi);
  const birds = [];
  {
  }
  const roads = new THREE9.Group();
  const roadMat = new THREE9.MeshLambertMaterial({ color: 5591103 });
  const roadMat2 = new THREE9.MeshLambertMaterial({ color: 6117450 });
  applyWorldTexture(roadMat, loadPhotoTexture("asphalt_diff.webp", makeConcreteTexture), 0.3, 0.4, "xz");
  applyWorldTexture(roadMat2, loadPhotoTexture("asphalt_cracked_diff.webp", makeConcreteTexture), 0.34, 0.45, "xz");
  const dashGeo = new THREE9.PlaneGeometry(2.6, 0.3);
  dashGeo.rotateX(-Math.PI / 2);
  const dashMat = new THREE9.MeshLambertMaterial({ color: 12893608 });
  let roadLift = 0.06;
  function roadYAt(x, z) {
    return roadSurfaceY(x, z) ?? terrainHeight(x, z) + roadLift;
  }
  function addRoadPlate(x0, z0, x1, z1, alt) {
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.hypot(dx, dz) || 1e-6;
    const px = -dz / len, pz = dx / len;
    const HW = 3.5;
    const ax = x0 - px * HW, az = z0 - pz * HW;
    const bx = x0 + px * HW, bz = z0 + pz * HW;
    const cx = x1 + px * HW, cz = z1 + pz * HW;
    const ex = x1 - px * HW, ez = z1 - pz * HW;
    const yA = roadYAt(x0, z0), yB = yA;
    const yC = roadYAt(x1, z1), yE = yC;
    const g = new THREE9.BufferGeometry();
    const pos2 = new Float32Array([
      ax,
      yA,
      az,
      bx,
      yB,
      bz,
      cx,
      yC,
      cz,
      ax,
      yA,
      az,
      cx,
      yC,
      cz,
      ex,
      yE,
      ez
    ]);
    g.setAttribute("position", new THREE9.BufferAttribute(pos2, 3));
    const d1 = new THREE9.Vector3(cx - ax, (yC + yE - yA - yB) / 2, cz - az);
    const d2 = new THREE9.Vector3(bx - ax, yB - yA, bz - az);
    const nrm = new THREE9.Vector3().crossVectors(d1, d2).normalize();
    if (nrm.y < 0) nrm.multiplyScalar(-1);
    const na = new Float32Array(18);
    for (let i = 0; i < 6; i++) {
      na[i * 3] = nrm.x;
      na[i * 3 + 1] = nrm.y;
      na[i * 3 + 2] = nrm.z;
    }
    g.setAttribute("normal", new THREE9.BufferAttribute(na, 3));
    const mid = new THREE9.Mesh(g, alt ? roadMat2 : roadMat);
    mid.receiveShadow = hi;
    staticRoot.add(mid);
  }
  ROAD_LINKS.forEach(([ai, bi], linkIdx) => {
    roadLift = 0.06 + linkIdx % 6 * 5e-3;
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.max(2, Math.ceil(len / 3.5));
    const ux = (b.x - a.x) / n, uz = (b.z - a.z) / n;
    for (let i = 0; i < n; i++) {
      const x0 = a.x + ux * i, z0 = a.z + uz * i;
      const x1 = a.x + ux * (i + 1), z1 = a.z + uz * (i + 1);
      addRoadPlate(x0, z0, x1, z1, i % 2 === 0);
    }
    const nd = Math.max(1, Math.round(len / 7));
    const dirYaw = -Math.atan2(b.z - a.z, b.x - a.x);
    const pAt = (ss) => [a.x + (b.x - a.x) * (ss / len), a.z + (b.z - a.z) * (ss / len)];
    for (let i = 0; i < nd; i++) {
      const s = (i + 0.5) * (len / nd);
      const sA = Math.max(0, s - 3.5), sB = Math.min(len, s + 3.5);
      const [axp, azp] = pAt(sA), [bxp, bzp] = pAt(sB);
      const yA = roadYAt(axp, azp), yB = roadYAt(bxp, bzp);
      const dashTilt = Math.atan2(yB - yA, sB - sA);
      const [dx2, dz2] = pAt(s);
      const dash = new THREE9.Mesh(dashGeo, dashMat);
      dash.position.set(dx2, roadYAt(dx2, dz2) + 0.03, dz2);
      dash.rotation.set(0, dirYaw, dashTilt);
      staticRoot.add(dash);
    }
  });
  scene2.add(roads);
  const SIGN_COLS = 16, SIGN_ROWS = 16, CELL_PW = 256, CELL_PH = 128;
  const signCanvas = document.createElement("canvas");
  signCanvas.width = SIGN_COLS * CELL_PW;
  signCanvas.height = SIGN_ROWS * CELL_PH;
  const sgc = signCanvas.getContext("2d");
  sgc.fillStyle = "#15508a";
  sgc.fillRect(0, 0, signCanvas.width, signCanvas.height);
  let signCellIdx = 0;
  const signTex = new THREE9.CanvasTexture(signCanvas);
  signTex.anisotropy = 8;
  signTex.colorSpace = THREE9.SRGBColorSpace;
  const signMat = new THREE9.MeshBasicMaterial({ map: signTex, alphaTest: 0.35 });
  const signPoleMat = lam(9080982);
  const signPoleGeo = new THREE9.CylinderGeometry(0.05, 0.06, 2.6, 6);
  const SHORT_NAMES = [
    "\u041A\u0410\u041C\u0415\u041D\u041A\u0410",
    "\u041F\u0420\u0418\u041C\u041E\u0420\u0421\u041A",
    "\u0414\u0423\u0411\u041A\u0418",
    "\u0416\u0415\u041B\u0415\u0417\u041D\u041E\u0413\u041E\u0420\u0421\u041A",
    "\u0426\u0415\u041D\u0422\u0420\u0410\u041B\u042C\u041D\u042B\u0419",
    "\u0417\u0410\u0420\u0415\u0427\u042C\u0415",
    "\u0411\u0410\u0417\u0410 \xAB\u0429\u0418\u0422\xBB",
    "\u041B\u0423\u0413\u041E\u0412\u041E\u0415",
    "\u041B\u0415\u0421\u041D\u0410\u042F",
    "\u041F\u041E\u0420\u0422 \xAB\u0417\u0410\u0422\u041E\u041D\xBB",
    "\u0421\u0422\u0410\u0420\u042B\u0419 \u0424\u041E\u0420\u0422",
    "\u0413\u041E\u0420\u0418\u0417\u041E\u041D\u0422",
    "\u0411\u0415\u0420\u0401\u0417\u0410",
    "\u041C\u0410\u042F\u041A \xAB\u0420\u0423\u041C\u0411\xBB",
    "\u041F\u041E\u041B\u0414\u0415\u041D\u042C",
    "\u0413\u041B\u0423\u0411\u0418\u041D\u0410",
    "\u0417\u0415\u041D\u0418\u0422",
    "\u0421\u041E\u0421\u041D\u041E\u0412\u042B\u0419",
    "\u0412\u0415\u0422\u0420\u041E\u041F\u0410\u0420\u041A",
    // v33 БАГФИКС (найден VLM-дефектовкой на знаке Р-20): массивы
    // отстали от TOWNS_LAYOUT — на пикетном столбике трассы к
    // тюрьме рисовались «Р-1» (fallback!) и буквально «undefined»
    "\u0422\u042E\u0420\u042C\u041C\u0410 \xAB\u042E\u0416\u041D\u0410\u042F\xBB",
    "\u0410\u0420\u0422\u0415\u0417\u0418\u0410\u041D",
    // v44: парк — короткое имя для щита Р-21 (влезает в шапку)
    "\u041F\u0410\u0420\u041A \xAB\u041B\u0423\u0427\xBB",
    // v54: выравнивание до 24 записей (метео #22 не имела короткого
    // имени — v33-класс бага «undefined» на щитах) + промысел #23
    "\u0412\u0415\u0415\u0420",
    "\u0412\u042B\u041C\u041F\u0415\u041B",
    // v55: ГЭС #24 (щиты у машинного зала и пирса)
    "\u041F\u0420\u0418\u041B\u0418\u0412"
  ];
  const ROUTE_NUMS = [
    "\u0420-1",
    "\u0420-2",
    "\u0420-3",
    "\u0420-4",
    "\u0420-5",
    "\u0420-6",
    "\u0420-7",
    "\u0420-8",
    "\u0420-9",
    "\u0420-10",
    "\u0420-11",
    "\u0420-12",
    "\u0420-13",
    "\u0420-14",
    "\u0420-15",
    "\u0420-16",
    "\u0420-17",
    "\u0420-18",
    "\u0420-19",
    "\u0420-20",
    // v33 БАГФИКС: трасса тюрьмы (v31) рисовала «Р-1»
    "\u0420-21",
    // v44: трасса парка «ЛУЧ»
    "\u0420-22"
  ];
  const m4s = new THREE9.Matrix4();
  function textPanel(wWorld, hWorld, paint, padL = 0, padR = 0) {
    const geo0 = new THREE9.PlaneGeometry(wWorld, hWorld);
    const idx = signCellIdx++;
    if (idx >= SIGN_COLS * SIGN_ROWS) {
      console.warn(`[world] \u0430\u0442\u043B\u0430\u0441 \u0437\u043D\u0430\u043A\u043E\u0432 \u043F\u0435\u0440\u0435\u043F\u043E\u043B\u043D\u0435\u043D (${SIGN_COLS * SIGN_ROWS} \u044F\u0447\u0435\u0435\u043A) \u2014 \u0442\u0430\u0431\u043B\u0438\u0447\u043A\u0430 \u0431\u0435\u0437 \u0442\u0435\u043A\u0441\u0442\u0430`);
      return new THREE9.Mesh(geo0, lam(1396874));
    }
    const col = idx % SIGN_COLS, row = Math.floor(idx / SIGN_COLS);
    sgc.save();
    sgc.beginPath();
    sgc.rect(col * CELL_PW, row * CELL_PH, CELL_PW, CELL_PH);
    sgc.clip();
    sgc.translate(col * CELL_PW, row * CELL_PH);
    paint(sgc, CELL_PW, CELL_PH);
    sgc.restore();
    const px0 = col * CELL_PW + 3 + padL;
    const px1 = (col + 1) * CELL_PW - 3 - padR;
    const py0 = row * CELL_PH + 3;
    const py1 = (row + 1) * CELL_PH - 3;
    const u0 = px0 / signCanvas.width, u1 = px1 / signCanvas.width;
    const v1 = 1 - py0 / signCanvas.height, v0 = 1 - py1 / signCanvas.height;
    geo0.setAttribute("uv", new THREE9.Float32BufferAttribute([u0, v1, u1, v1, u0, v0, u1, v0], 2));
    return new THREE9.Mesh(geo0, signMat);
  }
  function addDirectionSign(x, z, rotY, route, dest, distM) {
    const y = meshHeight(x, z) + 0.12;
    if (y < 1.6) return;
    const g = new THREE9.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const W = 3.4, H = 1.7;
    for (const px of [-W / 2 + 0.3, W / 2 - 0.3]) {
      const pole = new THREE9.Mesh(signPoleGeo, signPoleMat);
      pole.position.set(px, 1.3, 0);
      pole.castShadow = hi;
      g.add(pole);
    }
    const panel = textPanel(W, H, (gc, w, h) => {
      gc.fillStyle = "#1a7a3a";
      gc.fillRect(0, 0, w, h);
      gc.strokeStyle = "#ffffff";
      gc.lineWidth = 6;
      gc.strokeRect(6, 6, w - 12, h - 12);
      gc.fillStyle = "#ffffff";
      gc.fillRect(14, 14, 64, 30);
      gc.fillStyle = "#b02020";
      gc.font = "bold 20px Arial";
      gc.textAlign = "center";
      gc.textBaseline = "middle";
      gc.fillText(route, 46, 30);
      gc.fillStyle = "#ffffff";
      gc.font = "bold 24px Arial";
      gc.textAlign = "left";
      gc.fillText(dest, 90, 30);
      gc.font = "bold 19px Arial";
      gc.textAlign = "right";
      gc.fillText(`${distM} \u043C`, w - 16, 30);
      gc.fillStyle = "#ffe066";
      gc.beginPath();
      gc.moveTo(w / 2 - 13, h - 22);
      gc.lineTo(w / 2 + 13, h - 22);
      gc.lineTo(w / 2, h - 48);
      gc.closePath();
      gc.fill();
      gc.font = "bold 15px Arial";
      gc.textAlign = "center";
      gc.fillStyle = "#dfe8df";
      gc.fillText("\u041E\u0421\u0422\u041E\u0420\u041E\u0416\u041D\u041E: \u0412\u041E\u0418\u041D\u0421\u041A\u0418\u0415 \u041A\u041E\u041B\u041E\u041D\u041D\u042B", w / 2, h - 13);
    });
    panel.position.set(0, 2.15, 0.06);
    g.add(panel);
    const back = new THREE9.Mesh(new THREE9.PlaneGeometry(W, H), lam(10133670));
    back.position.set(0, 2.15, -0.06);
    back.rotation.y = Math.PI;
    g.add(back);
    staticRoot.add(g);
    colliders.push({ kind: "cylinder", cx: x, cz: z, y0: y, y1: y + 2.8, r: 0.14 });
  }
  function addTownSign(x, z, rotY, name, kind) {
    const y = meshHeight(x, z) + 0.12;
    if (y < 1.6) return;
    const g = new THREE9.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const W = 4, H = 2;
    for (const px of [-W / 2 + 0.3, W / 2 - 0.3]) {
      const pole = new THREE9.Mesh(new THREE9.CylinderGeometry(0.05, 0.06, 2.9, 6), signPoleMat);
      pole.position.set(px, 1.45, 0);
      pole.castShadow = hi;
      g.add(pole);
    }
    const panel = textPanel(W, H, (gc, w, h) => {
      gc.fillStyle = "#15508a";
      gc.fillRect(0, 0, w, h);
      gc.strokeStyle = "#ffffff";
      gc.lineWidth = 6;
      gc.strokeRect(6, 6, w - 12, h - 12);
      gc.fillStyle = "#ffd84d";
      gc.font = "bold 16px Arial";
      gc.textAlign = "center";
      gc.textBaseline = "middle";
      gc.fillText(
        kind === "military" ? "\u0420\u0415\u0416\u0418\u041C\u041D\u0410\u042F \u0422\u0415\u0420\u0420\u0418\u0422\u041E\u0420\u0418\u042F" : kind === "radio" ? "\u041E\u0411\u042A\u0415\u041A\u0422 \u0421\u0412\u042F\u0417\u0418 \xB7 \u041E\u0413\u0420\u0410\u041D\u0418\u0427\u0415\u041D \u0414\u041E\u0421\u0422\u0423\u041F" : kind === "ruins" ? "\u041E\u0411\u042A\u0415\u041A\u0422 \u041A\u0423\u041B\u042C\u0422\u0423\u0420\u041D\u041E\u0413\u041E \u041D\u0410\u0421\u041B\u0415\u0414\u0418\u042F" : kind === "port" ? "\u041C\u041E\u0420\u0421\u041A\u041E\u0419 \u041F\u041E\u0420\u0422" : kind === "airstrip" ? "\u0412\u041E\u0415\u041D\u041D\u042B\u0419 \u0410\u042D\u0420\u041E\u0414\u0420\u041E\u041C" : kind === "quarry" ? "\u041D\u0415\u0420\u0410\u0411\u041E\u0427\u0410\u042F \u0412\u042B\u0420\u0410\u0411\u041E\u0422\u041A\u0410" : kind === "windfarm" ? "\u0412\u0415\u0422\u0420\u041E\u042D\u041D\u0415\u0420\u0413\u0415\u0422\u0418\u0427\u0415\u0421\u041A\u0418\u0419 \u041F\u0410\u0420\u041A" : kind === "prison" ? "\u0418\u0421\u041F\u0420\u0410\u0412\u0418\u0422\u0415\u041B\u042C\u041D\u0410\u042F \u041A\u041E\u041B\u041E\u041D\u0418\u042F \xB7 \u0420\u0415\u0416\u0418\u041C\u041D\u042B\u0419 \u041E\u0411\u042A\u0415\u041A\u0422" : kind === "park" ? "\u041F\u0410\u0420\u041A \u041A\u0423\u041B\u042C\u0422\u0423\u0420\u042B \u0418 \u041E\u0422\u0414\u042B\u0425\u0410" : kind === "oilfield" ? "\u041D\u0415\u0424\u0422\u0415\u0413\u0410\u0417\u041E\u0412\u042B\u0419 \u041F\u0420\u041E\u041C\u042B\u0421\u0415\u041B \xB7 \u041E\u041F\u0410\u0421\u041D\u041E: \u0413\u0410\u0417" : kind === "junkyard" ? "\u041F\u0420\u0418\u0401\u041C \u041B\u041E\u041C\u0410 \xB7 9:00\u201317:00" : "\u041D\u0410\u0421\u0415\u041B\u0401\u041D\u041D\u042B\u0419 \u041F\u0423\u041D\u041A\u0422",
        w / 2,
        24
      );
      gc.fillStyle = "#ffffff";
      gc.font = "bold 30px Arial";
      gc.fillText(name, w / 2, 62);
      gc.font = "bold 15px Arial";
      gc.fillStyle = "#a8c4e0";
      gc.fillText("\u0421\u041A\u041E\u0420\u041E\u0421\u0422\u042C 60 \xB7 \u041F\u0420\u0418\u0421\u0422\u0401\u0413\u041D\u0418\u0422\u0415 \u0420\u0415\u041C\u041D\u0418", w / 2, h - 22);
    });
    panel.position.set(0, 2.3, 0.06);
    g.add(panel);
    const back = new THREE9.Mesh(new THREE9.PlaneGeometry(W, H), lam(10133670));
    back.position.set(0, 2.3, -0.06);
    back.rotation.y = Math.PI;
    g.add(back);
    staticRoot.add(g);
    colliders.push({ kind: "cylinder", cx: x, cz: z, y0: y, y1: y + 3, r: 0.14 });
  }
  function addSpeedSign(x, z, rotY, limit) {
    const y = meshHeight(x, z) + 0.12;
    if (y < 1.6) return;
    const pole = new THREE9.Mesh(new THREE9.CylinderGeometry(0.04, 0.05, 2.3, 6), signPoleMat);
    pole.position.set(x, y + 1.15, z);
    pole.castShadow = hi;
    staticRoot.add(pole);
    const panel = textPanel(1.15, 1.15, (gc, w, h) => {
      gc.clearRect(0, 0, w, h);
      const cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2 - 4;
      gc.fillStyle = "#ffffff";
      gc.beginPath();
      gc.arc(cx, cy, r, 0, Math.PI * 2);
      gc.fill();
      gc.strokeStyle = "#c81e1e";
      gc.lineWidth = 17;
      gc.beginPath();
      gc.arc(cx, cy, r - 8, 0, Math.PI * 2);
      gc.stroke();
      gc.fillStyle = "#111111";
      gc.font = "bold 52px Arial";
      gc.textAlign = "center";
      gc.textBaseline = "middle";
      gc.fillText(String(limit), cx, cy + 2);
    }, 56, 56);
    panel.position.set(x, y + 2.1, z);
    panel.rotation.y = rotY;
    staticRoot.add(panel);
    const back = new THREE9.Mesh(new THREE9.CircleGeometry(0.52, 20), lam(10133670));
    back.position.set(x, y + 2.1, z);
    back.rotation.y = rotY + Math.PI;
    staticRoot.add(back);
    colliders.push({ kind: "cylinder", cx: x, cz: z, y0: y, y1: y + 2.4, r: 0.1 });
  }
  const round50 = (v) => Math.max(50, Math.round(v / 50) * 50);
  function findDryT(ai, bi, tPref) {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi];
    const abx = b.x - a.x, abz = b.z - a.z;
    for (let d = 0; d <= 0.45; d += 0.03) {
      const cand = d === 0 ? [tPref] : [tPref - d, tPref + d];
      for (const t of cand) {
        const tt = Math.max(0.03, Math.min(0.97, t));
        if (meshHeight(a.x + abx * tt, a.z + abz * tt) > 2.2) return tt;
      }
    }
    return null;
  }
  ROAD_LINKS.forEach(([ai, bi], k) => {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi];
    const abx = b.x - a.x, abz = b.z - a.z;
    const len = Math.hypot(abx, abz);
    const ux = abx / len, uz = abz / len;
    const perpX = -uz, perpZ = ux;
    const route = ROUTE_NUMS[k] ?? "\u0420-1";
    {
      const t = findDryT(ai, bi, 0.8);
      if (t !== null) {
        const x = a.x + abx * t + perpX * -6.4;
        const z = a.z + abz * t + perpZ * -6.4;
        addDirectionSign(x, z, Math.atan2(-ux, -uz), route, SHORT_NAMES[bi], round50(len * (1 - t)));
      }
    }
    {
      const t = findDryT(ai, bi, 0.2);
      if (t !== null) {
        const x = a.x + abx * t + perpX * 6.4;
        const z = a.z + abz * t + perpZ * 6.4;
        addDirectionSign(x, z, Math.atan2(ux, uz), route, SHORT_NAMES[ai], round50(len * t));
      }
    }
  });
  for (let j = 0; j < TOWNS_LAYOUT.length; j++) {
    const town = TOWNS_LAYOUT[j];
    const link = ROAD_LINKS.find(([ai, bi]) => ai === j || bi === j);
    if (!link) continue;
    const other = link[0] === j ? TOWNS_LAYOUT[link[1]] : TOWNS_LAYOUT[link[0]];
    const dx = other.x - town.x, dz = other.z - town.z;
    const len = Math.hypot(dx, dz);
    const ux = dx / len, uz = dz / len;
    const rotY = Math.atan2(ux, uz);
    const tTown = (town.radius + 22) / len;
    const px = town.x + dx * tTown - uz * 6.4;
    const pz = town.z + dz * tTown + ux * 6.4;
    addTownSign(px, pz, rotY, SHORT_NAMES[j], town.kind);
    const t60 = (town.radius + 52) / len;
    addSpeedSign(town.x + dx * t60 - uz * 5.2, town.z + dz * t60 + ux * 5.2, rotY, 60);
  }
  function addBridgeSign(x, z, rotY, bridge) {
    const y = meshHeight(x, z) + 0.12;
    if (y < 1.6) return;
    const g = new THREE9.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const W = 3.6, H = 1.7;
    for (const px of [-W / 2 + 0.3, W / 2 - 0.3]) {
      const pole = new THREE9.Mesh(signPoleGeo, signPoleMat);
      pole.position.set(px, 1.3, 0);
      pole.castShadow = hi;
      g.add(pole);
    }
    const lenM = Math.round(bridge.len / 10) * 10;
    const panel = textPanel(W, H, (gc, w, h) => {
      gc.fillStyle = "#15508a";
      gc.fillRect(0, 0, w, h);
      gc.strokeStyle = "#ffffff";
      gc.lineWidth = 6;
      gc.strokeRect(6, 6, w - 12, h - 12);
      gc.fillStyle = "#ffffff";
      gc.textAlign = "center";
      gc.textBaseline = "middle";
      gc.font = "bold 21px Arial";
      gc.fillText("\u041C\u041E\u0421\u0422", w / 2, 26);
      gc.font = "bold 30px Arial";
      gc.fillText(`\xAB${bridge.name.replace(" \u041C\u041E\u0421\u0422", "")}\xBB`, w / 2, 62);
      gc.font = "bold 19px Arial";
      gc.fillStyle = "#cfe2f5";
      gc.fillText(`${bridge.route} \xB7 \u0414\u041B\u0418\u041D\u0410 ${lenM} \u041C`, w / 2, 98);
    });
    panel.position.set(0, 1.95, 0);
    g.add(panel);
    staticRoot.add(g);
    colliders.push({ kind: "cylinder", cx: x, cz: z, y0: y, y1: y + 2.6, r: 0.12 });
  }
  for (const b of BRIDGES) {
    for (const end of [0, 1]) {
      for (let off = 9; off <= 45; off += 6) {
        const s = end === 0 ? off : b.len - off;
        const sx = b.x0 + b.ux * s - b.uz * 6.6;
        const sz = b.z0 + b.uz * s + b.ux * 6.6;
        if (meshHeight(sx, sz) < 1.7) continue;
        addBridgeSign(sx, sz, end === 0 ? Math.atan2(-b.ux, -b.uz) : Math.atan2(b.ux, b.uz), b);
        break;
      }
    }
  }
  {
    const STEP = 65;
    let postCount = 0;
    for (const [ai, bi] of ROAD_LINKS) {
      const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi];
      postCount += Math.floor(Math.hypot(b.x - a.x, b.z - a.z) / STEP) * 2;
    }
    const postGeo2 = new THREE9.BoxGeometry(0.16, 1, 0.16);
    const capGeo = new THREE9.BoxGeometry(0.2, 0.14, 0.2);
    const posts = new THREE9.InstancedMesh(postGeo2, lam(15790057), postCount);
    const caps = new THREE9.InstancedMesh(capGeo, lam(12595240, { emissive: 5246992 }), postCount);
    let pi = 0;
    for (const [ai, bi] of ROAD_LINKS) {
      const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi];
      const abx = b.x - a.x, abz = b.z - a.z;
      const len = Math.hypot(abx, abz);
      const n = Math.floor(len / STEP);
      if (n < 1) continue;
      const px = -abz / len, pz = abx / len;
      for (let i = 1; i <= n; i++) {
        const t = (i - 0.5) / n;
        const bx = a.x + abx * t, bz = a.z + abz * t;
        for (const s of [-5.2, 5.2]) {
          const x = bx + px * s, z = bz + pz * s;
          const y = meshHeight(x, z) + 0.1;
          if (y < 1.7) continue;
          if (pi >= postCount) break;
          m4s.makeTranslation(x, y + 0.5, z);
          posts.setMatrixAt(pi, m4s);
          m4s.makeTranslation(x, y + 1.05, z);
          caps.setMatrixAt(pi, m4s);
          pi++;
        }
      }
    }
    posts.count = pi;
    caps.count = pi;
    posts.castShadow = false;
    scene2.add(posts);
    scene2.add(caps);
  }
  const wallMats = {
    house: new THREE9.MeshLambertMaterial({ color: 10260861 }),
    house2: new THREE9.MeshLambertMaterial({ color: 9208168 }),
    twostory: new THREE9.MeshLambertMaterial({ color: 10720888 }),
    // v281: таунхаусы — фото-белый кирпич PolyHaven (brick_white CC0)
    townhouse: applyWorldTexture(new THREE9.MeshLambertMaterial({ color: 12104360 }), loadPhotoTexture("brick_white_diff.webp", makeBrickTexture), 0.42, 0.6),
    // v281: склад — фото-оцинковка PolyHaven (metal_galvan CC0)
    warehouse: applyWorldTexture(new THREE9.MeshLambertMaterial({ color: 9411488 }), loadPhotoTexture("metal_galvan_diff.webp", makeMetalTexture), 0.5, 0.65),
    shed: new THREE9.MeshLambertMaterial({ color: 8022607 }),
    barn: new THREE9.MeshLambertMaterial({ color: 9058860 }),
    // v281: руины — фото-гофролист ржавый PolyHaven (corrugated_rust CC0)
    ruin: applyWorldTexture(new THREE9.MeshLambertMaterial({ color: 9276805 }), loadPhotoTexture("corrugated_rust_diff.webp", makeMetalTexture), 0.32, 0.6)
  };
  const roofMats = {
    house: new THREE9.MeshLambertMaterial({ color: 7035722 }),
    barn: new THREE9.MeshLambertMaterial({ color: 6044208 }),
    // v281: складская крыша — фото-рубероид PolyHaven (bitumen_roof CC0)
    warehouse: applyWorldTexture(new THREE9.MeshLambertMaterial({ color: 5659230 }), loadPhotoTexture("bitumen_roof_diff.webp", makeShingleTexture), 0.6, 0.7),
    ruin: new THREE9.MeshLambertMaterial({ color: 7171430 })
  };
  const ridgeTileMat = new THREE9.MeshLambertMaterial({ color: 8219219 });
  const winMat = new THREE9.MeshLambertMaterial({ color: 14216436, transparent: true, opacity: 0.45, depthWrite: false });
  const winMatLit = new THREE9.MeshLambertMaterial({ color: 14216436, transparent: true, opacity: 0.45, emissive: 2766916, depthWrite: false });
  const frameMat = new THREE9.MeshLambertMaterial({ color: 14209730 });
  const foundationMat = new THREE9.MeshLambertMaterial({ color: 9078136 });
  const foundationBrickMat = new THREE9.MeshLambertMaterial({ color: 7236190 });
  const chimneyBrickMat = new THREE9.MeshLambertMaterial({ color: 8151628 });
  const woodFloorMat = new THREE9.MeshLambertMaterial({ color: 9071176 });
  const concreteFloorMat = new THREE9.MeshLambertMaterial({ color: 7632763 });
  const seamMat = new THREE9.MeshLambertMaterial({ color: 7230010 });
  const boxGeo = new THREE9.BoxGeometry(1, 1, 1);
  applyWorldTexture(wallMats.house, loadPhotoTexture("plastered_wall_diff.webp", makePlasterTexture), 0.14, 0.55);
  applyWorldTexture(wallMats.house2, loadPhotoTexture("planks_diff.webp", makePlankTexture), 0.35, 0.5);
  applyWorldTexture(wallMats.twostory, loadPhotoTexture("brick_wall02_diff.webp", makeBrickTexture), 0.42, 0.62);
  applyWorldTexture(wallMats.townhouse, loadPhotoTexture("brick_wall02_diff.webp", makeBrickTexture), 0.4, 0.6);
  applyWorldTexture(wallMats.warehouse, loadPhotoTexture("corrugated_iron_diff.webp", makeMetalTexture), 0.28, 0.62);
  applyWorldTexture(wallMats.shed, loadPhotoTexture("planks_diff.webp", makePlankTexture), 0.32, 0.5);
  applyWorldTexture(wallMats.barn, loadPhotoTexture("weathered_planks_diff.webp", makePlankTexture), 0.26, 0.55);
  applyWorldTexture(wallMats.ruin, loadPhotoTexture("brick_wall02_diff.webp", makeBrickTexture), 0.4, 0.6);
  applyWorldTexture(roofMats.house, loadPhotoTexture("roof_shingle_diff.webp", makeShingleTexture), 0.35, 0.68);
  applyWorldTexture(ridgeTileMat, loadPhotoTexture("roof_shingle_diff.webp", makeShingleTexture), 0.35, 0.68);
  applyWorldTexture(roofMats.barn, loadPhotoTexture("planks_diff.webp", makePlankTexture), 0.3, 0.55);
  applyWorldTexture(roofMats.warehouse, loadPhotoTexture("corrugated_iron_diff.webp", makeMetalTexture), 0.24, 0.6);
  applyWorldTexture(roofMats.ruin, loadPhotoTexture("concrete_diff.webp", makeConcreteTexture), 0.24, 0.45);
  applyWorldTexture(foundationMat, loadPhotoTexture("concrete_diff.webp", makeConcreteTexture), 0.22, 0.5);
  applyWorldTexture(foundationBrickMat, loadPhotoTexture("brick_wall02_diff.webp", makeBrickTexture), 0.38, 0.58);
  applyWorldTexture(chimneyBrickMat, loadPhotoTexture("brick_wall02_diff.webp", makeBrickTexture), 0.18, 0.65);
  applyWorldTexture(woodFloorMat, loadPhotoTexture("planks_diff.webp", makePlankTexture), 0.34, 0.75);
  applyWorldTexture(concreteFloorMat, loadPhotoTexture("concrete_diff.webp", makeConcreteTexture), 0.26, 0.55);
  if (isWinter()) {
    ;
    woodFloorMat.__noSnow = true;
    concreteFloorMat.__noSnow = true;
  }
  function addTrim(cx, cy, cz, sx, sy, sz) {
    const m = new THREE9.Mesh(boxGeo, frameMat);
    m.scale.set(sx, sy, sz);
    m.position.set(cx, cy, cz);
    m.castShadow = hi;
    staticRoot.add(m);
  }
  function addPlankSeams(cx, cz, w, d, y) {
    const n = Math.max(2, Math.floor(d / 0.9));
    for (let i = 1; i < n; i++) {
      const z = cz - d / 2 + d / n * i;
      const seam = new THREE9.Mesh(boxGeo, seamMat);
      seam.scale.set(w, 0.02, 0.05);
      seam.position.set(cx, y, z);
      staticRoot.add(seam);
    }
  }
  function addWall(cx, cy, cz, sx, sy, sz, rotY, mat) {
    const m = new THREE9.Mesh(boxGeo, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(cx, cy, cz);
    m.rotation.y = rotY;
    m.castShadow = hi;
    m.receiveShadow = hi;
    staticRoot.add(m);
    const swap = Math.abs(Math.sin(rotY)) > 0.5;
    const hx = swap ? sz / 2 : sx / 2;
    const hz = swap ? sx / 2 : sz / 2;
    colliders.push({ kind: "box", cx, cz, y0: cy - sy / 2, y1: cy + sy / 2, hx, hz });
  }
  function addWindow(cx, cy, cz, horiz, mullions = true) {
    const frame = new THREE9.Mesh(boxGeo, frameMat);
    frame.scale.set(horiz ? 1.34 : 0.16, 1.12, horiz ? 0.16 : 1.34);
    frame.position.set(cx, cy, cz);
    staticRoot.add(frame);
    const m = new THREE9.Mesh(boxGeo, (cx + cy + cz) % 3 < 1 ? winMatLit : winMat);
    m.scale.set(horiz ? 1.12 : 0.09, 0.92, horiz ? 0.09 : 1.12);
    m.position.set(cx, cy, cz);
    staticRoot.add(m);
    const sill = new THREE9.Mesh(boxGeo, frameMat);
    sill.scale.set(horiz ? 1.46 : 0.2, 0.09, horiz ? 0.2 : 1.46);
    sill.position.set(cx, cy - 0.62, cz);
    staticRoot.add(sill);
    if (mullions) {
      const mV = new THREE9.Mesh(boxGeo, frameMat);
      mV.scale.set(horiz ? 0.09 : 0.19, 1.06, horiz ? 0.19 : 0.09);
      mV.position.set(cx, cy, cz);
      staticRoot.add(mV);
      const mH = new THREE9.Mesh(boxGeo, frameMat);
      mH.scale.set(horiz ? 1.08 : 0.19, 0.09, horiz ? 0.19 : 1.08);
      mH.position.set(cx, cy, cz);
      staticRoot.add(mH);
    }
  }
  function addWindows(b, baseY) {
    if (!hi) return;
    const floors = b.type === "twostory" || b.type === "townhouse" ? 2 : 1;
    const step = b.type === "warehouse" ? 3.4 : b.type === "townhouse" ? 1.15 : 2;
    const mullions = b.type === "house" || b.type === "twostory" || b.type === "townhouse";
    const doorOnNS = b.doorSide === 0 || b.doorSide === 2;
    const offX = doorOnNS ? Math.max(b.w / 4, 1.55) : b.w / 4;
    const offZ = !doorOnNS ? Math.max(b.d / 4, 1.55) : b.d / 4;
    for (let f = 0; f < floors; f++) {
      const y = baseY + step + f * 3.2;
      if (b.w > 5) {
        for (const dz of [-b.d / 2 - 0.19, b.d / 2 + 0.19]) {
          addWindow(b.cx - offX, y, b.cz + dz, true, mullions);
          addWindow(b.cx + offX, y, b.cz + dz, true, mullions);
        }
      }
      if (b.d > 5) {
        for (const dx of [-b.w / 2 - 0.19, b.w / 2 - 0.19]) {
          addWindow(b.cx + dx, y, b.cz - offZ, false, mullions);
          addWindow(b.cx + dx, y, b.cz + offZ, false, mullions);
        }
      }
    }
  }
  function wallWithWindowOpenings(wx, wz, horiz, wallLen, h, y0, rot, mat, winAt, winW = 1.24, winH = 1.04, winY0 = 2) {
    const T = 0.35;
    const wins = winAt.map((c) => c).filter((c) => c > winW / 2 + 0.4 && c < wallLen - winW / 2 - 0.4).sort((a, b2) => a - b2);
    if (!wins.length) {
      addWall(wx, y0 + h / 2, wz, horiz ? wallLen : T, h, horiz ? T : wallLen, rot, mat);
      return;
    }
    const edges = [0];
    for (const c of wins) {
      edges.push(c - winW / 2, c + winW / 2);
    }
    edges.push(wallLen);
    for (let e = 0; e < edges.length - 1; e += 2) {
      const a = edges[e], b2 = edges[e + 1];
      const len = b2 - a;
      if (len < 0.05) continue;
      const mid = (a + b2) / 2;
      if (horiz) addWall(wx - wallLen / 2 + mid, y0 + h / 2, wz, len, h, T, rot, mat);
      else addWall(wx, y0 + h / 2, wz - wallLen / 2 + mid, T, h, len, rot, mat);
    }
    for (const c of wins) {
      const lo = winY0, hiY = winY0 + winH;
      const hh0 = lo - 0;
      if (horiz) {
        addWall(wx - wallLen / 2 + c, y0 + hh0 / 2, wz, winW, hh0, T, rot, mat);
        const hh1 = h - hiY;
        if (hh1 > 0.05) addWall(wx - wallLen / 2 + c, y0 + hiY + hh1 / 2, wz, winW, hh1, T, rot, mat);
      } else {
        addWall(wx, y0 + hh0 / 2, wz - wallLen / 2 + c, T, hh0, winW, rot, mat);
        const hh1 = h - hiY;
        if (hh1 > 0.05) addWall(wx, y0 + hiY + hh1 / 2, wz - wallLen / 2 + c, T, hh1, winW, rot, mat);
      }
      const mid = winY0 + winH / 2;
      const m = new THREE9.Mesh(boxGeo, (wx + wz + c) % 3 < 1 ? winMatLit : winMat);
      m.scale.set(horiz ? winW - 0.12 : 0.09, winH - 0.12, horiz ? 0.09 : winW - 0.12);
      m.position.set(horiz ? wx - wallLen / 2 + c : wx, y0 + mid, horiz ? wz : wz - wallLen / 2 + c);
      staticRoot.add(m);
      const frame = new THREE9.Mesh(boxGeo, frameMat);
      frame.scale.set(horiz ? winW + 0.12 : 0.2, winH + 0.16, horiz ? 0.2 : winW + 0.12);
      frame.position.copy(m.position);
      staticRoot.add(frame);
    }
  }
  function gableGeometry(half, rise) {
    const t = 0.17;
    const v = new Float32Array([
      // внешняя грань (x=+t/2)
      t / 2,
      0,
      -half,
      t / 2,
      0,
      half,
      t / 2,
      rise,
      0,
      // внутренняя грань (x=-t/2)
      -t / 2,
      0,
      half,
      -t / 2,
      0,
      -half,
      -t / 2,
      rise,
      0,
      // боковые грани
      t / 2,
      0,
      -half,
      t / 2,
      rise,
      0,
      -t / 2,
      0,
      -half,
      -t / 2,
      0,
      -half,
      t / 2,
      rise,
      0,
      -t / 2,
      rise,
      0,
      t / 2,
      0,
      half,
      -t / 2,
      0,
      half,
      t / 2,
      rise,
      0,
      t / 2,
      rise,
      0,
      -t / 2,
      0,
      half,
      -t / 2,
      rise,
      0
    ]);
    const g = new THREE9.BufferGeometry();
    g.setAttribute("position", new THREE9.BufferAttribute(v, 3));
    g.computeVertexNormals();
    return g;
  }
  const gableMatCache = /* @__PURE__ */ new Map();
  function addGableRoof(b, baseY, rise, mat, wallMat) {
    const { cx, cz, w, d, h } = b;
    const half = d / 2;
    const slope = Math.hypot(half, rise) + 0.35;
    const ang = Math.atan2(rise, half);
    const north = new THREE9.Mesh(boxGeo, mat);
    north.scale.set(w + 0.7, 0.18, slope);
    north.position.set(cx, baseY + h + rise / 2, cz - half / 2);
    north.rotation.x = -ang;
    const south = north.clone();
    south.position.z = cz + half / 2;
    south.rotation.x = ang;
    north.castShadow = hi;
    south.castShadow = hi;
    staticRoot.add(north);
    staticRoot.add(south);
    const ridge = new THREE9.Mesh(boxGeo, mat);
    ridge.scale.set(w + 0.9, 0.22, 0.34);
    ridge.position.set(cx, baseY + h + rise + 0.05, cz);
    staticRoot.add(ridge);
    const ridgeCap = new THREE9.Mesh(new THREE9.CylinderGeometry(0.3, 0.3, w + 0.9, 12), ridgeTileMat);
    ridgeCap.rotation.z = Math.PI / 2;
    ridgeCap.position.set(cx, baseY + h + rise + 0.2, cz);
    ridgeCap.castShadow = hi;
    staticRoot.add(ridgeCap);
    let gableMat = gableMatCache.get(wallMat);
    if (!gableMat) {
      gableMat = new THREE9.MeshLambertMaterial({
        color: wallMat.color.clone().offsetHSL(0, 0, 0.04),
        side: THREE9.DoubleSide
      });
      gableMatCache.set(wallMat, gableMat);
    }
    const gg = gableGeometry(half - 0.05, rise);
    for (const ex of [cx - w / 2 + 0.02, cx + w / 2 - 0.02]) {
      const gm = new THREE9.Mesh(gg, gableMat);
      gm.position.set(ex, baseY + h, cz);
      gm.castShadow = hi;
      staticRoot.add(gm);
    }
    colliders.push({ kind: "box", cx, cz, y0: baseY + h, y1: baseY + h + rise * 0.6, hx: (w + 0.7) / 2, hz: (d + 0.7) / 2 });
    {
      const over = 0.175;
      const eaveZ = half + over * Math.cos(ang);
      const eaveY = baseY + h - over * Math.sin(ang) - 0.09 * Math.cos(ang);
      const ex = (w + 0.7) / 2 - 0.12;
      ICICLE_HOMES.push(
        { x1: cx - ex, z1: cz - eaveZ, x2: cx + ex, z2: cz - eaveZ, y: eaveY },
        { x1: cx - ex, z1: cz + eaveZ, x2: cx + ex, z2: cz + eaveZ, y: eaveY }
      );
    }
  }
  function addFlatRoof(b, baseY, mat) {
    const { cx, cz, w, d, h } = b;
    const floor = new THREE9.Mesh(boxGeo, mat);
    floor.scale.set(w + 0.6, 0.3, d + 0.6);
    floor.position.set(cx, baseY + h, cz);
    floor.castShadow = hi;
    floor.receiveShadow = hi;
    staticRoot.add(floor);
    colliders.push({ kind: "box", cx, cz, y0: baseY + h - 0.15, y1: baseY + h + 0.15, hx: (w + 0.6) / 2, hz: (d + 0.6) / 2 });
  }
  function addStairs(x, z, baseY, steps, dir) {
    for (let i = 0; i < steps; i++) {
      const y1 = baseY + 0.32 * (i + 1);
      const m = new THREE9.Mesh(boxGeo, wallMats.house2);
      m.scale.set(1.15, 0.32, 0.5);
      const off = 0.25 + i * 0.5;
      let px = x, pz = z;
      if (dir === "n") pz = z - off;
      else if (dir === "s") pz = z + off;
      else if (dir === "w") px = x - off;
      else px = x + off;
      m.position.set(px, y1 - 0.16, pz);
      if (dir === "e" || dir === "w") m.rotation.y = Math.PI / 2;
      m.castShadow = hi;
      staticRoot.add(m);
      const ew = dir === "e" || dir === "w";
      colliders.push({ kind: "box", cx: px, cz: pz, y0: y1 - 0.32, y1, hx: ew ? 0.25 : 0.575, hz: ew ? 0.575 : 0.25, stair: true });
    }
  }
  const T_PORCH = 0.35;
  function addPorch(wx, y0, wz, side, doorW, toY) {
    const out = side === 0 ? [0, -1] : side === 1 ? [1, 0] : side === 2 ? [0, 1] : [-1, 0];
    const horiz = side % 2 === 0;
    const platD = 1.44;
    const pcx = wx + out[0] * (T_PORCH / 2 + 0.72), pcz = wz + out[1] * (T_PORCH / 2 + 0.72);
    const plat = new THREE9.Mesh(boxGeo, woodFloorMat);
    if (horiz) plat.scale.set(doorW + 0.7, 0.18, platD);
    else plat.scale.set(platD, 0.18, doorW + 0.7);
    plat.position.set(pcx, y0 + 0.09, pcz);
    plat.castShadow = hi;
    plat.receiveShadow = hi;
    staticRoot.add(plat);
    colliders.push({
      kind: "box",
      cx: pcx,
      cz: pcz,
      y0,
      y1: y0 + 0.18,
      hx: horiz ? (doorW + 0.7) / 2 : platD / 2,
      hz: horiz ? platD / 2 : (doorW + 0.7) / 2
    });
    const postTop = toY !== void 0 ? toY : y0 + 2.52 - 0.05 - Math.sin(0.17) * (0.72 + platD / 2 - 0.2 - 0.62);
    const postOff = toY !== void 0 ? 0.06 : platD / 2 - 0.2;
    const postH = postTop - (y0 + 0.18);
    for (const s of [-1, 1]) {
      const px = pcx + out[0] * postOff + (horiz ? 1 : 0) * s * (doorW / 2 + 0.18);
      const pz = pcz + out[1] * postOff + (horiz ? 0 : 1) * s * (doorW / 2 + 0.18);
      const post = new THREE9.Mesh(boxGeo, lam(9402970));
      post.scale.set(0.12, postH, 0.12);
      post.position.set(px, y0 + 0.18 + postH / 2, pz);
      post.castShadow = hi;
      staticRoot.add(post);
      colliders.push({ kind: "box", cx: px, cz: pz, y0: y0 + 0.18, y1: postTop, hx: 0.06, hz: 0.06 });
      if (toY !== void 0) {
        const cap = new THREE9.Mesh(boxGeo, lam(14209732));
        cap.scale.set(0.22, 0.1, 0.22);
        cap.position.set(px, postTop - 0.12, pz);
        staticRoot.add(cap);
      }
    }
    if (toY === void 0) {
      const cx = wx + out[0] * (T_PORCH / 2 + 0.62), cz = wz + out[1] * (T_PORCH / 2 + 0.62);
      const canopy = new THREE9.Mesh(boxGeo, roofMats.house);
      if (horiz) canopy.scale.set(doorW + 1.1, 0.1, 1.6);
      else canopy.scale.set(1.6, 0.1, doorW + 1.1);
      canopy.position.set(cx, y0 + 2.52, cz);
      if (horiz) canopy.rotation.x = (side === 2 ? 1 : -1) * 0.17;
      else canopy.rotation.z = (side === 1 ? -1 : 1) * 0.17;
      canopy.castShadow = hi;
      staticRoot.add(canopy);
      {
        const fcx = cx + out[0] * 0.78, fcz = cz + out[1] * 0.78;
        const fascia = new THREE9.Mesh(boxGeo, lam(7035717));
        if (horiz) fascia.scale.set(doorW + 1.1, 0.2, 0.09);
        else fascia.scale.set(0.09, 0.2, doorW + 1.1);
        fascia.position.set(fcx, y0 + 2.48, fcz);
        fascia.castShadow = hi;
        staticRoot.add(fascia);
      }
      colliders.push({
        kind: "box",
        cx,
        cz,
        y0: y0 + 2.44,
        y1: y0 + 2.6,
        hx: horiz ? (doorW + 1.1) / 2 : 0.85,
        hz: horiz ? 0.85 : (doorW + 1.1) / 2
      });
    }
  }
  function addSafe(sx, y0, sz) {
    const steelMat = lam(4869973);
    const darkMat = lam(3554113);
    const body = new THREE9.Mesh(boxGeo, steelMat);
    body.scale.set(0.72, 0.66, 0.58);
    body.position.set(sx, y0 + 0.47, sz);
    body.castShadow = hi;
    staticRoot.add(body);
    for (const [lx, lz] of [[-0.28, -0.2], [0.28, -0.2], [-0.28, 0.2], [0.28, 0.2]]) {
      const leg = new THREE9.Mesh(boxGeo, darkMat);
      leg.scale.set(0.07, 0.14, 0.07);
      leg.position.set(sx + lx, y0 + 0.09, sz + lz);
      staticRoot.add(leg);
    }
    colliders.push({ kind: "box", cx: sx, cz: sz, y0: y0 + 0.02, y1: y0 + 0.8, hx: 0.36, hz: 0.31 });
    const doorPiv = new THREE9.Group();
    doorPiv.position.set(sx - 0.31, y0 + 0.47, sz + 0.3);
    const leaf = new THREE9.Mesh(new THREE9.BoxGeometry(0.62, 0.54, 0.05), darkMat);
    leaf.position.set(0.31, 0, 0);
    leaf.castShadow = hi;
    doorPiv.add(leaf);
    const dialPiv = new THREE9.Group();
    dialPiv.position.set(0.42, 0.03, 0.04);
    const disc = new THREE9.Mesh(new THREE9.CylinderGeometry(0.085, 0.085, 0.045, 12), lam(2303530));
    disc.rotation.x = Math.PI / 2;
    dialPiv.add(disc);
    for (let k = 0; k < 3; k++) {
      const spoke = new THREE9.Mesh(new THREE9.BoxGeometry(0.02, 0.14, 0.05), lam(9080982));
      spoke.rotation.z = k / 3 * Math.PI * 2;
      dialPiv.add(spoke);
    }
    doorPiv.add(dialPiv);
    const hdl = new THREE9.Mesh(new THREE9.BoxGeometry(0.05, 0.16, 0.06), lam(9080982));
    hdl.position.set(0.56, -0.16, 0.05);
    doorPiv.add(hdl);
    scene2.add(doorPiv);
    SAFES.push({ x: sx, y: y0, z: sz, dial: 0, opened: false, doorPiv, dialPiv });
  }
  function buildHouse(b, baseY, tier) {
    const { cx, cz, w, d, h, rot, type } = b;
    const doorSide = type === "townhouse" ? 2 : b.doorSide;
    const T = 0.35;
    const y0 = baseY;
    if (type === "ruin") {
      const rand2 = mulberry32(Math.floor(cx * 100 + cz));
      const sides2 = [
        { dx: 0, dz: -d / 2, sx: w, sz: T },
        { dx: w / 2, dz: 0, sx: T, sz: d },
        { dx: 0, dz: d / 2, sx: w, sz: T },
        { dx: -w / 2, dz: 0, sx: T, sz: d }
      ];
      sides2.forEach((sd, idx) => {
        const frac = 0.35 + rand2() * 0.5;
        const segW = sd.sx > sd.sz ? sd.sx : sd.sz;
        const wallH = 1.2 + rand2() * 1.6;
        if (sd.sx > sd.sz) {
          addWall(cx + sd.dx - segW * (0.5 - frac / 2), y0 + wallH / 2, cz + sd.dz, segW * frac, wallH, T, rot, wallMats.ruin);
        } else {
          addWall(cx + sd.dx, y0 + wallH / 2, cz + sd.dz - segW * (0.5 - frac / 2), T, wallH, segW * frac, rot, wallMats.ruin);
        }
        void idx;
      });
      const slab2 = new THREE9.Mesh(boxGeo, new THREE9.MeshLambertMaterial({ color: 8223346 }));
      slab2.scale.set(w - 0.3, 0.08, d - 0.3);
      slab2.position.set(cx, y0 + 0.03, cz);
      slab2.receiveShadow = hi;
      staticRoot.add(slab2);
      for (let i = 0; i < 2; i++) {
        lootSpots.push({ x: cx + (Math.random() - 0.5) * (w - 2.5), z: cz + (Math.random() - 0.5) * (d - 2.5), y: baseY + 0.25, tier, inside: true });
      }
      return;
    }
    if (type === "shed") {
      const sides2 = [
        { dx: 0, dz: -d / 2, sx: w, sz: T },
        { dx: w / 2, dz: 0, sx: T, sz: d },
        { dx: 0, dz: d / 2, sx: w, sz: T }
      ];
      sides2.forEach((sd) => {
        addWall(cx + sd.dx, y0 + h / 2, cz + sd.dz, sd.sx, h, sd.sz, rot, wallMats.shed);
      });
      const sfloor = new THREE9.Mesh(boxGeo, woodFloorMat);
      sfloor.scale.set(w - 0.35, 0.1, d - 0.35);
      sfloor.position.set(cx, y0 + 0.02, cz);
      sfloor.receiveShadow = hi;
      staticRoot.add(sfloor);
      if (hi) addPlankSeams(cx, cz, w - 0.5, d - 0.5, y0 + 0.075);
      addFlatRoof(b, baseY, roofMats.barn);
      lootSpots.push({ x: cx, z: cz, y: baseY + 0.25, tier, inside: true });
      return;
    }
    const mat = type === "barn" ? wallMats.barn : type === "warehouse" ? wallMats.warehouse : type === "twostory" ? wallMats.twostory : type === "townhouse" ? wallMats.townhouse : doorSide % 2 === 0 ? wallMats.house : wallMats.house2;
    const foundation = new THREE9.Mesh(
      boxGeo,
      type === "twostory" || type === "townhouse" ? foundationBrickMat : foundationMat
    );
    foundation.scale.set(w + 0.35, 0.95, d + 0.35);
    foundation.position.set(cx, y0 - 0.42, cz);
    foundation.castShadow = hi;
    foundation.receiveShadow = hi;
    staticRoot.add(foundation);
    const isConcrete = type === "warehouse";
    const isLiving = type === "house" || type === "twostory" || type === "townhouse";
    const linoMat = applyWorldTexture(lam(10129278), loadPhotoTexture("linoleum_diff.webp", makePlankTexture), 0.42, 0.7, "xz");
    const ifloor = new THREE9.Mesh(boxGeo, isConcrete ? concreteFloorMat : isLiving ? linoMat : woodFloorMat);
    ifloor.scale.set(w - 0.55, 0.1, d - 0.55);
    ifloor.position.set(cx, y0 + 0.02, cz);
    ifloor.receiveShadow = hi;
    staticRoot.add(ifloor);
    if (hi && !isConcrete) addPlankSeams(cx, cz, w - 0.7, d - 0.7, y0 + 0.075);
    {
      const pilMat = lam(type === "warehouse" ? 6712690 : type === "barn" ? 7220772 : 11773582);
      for (const [px, pz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) {
        const pil = new THREE9.Mesh(boxGeo, pilMat);
        pil.scale.set(0.34, h * 0.94, 0.34);
        pil.position.set(cx + px, y0 + h * 0.47, cz + pz);
        pil.castShadow = hi;
        staticRoot.add(pil);
      }
    }
    const doorW = type === "warehouse" ? 3.2 : type === "barn" ? 2.6 : type === "townhouse" ? 1.5 : 1.4;
    const HUMAN_DOOR = 2.2;
    const BALC_W = 1.9, BALC_H0 = 3.325, BALC_H1 = 5.425;
    const sides = [
      { dx: 0, dz: -d / 2, sx: w, sz: T },
      // север
      { dx: w / 2, dz: 0, sx: T, sz: d },
      // восток
      { dx: 0, dz: d / 2, sx: w, sz: T },
      // юг
      { dx: -w / 2, dz: 0, sx: T, sz: d }
      // запад
    ];
    sides.forEach((sd, idx) => {
      const isDoor = idx === doorSide;
      const wx = cx + sd.dx, wz = cz + sd.dz;
      if (isDoor && type === "townhouse") {
        const doorH1 = 2.2;
        const balcW = BALC_W, balcH0 = BALC_H0, balcH1 = BALC_H1;
        const segW1 = (sd.sx - doorW) / 2;
        addWall(wx - (doorW / 2 + segW1 / 2), y0 + doorH1 / 2, wz, segW1, doorH1, T, rot, mat);
        addWall(wx + (doorW / 2 + segW1 / 2), y0 + doorH1 / 2, wz, segW1, doorH1, T, rot, mat);
        addWall(wx, y0 + (doorH1 + balcH0) / 2, wz, doorW, balcH0 - doorH1, T, rot, mat);
        const segW2 = (sd.sx - balcW) / 2;
        const bh = balcH1 - balcH0;
        addWall(wx - (balcW / 2 + segW2 / 2), y0 + (balcH0 + balcH1) / 2, wz, segW2, bh, T, rot, mat);
        addWall(wx + (balcW / 2 + segW2 / 2), y0 + (balcH0 + balcH1) / 2, wz, segW2, bh, T, rot, mat);
        addWall(wx, y0 + (balcH1 + h) / 2, wz, sd.sx, h - balcH1, T, rot, mat);
        addTrim(wx - (doorW / 2 + 0.11), y0 + doorH1 / 2, wz, 0.22, doorH1, T + 0.16);
        addTrim(wx + (doorW / 2 + 0.11), y0 + doorH1 / 2, wz, 0.22, doorH1, T + 0.16);
        addTrim(wx, y0 + doorH1 + 0.1, wz, doorW + 0.44, 0.2, T + 0.16);
        addTrim(wx - (balcW / 2 + 0.11), y0 + (balcH0 + balcH1) / 2, wz, 0.22, bh, T + 0.16);
        addTrim(wx + (balcW / 2 + 0.11), y0 + (balcH0 + balcH1) / 2, wz, 0.22, bh, T + 0.16);
        addTrim(wx, y0 + balcH1 + 0.1, wz, balcW + 0.44, 0.2, T + 0.16);
        addPorch(wx, y0, wz, 2, doorW, y0 + 3.105);
      } else if (isDoor) {
        const gate = type === "warehouse" || type === "barn";
        const doorH = gate ? h - 1 : HUMAN_DOOR;
        if (sd.sx > sd.sz) {
          const segW = (sd.sx - doorW) / 2;
          addWall(wx - (doorW / 2 + segW / 2), y0 + h / 2, wz, segW, h, T, rot, mat);
          addWall(wx + (doorW / 2 + segW / 2), y0 + h / 2, wz, segW, h, T, rot, mat);
          addWall(wx, y0 + (doorH + h) / 2, wz, doorW, h - doorH, T, rot, mat);
          addTrim(wx - (doorW / 2 + 0.11), y0 + doorH / 2, wz, 0.22, doorH, T + 0.16);
          addTrim(wx + (doorW / 2 + 0.11), y0 + doorH / 2, wz, 0.22, doorH, T + 0.16);
          addTrim(wx, y0 + doorH + 0.1, wz, doorW + 0.44, 0.2, T + 0.16);
          if (!gate && h - doorH > 2.6) {
            addWindow(wx, y0 + 5.2, wz + (idx === 0 ? -1 : 1) * (T / 2 + 0.19), true);
          }
          if (!gate) {
            addPorch(wx, y0, wz, idx, doorW);
          } else {
            const oz = wz + (idx === 0 ? -1 : 1) * (T / 2 + 0.5);
            const step = new THREE9.Mesh(boxGeo, foundationMat);
            step.scale.set(doorW + 0.6, 0.18, 1);
            step.position.set(wx, y0 + 0.09, oz);
            step.castShadow = hi;
            step.receiveShadow = hi;
            staticRoot.add(step);
            colliders.push({ kind: "box", cx: wx, cz: oz, y0, y1: y0 + 0.18, hx: (doorW + 0.6) / 2, hz: 0.5 });
          }
        } else {
          const segW = (sd.sz - doorW) / 2;
          addWall(wx, y0 + h / 2, wz - (doorW / 2 + segW / 2), T, h, segW, rot, mat);
          addWall(wx, y0 + h / 2, wz + (doorW / 2 + segW / 2), T, h, segW, rot, mat);
          addWall(wx, y0 + (doorH + h) / 2, wz, T, h - doorH, doorW, rot, mat);
          addTrim(wx, y0 + doorH / 2, wz - (doorW / 2 + 0.11), T + 0.16, doorH, 0.22);
          addTrim(wx, y0 + doorH / 2, wz + (doorW / 2 + 0.11), T + 0.16, doorH, 0.22);
          addTrim(wx, y0 + doorH + 0.1, wz, T + 0.16, 0.2, doorW + 0.44);
          if (!gate && h - doorH > 2.6) {
            addWindow(wx + (idx === 1 ? 1 : -1) * (T / 2 + 0.19), y0 + 5.2, wz, false);
          }
          if (!gate) {
            addPorch(wx, y0, wz, idx, doorW);
          } else {
            const ox = wx + (idx === 1 ? 1 : -1) * (T / 2 + 0.5);
            const step = new THREE9.Mesh(boxGeo, foundationMat);
            step.scale.set(1, 0.18, doorW + 0.6);
            step.position.set(ox, y0 + 0.09, wz);
            step.castShadow = hi;
            step.receiveShadow = hi;
            staticRoot.add(step);
            colliders.push({ kind: "box", cx: ox, cz: wz, y0, y1: y0 + 0.18, hx: 0.5, hz: (doorW + 0.6) / 2 });
          }
        }
      } else {
        const horiz = sd.sx > sd.sz;
        const wallLen = horiz ? sd.sx : sd.sz;
        const nWin = Math.max(0, Math.floor(wallLen / 2.7) - 1);
        const winAt = [];
        for (let wi = 1; wi <= nWin; wi++) winAt.push(wallLen * wi / (nWin + 1));
        const winY0 = h > 5.4 ? 5.2 - 1.04 / 2 : 2;
        const winH = 1.04;
        if (nWin === 0) {
          addWall(wx, y0 + h / 2, wz, sd.sx, h, sd.sz, rot, mat);
        } else {
          wallWithWindowOpenings(wx, wz, horiz, wallLen, h, y0, rot, mat, winAt, 1.24, winH, winY0);
        }
      }
    });
    if (type === "house" || type === "twostory" || type === "townhouse") {
      const sd = sides[doorSide];
      const horizontal = sd.sx > sd.sz;
      const wx = cx + sd.dx, wz = cz + sd.dz;
      const dw = doorW;
      const dh = HUMAN_DOOR;
      const hingePos = rand01(cx * 1.7 + doorSide * 13, cz) < 0.5;
      const dir = hingePos ? -1 : 1;
      const openSign = [1, -1, -1, 1][doorSide] * dir;
      const pivot = new THREE9.Group();
      const hingeOff = dw / 2 - 0.06;
      if (horizontal) {
        pivot.position.set(wx + (hingePos ? hingeOff : -hingeOff), y0 + 0.03, wz);
        pivot.rotation.y = 0;
      } else {
        pivot.position.set(wx, y0 + 0.03, wz + (hingePos ? hingeOff : -hingeOff));
        pivot.rotation.y = Math.PI / 2;
      }
      const baseRot = pivot.rotation.y;
      const pw = dw - 0.12;
      const ph = dh - 0.06;
      const doorMatD = lam(7227950);
      const plankMatD = lam(8214584);
      const panel = new THREE9.Mesh(new THREE9.BoxGeometry(pw, ph, 0.09), doorMatD);
      panel.position.set(dir * pw / 2, ph / 2 + 0.05, 0);
      panel.castShadow = hi;
      panel.receiveShadow = hi;
      pivot.add(panel);
      for (const sgn of [-1, 1]) {
        const brace = new THREE9.Mesh(new THREE9.BoxGeometry(pw * 0.88, 0.12, 0.02), plankMatD);
        brace.position.set(dir * pw / 2, ph * 0.45 + sgn * ph * 0.2, 0.055);
        brace.rotation.z = sgn * 0.45;
        pivot.add(brace);
      }
      for (const fy of [0.28, ph * 0.62]) {
        const rail = new THREE9.Mesh(new THREE9.BoxGeometry(pw * 0.92, 0.11, 0.02), plankMatD);
        rail.position.set(dir * pw / 2, fy, 0.055);
        pivot.add(rail);
      }
      const handle = new THREE9.Mesh(new THREE9.BoxGeometry(0.16, 0.05, 0.06), lam(2894896));
      handle.position.set(dir * (pw - 0.16), 1.02, 0.09);
      pivot.add(handle);
      const hingeMat = lam(3356218);
      for (const hy of [0.35, dh - 0.35]) {
        const hinge = new THREE9.Mesh(new THREE9.BoxGeometry(0.07, 0.17, 0.05), hingeMat);
        hinge.position.set(0, hy, 0.07);
        pivot.add(hinge);
      }
      scene2.add(pivot);
      const collider = horizontal ? { kind: "box", cx: wx, cz: wz, y0, y1: y0 + dh, hx: dw / 2, hz: 0.12 } : { kind: "box", cx: wx, cz: wz, y0, y1: y0 + dh, hx: 0.12, hz: dw / 2 };
      DOORS.push({
        pivot,
        baseRot,
        openSign,
        angle: openSign * 1.92,
        open: true,
        cx: wx,
        cz: wz,
        y0,
        collider,
        inColliders: false
      });
      pivot.rotation.y = baseRot + openSign * 1.92;
    }
    if (hi && type === "house" && w > 5 && d > 5) {
      const shutMat = lam(6781066);
      const shutMat2 = lam(5925496);
      for (const dz of [-d / 2 - 0.16, d / 2 + 0.16]) {
        for (const wx2 of [cx - w / 4, cx + w / 4]) {
          for (const sgn of [-1, 1]) {
            const sh = new THREE9.Mesh(boxGeo, shutMat);
            sh.scale.set(0.34, 1.04, 0.07);
            sh.position.set(wx2 + sgn * 0.9, baseY + 2, cz + dz);
            sh.castShadow = hi;
            staticRoot.add(sh);
            const sb = new THREE9.Mesh(boxGeo, shutMat2);
            sb.scale.set(0.3, 0.09, 0.085);
            sb.position.set(wx2 + sgn * 0.9, baseY + 2.52, cz + dz);
            staticRoot.add(sb);
          }
        }
      }
    }
    if (type === "house" || type === "twostory" || type === "townhouse") {
      const fy = baseY + 0.07;
      const bedX = cx - w / 2 + 1.15, bedZ = cz - d / 2 + 1.1;
      const bedFrame = new THREE9.Mesh(boxGeo, lam(8018488));
      bedFrame.scale.set(1.15, 0.3, 2.05);
      bedFrame.position.set(bedX, fy + 0.15, bedZ);
      bedFrame.castShadow = hi;
      staticRoot.add(bedFrame);
      const mattress = new THREE9.Mesh(boxGeo, lam(12103842));
      mattress.scale.set(1.02, 0.13, 1.9);
      mattress.position.set(bedX, fy + 0.37, bedZ);
      staticRoot.add(mattress);
      const pillow = new THREE9.Mesh(boxGeo, lam(15328729));
      pillow.scale.set(0.66, 0.1, 0.4);
      pillow.position.set(bedX, fy + 0.48, bedZ - 0.68);
      staticRoot.add(pillow);
      const blanket = new THREE9.Mesh(boxGeo, lam(6258060));
      blanket.scale.set(1.04, 0.06, 0.95);
      blanket.position.set(bedX, fy + 0.47, bedZ + 0.42);
      staticRoot.add(blanket);
      colliders.push({ kind: "box", cx: bedX, cz: bedZ, y0: fy, y1: fy + 0.44, hx: 0.6, hz: 1.05 });
      if ((cx * 7 + cz * 13) % 10 < 4) {
        lootSpots.push({ x: bedX, z: bedZ + 0.3, y: fy + 0.55, tier: "common", inside: true });
      }
      const wrX = cx + w / 2 - 0.5, wrZ = cz - d / 2 + 0.85;
      const wardrobe = new THREE9.Mesh(boxGeo, lam(7032111));
      wardrobe.scale.set(0.62, 1.92, 1.15);
      wardrobe.position.set(wrX, fy + 0.96, wrZ);
      wardrobe.castShadow = hi;
      staticRoot.add(wardrobe);
      for (const dz2 of [-0.29, 0.29]) {
        const wrDoor = new THREE9.Mesh(boxGeo, lam(8676415));
        wrDoor.scale.set(0.05, 1.72, 0.5);
        wrDoor.position.set(wrX - 0.33, fy + 0.96, wrZ + dz2);
        staticRoot.add(wrDoor);
      }
      colliders.push({ kind: "box", cx: wrX, cz: wrZ, y0: fy, y1: fy + 1.92, hx: 0.33, hz: 0.6 });
      const tabX = cx + w / 2 - 1.6, tabZ = cz + d / 2 - 1.3;
      const table = new THREE9.Mesh(boxGeo, lam(9071172));
      table.scale.set(1.25, 0.08, 0.7);
      table.position.set(tabX, fy + 0.74, tabZ);
      table.castShadow = hi;
      staticRoot.add(table);
      for (const lx of [-0.5, 0.5]) {
        const leg = new THREE9.Mesh(boxGeo, lam(7032111));
        leg.scale.set(0.07, 0.72, 0.07);
        leg.position.set(tabX + lx, fy + 0.36, tabZ);
        staticRoot.add(leg);
      }
      colliders.push({ kind: "box", cx: tabX, cz: tabZ, y0: fy, y1: fy + 0.78, hx: 0.65, hz: 0.35 });
      const stool = new THREE9.Mesh(new THREE9.CylinderGeometry(0.2, 0.22, 0.44, 8), lam(9071172));
      stool.position.set(tabX - 0.9, fy + 0.22, tabZ + 0.2);
      stool.castShadow = hi;
      staticRoot.add(stool);
      colliders.push({ kind: "cylinder", cx: tabX - 0.9, cz: tabZ + 0.2, y0: fy, y1: fy + 0.44, r: 0.22 });
      if (type === "house" && w > 5.5 && d > 5.5 && h >= 2.75) {
        const loftY = baseY + 2.62;
        const stairX = cx - w / 2 + 1.05;
        const z0 = cz + d / 2 - 0.55;
        const holeW = 1.5;
        const lx0 = stairX + holeW / 2;
        const lx1 = cx + w / 2 - 0.35;
        if (lx1 - lx0 > 0.8) {
          const loft = new THREE9.Mesh(boxGeo, woodFloorMat);
          loft.scale.set(lx1 - lx0, 0.1, d / 2 - 0.5);
          loft.position.set((lx0 + lx1) / 2, loftY, cz - d / 4);
          loft.castShadow = hi;
          loft.receiveShadow = hi;
          staticRoot.add(loft);
          colliders.push({ kind: "box", cx: (lx0 + lx1) / 2, cz: cz - d / 4, y0: loftY - 0.1, y1: loftY, hx: (lx1 - lx0) / 2, hz: (d / 2 - 0.5) / 2 });
          lootSpots.push({ x: (lx0 + lx1) / 2, z: cz - d / 4, y: loftY + 0.3, tier: "mid", inside: true });
        }
        addStairs(stairX, z0, baseY, 8, "n");
        const runLen = 3.5, rise = 2.56;
        const pitch = Math.atan2(rise, runLen);
        for (const sx of [stairX - 0.52, stairX + 0.52]) {
          const board = new THREE9.Mesh(boxGeo, wallMats.house2);
          board.scale.set(0.07, 0.2, Math.hypot(runLen, rise) + 0.3);
          board.position.set(sx, baseY + rise / 2 - 0.1, z0 - runLen / 2 - 0.25);
          board.rotation.x = pitch;
          staticRoot.add(board);
        }
      }
    }
    if (type === "house") addGableRoof(b, baseY, Math.max(1.3, w * 0.24), roofMats.house, mat);
    else if (type === "twostory") addGableRoof(b, baseY, 1.4, roofMats.house, mat);
    else if (type === "townhouse") {
      const roof = new THREE9.Mesh(boxGeo, roofMats.warehouse);
      roof.scale.set(w + 0.5, 0.3, d + 0.5);
      roof.position.set(cx, baseY + h + 0.15, cz);
      roof.castShadow = hi;
      roof.receiveShadow = hi;
      staticRoot.add(roof);
      colliders.push({ kind: "box", cx, cz, y0: baseY + h, y1: baseY + h + 0.3, hx: (w + 0.5) / 2, hz: (d + 0.5) / 2 });
      const RW = w + 0.5, RD = d + 0.5;
      for (const [px, pz, sx, sz] of [
        [0, -RD / 2 + 0.12, RW, 0.24],
        [0, RD / 2 - 0.12, RW, 0.24],
        [-RW / 2 + 0.12, 0, 0.24, RD],
        [RW / 2 - 0.12, 0, 0.24, RD]
      ]) {
        const par = new THREE9.Mesh(boxGeo, mat);
        par.scale.set(sx, 0.6, sz);
        par.position.set(cx + px, baseY + h + 0.6, cz + pz);
        par.castShadow = hi;
        staticRoot.add(par);
        colliders.push({ kind: "box", cx: cx + px, cz: cz + pz, y0: baseY + h + 0.3, y1: baseY + h + 0.9, hx: sx / 2, hz: sz / 2 });
      }
    } else if (type === "barn") addGableRoof(b, baseY, 1.7, roofMats.barn, mat);
    else addFlatRoof(b, baseY, roofMats.warehouse);
    if (type === "house" || type === "twostory") {
      const rise = type === "house" ? Math.max(1.3, w * 0.24) : 1.4;
      const chx = cx + (rand01(cx, cz) < 0.5 ? -1 : 1) * w * 0.22;
      const chz = cz + (rand01(cx, cz + 7) < 0.5 ? -1 : 1) * d * 0.15;
      const chH = rise + 1.6;
      const chim = new THREE9.Mesh(boxGeo, chimneyBrickMat);
      chim.scale.set(0.44, chH, 0.44);
      chim.position.set(chx, baseY + h + chH / 2 - 0.35, chz);
      chim.castShadow = hi;
      staticRoot.add(chim);
      const cap = new THREE9.Mesh(boxGeo, roofMats.house);
      cap.scale.set(0.62, 0.14, 0.62);
      cap.position.set(chx, baseY + h + chH - 0.3, chz);
      staticRoot.add(cap);
      colliders.push({ kind: "box", cx: chx, cz: chz, y0: baseY + h, y1: baseY + h + chH - 0.3, hx: 0.23, hz: 0.23 });
      CHIMNEY_SPOTS.push({ x: chx, y: baseY + h + chH - 0.25, z: chz });
    }
    if (type === "twostory" || type === "townhouse") {
      const floorY = baseY + 3.2;
      const stairX = cx - w / 2 + 0.7;
      const stairZ = cz + d / 2 - 0.5;
      addStairs(stairX, stairZ, baseY, 10, "n");
      const slab1 = new THREE9.Mesh(boxGeo, wallMats.house2);
      slab1.scale.set(w - 1.3, 0.25, d);
      slab1.position.set(cx + 0.55, floorY, cz);
      slab1.castShadow = hi;
      slab1.receiveShadow = hi;
      staticRoot.add(slab1);
      colliders.push({ kind: "box", cx: cx + 0.55, cz, y0: floorY - 0.125, y1: floorY + 0.125, hx: (w - 1.3) / 2, hz: d / 2 });
      const slab2len = d - 5.5;
      const slab2 = new THREE9.Mesh(boxGeo, wallMats.house2);
      slab2.scale.set(1.56, 0.25, slab2len);
      slab2.position.set(cx - w / 2 + 0.7, floorY, cz - d / 2 + slab2len / 2);
      slab1.castShadow = hi;
      slab2.castShadow = hi;
      slab2.receiveShadow = hi;
      staticRoot.add(slab2);
      colliders.push({ kind: "box", cx: cx - w / 2 + 0.7, cz: cz - d / 2 + slab2len / 2, y0: floorY - 0.125, y1: floorY + 0.125, hx: 0.78, hz: slab2len / 2 });
      lootSpots.push({ x: cx + 1.5, z: cz, y: floorY + 0.4, tier, inside: true });
      lootSpots.push({ x: cx + w / 4, z: cz - d / 4, y: floorY + 0.4, tier, inside: true });
      if (type === "townhouse") {
        const balcY = floorY + 0.125;
        const bw = 2.35, bd = 1.35;
        const bcz = cz + d / 2 + bd / 2;
        const bfloor = new THREE9.Mesh(boxGeo, concreteFloorMat);
        bfloor.scale.set(bw, 0.22, bd);
        bfloor.position.set(cx, balcY - 0.11, bcz);
        bfloor.castShadow = hi;
        bfloor.receiveShadow = hi;
        staticRoot.add(bfloor);
        colliders.push({ kind: "box", cx, cz: bcz, y0: balcY - 0.22, y1: balcY, hx: bw / 2, hz: bd / 2 });
        const railMat = lam(3093304);
        const railTopMat = lam(9080982);
        for (const [px, pz, sx, sz] of [
          [0, bd / 2 - 0.07, bw, 0.1],
          [-bw / 2 + 0.06, 0, 0.1, bd],
          [bw / 2 - 0.06, 0, 0.1, bd]
        ]) {
          const rail = new THREE9.Mesh(boxGeo, railMat);
          rail.scale.set(sx, 1.05, sz);
          rail.position.set(cx + px, balcY + 0.525, bcz + pz);
          rail.castShadow = hi;
          staticRoot.add(rail);
          const top = new THREE9.Mesh(boxGeo, railTopMat);
          top.scale.set(sx + 0.08, 0.07, sz + 0.08);
          top.position.set(cx + px, balcY + 1.09, bcz + pz);
          staticRoot.add(top);
          colliders.push({ kind: "box", cx: cx + px, cz: bcz + pz, y0: balcY, y1: balcY + 1.05, hx: sx / 2, hz: sz / 2 });
        }
        {
          const balMat = lam(5593954);
          const nF = Math.max(3, Math.round(bw / 0.42));
          for (let i = 1; i < nF; i++) {
            const px = -bw / 2 + 0.08 + (bw - 0.16) * i / nF;
            const bal = new THREE9.Mesh(boxGeo, balMat);
            bal.scale.set(0.05, 0.95, 0.05);
            bal.position.set(cx + px, balcY + 0.475, bcz + bd / 2 - 0.07);
            staticRoot.add(bal);
          }
          const nS = Math.max(2, Math.round(bd / 0.42));
          for (const sgn of [-1, 1]) {
            for (let i = 1; i < nS; i++) {
              const pz = -bd / 2 + 0.08 + (bd - 0.16 - bd / 2 + 0.2) * i / nS;
              const bal = new THREE9.Mesh(boxGeo, balMat);
              bal.scale.set(0.05, 0.95, 0.05);
              bal.position.set(cx + sgn * (bw / 2 - 0.06), balcY + 0.475, bcz + pz);
              staticRoot.add(bal);
            }
          }
        }
        {
          const leafW = BALC_W / 2 - 0.04;
          const balcDoorMat = lam(7426362);
          const liteMat = winMat;
          for (const sgn of [-1, 1]) {
            const piv = new THREE9.Group();
            piv.position.set(cx + sgn * (leafW + 0.04), y0 + BALC_H0, cz + d / 2);
            piv.rotation.y = sgn * 0.42;
            const leaf = new THREE9.Mesh(new THREE9.BoxGeometry(leafW, BALC_H1 - BALC_H0 - 0.08, 0.07), balcDoorMat);
            leaf.position.set(-sgn * leafW / 2, (BALC_H1 - BALC_H0) / 2, 0);
            leaf.castShadow = hi;
            piv.add(leaf);
            for (const ly of [0.55, 1.5]) {
              const lite = new THREE9.Mesh(new THREE9.BoxGeometry(leafW - 0.24, 0.62, 0.02), liteMat);
              lite.position.set(-sgn * leafW / 2, ly, 0.045);
              piv.add(lite);
            }
            staticRoot.add(piv);
          }
        }
        {
          const frieze = new THREE9.Mesh(boxGeo, mat);
          frieze.scale.set(bw, 0.34, 0.1);
          frieze.position.set(cx, balcY - 0.34, cz + d / 2 + 0.05);
          staticRoot.add(frieze);
        }
        lootSpots.push({ x: cx, z: bcz, y: balcY + 0.3, tier, inside: false });
      }
    }
    const innerCount = type === "warehouse" ? 4 : 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < innerCount; i++) {
      lootSpots.push({ x: cx + (Math.random() - 0.5) * (w - 2.4), z: cz + (Math.random() - 0.5) * (d - 2.4), y: baseY + 0.25, tier, inside: true });
    }
    if ((type === "townhouse" || type === "twostory") && rand01(cx * 0.31 + 11, cz * 0.7) < 0.55) {
      addSafe(cx + w / 2 - 1.05, y0, cz - d / 2 + 0.55);
    }
  }
  function townTierOf(b) {
    for (const t of towns) {
      if (Math.hypot(t.x - b.cx, t.z - b.cz) < t.radius + 30) return t.tier;
    }
    return "common";
  }
  for (const t of towns) {
    for (const b of t.buildings) {
      const baseY = Math.max(terrainHeight(b.cx, b.cz), meshHeight(b.cx, b.cz));
      buildHouse(b, baseY, t.tier);
      if (Math.random() < 0.5) {
        const ang = Math.random() * Math.PI * 2;
        lootSpots.push({
          x: b.cx + Math.cos(ang) * (b.w + 3),
          z: b.cz + Math.sin(ang) * (b.d + 3),
          y: terrainHeight(b.cx + Math.cos(ang) * (b.w + 3), b.cz + Math.sin(ang) * (b.d + 3)) + 0.25,
          tier: t.tier,
          inside: false
        });
      }
    }
  }
  const barrelMats = [
    new THREE9.MeshLambertMaterial({ color: 9067048 }),
    new THREE9.MeshLambertMaterial({ color: 4153152 }),
    new THREE9.MeshLambertMaterial({ color: 5660259 }),
    new THREE9.MeshLambertMaterial({ color: 8010288 })
  ];
  const crateMat = new THREE9.MeshLambertMaterial({ color: 10254920 });
  const crateMat2 = new THREE9.MeshLambertMaterial({ color: 9071164 });
  const hoopMat = new THREE9.MeshLambertMaterial({ color: 3355443 });
  function addBarrel(x, z) {
    if (onAnyRoad(x, z, 4.3)) return;
    const y = terrainHeight(x, z);
    if (y < 1.5) return;
    const m = new THREE9.Mesh(barrelGeo, barrelMats[Math.floor(Math.random() * barrelMats.length)]);
    m.position.set(x, y + 0.56, z);
    m.castShadow = hi;
    staticRoot.add(m);
    const hoop = new THREE9.Mesh(hoopGeo, hoopMat);
    hoop.position.set(x, y + 0.85, z);
    staticRoot.add(hoop);
    colliders.push({ kind: "cylinder", cx: x, cz: z, y0: y, y1: y + 1.12, r: 0.46 });
    if (Math.random() < 0.18) lootSpots.push({ x: x + 1, z: z + 0.8, y: y + 0.25, tier: "common", inside: false });
  }
  const barrelGeo = new THREE9.CylinderGeometry(0.42, 0.42, 1.12, 10);
  const hoopGeo = new THREE9.CylinderGeometry(0.435, 0.435, 0.07, 10);
  function addCrate(x, z, stack) {
    if (onAnyRoad(x, z, 4.3)) return;
    const y = terrainHeight(x, z);
    if (y < 1.5) return;
    for (let s = 0; s < stack; s++) {
      const size = 0.95 + Math.random() * 0.25;
      const m = new THREE9.Mesh(boxGeo, Math.random() < 0.5 ? crateMat : crateMat2);
      m.scale.set(size, size * 0.85, size);
      m.position.set(x + (Math.random() - 0.5) * 0.15, y + size * 0.425 + s * size * 0.85, z + (Math.random() - 0.5) * 0.15);
      m.rotation.y = Math.random() * 0.5;
      m.castShadow = hi;
      staticRoot.add(m);
    }
    colliders.push({ kind: "box", cx: x, cz: z, y0: y, y1: y + 1.7, hx: 0.6, hz: 0.6 });
    if (Math.random() < 0.3) lootSpots.push({ x: x + 1.2, z, y: y + 0.25, tier: "common", inside: false });
  }
  const carPaintMats = [6965818, 5659230, 6974028, 4872802, 8018496].map((c) => lam(c));
  const carBurntMat = lam(1513498);
  const carBurntMat2 = lam(2303272);
  const carGlassMat = lam(2240572);
  const carGlassBurntMat = lam(658448);
  const carWheelGeo = new THREE9.CylinderGeometry(0.42, 0.42, 0.32, 10);
  const carWheelMat = lam(1907997);
  function buildWreckFromGLB(_kind, _burnt) {
    const kinds = wreckKinds();
    if (!kinds.length) return null;
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const g = buildWreckModel(kind);
    if (!g) return null;
    g.scale.setScalar(0.92 + Math.random() * 0.16);
    return g;
  }
  function addCarWreck(x, z, rotY) {
    if (onAnyRoad(x, z, 5.5)) return;
    const y = terrainHeight(x, z);
    if (y < 1.8) return;
    const glb = buildWreckFromGLB("any", false);
    if (!glb) return;
    glb.position.set(x, y, z);
    glb.rotation.y = rotY;
    glb.rotation.z = (Math.random() - 0.5) * 0.12;
    staticRoot.add(glb);
    const swap = Math.abs(Math.sin(rotY)) > 0.5;
    colliders.push({ kind: "box", cx: x, cz: z, y0: y, y1: y + 1.9, hx: swap ? 0.95 : 2.1, hz: swap ? 2.1 : 0.95 });
    if (Math.random() < 0.55) lootSpots.push({ x: x + 2.6, z: z + 0.6, y: y + 0.25, tier: "mid", inside: false });
  }
  const wellStoneMat = lam(9276032);
  const wellHoleMat = lam(1316892);
  const wellWoodMat = lam(7031343);
  function addWell(x, z) {
    const y = terrainHeight(x, z);
    if (y < 2) return;
    const base = new THREE9.Mesh(wellBaseGeo, wellStoneMat);
    base.position.set(x, y + 0.42, z);
    base.castShadow = hi;
    staticRoot.add(base);
    const hole = new THREE9.Mesh(wellHoleGeo, wellHoleMat);
    hole.position.set(x, y + 0.5, z);
    staticRoot.add(hole);
    for (const dx of [-0.85, 0.85]) {
      const post = new THREE9.Mesh(boxGeo, wellWoodMat);
      post.scale.set(0.14, 1.9, 0.14);
      post.position.set(x + dx, y + 1.6, z);
      staticRoot.add(post);
    }
    const beam = new THREE9.Mesh(boxGeo, wellWoodMat);
    beam.scale.set(2.1, 0.16, 0.16);
    beam.position.set(x, y + 2.5, z);
    staticRoot.add(beam);
    for (const sgn of [-1, 1]) {
      const slope = new THREE9.Mesh(boxGeo, lam(6044208));
      slope.scale.set(2.4, 0.1, 1.15);
      slope.position.set(x, y + 2.75, z + sgn * 0.42);
      slope.rotation.x = sgn * 0.5;
      staticRoot.add(slope);
    }
    colliders.push({ kind: "cylinder", cx: x, cz: z, y0: y, y1: y + 0.9, r: 1.15 });
    lootSpots.push({ x: x + 1.8, z: z + 0.5, y: y + 0.25, tier: "common", inside: false });
  }
  const wellBaseGeo = new THREE9.CylinderGeometry(1, 1.1, 0.85, 10);
  const wellHoleGeo = new THREE9.CylinderGeometry(0.62, 0.62, 0.9, 10);
  const lightPoleMat = lam(4146250);
  const lightHeadMat = lam(14211264, { emissive: 6972496 });
  const lampGlowMats = [lightHeadMat];
  const lampSpots = [];
  const lampPoolMat = new THREE9.MeshBasicMaterial({
    color: 16757852,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE9.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3
  });
  const lampPoolGeo = new THREE9.CircleGeometry(4.6, 14);
  function addStreetlight(x, z, ang) {
    if (onAnyRoad(x, z, 4.3)) return;
    const y = terrainHeight(x, z);
    if (y < 1.5) return;
    lampSpots.push({ x, z, y });
    const dx = Math.sin(ang), dz = Math.cos(ang);
    NEW_SPOTS.lamps.push({ x, y, z, yaw: ang });
    const pool = new THREE9.Mesh(lampPoolGeo, lampPoolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x + dx * 1.2, y + 0.05, z + dz * 1.2);
    staticRoot.add(pool);
  }
  const streetPoleGeo = new THREE9.CylinderGeometry(0.08, 0.11, 5.4, 8);
  const sandMats = [
    lam(10720360),
    lam(9930844),
    applyWorldTexture(lam(11575684), loadPhotoTexture("burlap_diff.webp", makePlasterTexture), 0.9, 0.85)
  ];
  function addSandbagWall(x, z, len, horiz) {
    const y = terrainHeight(x, z);
    const rows = 3;
    for (let r = 0; r < rows; r++) {
      const n = Math.floor(len / 0.62) - r;
      for (let i = 0; i < n; i++) {
        const m = new THREE9.Mesh(boxGeo, Math.random() < 0.5 ? sandMats[0] : sandMats[1]);
        m.scale.set(horiz ? 0.6 : 0.36, 0.3, horiz ? 0.36 : 0.6);
        const off = (i - (n - 1) / 2) * 0.64;
        m.position.set(x + (horiz ? off : r * 0.09), y + 0.16 + r * 0.28, z + (horiz ? r * 0.09 : off));
        m.rotation.y = (Math.random() - 0.5) * 0.2;
        m.castShadow = hi;
        staticRoot.add(m);
      }
    }
    colliders.push({
      kind: "box",
      cx: x,
      cz: z,
      y0: y,
      y1: y + 0.92,
      hx: horiz ? len / 2 : 0.4,
      hz: horiz ? 0.4 : len / 2
    });
  }
  const turretVisuals = [];
  function addTurret(x, z, floorY, baseYaw, onTower) {
    const gunMat = lam(3817542);
    const darkMat = lam(2830390);
    const oliveMat = lam(5922630);
    const brassMat = lam(13214266);
    const steelMat2 = lam(4869973);
    const pivotH = onTower ? 1.3 : 1.02;
    if (onTower) {
      const ped = new THREE9.Mesh(new THREE9.CylinderGeometry(0.13, 0.19, pivotH, 10), steelMat2);
      ped.position.set(x, floorY + pivotH / 2, z);
      ped.castShadow = hi;
      staticRoot.add(ped);
      const flange = new THREE9.Mesh(new THREE9.CylinderGeometry(0.34, 0.34, 0.09, 12), steelMat2);
      flange.position.set(x, floorY + 0.05, z);
      flange.castShadow = hi;
      staticRoot.add(flange);
      for (let i = 0; i < 4; i++) {
        const bolt = new THREE9.Mesh(new THREE9.CylinderGeometry(0.035, 0.035, 0.1, 6), darkMat);
        bolt.position.set(x + Math.cos(i * Math.PI / 2) * 0.25, floorY + 0.11, z + Math.sin(i * Math.PI / 2) * 0.25);
        staticRoot.add(bolt);
      }
      colliders.push({ kind: "cylinder", cx: x, cz: z, y0: floorY, y1: floorY + pivotH, r: 0.22 });
      const collar = new THREE9.Mesh(new THREE9.CylinderGeometry(0.17, 0.17, 0.1, 10), darkMat);
      collar.position.set(x, floorY + pivotH - 0.02, z);
      collar.castShadow = hi;
      staticRoot.add(collar);
    } else {
      const legGeo = new THREE9.BoxGeometry(0.07, 1.18, 0.09);
      for (let i = 0; i < 3; i++) {
        const a = i * Math.PI * 2 / 3 + 0.5;
        const fx = x + Math.cos(a) * 0.62, fz = z + Math.sin(a) * 0.62;
        const leg = new THREE9.Mesh(legGeo, steelMat2);
        leg.position.set((x + fx) / 2, floorY + pivotH / 2 - 0.03, (z + fz) / 2);
        leg.quaternion.setFromAxisAngle(new THREE9.Vector3(-Math.sin(a), 0, Math.cos(a)), 0.58);
        leg.castShadow = hi;
        staticRoot.add(leg);
        const foot = new THREE9.Mesh(new THREE9.BoxGeometry(0.18, 0.05, 0.22), darkMat);
        foot.position.set(fx, floorY + 0.03, fz);
        foot.rotation.y = -a;
        staticRoot.add(foot);
      }
      const hub = new THREE9.Mesh(new THREE9.CylinderGeometry(0.09, 0.13, 0.36, 8), darkMat);
      hub.position.set(x, floorY + 0.84, z);
      staticRoot.add(hub);
      colliders.push({ kind: "cylinder", cx: x, cz: z, y0: floorY, y1: floorY + 0.86, r: 0.24 });
      const crate = new THREE9.Mesh(boxGeo, oliveMat);
      crate.scale.set(0.78, 0.42, 0.5);
      crate.position.set(x - 1.15, floorY + 0.21, z + 0.3);
      crate.rotation.y = 0.4;
      crate.castShadow = hi;
      staticRoot.add(crate);
      const crateLid = new THREE9.Mesh(boxGeo, darkMat);
      crateLid.scale.set(0.8, 0.06, 0.52);
      crateLid.position.set(x - 1.15, floorY + 0.44, z + 0.3);
      crateLid.rotation.y = 0.4;
      staticRoot.add(crateLid);
      const casingGeo = new THREE9.CylinderGeometry(0.018, 0.018, 0.055, 5);
      const rnd2 = mulberry32(Math.floor(x * 17 + z * 3));
      for (let i = 0; i < 9; i++) {
        const cz2 = casingGeo.clone();
        const m42 = new THREE9.Matrix4().makeRotationZ(Math.PI / 2 + (rnd2() - 0.5) * 0.3).premultiply(new THREE9.Matrix4().makeRotationY(rnd2() * Math.PI * 2));
        m42.setPosition(x + (rnd2() - 0.5) * 1.6, floorY + 0.028, z + (rnd2() - 0.5) * 1.6);
        cz2.applyMatrix4(m42);
        const cm = new THREE9.Mesh(cz2, brassMat);
        staticRoot.add(cm);
      }
    }
    const buckets = /* @__PURE__ */ new Map();
    const mk = (geo2, mat, px, py, pz, rx = 0, ry = 0) => {
      const m42 = new THREE9.Matrix4().makeRotationFromEuler(new THREE9.Euler(rx, ry, 0));
      m42.setPosition(px, py, pz);
      const g = geo2.clone().applyMatrix4(m42);
      let arr = buckets.get(mat);
      if (!arr) {
        arr = [];
        buckets.set(mat, arr);
      }
      arr.push(g);
    };
    const barrelGeo2 = new THREE9.CylinderGeometry(0.042, 0.042, 1.35, 8);
    const ringGeo = new THREE9.CylinderGeometry(0.058, 0.058, 0.055, 8);
    const brakeGeo = new THREE9.CylinderGeometry(0.06, 0.06, 0.18, 8);
    const cyl = (r, h, seg = 8) => new THREE9.CylinderGeometry(r, r, h, seg);
    mk(new THREE9.BoxGeometry(0.2, 0.3, 0.26), darkMat, 0, 0.02, 0.12);
    mk(new THREE9.BoxGeometry(0.3, 0.24, 0.88), gunMat, 0, 0.1, 0.3);
    mk(new THREE9.BoxGeometry(0.32, 0.05, 0.9), darkMat, 0, 0.235, 0.3);
    mk(barrelGeo2, gunMat, 0, 0.16, -0.82, Math.PI / 2);
    for (const rz of [-0.38, -0.63, -0.88, -1.13]) mk(ringGeo, darkMat, 0, 0.16, rz, Math.PI / 2);
    mk(brakeGeo, darkMat, 0, 0.16, -1.47, Math.PI / 2);
    mk(cyl(0.068, 0.03), darkMat, 0, 0.16, -1.565, Math.PI / 2);
    mk(new THREE9.BoxGeometry(0.38, 0.28, 0.44), oliveMat, 0.33, 0.02, 0.32);
    mk(new THREE9.BoxGeometry(0.4, 0.045, 0.46), darkMat, 0.33, 0.17, 0.32);
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      mk(
        new THREE9.BoxGeometry(0.05, 0.045, 0.1),
        brassMat,
        0.31 - t * 0.17,
        0.2 + Math.sin(t * Math.PI) * 0.05,
        0.27 - t * 0.09
      );
    }
    mk(new THREE9.BoxGeometry(0.1, 0.17, 0.035), darkMat, -0.14, 0.24, 0.78);
    mk(new THREE9.BoxGeometry(0.1, 0.17, 0.035), darkMat, 0.14, 0.24, 0.78);
    mk(cyl(0.022, 0.3), darkMat, 0, 0.24, 0.78, 0, Math.PI / 2);
    mk(cyl(0.02, 0.16), darkMat, 0, 0.14, 0.82, 0, Math.PI / 2);
    mk(new THREE9.BoxGeometry(0.04, 0.13, 0.05), darkMat, 0, 0.32, 0.04);
    mk(new THREE9.BoxGeometry(0.09, 0.035, 0.1), darkMat, 0, 0.39, 0.05);
    mk(cyl(0.025, 0.3), gunMat, -0.19, 0.18, 0.52, Math.PI / 2 + 0.5);
    const head = new THREE9.Group();
    head.position.set(x, floorY + pivotH, z);
    head.rotation.y = baseYaw;
    const inner = new THREE9.Group();
    head.add(inner);
    for (const [mat, geos] of buckets) {
      const merged = geos.length === 1 ? geos[0] : mergeGeometries2(geos, false);
      if (!merged) continue;
      const m = new THREE9.Mesh(merged, mat);
      m.castShadow = hi;
      inner.add(m);
    }
    scene2.add(head);
    turretVisuals.push({ head, inner, muzzle: new THREE9.Vector3(0, 0.16, -1.58) });
  }
  const helipadMat = lam(3948354);
  const helipadLineMat = lam(14211280, { basic: true });
  function addHelipad(x, z) {
    const y = terrainHeight(x, z);
    const pad = new THREE9.Mesh(helipadGeo, helipadMat);
    pad.position.set(x, y + 0.06, z);
    pad.receiveShadow = hi;
    staticRoot.add(pad);
    const bar1 = new THREE9.Mesh(boxGeo, helipadLineMat);
    bar1.scale.set(0.55, 0.1, 4.6);
    bar1.position.set(x - 1.2, y + 0.12, z);
    staticRoot.add(bar1);
    const bar2 = new THREE9.Mesh(boxGeo, helipadLineMat);
    bar2.scale.set(0.55, 0.1, 4.6);
    bar2.position.set(x + 1.2, y + 0.12, z);
    staticRoot.add(bar2);
    const bar3 = new THREE9.Mesh(boxGeo, helipadLineMat);
    bar3.scale.set(2.4, 0.1, 0.55);
    bar3.position.set(x, y + 0.12, z);
    staticRoot.add(bar3);
    lootSpots.push({ x: x - 4, z: z + 4, y: y + 0.25, tier: "military", inside: false });
    lootSpots.push({ x: x + 4, z: z - 4, y: y + 0.25, tier: "military", inside: false });
  }
  const helipadGeo = new THREE9.CylinderGeometry(7.5, 7.5, 0.08, 24);
  const dockPlankMat = lam(8020552);
  const dockPostMat = lam(6244916);
  const dockPostGeo = new THREE9.CylinderGeometry(0.18, 0.2, 3.4, 7);
  function addDock(x0, z0, dx, dz, len) {
    const steps = Math.ceil(len / 4);
    for (let i = 0; i < steps; i++) {
      const px = x0 + dx * (i * 4 + 2), pz = z0 + dz * (i * 4 + 2);
      const deck = new THREE9.Mesh(boxGeo, dockPlankMat);
      deck.scale.set(dx !== 0 ? 4.2 : 3.4, 0.28, dx !== 0 ? 3.4 : 4.2);
      deck.position.set(px, 0.98, pz);
      deck.castShadow = hi;
      deck.receiveShadow = hi;
      staticRoot.add(deck);
      for (const [ox, oz] of [[-1.3, -1.3], [1.3, 1.3]]) {
        const post = new THREE9.Mesh(dockPostGeo, dockPostMat);
        post.position.set(px + (dx !== 0 ? 0 : ox), 0, pz + (dx !== 0 ? oz : 0));
        staticRoot.add(post);
      }
    }
    const cx = x0 + dx * len / 2, cz = z0 + dz * len / 2;
    const along = Math.abs(dx) > 0;
    colliders.push({ kind: "box", cx, cz, y0: 0.7, y1: 1.12, hx: along ? len / 2 : 1.7, hz: along ? 1.7 : len / 2 });
    lootSpots.push({ x: x0 + dx * (len - 2), z: z0 + dz * (len - 2), y: 1.35, tier: "mid", inside: false });
    lootSpots.push({ x: x0 + dx * 4, z: z0 + dz * 4, y: 1.35, tier: "mid", inside: false });
  }
  const allBuildings = [];
  for (const t of towns) allBuildings.push(...t.buildings);
  function overlapsBuilding(x, z, margin) {
    for (const b of allBuildings) {
      if (Math.abs(x - b.cx) < b.w / 2 + margin && Math.abs(z - b.cz) < b.d / 2 + margin) return true;
    }
    return false;
  }
  function onAnyRoad(x, z, pad) {
    for (const [ai, bi] of ROAD_LINKS) {
      const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi];
      const abx = b.x - a.x, abz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz)));
      if (Math.hypot(x - (a.x + abx * t), z - (a.z + abz * t)) < pad) return true;
    }
    for (let s = 0; s < DIRT_ROAD_PTS.length - 1; s++) {
      const [ax, az] = DIRT_ROAD_PTS[s], [bx2, bz2] = DIRT_ROAD_PTS[s + 1];
      const abx = bx2 - ax, abz = bz2 - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz)));
      if (Math.hypot(x - (ax + abx * t), z - (az + abz * t)) < pad) return true;
    }
    for (let s = 0; s < ARTESIAN_PATH.length - 1; s++) {
      const [ax, az] = ARTESIAN_PATH[s], [bx2, bz2] = ARTESIAN_PATH[s + 1];
      const abx = bx2 - ax, abz = bz2 - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz)));
      if (Math.hypot(x - (ax + abx * t), z - (az + abz * t)) < pad) return true;
    }
    return false;
  }
  for (const t of towns) {
    if (t.kind === "quarry") continue;
    if (t.kind === "observatory") continue;
    if (t.kind === "sanatorium") continue;
    if (t.kind === "prison") continue;
    if (t.kind === "watertower") continue;
    if (t.kind === "park") continue;
    if (t.kind === "meteo") continue;
    if (t.kind === "signal") continue;
    if (t.kind === "camp") continue;
    if (t.kind === "elevator") continue;
    if (t.kind === "garages") continue;
    if (t.kind === "oilfield") continue;
    if (t.kind === "ges") continue;
    const rand2 = mulberry32(Math.floor((t.x + 1e3) * 31 + t.z));
    const propsN = t.kind === "military" || t.kind === "port" || t.kind === "airstrip" ? 10 : 6;
    for (let i = 0; i < propsN; i++) {
      const ang = rand2() * Math.PI * 2;
      const dist = 12 + rand2() * (t.radius - 16);
      const px = t.x + Math.cos(ang) * dist;
      const pz = t.z + Math.sin(ang) * dist;
      if (overlapsBuilding(px, pz, 1.6)) continue;
      if (onRunwayPad(px, pz)) continue;
      if (onAirstripKeepOut(px, pz)) continue;
      if (onAnyRoad(px, pz, 5.5)) continue;
      if (rand2() < 0.55) addBarrel(px, pz);
      else addCrate(px, pz, rand2() < 0.35 ? 2 : 1);
    }
    const cars = t.kind === "village" ? 1 : 2;
    for (let i = 0; i < cars; i++) {
      const ang = rand2() * Math.PI * 2;
      const dist = 15 + rand2() * (t.radius - 20);
      const px = t.x + Math.cos(ang) * dist;
      const pz = t.z + Math.sin(ang) * dist;
      if (overlapsBuilding(px, pz, 3.4)) continue;
      if (onRunwayPad(px, pz)) continue;
      if (onAirstripKeepOut(px, pz)) continue;
      if (onAnyRoad(px, pz, 6.5)) continue;
      WRECK_SPOTS.push({ x: px, z: pz, rotY: Math.floor(rand2() * 2) * Math.PI / 2 + (rand2() - 0.5) * 0.4, burnt: Math.random() < 0.45 });
      addCarWreck(px, pz, Math.floor(rand2() * 2) * Math.PI / 2 + (rand2() - 0.5) * 0.4);
    }
    if (t.kind === "village" || t.kind === "farm") {
      const wx = t.x + (rand2() - 0.5) * t.radius * 0.7;
      const wz = t.z + (rand2() - 0.5) * t.radius * 0.7;
      if (!overlapsBuilding(wx, wz, 2.6) && !onAnyRoad(wx, wz, 5.5)) WELL_SPOTS.push({ x: wx, z: wz });
    }
    const lights = t.kind === "village" ? 3 : t.kind === "military" || t.kind === "ruins" ? 2 : 5;
    for (let i = 0; i < lights; i++) {
      const ang = rand2() * Math.PI * 2;
      const dist = 12 + rand2() * (t.radius * 0.55);
      const lx = t.x + Math.cos(ang) * dist;
      const lz = t.z + Math.sin(ang) * dist;
      if (overlapsBuilding(lx, lz, 2.4)) continue;
      if (onRunwayPad(lx, lz)) continue;
      if (onAirstripKeepOut(lx, lz)) continue;
      if (onAnyRoad(lx, lz, 5)) continue;
      addStreetlight(lx, lz, Math.atan2(t.x - lx, t.z - lz));
    }
  }
  {
    const mil2 = towns[6];
    if (mil2 && mil2.kind === "military") {
      addSandbagWall(mil2.x - 30, mil2.z - 20, 5.2, true);
      addSandbagWall(mil2.x + 25, mil2.z + 15, 5.2, false);
      addSandbagWall(mil2.x - 10, mil2.z + 40, 4.6, true);
      addHelipad(mil2.x + 55, mil2.z - 50);
      addTurret(mil2.x - 30, mil2.z - 20 + 0.6, terrainHeight(mil2.x - 30, mil2.z - 20 + 0.6), Math.atan2(0.83, 0.55), false);
      addTurret(mil2.x + 25 - 0.6, mil2.z + 15, terrainHeight(mil2.x + 25 - 0.6, mil2.z + 15), -Math.PI / 2, false);
    }
  }
  {
    const port2 = towns[9];
    if (port2 && port2.kind === "port") {
      addDock(port2.x + 148, port2.z - 10, 1, 0, 26);
    }
  }
  const barrelSpots = [];
  function addGasStation(cx, cz) {
    const y = meshHeight(cx, cz);
    if (y < 2.5) return;
    const g = new THREE9.Group();
    g.position.set(cx, y, cz);
    const toW = (lx, lz) => [cx + lx, cz + lz];
    const concMat = lam(10131086);
    const whiteMat = lam(14210248);
    const trimMat = lam(11549232);
    const darkMat = lam(3948614);
    const pumpMat = lam(12728876);
    const pad = new THREE9.Mesh(boxGeo, concMat);
    pad.scale.set(15, 0.12, 11);
    pad.position.set(0, 0.06, 0);
    pad.receiveShadow = hi;
    g.add(pad);
    {
      const shop = new THREE9.Group();
      shop.position.set(0, 0, -4.4);
      const body = new THREE9.Mesh(boxGeo, whiteMat);
      body.scale.set(8, 3.2, 4.4);
      body.position.set(0, 1.6, 0);
      body.castShadow = hi;
      body.receiveShadow = hi;
      shop.add(body);
      const roof = new THREE9.Mesh(boxGeo, concMat);
      roof.scale.set(8.5, 0.3, 4.9);
      roof.position.set(0, 3.3, 0);
      roof.castShadow = hi;
      shop.add(roof);
      const win = new THREE9.Mesh(boxGeo, lam(10467010, { transparent: true, opacity: 0.55 }));
      win.scale.set(4.6, 1.3, 0.08);
      win.position.set(-1.2, 1.7, 2.24);
      shop.add(win);
      const door = new THREE9.Mesh(boxGeo, darkMat);
      door.scale.set(1.1, 2.1, 0.1);
      door.position.set(2.9, 1.05, 2.24);
      shop.add(door);
      const bandF = new THREE9.Mesh(boxGeo, trimMat);
      bandF.scale.set(8.02, 0.5, 0.06);
      bandF.position.set(0, 2.6, 2.23);
      shop.add(bandF);
      g.add(shop);
      const [scx, scz] = toW(0, -4.4);
      colliders.push({ kind: "box", cx: scx, cz: scz, y0: y, y1: y + 3.45, hx: 4.25, hz: 2.45 });
    }
    {
      const canopy = new THREE9.Group();
      canopy.position.set(0, 0, 1.6);
      const slab2 = new THREE9.Mesh(boxGeo, whiteMat);
      slab2.scale.set(12, 0.4, 6.4);
      slab2.position.set(0, 4.5, 0);
      slab2.castShadow = hi;
      canopy.add(slab2);
      for (const dz of [-3.18, 3.18]) {
        const trim = new THREE9.Mesh(boxGeo, trimMat);
        trim.scale.set(12.04, 0.44, 0.08);
        trim.position.set(0, 4.5, dz);
        canopy.add(trim);
      }
      for (const [px, pz] of [[-5.4, -2.7], [5.4, -2.7], [-5.4, 2.7], [5.4, 2.7]]) {
        const col = new THREE9.Mesh(boxGeo, concMat);
        col.scale.set(0.42, 4.3, 0.42);
        col.position.set(px, 2.15, pz);
        col.castShadow = hi;
        canopy.add(col);
        const [wx, wz] = toW(px, 1.6 + pz);
        colliders.push({ kind: "cylinder", cx: wx, cz: wz, y0: y, y1: y + 4.3, r: 0.34 });
      }
      g.add(canopy);
    }
    for (const px of [-2.6, 2.6]) {
      const base = new THREE9.Mesh(boxGeo, concMat);
      base.scale.set(1.5, 0.28, 1.1);
      base.position.set(px, 0.14, 1.6);
      base.receiveShadow = hi;
      g.add(base);
      const pump = new THREE9.Mesh(boxGeo, pumpMat);
      pump.scale.set(0.66, 1.15, 0.5);
      pump.position.set(px, 0.86, 1.6);
      pump.castShadow = hi;
      g.add(pump);
      const top = new THREE9.Mesh(boxGeo, darkMat);
      top.scale.set(0.72, 0.24, 0.56);
      top.position.set(px, 1.55, 1.6);
      g.add(top);
      const hose = new THREE9.Mesh(new THREE9.TorusGeometry(0.45, 0.05, 6, 10, Math.PI), darkMat);
      hose.position.set(px + 0.5, 1.05, 1.6);
      hose.rotation.y = Math.PI / 2;
      g.add(hose);
      const [wx, wz] = toW(px, 1.6);
      colliders.push({ kind: "cylinder", cx: wx, cz: wz, y0: y, y1: y + 1.7, r: 0.5 });
    }
    for (const [lx, lz] of [[6.8, -2.6], [6.8, -1.4], [6.8, -0.2], [-6.6, 2.9], [-6.6, 4.1]]) {
      const [wx, wz] = toW(lx, lz);
      if (terrainHeight(wx, wz) > 1.5) barrelSpots.push({ x: wx, z: wz });
    }
    {
      const px = 476.6, pz = 179.7;
      const py = meshHeight(px, pz);
      if (py > 2.5) {
        const pylon = new THREE9.Group();
        pylon.position.set(px, py, pz);
        const pole = new THREE9.Mesh(new THREE9.CylinderGeometry(0.12, 0.16, 6.5, 8), lam(9080982));
        pole.position.set(0, 3.25, 0);
        pole.castShadow = hi;
        pylon.add(pole);
        const panel = textPanel(2.6, 1.5, (gc, w, h) => {
          gc.fillStyle = "#b02020";
          gc.fillRect(0, 0, w, h);
          gc.strokeStyle = "#ffffff";
          gc.lineWidth = 5;
          gc.strokeRect(5, 5, w - 10, h - 10);
          gc.fillStyle = "#ffffff";
          gc.font = "bold 34px Arial";
          gc.textAlign = "center";
          gc.textBaseline = "middle";
          gc.fillText("\u0410\u0417\u0421", w / 2, 34);
          gc.font = "bold 22px Arial";
          gc.fillText("\xAB\u0413\u0410\u041B\u041E\u0413\u0415\u041D\xBB", w / 2, 70);
          gc.font = "bold 15px Arial";
          gc.fillStyle = "#ffe066";
          gc.fillText("\u0411\u0415\u041D\u0417\u0418\u041D \xB7 \u0414\u0422 \xB7 \u0413\u0410\u0417", w / 2, h - 20);
        });
        panel.position.set(0, 5.6, 0.08);
        pylon.add(panel);
        const back2 = new THREE9.Mesh(new THREE9.PlaneGeometry(2.6, 1.5), lam(10133670));
        back2.position.set(0, 5.6, -0.08);
        back2.rotation.y = Math.PI;
        pylon.add(back2);
        pylon.rotation.y = Math.PI / 2 + 0.595;
        staticRoot.add(pylon);
        colliders.push({ kind: "cylinder", cx: px, cz: pz, y0: py, y1: py + 6.5, r: 0.22 });
      }
    }
    staticRoot.add(g);
    const lootAt = (lx, lz) => {
      const [wx, wz] = toW(lx, lz);
      lootSpots.push({ x: wx, z: wz, y: terrainHeight(wx, wz) + 0.25, tier: "mid", inside: false });
    };
    lootAt(5.8, -1.5);
    lootAt(2.9, 2);
    lootAt(-4, 2.6);
    lootAt(6.4, 3.4);
    {
      const [fx, fz] = toW(3.6, 2.6);
      const [gx, gz] = toW(-5.6, 2.2);
      const [hx, hz] = toW(5.4, -2.6);
      lootSpots.push({ x: fx, z: fz, y: terrainHeight(fx, fz) + 0.25, tier: "mid", inside: false, forceId: "fuelcan" });
      lootSpots.push({ x: gx, z: gz, y: terrainHeight(gx, gz) + 0.25, tier: "mid", inside: false, forceId: "fuelcan" });
      lootSpots.push({ x: hx, z: hz, y: terrainHeight(hx, hz) + 0.25, tier: "mid", inside: false, forceId: "fuelcan" });
    }
    lootSpots.push({ x: cx, z: cz - 4.4, y: y + 0.25, tier: "mid", inside: true });
  }
  addGasStation(465, 172);
  {
    const cx = 465, cz = 172;
    const y = meshHeight(cx, cz);
    if (y > 2.5) {
      const g = new THREE9.Group();
      g.position.set(cx, y, cz);
      const wx = -4.2, wz = 3.6;
      const bayMat = lam(3816770);
      const bay = new THREE9.Mesh(boxGeo, bayMat);
      bay.scale.set(5, 0.1, 2.4);
      bay.position.set(wx, 0.1, wz);
      bay.receiveShadow = hi;
      g.add(bay);
      for (let i = -2; i <= 2; i++) {
        const bar = new THREE9.Mesh(boxGeo, lam(2303274));
        bar.scale.set(0.34, 0.11, 2.2);
        bar.position.set(wx + i * 1.05, 0.115, wz);
        g.add(bar);
      }
      const post = new THREE9.Mesh(new THREE9.CylinderGeometry(0.16, 0.2, 1.25, 10), lam(4882287));
      post.position.set(wx - 2.9, 0.7, wz);
      post.castShadow = hi;
      g.add(post);
      const brushHead = new THREE9.Mesh(new THREE9.CylinderGeometry(0.3, 0.3, 0.5, 10), lam(3042644));
      brushHead.position.set(wx - 2.9, 1.45, wz);
      brushHead.castShadow = hi;
      g.add(brushHead);
      const reel = new THREE9.Mesh(new THREE9.TorusGeometry(0.24, 0.07, 8, 14), lam(9080982));
      reel.position.set(wx - 2.9, 0.85, wz + 0.45);
      reel.rotation.y = Math.PI / 2;
      g.add(reel);
      const sign = textPanel(1.7, 0.75, (gc, w, h) => {
        gc.fillStyle = "#1d6e50";
        gc.fillRect(0, 0, w, h);
        gc.strokeStyle = "#d8f5e8";
        gc.lineWidth = 4;
        gc.strokeRect(4, 4, w - 8, h - 8);
        gc.fillStyle = "#eafff4";
        gc.font = "bold 46px Arial";
        gc.textAlign = "center";
        gc.textBaseline = "middle";
        gc.fillText("\u041C\u041E\u0419\u041A\u0410", w / 2, h / 2);
      });
      sign.position.set(wx - 2.9, 1.95, wz);
      g.add(sign);
      const signBack = new THREE9.Mesh(new THREE9.PlaneGeometry(1.7, 0.75), lam(1331259));
      signBack.position.set(wx - 2.7, 1.95, wz);
      signBack.rotation.y = Math.PI;
      g.add(signBack);
      const frame = new THREE9.Group();
      for (const [dx, dz, sx, sz] of [
        [-2.4, -1.15, 2.2, 0.14],
        [2.4, -1.15, 2.2, 0.14],
        [-2.4, 1.15, 2.2, 0.14],
        [2.4, 1.15, 2.2, 0.14],
        [-2.4, -1.15, 0.14, 2.2],
        [-2.4, 1.15, 0.14, 2.2],
        [2.4, -1.15, 0.014, 2.2],
        [2.4, 1.15, 0.14, 2.2]
      ]) {
        const seg = new THREE9.Mesh(boxGeo, lam(15262936));
        seg.scale.set(sx, 0.02, sz);
        seg.position.set(wx + dx, 0.125, wz + dz);
        frame.add(seg);
      }
      g.add(frame);
      staticRoot.add(g);
      WASH_ZONE.x = cx + wx;
      WASH_ZONE.z = cz + wz;
      WASH_ZONE.r = 2.6;
    }
  }
  const meteoAnim = {
    anemometer: new THREE9.Group(),
    vane: new THREE9.Group(),
    windsock: new THREE9.Group(),
    windsockCone: new THREE9.Group()
  };
  function onRunwayPad(x, z) {
    return Math.abs(x - 655) < 24 && Math.abs(z + 80) < 98;
  }
  function onAirstripKeepOut(x, z) {
    if (Math.abs(x - 612) < 7.5 && Math.abs(z + 14) < 16) return true;
    if (Math.abs(x - 650) < 26 && Math.abs(z + 22) < 18) return true;
    return false;
  }
  {
    const air = towns.find((t) => t.kind === "airstrip");
    if (air) {
      const RX = 655, RZ = -80, RLEN = 170, RW = 26;
      const baseY = terrainHeight(RX, RZ);
      const asphMat = lam(5000266);
      applyWorldTexture(asphMat, loadPhotoTexture("asphalt_diff.webp", makeConcreteTexture), 0.3, 0.4, "xz");
      const paintMat = lam(14210248);
      const lightPostMat = lam(4146250);
      const bulbMat = lam(16773824, { emissive: 9077344, basic: true });
      const rw = new THREE9.Mesh(boxGeo, asphMat);
      rw.scale.set(RW, 0.14, RLEN);
      rw.position.set(RX, baseY + 0.07, RZ);
      rw.receiveShadow = hi;
      staticRoot.add(rw);
      const shMat = lam(9076848);
      applyWorldTexture(shMat, loadPhotoTexture("gravel_diff.webp", makeConcreteTexture), 0.06, 0.5, "xz");
      const shoulder = new THREE9.Mesh(boxGeo, shMat);
      shoulder.scale.set(RW + 14, 0.06, RLEN + 14);
      shoulder.position.set(RX, baseY + 0.03, RZ);
      shoulder.receiveShadow = hi;
      staticRoot.add(shoulder);
      for (let z = RZ - RLEN / 2 + 10; z < RZ + RLEN / 2 - 10; z += 12) {
        const dash = new THREE9.Mesh(boxGeo, paintMat);
        dash.scale.set(0.9, 0.02, 6);
        dash.position.set(RX, baseY + 0.15, z);
        staticRoot.add(dash);
      }
      for (const end of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
          const bar = new THREE9.Mesh(boxGeo, paintMat);
          bar.scale.set(1.7, 0.02, 8);
          bar.position.set(RX - 10 + i * 4, baseY + 0.15, RZ + end * (RLEN / 2 - 8));
          staticRoot.add(bar);
        }
      }
      const mkNum = (label, z, flip) => {
        const panel = textPanel(9, 9, (gc, w, h) => {
          gc.fillStyle = "#e8e4da";
          gc.font = "bold 96px Arial";
          gc.textAlign = "center";
          gc.textBaseline = "middle";
          gc.fillText(label, w / 2, h / 2);
        }, 60, 60);
        panel.rotation.x = -Math.PI / 2;
        panel.rotation.z = flip;
        panel.position.set(RX, baseY + 0.16, z);
        staticRoot.add(panel);
      };
      mkNum("36", RZ - RLEN / 2 + 24, Math.PI);
      mkNum("18", RZ + RLEN / 2 - 24, 0);
      const apron = new THREE9.Mesh(boxGeo, asphMat);
      apron.scale.set(24, 0.12, 30);
      apron.position.set(612, baseY + 0.06, -32);
      apron.receiveShadow = hi;
      staticRoot.add(apron);
      const taxi = new THREE9.Mesh(boxGeo, asphMat);
      taxi.scale.set(24, 0.12, 8);
      taxi.position.set(628, baseY + 0.06, -32);
      taxi.receiveShadow = hi;
      staticRoot.add(taxi);
      for (let i = 0; i < 9; i++) {
        const z = RZ - RLEN / 2 + 10 + i * (RLEN - 20) / 8;
        for (const sx of [RX - RW / 2 - 1.2, RX + RW / 2 + 1.2]) {
          const post = new THREE9.Mesh(boxGeo, lightPostMat);
          post.scale.set(0.1, 0.55, 0.1);
          post.position.set(sx, baseY + 0.3, z);
          staticRoot.add(post);
          const bulb = new THREE9.Mesh(boxGeo, bulbMat);
          bulb.scale.set(0.16, 0.12, 0.16);
          bulb.position.set(sx, baseY + 0.62, z);
          staticRoot.add(bulb);
        }
      }
      for (const [z, col] of [[RZ - RLEN / 2 + 1.5, 2919484], [RZ + RLEN / 2 - 1.5, 11547688]]) {
        for (let i = 0; i < 5; i++) {
          const bulb = new THREE9.Mesh(boxGeo, lam(col, { emissive: col / 8, basic: true }));
          bulb.scale.set(0.2, 0.14, 0.2);
          bulb.position.set(RX - 10 + i * 5, baseY + 0.2, z);
          staticRoot.add(bulb);
        }
      }
      {
        const wx = RX - 2, wz = RZ + 58;
        const rot = 0.62;
        const planeMat = lam(6582351);
        const planeMat2 = lam(5858122);
        const glassMat = lam(2634300);
        const rustMat = lam(8017462);
        const wreck = new THREE9.Group();
        wreck.position.set(wx, baseY, wz);
        wreck.rotation.y = rot;
        const addPart = (mesh, lx, ly, lz) => {
          mesh.position.set(lx, ly, lz);
          if (hi) mesh.castShadow = true;
          wreck.add(mesh);
        };
        const fus = new THREE9.Mesh(new THREE9.CylinderGeometry(0.8, 1.06, 9.2, 10), planeMat);
        fus.rotation.z = -Math.PI / 2 + 0.045;
        addPart(fus, 0, 0.98, 0);
        const cowl = new THREE9.Mesh(new THREE9.CylinderGeometry(0.62, 0.84, 1.6, 10), planeMat2);
        cowl.rotation.z = -Math.PI / 2 + 0.045;
        addPart(cowl, 5.1, 1.06, 0);
        const hub = new THREE9.Mesh(new THREE9.SphereGeometry(0.3, 8, 6), rustMat);
        addPart(hub, 6, 1.1, 0);
        const cab = new THREE9.Mesh(new THREE9.CylinderGeometry(0.88, 0.92, 2.1, 8, 1, true), glassMat);
        cab.rotation.z = -Math.PI / 2 + 0.045;
        addPart(cab, 2.5, 1.12, 0);
        const wing = new THREE9.Mesh(boxGeo, planeMat);
        wing.scale.set(2, 0.16, 9.4);
        addPart(wing, 0.4, 1.9, 0);
        const tip = new THREE9.Mesh(boxGeo, planeMat2);
        tip.scale.set(1.8, 0.14, 2.6);
        tip.rotation.x = 0.5;
        addPart(tip, 0.4, 2.35, 5.2);
        const fin = new THREE9.Mesh(boxGeo, planeMat);
        fin.scale.set(1.7, 2.5, 0.14);
        addPart(fin, -4.35, 1.95, 0);
        const stab = new THREE9.Mesh(boxGeo, planeMat2);
        stab.scale.set(1.05, 0.12, 3.3);
        addPart(stab, -4.5, 1.42, 0);
        for (const [lx, lz, ly] of [[1.2, 1, 0.34], [1.2, -1, 0.2]]) {
          const gear = new THREE9.Mesh(new THREE9.CylinderGeometry(0.32, 0.32, 0.55, 8), rustMat);
          addPart(gear, lx, ly, lz);
        }
        staticRoot.add(wreck);
        const wing2 = new THREE9.Mesh(boxGeo, planeMat2);
        wing2.scale.set(7.8, 0.15, 1.8);
        wing2.rotation.set(0, rot + 0.9, 0.06);
        wing2.position.set(wx - 16, baseY + 0.22, wz - 11);
        wing2.castShadow = hi;
        staticRoot.add(wing2);
        for (const [bx, bz, br] of [[wx - 7, wz + 5, 0.4], [wx - 5.5, wz + 6.5, 1.1]]) {
          const blade = new THREE9.Mesh(boxGeo, rustMat);
          blade.scale.set(0.22, 3.3, 0.1);
          blade.position.set(bx, baseY + 0.15, bz);
          blade.rotation.set(Math.PI / 2 - 0.12, br, 0);
          staticRoot.add(blade);
        }
        colliders.push({ kind: "box", cx: wx, cz: wz, y0: baseY, y1: baseY + 1.9, hx: 4.4, hz: 3.5 });
        colliders.push({ kind: "box", cx: wx, cz: wz, y0: baseY + 1.4, y1: baseY + 2, hx: 2.9, hz: 3.9 });
        colliders.push({ kind: "box", cx: wx - 16, cz: wz - 11, y0: baseY, y1: baseY + 0.6, hx: 2.6, hz: 3.4 });
        lootSpots.push({ x: wx + 3.5, z: wz - 3, y: baseY + 0.4, tier: "military", inside: false });
        lootSpots.push({ x: wx - 15.5, z: wz - 9.5, y: baseY + 0.4, tier: "military", inside: false });
        lootSpots.push({ x: wx - 6.5, z: wz + 4.5, y: baseY + 0.4, tier: "mid", inside: false });
        barrelSpots.push({ x: wx - 7, z: wz + 5 });
        barrelSpots.push({ x: wx - 8.2, z: wz + 3.8 });
        barrelSpots.push({ x: wx + 5.5, z: wz + 8 });
      }
      barrelSpots.push({ x: 598, z: -140 });
      barrelSpots.push({ x: 599.2, z: -138.2 });
      {
        const tx = 612, tz = -14;
        const by = terrainHeight(tx, tz);
        const concMat = lam(9407878);
        const steelMat = lam(5923435);
        const railMat = lam(3817282);
        const glassWindMat = lam(10467010, { transparent: true, opacity: 0.5 });
        const L1Z = tz, L2Z = tz - 7.9;
        const PLAT = 4.6;
        const mkPlatform = (pz, topY) => {
          const plat = new THREE9.Mesh(boxGeo, concMat);
          plat.scale.set(PLAT, 0.3, PLAT);
          plat.position.set(tx, topY - 0.15, pz);
          plat.castShadow = hi;
          plat.receiveShadow = hi;
          staticRoot.add(plat);
          colliders.push({ kind: "box", cx: tx, cz: pz, y0: topY - 0.3, y1: topY, hx: PLAT / 2, hz: PLAT / 2 });
        };
        mkPlatform(L1Z, by + 5.24);
        mkPlatform(L2Z, by + 10.48);
        const legGeo = new THREE9.CylinderGeometry(0.18, 0.22, 10.6, 8);
        for (const [ox, oz] of [[-1.7, -10.1], [1.7, -10.1], [-1.7, 2.1], [1.7, 2.1]]) {
          const leg = new THREE9.Mesh(legGeo, steelMat);
          leg.position.set(tx + ox, by + 5.3, tz + oz);
          leg.castShadow = hi;
          staticRoot.add(leg);
          colliders.push({ kind: "cylinder", cx: tx + ox, cz: tz + oz, y0: by, y1: by + 10.6, r: 0.24 });
        }
        for (const ox of [-1.7, 1.7]) {
          const brace = new THREE9.Mesh(boxGeo, steelMat);
          brace.scale.set(0.1, 0.1, 12.4);
          brace.position.set(tx + ox, by + 5.3, tz - 4);
          brace.rotation.x = 0.42;
          staticRoot.add(brace);
        }
        const rail = (cz, x0, x1, topY) => {
          const r = new THREE9.Mesh(boxGeo, railMat);
          r.scale.set(x1 - x0, 1, 0.08);
          r.position.set(tx + (x0 + x1) / 2, topY + 0.5, cz);
          r.castShadow = hi;
          staticRoot.add(r);
          colliders.push({ kind: "box", cx: tx + (x0 + x1) / 2, cz, y0: topY, y1: topY + 1, hx: (x1 - x0) / 2, hz: 0.04 });
        };
        rail(L1Z + PLAT / 2 - 0.06, -2.3, 2.3, by + 5.24);
        rail(L1Z - PLAT / 2 + 0.06, -2, 2.3, by + 5.24);
        addStairs(tx + 2.6, tz + 5.8, by, 16, "n");
        addStairs(tx - 2.6, tz - 2.05, by + 5.24, 16, "n");
        for (const sz of [-4.2, -6.2, -8.2]) {
          const sh = 0.32 * Math.max(1, Math.round((sz + 2.05) / -0.5) + 1);
          const sup = new THREE9.Mesh(boxGeo, steelMat);
          sup.scale.set(0.14, sh, 0.14);
          sup.position.set(tx - 2.6, by + sh / 2, tz + sz);
          staticRoot.add(sup);
        }
        const notch = new THREE9.Mesh(boxGeo, concMat);
        notch.scale.set(1.6, 0.3, 1.6);
        notch.position.set(tx - 2.2, by + 5.07, tz - 2);
        notch.castShadow = hi;
        notch.receiveShadow = hi;
        staticRoot.add(notch);
        colliders.push({ kind: "box", cx: tx - 2.2, cz: tz - 2, y0: by + 4.92, y1: by + 5.22, hx: 0.8, hz: 0.8 });
        const L2Y = by + 10.48;
        for (const [px, pz, sx, sz] of [
          [0, PLAT / 2 - 0.08, PLAT, 0.08],
          [0, -PLAT / 2 + 0.08, PLAT, 0.08],
          [PLAT / 2 - 0.08, 0, 0.08, PLAT],
          [-PLAT / 2 + 0.08, 0.8, 0.08, PLAT - 1.8]
        ]) {
          const pane = new THREE9.Mesh(boxGeo, glassWindMat);
          pane.scale.set(sx, 0.85, sz);
          pane.position.set(tx + px, L2Y + 0.45, L2Z + pz);
          staticRoot.add(pane);
          const hr = new THREE9.Mesh(boxGeo, railMat);
          hr.scale.set(sx + 0.06, 0.08, sz + 0.06);
          hr.position.set(tx + px, L2Y + 0.9, L2Z + pz);
          staticRoot.add(hr);
          colliders.push({ kind: "box", cx: tx + px, cz: L2Z + pz, y0: L2Y, y1: L2Y + 0.9, hx: sx / 2, hz: sz / 2 });
        }
        for (const [ox, oz] of [[-1.9, -1.9], [1.9, -1.9], [-1.9, 1.9], [1.9, 1.9]]) {
          const post = new THREE9.Mesh(boxGeo, steelMat);
          post.scale.set(0.12, 2.3, 0.12);
          post.position.set(tx + ox, L2Y + 1.15, L2Z + oz);
          staticRoot.add(post);
        }
        const roofT = new THREE9.Mesh(boxGeo, concMat);
        roofT.scale.set(PLAT + 0.8, 0.22, PLAT + 0.8);
        roofT.position.set(tx, L2Y + 2.45, L2Z);
        roofT.castShadow = hi;
        staticRoot.add(roofT);
        const ant = new THREE9.Mesh(new THREE9.CylinderGeometry(0.04, 0.05, 3.2, 6), steelMat);
        ant.position.set(tx + 1.2, L2Y + 4.1, L2Z + 1.2);
        staticRoot.add(ant);
        const vane = new THREE9.Mesh(boxGeo, lam(12595240));
        vane.scale.set(0.9, 0.3, 0.05);
        vane.position.set(tx - 0.8, L2Y + 3.9, L2Z - 0.8);
        staticRoot.add(vane);
        lootSpots.push({ x: tx - 0.6, z: L2Z - 0.6, y: L2Y + 0.35, tier: "military", inside: false });
        lootSpots.push({ x: tx + 0.8, z: L2Z + 0.7, y: L2Y + 0.35, tier: "mid", inside: false });
      }
      {
        const sx = 636, sz = -158;
        const sy = terrainHeight(sx, sz);
        const pole = new THREE9.Mesh(new THREE9.CylinderGeometry(0.06, 0.08, 4.2, 8), lam(14210248));
        pole.position.set(sx, sy + 2.1, sz);
        pole.castShadow = hi;
        staticRoot.add(pole);
        colliders.push({ kind: "cylinder", cx: sx, cz: sz, y0: sy, y1: sy + 4.2, r: 0.14 });
        const sockMat = lam(14181418);
        const sock = new THREE9.Mesh(new THREE9.ConeGeometry(0.42, 2.6, 8, 1, true), sockMat);
        sock.rotation.z = -Math.PI / 2;
        sock.position.set(1.3, 0, 0);
        const hinge = new THREE9.Group();
        hinge.position.set(0.3, 0, 0);
        hinge.add(sock);
        const windsock = new THREE9.Group();
        windsock.position.set(sx, sy + 3.9, sz);
        windsock.rotation.y = 0.9;
        windsock.add(hinge);
        for (const off of [-0.8, 0.3]) {
          const ring = new THREE9.Mesh(new THREE9.TorusGeometry(0.36, 0.05, 6, 10), lam(15262938));
          ring.rotation.y = Math.PI / 2;
          ring.position.set(1.3 + off, 0, 0);
          hinge.add(ring);
        }
        scene2.add(windsock);
        meteoAnim.windsock = windsock;
        meteoAnim.windsockCone = hinge;
      }
      {
        const px = 600, pz = -55;
        const py = meshHeight(px, pz);
        if (py > 2.5) {
          const pole = new THREE9.Mesh(new THREE9.CylinderGeometry(0.1, 0.13, 3.4, 8), lam(9080982));
          pole.position.set(px, py + 1.7, pz);
          pole.castShadow = hi;
          staticRoot.add(pole);
          const panel = textPanel(2.8, 1.6, (gc, w, h) => {
            gc.fillStyle = "#20422c";
            gc.fillRect(0, 0, w, h);
            gc.strokeStyle = "#ffe066";
            gc.lineWidth = 5;
            gc.strokeRect(5, 5, w - 10, h - 10);
            gc.fillStyle = "#ffffff";
            gc.font = "bold 30px Arial";
            gc.textAlign = "center";
            gc.textBaseline = "middle";
            gc.fillText("\xAB\u0411\u0415\u0420\u0401\u0417\u0410\xBB", w / 2, 30);
            gc.font = "bold 22px Arial";
            gc.fillStyle = "#ffe066";
            gc.fillText("\u0412\u041F\u041F 36/18", w / 2, 62);
            gc.font = "bold 15px Arial";
            gc.fillStyle = "#cfe2d0";
            gc.fillText("\u0414\u041B\u0418\u041D\u0410 170 \u041C \xB7 \u0413\u0420\u0423\u041D\u0422", w / 2, h - 22);
          });
          panel.position.set(px, py + 2.9, pz + 0.06);
          staticRoot.add(panel);
          const back3 = new THREE9.Mesh(new THREE9.PlaneGeometry(2.8, 1.6), lam(10133670));
          back3.position.set(px, py + 2.9, pz - 0.06);
          back3.rotation.y = Math.PI;
          staticRoot.add(back3);
          colliders.push({ kind: "cylinder", cx: px, cz: pz, y0: py, y1: py + 3.4, r: 0.18 });
        }
      }
      {
        const mk = Math.PI / 2;
        const corner = (cx, cz, ix, iz) => {
          const m1 = new THREE9.Mesh(boxGeo, paintMat);
          m1.scale.set(0.32, 0.02, 1.6);
          m1.position.set(cx + ix * 0.64, baseY + 0.16, cz + iz * 0.8);
          staticRoot.add(m1);
          const m2 = new THREE9.Mesh(boxGeo, paintMat);
          m2.scale.set(1.6, 0.02, 0.32);
          m2.position.set(cx + ix * 0.8, baseY + 0.16, cz + iz * 0.64);
          staticRoot.add(m2);
        };
        corner(651.5, -51, 1, 1);
        corner(658.5, -51, -1, 1);
        corner(651.5, -45, 1, -1);
        corner(658.5, -45, -1, -1);
        const ax = 646.5, az = -58;
        const ay = terrainHeight(ax, az);
        for (const ox of [-0.8, 0.8]) {
          const post = new THREE9.Mesh(new THREE9.CylinderGeometry(0.05, 0.06, 1.9, 6), lam(9080982));
          post.position.set(ax + ox, ay + 0.95, az);
          post.castShadow = hi;
          staticRoot.add(post);
          colliders.push({ kind: "cylinder", cx: ax + ox, cz: az, y0: ay, y1: ay + 1.9, r: 0.1 });
        }
        const ap = textPanel(2.3, 1.35, (gc, w, h) => {
          gc.fillStyle = "#1e2c3a";
          gc.fillRect(0, 0, w, h);
          gc.strokeStyle = "#7fd0e8";
          gc.lineWidth = 4;
          gc.strokeRect(4, 4, w - 8, h - 8);
          gc.fillStyle = "#7fd0e8";
          gc.font = "bold 26px Arial";
          gc.textAlign = "center";
          gc.textBaseline = "middle";
          gc.fillText("\u0410\u042D\u0420\u041E\u041A\u041B\u0423\u0411", w / 2, 24);
          gc.fillStyle = "#ffffff";
          gc.font = "bold 17px Arial";
          gc.fillText("\xAB\u0411\u0415\u0420\u0401\u0417\u0410\xBB", w / 2, 50);
          gc.fillStyle = "#cfe2d0";
          gc.font = "bold 13px Arial";
          gc.fillText("\u041C\u041E\u0422\u041E\u0414\u0415\u041B\u042C\u0422\u0410\u041F\u041B\u0410\u041D \xAB\u0418\u041A\u0410\u0420\xBB", w / 2, 72);
          gc.fillStyle = "#ffe066";
          gc.font = "bold 13px Arial";
          gc.fillText("[F] \u2014 \u0412\u0417\u041B\u0401\u0422 \xB7 \u041E\u0421\u041D. 1951", w / 2, h - 18);
        });
        ap.position.set(ax, ay + 1.55, az + 0.05);
        ap.rotation.y = mk;
        staticRoot.add(ap);
        const ab = new THREE9.Mesh(new THREE9.PlaneGeometry(2.3, 1.35), lam(10133670));
        ab.position.set(ax, ay + 1.55, az - 0.05);
        ab.rotation.y = mk + Math.PI;
        staticRoot.add(ab);
        lootSpots.push({ x: ax + 1.2, z: az + 1.6, y: ay + 0.12, tier: "mid", inside: false, guaranteed: true, forceId: "energy" });
        lootSpots.push({ x: 651, z: -30, y: terrainHeight(651, -30) + 0.12, tier: "mid", inside: false, guaranteed: true, forceId: "medkit" });
      }
    }
  }
  {
    const randB = mulberry32(777);
    for (const t of towns) {
      if (t.kind === "watertower") continue;
      if (t.kind === "meteo") continue;
      if (t.kind === "oilfield") continue;
      if (t.kind === "garages") continue;
      const n = t.kind === "military" || t.kind === "port" || t.kind === "airstrip" ? 5 : t.kind === "sawmill" ? 4 : t.kind === "town" ? 3 : t.kind === "radio" ? 3 : 1;
      let placed = 0;
      for (let tries = 0; tries < 30 && placed < n; tries++) {
        const ang = randB() * Math.PI * 2;
        const dist = 10 + randB() * (t.radius - 14);
        const bx = t.x + Math.cos(ang) * dist;
        const bz = t.z + Math.sin(ang) * dist;
        if (terrainHeight(bx, bz) < 2) continue;
        if (overlapsBuilding(bx, bz, 1.6)) continue;
        if (onRunwayPad(bx, bz)) continue;
        if (onAirstripKeepOut(bx, bz)) continue;
        if (barrelSpots.some((s) => Math.hypot(s.x - bx, s.z - bz) < 3.5)) continue;
        barrelSpots.push({ x: bx, z: bz });
        placed++;
      }
    }
  }
  const fountainRimGeo = new THREE9.CylinderGeometry(3.4, 3.6, 0.8, 18);
  const fountainWaterGeo = new THREE9.CylinderGeometry(3.05, 3.05, 0.16, 18);
  const fountainPillarGeo = new THREE9.CylinderGeometry(0.5, 0.65, 1.9, 12);
  const fountainBowlGeo = new THREE9.CylinderGeometry(1.3, 0.95, 0.42, 12);
  {
    const c = towns[4];
    if (c && c.kind === "town") {
      const fy = terrainHeight(c.x, c.z);
      const stoneMat = lam(10131084);
      const rim = new THREE9.Mesh(fountainRimGeo, stoneMat);
      rim.position.set(c.x, fy + 0.4, c.z);
      rim.castShadow = hi;
      rim.receiveShadow = hi;
      staticRoot.add(rim);
      const water = new THREE9.Mesh(fountainWaterGeo, lam(isWinter() ? 11784159 : 4881812));
      water.position.set(c.x, fy + 0.66, c.z);
      staticRoot.add(water);
      const pillar = new THREE9.Mesh(fountainPillarGeo, stoneMat);
      pillar.position.set(c.x, fy + 1.45, c.z);
      pillar.castShadow = hi;
      staticRoot.add(pillar);
      const bowl = new THREE9.Mesh(fountainBowlGeo, stoneMat);
      bowl.position.set(c.x, fy + 2.45, c.z);
      bowl.castShadow = hi;
      staticRoot.add(bowl);
      colliders.push({ kind: "cylinder", cx: c.x, cz: c.z, y0: fy, y1: fy + 0.95, r: 3.6 });
      colliders.push({ kind: "cylinder", cx: c.x, cz: c.z, y0: fy + 0.95, y1: fy + 2.7, r: 0.7 });
      lootSpots.push({ x: c.x + 5, z: c.z + 3, y: terrainHeight(c.x + 5, c.z + 3) + 0.25, tier: "mid", inside: false });
      lootSpots.push({ x: c.x - 4, z: c.z - 5, y: terrainHeight(c.x - 4, c.z - 5) + 0.25, tier: "mid", inside: false });
    }
  }
  const busMetalMat = lam(4872802);
  const busGlassMat = lam(10467010, { transparent: true, opacity: 0.5 });
  const busWoodMat = lam(8019775);
  function addBusStop(x, z, name, rotY) {
    const y = meshHeight(x, z) + 0.1;
    if (y < 2.1) return;
    BUS_STOPS.push({ x, z, y, yaw: rotY, name });
    colliders.push({ kind: "box", cx: x, cz: z, y0: y, y1: y + 2.6, hx: 2, hz: 1 });
    lootSpots.push({ x: x + 2.5, z: z + 0.6, y: y + 0.25, tier: "common", inside: false });
    if (false) {
      const g = new THREE9.Group();
      const roof = new THREE9.Mesh(boxGeo, busMetalMat);
      roof.scale.set(3.8, 0.14, 1.8);
      roof.position.set(0, 2.55, 0);
      roof.castShadow = hi;
      g.add(roof);
      for (const [px, pz] of [[-1.7, -0.75], [1.7, -0.75], [-1.7, 0.75], [1.7, 0.75]]) {
        const post = new THREE9.Mesh(boxGeo, busMetalMat);
        post.scale.set(0.12, 2.5, 0.12);
        post.position.set(px, 1.25, pz);
        g.add(post);
      }
      const back = new THREE9.Mesh(boxGeo, busGlassMat);
      back.scale.set(3.6, 1.6, 0.06);
      back.position.set(0, 1.6, -0.72);
      g.add(back);
      const sideG = new THREE9.Mesh(boxGeo, busGlassMat);
      sideG.scale.set(0.06, 1.6, 1.4);
      sideG.position.set(1.77, 1.6, 0);
      g.add(sideG);
      const bench = new THREE9.Mesh(boxGeo, busWoodMat);
      bench.scale.set(3.4, 0.12, 0.5);
      bench.position.set(0, 0.62, -0.42);
      bench.castShadow = hi;
      g.add(bench);
      for (const bx of [-1.4, 1.4]) {
        const leg = new THREE9.Mesh(boxGeo, busMetalMat);
        leg.scale.set(0.1, 0.55, 0.4);
        leg.position.set(bx, 0.28, -0.42);
        g.add(leg);
      }
      const signPole = new THREE9.Mesh(busSignPoleGeo, busMetalMat);
      signPole.position.set(2.25, 1.3, -0.5);
      g.add(signPole);
      const sign = textPanel(1.35, 0.68, (gc, w, h) => {
        gc.fillStyle = "#1c5c9e";
        gc.fillRect(0, 0, w, h);
        gc.strokeStyle = "#ffffff";
        gc.lineWidth = 5;
        gc.strokeRect(4, 4, w - 8, h - 8);
        gc.fillStyle = "#cfe3f5";
        gc.font = "bold 17px Arial";
        gc.textAlign = "center";
        gc.textBaseline = "middle";
        gc.fillText("\u041E\u0421\u0422\u0410\u041D\u041E\u0412\u041A\u0410", w / 2, 28);
        gc.fillStyle = "#ffffff";
        gc.font = "bold 21px Arial";
        gc.fillText(name, w / 2, 62);
        gc.font = "bold 13px Arial";
        gc.fillStyle = "#9fc2e0";
        gc.fillText("\u0410\u0412\u0422\u041E\u0411\u0423\u0421 \u2116 103", w / 2, h - 16);
      });
      sign.position.set(2.25, 2.2, -0.5);
      g.add(sign);
      const signBack = new THREE9.Mesh(new THREE9.PlaneGeometry(1.35, 0.68), lam(10133670));
      signBack.position.set(2.25, 2.2, -0.56);
      signBack.rotation.y = Math.PI;
      g.add(signBack);
      g.position.set(x, y, z);
      g.rotation.y = rotY;
      staticRoot.add(g);
    }
  }
  const busSignPoleGeo = new THREE9.CylinderGeometry(0.05, 0.05, 2.6, 6);
  function addRoadSign(x, z, rotY, townName, distM) {
    const y = meshHeight(x, z) + 0.12;
    if (y < 1.6) return;
    const pole = new THREE9.Mesh(roadSignPoleGeo, lam(8028037));
    pole.position.set(x, y + 1.35, z);
    pole.castShadow = hi;
    staticRoot.add(pole);
    const sign = textPanel(1.6, 0.8, (gc, w, h) => {
      gc.fillStyle = "#1c5c9e";
      gc.fillRect(0, 0, w, h);
      gc.strokeStyle = "#ffffff";
      gc.lineWidth = 5;
      gc.strokeRect(5, 5, w - 10, h - 10);
      gc.fillStyle = "#ffffff";
      gc.font = "bold 24px Arial";
      gc.textAlign = "center";
      gc.textBaseline = "middle";
      gc.fillText(townName, w / 2, 34);
      gc.font = "bold 16px Arial";
      gc.fillStyle = "#cfe3f5";
      gc.fillText(`${distM} \u043C`, w / 2, h - 26);
      gc.fillStyle = "#ffe066";
      gc.beginPath();
      gc.moveTo(w - 40, h - 34);
      gc.lineTo(w - 24, h - 34);
      gc.lineTo(w - 32, h - 20);
      gc.closePath();
      gc.fill();
    });
    sign.position.set(x, y + 2.32, z);
    sign.rotation.y = rotY;
    staticRoot.add(sign);
    const signBack = new THREE9.Mesh(new THREE9.PlaneGeometry(1.6, 0.8), lam(10133670));
    signBack.position.set(x, y + 2.32, z);
    signBack.rotation.y = rotY + Math.PI;
    staticRoot.add(signBack);
    colliders.push({ kind: "cylinder", cx: x, cz: z, y0: y, y1: y + 2.7, r: 0.12 });
  }
  const roadSignPoleGeo = new THREE9.CylinderGeometry(0.05, 0.06, 2.7, 6);
  const zebraMat = lam(15263455);
  const humpMat = lam(4014150);
  const humpPaint = lam(14202684);
  for (let j = 0; j < TOWNS_LAYOUT.length; j++) {
    const town = TOWNS_LAYOUT[j];
    const link = ROAD_LINKS.find(([ai, bi]) => ai === j || bi === j);
    if (!link) continue;
    const other = link[0] === j ? TOWNS_LAYOUT[link[1]] : TOWNS_LAYOUT[link[0]];
    const dx = other.x - town.x, dz = other.z - town.z;
    const len = Math.hypot(dx, dz);
    const ux = dx / len, uz = dz / len;
    const rotY = Math.atan2(ux, uz);
    const tZ = (town.radius + 10) / len;
    const zx = town.x + dx * tZ, zz = town.z + dz * tZ;
    const zy = meshHeight(zx, zz);
    if (zy <= 1.6) continue;
    for (let s = 0; s < 6; s++) {
      const off = (s - 2.5) * 0.62;
      const stripe = new THREE9.Mesh(boxGeo, zebraMat);
      stripe.scale.set(7, 0.04, 0.34);
      stripe.position.set(zx + ux * off, zy + 0.1, zz + uz * off);
      stripe.rotation.y = rotY;
      stripe.receiveShadow = hi;
      staticRoot.add(stripe);
    }
    const hx2 = zx + ux * 3.1, hz2 = zz + uz * 3.1;
    const hump = new THREE9.Mesh(boxGeo, humpMat);
    hump.scale.set(7, 0.22, 1.15);
    hump.position.set(hx2, zy + 0.15, hz2);
    hump.rotation.y = rotY;
    hump.castShadow = hi;
    hump.receiveShadow = hi;
    staticRoot.add(hump);
    const face = new THREE9.Mesh(boxGeo, humpPaint);
    face.scale.set(7, 0.1, 0.16);
    face.position.set(hx2 - ux * 0.62, zy + 0.2, hz2 - uz * 0.62);
    face.rotation.y = rotY;
    staticRoot.add(face);
    colliders.push({ kind: "box", cx: hx2, cz: hz2, y0: zy, y1: zy + 0.26, hx: 3.5, hz: 0.6, stair: true, bump: true });
    BUMP_SPOTS.push({ x: hx2, z: hz2, y: zy, ux, uz, h: 0.26 });
    const tP = (town.radius + 24) / len;
    const gx = town.x + dx * tP - uz * 4.4, gz = town.z + dz * tP + ux * 4.4;
    const gy = meshHeight(gx, gz);
    if (gy <= 1.6) continue;
    const sg = new THREE9.Group();
    sg.position.set(gx, gy + 0.1, gz);
    sg.rotation.y = rotY;
    const pole = new THREE9.Mesh(roadSignPoleGeo, lam(8028037));
    pole.position.set(0, 1.3, 0);
    pole.castShadow = hi;
    sg.add(pole);
    const panel = textPanel(1.9, 1, (gc, w, h) => {
      gc.fillStyle = "#15508a";
      gc.fillRect(0, 0, w, h);
      gc.strokeStyle = "#ffffff";
      gc.lineWidth = 5;
      gc.strokeRect(5, 5, w - 10, h - 10);
      gc.fillStyle = "#ffffff";
      gc.textAlign = "center";
      gc.textBaseline = "middle";
      gc.font = "bold 30px Arial";
      gc.fillText(SHORT_NAMES[j], w / 2, 34);
      gc.font = "bold 22px Arial";
      gc.fillStyle = "#ffd24a";
      gc.fillText("60", w / 2, 72);
    });
    panel.position.set(0, 2.25, 0.04);
    sg.add(panel);
    staticRoot.add(sg);
    colliders.push({ kind: "cylinder", cx: gx, cz: gz, y0: gy, y1: gy + 2.6, r: 0.1 });
  }
  {
    const t1 = findDryT(0, 4, 0.35);
    if (t1 !== null) {
      const a = TOWNS_LAYOUT[0], b = TOWNS_LAYOUT[4];
      const abx = b.x - a.x, abz = b.z - a.z;
      const len = Math.hypot(abx, abz);
      const px = -abz / len * 7.5, pz = abx / len * 7.5;
      addBusStop(a.x + abx * t1 + px, a.z + abz * t1 + pz, "\xAB\u041A\u0410\u041C\u0415\u041D\u041A\u0410-\u0422\u0420\u0410\u0421\u0421\u0410\xBB", Math.atan2(abx, abz) - Math.PI / 2);
    }
    const t2 = findDryT(2, 4, 0.3);
    if (t2 !== null) {
      const a = TOWNS_LAYOUT[2], b = TOWNS_LAYOUT[4];
      const abx = b.x - a.x, abz = b.z - a.z;
      const len = Math.hypot(abx, abz);
      const px = -abz / len * 7.5, pz = abx / len * 7.5;
      addBusStop(a.x + abx * t2 + px, a.z + abz * t2 + pz, "\xAB\u0414\u0423\u0411\u041A\u0418-\u0422\u0420\u0410\u0421\u0421\u0410\xBB", Math.atan2(abx, abz) - Math.PI / 2);
    }
  }
  function addRouteMiniSign(ai, bi, tPref, townName) {
    const t = findDryT(ai, bi, tPref);
    if (t === null) return;
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi];
    const abx = b.x - a.x, abz = b.z - a.z;
    const len = Math.hypot(abx, abz);
    const ux = abx / len, uz = abz / len;
    addRoadSign(a.x + abx * t - uz * 5.4, a.z + abz * t + ux * 5.4, Math.atan2(ux, uz), townName, round50(len * (1 - t)));
  }
  addRouteMiniSign(4, 7, 0.45, "\u041B\u0423\u0413\u041E\u0412\u041E\u0415");
  addRouteMiniSign(2, 9, 0.35, "\u041F\u041E\u0420\u0422 \xAB\u0417\u0410\u0422\u041E\u041D\xBB");
  addRouteMiniSign(1, 8, 0.5, "\u041B\u0415\u0421\u041D\u0410\u042F");
  const postWhiteMat = lam(15526626);
  const postCapMat = lam(1908774);
  const postGeo = new THREE9.BoxGeometry(0.15, 1.1, 0.15);
  const postCapGeo = new THREE9.BoxGeometry(0.19, 0.13, 0.19);
  function addRoutePost(x, z, rotY, route, dest, distM) {
    const y = meshHeight(x, z) + 0.1;
    if (y < 1.6) return;
    const post = new THREE9.Mesh(postGeo, postWhiteMat);
    post.position.set(x, y + 0.55, z);
    post.castShadow = hi;
    staticRoot.add(post);
    const cap = new THREE9.Mesh(postCapGeo, postCapMat);
    cap.position.set(x, y + 1.16, z);
    staticRoot.add(cap);
    const nx = Math.sin(rotY), nz = Math.cos(rotY);
    const plate = textPanel(1.3, 0.62, (gc, w, h) => {
      gc.fillStyle = "#f2f1ec";
      gc.fillRect(0, 0, w, h);
      gc.strokeStyle = "#23262b";
      gc.lineWidth = 6;
      gc.strokeRect(5, 5, w - 10, h - 10);
      gc.fillStyle = "#b02020";
      gc.font = "bold 38px Arial";
      gc.textAlign = "left";
      gc.textBaseline = "middle";
      gc.fillText(route, 16, 38);
      gc.fillStyle = "#15181c";
      gc.font = "bold 30px Arial";
      gc.textAlign = "right";
      gc.fillText(`${round50(distM)} \u043C`, w - 14, 38);
      gc.font = "bold 30px Arial";
      gc.textAlign = "center";
      gc.fillStyle = "#1a1d21";
      gc.fillText(dest, w / 2, 92);
    });
    plate.position.set(x + nx * 0.12, y + 0.95, z + nz * 0.12);
    plate.rotation.y = rotY;
    plate.receiveShadow = false;
    staticRoot.add(plate);
    const back = new THREE9.Mesh(new THREE9.PlaneGeometry(1.3, 0.62), lam(10133670));
    back.position.set(x - nx * 0.12, y + 0.95, z - nz * 0.12);
    back.rotation.y = rotY + Math.PI;
    staticRoot.add(back);
  }
  const roadPaintMat = new THREE9.MeshLambertMaterial({
    map: signTex,
    alphaTest: 0.4,
    side: THREE9.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4
  });
  function paintRouteOnRoad(ai, bi, fromA, route) {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi];
    const abx = b.x - a.x, abz = b.z - a.z;
    const len = Math.hypot(abx, abz);
    const ux = abx / len, uz = abz / len;
    const steps = Math.ceil(len / 14);
    const PAINT_NAMES = [
      "\u041A\u0410\u041C\u0415\u041D\u041A\u0410",
      "\u041F\u0420\u0418\u041C\u041E\u0420\u0421\u041A",
      "\u0414\u0423\u0411\u041A\u0418",
      "\u0416\u0415\u041B\u0415\u0417\u041D\u041E\u0413\u041E\u0420\u0421\u041A",
      "\u0426\u0415\u041D\u0422\u0420",
      "\u0417\u0410\u0420\u0415\u0427\u042C\u0415",
      "\u0411\u0410\u0417\u0410 \xAB\u0429\u0418\u0422\xBB",
      "\u041B\u0423\u0413\u041E\u0412\u041E\u0415",
      "\u041B\u0415\u0421\u041D\u0410\u042F",
      "\u041F\u041E\u0420\u0422",
      "\u0424\u041E\u0420\u0422"
    ];
    const dest = fromA ? PAINT_NAMES[bi] : PAINT_NAMES[ai];
    const ref = fromA ? a : b;
    let found = null;
    for (let off = ref.radius + 18; off < ref.radius + 120 && !found; off += 9) {
      const t = fromA ? off / len : 1 - off / len;
      if (t <= 0.05 || t >= 0.95) break;
      const x = a.x + abx * t, z = a.z + abz * t;
      const th = terrainHeight(x, z);
      const br = bridgeAt(x, z);
      if (th < 1.5 && !br) continue;
      const si = Math.max(0, Math.min(steps - 1, Math.floor(t * steps)));
      const mt = (si + 0.5) / steps;
      const plateY = br ? roadSurfaceY(x, z) ?? terrainHeight(x, z) + 0.06 : terrainHeight(a.x + abx * mt, a.z + abz * mt) + 0.06;
      if (!br && Math.abs(plateY - th) > 0.45) continue;
      let bad = false;
      outer: for (const tn of towns) {
        for (const bb of tn.buildings) {
          if (Math.abs(x - bb.cx) < bb.w / 2 + 6 && Math.abs(z - bb.cz) < bb.d / 2 + 6) {
            bad = true;
            break outer;
          }
        }
      }
      if (bad) continue;
      found = { x, z, y: plateY };
    }
    if (!found) return;
    const W = 4.8, H = 2.6;
    const plate = textPanel(W, H, (gc, w, h) => {
      gc.clearRect(0, 0, w, h);
      gc.fillStyle = "rgba(30,30,30,0.35)";
      gc.font = "bold 86px Arial";
      gc.textAlign = "center";
      gc.textBaseline = "alphabetic";
      gc.fillText(route, w / 2 + 4, 78);
      gc.font = "bold 36px Arial";
      gc.fillText(dest, w / 2 + 3, 118);
      gc.fillStyle = "#eceade";
      gc.font = "bold 86px Arial";
      gc.fillText(route, w / 2, 76);
      gc.font = "bold 36px Arial";
      gc.fillText(dest, w / 2, 116);
    });
    plate.material = roadPaintMat;
    plate.receiveShadow = hi;
    plate.geometry.rotateX(-Math.PI / 2);
    plate.rotation.y = fromA ? Math.atan2(-ux, -uz) : Math.atan2(ux, uz);
    plate.position.set(found.x, found.y + 0.02, found.z);
    staticRoot.add(plate);
  }
  ROAD_LINKS.forEach(([ai, bi], k) => {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi];
    const abx = b.x - a.x, abz = b.z - a.z;
    const len = Math.hypot(abx, abz);
    const ux = abx / len, uz = abz / len;
    const route = ROUTE_NUMS[k] ?? "\u0420-1";
    const nPosts = Math.max(1, Math.floor(len / 250));
    for (let i = 1; i <= nPosts; i++) {
      const t = (i - 0.35) / (nPosts + 0.3);
      const cx = a.x + abx * t, cz = a.z + abz * t;
      if (meshHeight(cx, cz) < 1.6) continue;
      const dA = len * t, dB = len * (1 - t);
      const toA = dA <= dB;
      const dest = toA ? SHORT_NAMES[ai] : SHORT_NAMES[bi];
      const rotY = toA ? Math.atan2(-ux, -uz) : Math.atan2(ux, uz);
      addRoutePost(cx - uz * 5.6, cz + ux * 5.6, rotY, route, dest, toA ? dA : dB);
    }
    paintRouteOnRoad(ai, bi, true, route);
    paintRouteOnRoad(ai, bi, false, route);
  });
  {
    const t3 = findDryT(1, 8, 0.55);
    if (t3 !== null) {
      const a = TOWNS_LAYOUT[1], b = TOWNS_LAYOUT[8];
      const abx = b.x - a.x, abz = b.z - a.z;
      const len = Math.hypot(abx, abz);
      const px = -abz / len * 7.5, pz = abx / len * 7.5;
      addBusStop(a.x + abx * t3 + px, a.z + abz * t3 + pz, "\xAB\u041B\u0415\u0421\u041D\u0410\u042F-\u0422\u0420\u0410\u0421\u0421\u0410\xBB", Math.atan2(abx, abz) - Math.PI / 2);
    }
    const t4 = findDryT(4, 7, 0.5);
    if (t4 !== null) {
      const a = TOWNS_LAYOUT[4], b = TOWNS_LAYOUT[7];
      const abx = b.x - a.x, abz = b.z - a.z;
      const len = Math.hypot(abx, abz);
      const px = -abz / len * 7.5, pz = abx / len * 7.5;
      addBusStop(a.x + abx * t4 + px, a.z + abz * t4 + pz, "\xAB\u041B\u0423\u0413\u041E\u0412\u041E\u0415-\u0422\u0420\u0410\u0421\u0421\u0410\xBB", Math.atan2(abx, abz) - Math.PI / 2);
    }
  }
  {
    for (const hm of hamletSpots()) {
      const y0 = terrainHeight(hm.x, hm.z);
      buildHouse({ cx: hm.x, cz: hm.z, w: hm.w, d: hm.d, h: hm.h, rot: 0, doorSide: hm.doorSide, type: hm.type }, y0, "common");
      allBuildings.push({ cx: hm.x, cz: hm.z, w: hm.w, d: hm.d, h: hm.h, rot: 0, doorSide: hm.doorSide, type: hm.type });
      if (hm.shed) {
        buildHouse({ cx: hm.x + 8, cz: hm.z + 6, w: 3.8, d: 3.2, h: 2.6, rot: 0, doorSide: 1, type: "shed" }, terrainHeight(hm.x + 8, hm.z + 6), "common");
        allBuildings.push({ cx: hm.x + 8, cz: hm.z + 6, w: 3.8, d: 3.2, h: 2.6, rot: 0, doorSide: 1, type: "shed" });
      }
      lootSpots.push({ x: hm.x + hm.w / 2 + 2, z: hm.z, y: terrainHeight(hm.x + hm.w / 2 + 2, hm.z) + 0.25, tier: "common", inside: false });
    }
  }
  const CONTAINER_COLORS = [10502192, 3166368, 3829824, 11565096, 7370880, 9067112];
  const containerMats = CONTAINER_COLORS.map((c) => lam(c));
  function addContainer(x, z, rotY, stack) {
    if (onAnyRoad(x, z, 5.5)) return;
    const baseY = terrainHeight(x, z);
    for (let s = 0; s < stack; s++) {
      const m = new THREE9.Mesh(boxGeo, containerMats[Math.floor(Math.random() * containerMats.length)]);
      m.scale.set(6.1, 2.6, 2.44);
      m.position.set(x, baseY + 1.3 + s * 2.6, z);
      m.rotation.y = rotY;
      m.castShadow = hi;
      staticRoot.add(m);
    }
    const swap = Math.abs(Math.sin(rotY)) > 0.5;
    colliders.push({
      kind: "box",
      cx: x,
      cz: z,
      y0: baseY,
      y1: baseY + 2.6 * stack,
      hx: swap ? 1.22 : 3.05,
      hz: swap ? 3.05 : 1.22
    });
    if (Math.random() < 0.4) {
      const side = Math.random() < 0.5 ? 1 : -1;
      lootSpots.push({
        x: x + (swap ? side * 1.6 : side * 3.4),
        z: z + (swap ? side * 3.4 : side * 1.6),
        y: terrainHeight(x, z) + 0.25,
        tier: "mid",
        inside: false
      });
    }
  }
  const port = towns[9];
  if (port) {
    const rand2 = mulberry32(777);
    for (let i = 0; i < 12; i++) {
      const ang = rand2() * Math.PI * 2;
      const dist = 25 + rand2() * 60;
      addContainer(port.x + Math.cos(ang) * dist, port.z + Math.sin(ang) * dist, rand2() < 0.5 ? 0 : Math.PI / 2, rand2() < 0.3 ? 2 : 1);
    }
    const craneBase = terrainHeight(port.x + 40, port.z - 30);
    const legMat = lam(13213735);
    for (const lx of [0, 14]) {
      const leg = new THREE9.Mesh(boxGeo, legMat);
      leg.scale.set(1, 16, 1);
      leg.position.set(port.x + 40 + lx, craneBase + 8, port.z - 30);
      staticRoot.add(leg);
      colliders.push({ kind: "box", cx: port.x + 40 + lx, cz: port.z - 30, y0: craneBase, y1: craneBase + 16, hx: 0.5, hz: 0.5 });
    }
    const beam = new THREE9.Mesh(boxGeo, legMat);
    beam.scale.set(20, 1.2, 1);
    beam.position.set(port.x + 47, craneBase + 16, port.z - 30);
    staticRoot.add(beam);
    const cabin = new THREE9.Mesh(boxGeo, lam(9075290));
    cabin.scale.set(2.4, 2, 2.4);
    cabin.position.set(port.x + 47, craneBase + 14.2, port.z - 30);
    staticRoot.add(cabin);
  }
  const fenceConcreteMat = new THREE9.MeshLambertMaterial({ color: 7039840 });
  applyWorldTexture(fenceConcreteMat, loadPhotoTexture("concrete_diff.webp", makeConcreteTexture), 0.22, 0.5);
  const fenceWoodMat = new THREE9.MeshLambertMaterial({ color: 9075290 });
  applyWorldTexture(fenceWoodMat, loadPhotoTexture("weathered_planks_diff.webp", makePlankTexture), 0.3, 0.5);
  const fenceMats = {
    panel: fenceConcreteMat,
    post: fenceConcreteMat,
    stripeLight: lam(14200864),
    stripeDark: lam(3355182)
  };
  const fenceWoodMats = {
    panel: fenceWoodMat,
    post: fenceWoodMat,
    stripeLight: lam(14200864),
    stripeDark: lam(3355182)
  };
  const _fenceX = new THREE9.Vector3(1, 0, 0);
  const _fenceDir = new THREE9.Vector3();
  function addTerrainFence(cx, cz, R, style, gates) {
    const mats = style === "concrete" ? fenceMats : fenceWoodMats;
    const glbFence = NEW_PROPS && style === "concrete";
    for (const s of planFence(cx, cz, R, style, gates, glbFence ? 2.4 : 3)) {
      if (glbFence && s.mat === "panel") {
        NEW_SPOTS.fences.push(s);
        if (s.col) colliders.push({ kind: "box", cx: s.x, cz: s.z, y0: s.col.y0, y1: s.col.y1, hx: s.col.hx, hz: s.col.hz });
        continue;
      }
      if (glbFence && s.mat === "post" && s.sx < 0.4) continue;
      const m = new THREE9.Mesh(boxGeo, mats[s.mat]);
      m.scale.set(s.sx, s.sy, s.sz);
      m.position.set(s.x, s.y, s.z);
      if (s.dir) m.quaternion.setFromUnitVectors(_fenceX, _fenceDir.set(s.dir[0], s.dir[1], s.dir[2]).normalize());
      m.castShadow = hi;
      staticRoot.add(m);
      if (s.col) colliders.push({ kind: "box", cx: s.x, cz: s.z, y0: s.col.y0, y1: s.col.y1, hx: s.col.hx, hz: s.col.hz });
    }
  }
  const towerLegGeo = new THREE9.CylinderGeometry(0.16, 0.2, 5.2, 6);
  const towerRoofGeo = new THREE9.ConeGeometry(3.4, 1.6, 4);
  const mil = towns[6];
  if (mil && mil.kind === "military") {
    addTerrainFence(mil.x, mil.z, 95, "concrete", [
      { side: 0, at: mil.x, w: 12 },
      // север, пешая
      { side: 2, at: mil.x, w: 12 },
      // юг, пешая
      ...roadGates(mil.x, mil.z, 95, 12)
      // v43: ВСЕ трассы — Р-6 (юг, x≈19.3) + транзит Р-3 через угол (восток z≈−155, юг x≈45)
    ]);
    const rand2 = mulberry32(4242);
    for (let i = 0; i < 6; i++) {
      const ang = rand2() * Math.PI * 2;
      const dist = 40 + rand2() * 40;
      addContainer(mil.x + Math.cos(ang) * dist, mil.z + Math.sin(ang) * dist, rand2() < 0.5 ? 0 : Math.PI / 2, 1);
    }
    for (const [tx, tz] of [[mil.x - 70, mil.z - 65], [mil.x + 65, mil.z + 60]]) {
      const by = terrainHeight(tx, tz);
      const legMat = lam(4869970);
      for (const [ox, oz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) {
        const leg = new THREE9.Mesh(towerLegGeo, legMat);
        leg.position.set(tx + ox, by + 2.6, tz + oz);
        leg.castShadow = hi;
        staticRoot.add(leg);
        colliders.push({ kind: "cylinder", cx: tx + ox, cz: tz + oz, y0: by, y1: by + 5.2, r: 0.25 });
      }
      const plat = new THREE9.Mesh(boxGeo, lam(5922642));
      plat.scale.set(4.4, 0.28, 4.4);
      plat.position.set(tx, by + 5.1, tz);
      plat.castShadow = hi;
      staticRoot.add(plat);
      colliders.push({ kind: "box", cx: tx, cz: tz, y0: by + 4.96, y1: by + 5.24, hx: 2.2, hz: 2.2 });
      const railMat = lam(3817282);
      for (const [rx, rz, sx, sz] of [
        [0.6, -2.1, 3.2, 0.08],
        // север (западный край — проём входа)
        [0, 2.1, 4.4, 0.08],
        // юг
        [-2.1, 0.55, 0.08, 3.1],
        // запад (северный край — проём)
        [2.1, 0, 0.08, 4.4]
        // восток
      ]) {
        const rail = new THREE9.Mesh(boxGeo, railMat);
        rail.scale.set(sx, 1, sz);
        rail.position.set(tx + rx, by + 5.8, tz + rz);
        staticRoot.add(rail);
        colliders.push({ kind: "box", cx: tx + rx, cz: tz + rz, y0: by + 5.24, y1: by + 6.3, hx: sx / 2, hz: sz / 2 });
      }
      const roof = new THREE9.Mesh(towerRoofGeo, legMat);
      roof.position.set(tx, by + 8.1, tz);
      roof.rotation.y = Math.PI / 4;
      staticRoot.add(roof);
      addStairs(tx - 2.6, tz + 5.8, by, 16, "n");
      lootSpots.push({ x: tx, z: tz, y: by + 5.5, tier: "military", inside: false });
    }
  }
  {
    const woodMat = lam(7031343);
    const wood2Mat = lam(8214584);
    const huntRailMat = lam(5914664);
    for (const spot of [
      { x: -150, z: -325 },
      // холм над Луговым, вид на залив
      { x: 200, z: 75 },
      // восточный склон над Фермой
      { x: 0, z: 500 }
      // южное нагорье
    ]) {
      const by = terrainHeight(spot.x, spot.z);
      if (by < 3) continue;
      const tx = spot.x, tz = spot.z;
      for (const [ox, oz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) {
        const leg = new THREE9.Mesh(boxGeo, woodMat);
        leg.scale.set(0.2, 5, 0.2);
        leg.position.set(tx + ox, by + 2.5, tz + oz);
        leg.castShadow = hi;
        staticRoot.add(leg);
        colliders.push({ kind: "cylinder", cx: tx + ox, cz: tz + oz, y0: by, y1: by + 5, r: 0.22 });
      }
      for (const [ox, oz] of [[-1.4, 0], [1.4, 0], [0, -1.4], [0, 1.4]]) {
        const brace = new THREE9.Mesh(boxGeo, woodMat);
        brace.scale.set(ox !== 0 ? 0.12 : 3, 0.12, ox !== 0 ? 3 : 0.12);
        brace.position.set(tx + ox * 0.7, by + 2.6, tz + oz * 0.7);
        brace.rotation.z = ox !== 0 ? 0.5 : 0;
        brace.rotation.x = ox !== 0 ? 0 : 0.5;
        staticRoot.add(brace);
      }
      const plat = new THREE9.Mesh(boxGeo, wood2Mat);
      plat.scale.set(3.8, 0.24, 3.8);
      plat.position.set(tx, by + 5.12, tz);
      plat.castShadow = hi;
      plat.receiveShadow = hi;
      staticRoot.add(plat);
      colliders.push({ kind: "box", cx: tx, cz: tz, y0: by + 5, y1: by + 5.24, hx: 1.9, hz: 1.9 });
      for (const [rx, rz, sx, sz] of [
        [-0.6, -1.82, 3.2, 0.08],
        // север (восточный край — проём)
        [0, 1.82, 3.8, 0.08],
        // юг
        [-1.82, 0, 0.08, 3.8],
        // запад
        [1.82, 0.55, 0.08, 3.1]
        // восток (северный край — проём)
      ]) {
        const rail = new THREE9.Mesh(boxGeo, huntRailMat);
        rail.scale.set(sx, 1, sz);
        rail.position.set(tx + rx, by + 5.74, tz + rz);
        rail.castShadow = hi;
        staticRoot.add(rail);
        colliders.push({ kind: "box", cx: tx + rx, cz: tz + rz, y0: by + 5.24, y1: by + 6.24, hx: sx / 2, hz: sz / 2 });
      }
      for (const [ox, oz] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) {
        const post = new THREE9.Mesh(boxGeo, woodMat);
        post.scale.set(0.14, 2.2, 0.14);
        post.position.set(tx + ox, by + 6.35, tz + oz);
        post.castShadow = hi;
        staticRoot.add(post);
      }
      const roof = new THREE9.Mesh(towerRoofGeo, wood2Mat);
      roof.scale.setScalar(0.78);
      roof.position.set(tx, by + 8, tz);
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = hi;
      staticRoot.add(roof);
      addStairs(tx + 2.2, tz + 5.8, by, 16, "n");
      for (const sz of [5.6, 7.6]) {
        const sup = new THREE9.Mesh(boxGeo, woodMat);
        const sh = 0.32 * Math.max(1, Math.round((5.8 - sz) / 0.5) + 1);
        sup.scale.set(0.16, sh, 0.16);
        sup.position.set(tx + 2.2, by + sh / 2, tz + sz);
        staticRoot.add(sup);
      }
      lootSpots.push({ x: tx - 0.6, z: tz - 0.6, y: by + 5.5, tier: "mid", inside: false });
      lootSpots.push({ x: tx + 0.7, z: tz + 0.4, y: by + 5.5, tier: "mid", inside: false });
    }
  }
  {
    const radio = towns.find((t) => t.kind === "radio");
    if (radio) {
      const tx = radio.x, tz = radio.z;
      const by = terrainHeight(tx, tz);
      const steelMat = lam(5923435);
      const concMat = lam(9407878);
      const railMat = lam(3817282);
      const redMat = lam(12595240);
      const whiteMat = lam(15263456);
      const L1Z = tz, L2Z = tz - 7.9;
      const PLAT = 4.6;
      const mkPlatform = (pz, topY) => {
        const plat = new THREE9.Mesh(boxGeo, concMat);
        plat.scale.set(PLAT, 0.3, PLAT);
        plat.position.set(tx, topY - 0.15, pz);
        plat.castShadow = hi;
        plat.receiveShadow = hi;
        staticRoot.add(plat);
        colliders.push({ kind: "box", cx: tx, cz: pz, y0: topY - 0.3, y1: topY, hx: PLAT / 2, hz: PLAT / 2 });
      };
      mkPlatform(L1Z, by + 5.24);
      mkPlatform(L2Z, by + 10.48);
      const legGeo = new THREE9.CylinderGeometry(0.16, 0.2, 10.6, 8);
      for (const [ox, oz] of [[-1.7, -10.1], [1.7, -10.1], [-1.7, 2.1], [1.7, 2.1]]) {
        const leg = new THREE9.Mesh(legGeo, steelMat);
        leg.position.set(tx + ox, by + 5.3, tz + oz);
        leg.castShadow = hi;
        staticRoot.add(leg);
        colliders.push({ kind: "cylinder", cx: tx + ox, cz: tz + oz, y0: by, y1: by + 10.6, r: 0.22 });
      }
      for (const ox of [-1.7, 1.7]) {
        const brace = new THREE9.Mesh(boxGeo, steelMat);
        brace.scale.set(0.1, 0.1, 12.4);
        brace.position.set(tx + ox, by + 5.3, tz - 4);
        brace.rotation.x = 0.42;
        staticRoot.add(brace);
      }
      const rail = (cz, x0, x1, topY) => {
        const r = new THREE9.Mesh(boxGeo, railMat);
        r.scale.set(x1 - x0, 1, 0.08);
        r.position.set(tx + (x0 + x1) / 2, topY + 0.5, cz);
        r.castShadow = hi;
        staticRoot.add(r);
        colliders.push({ kind: "box", cx: tx + (x0 + x1) / 2, cz, y0: topY, y1: topY + 1, hx: (x1 - x0) / 2, hz: 0.04 });
      };
      rail(L1Z + PLAT / 2 - 0.06, -2.3, 2.3, by + 5.24);
      rail(L1Z - PLAT / 2 + 0.06, -2, 2.3, by + 5.24);
      rail(L2Z + PLAT / 2 - 0.06, -2.3, 2.3, by + 10.48);
      rail(L2Z - PLAT / 2 + 0.06, -2.3, 2.3, by + 10.48);
      addStairs(tx + 2.6, tz + 5.8, by, 16, "n");
      addStairs(tx - 2.6, tz - 2.05, by + 5.24, 16, "n");
      for (const sz of [-4.2, -6.2, -8.2]) {
        const sh = 0.32 * Math.max(1, Math.round((sz + 2.05) / -0.5) + 1);
        const sup = new THREE9.Mesh(boxGeo, steelMat);
        sup.scale.set(0.14, sh, 0.14);
        sup.position.set(tx - 2.6, by + sh / 2, tz + sz);
        staticRoot.add(sup);
      }
      {
        const notch = new THREE9.Mesh(boxGeo, concMat);
        notch.scale.set(1.6, 0.3, 1.6);
        notch.position.set(tx - 2.2, by + 5.07, tz - 2);
        notch.castShadow = hi;
        notch.receiveShadow = hi;
        staticRoot.add(notch);
        colliders.push({ kind: "box", cx: tx - 2.2, cz: tz - 2, y0: by + 4.92, y1: by + 5.22, hx: 0.8, hz: 0.8 });
      }
      {
        let ay = by + 10.48;
        for (let i = 0; i < 9; i++) {
          const seg = new THREE9.Mesh(new THREE9.CylinderGeometry(0.3 - i * 0.022, 0.33 - i * 0.022, 2.2, 8), i % 2 === 0 ? redMat : whiteMat);
          ay += 2.2;
          seg.position.set(tx, ay - 1.1, L2Z);
          seg.castShadow = hi;
          staticRoot.add(seg);
        }
        const tip = new THREE9.Mesh(new THREE9.ConeGeometry(0.16, 1.2, 6), steelMat);
        tip.position.set(tx, ay + 0.6, L2Z);
        staticRoot.add(tip);
        const blink = new THREE9.Mesh(new THREE9.SphereGeometry(0.22, 8, 6), new THREE9.MeshBasicMaterial({ color: 16724e3 }));
        blink.position.set(tx, ay + 1.5, L2Z);
        staticRoot.add(blink);
        const topPt = new THREE9.Vector3(tx, ay - 1, L2Z);
        for (const [gx, gz] of [[-4.2, -11.5], [4.2, -11.5], [-4.2, 3.5], [4.2, 3.5]]) {
          const groundPt = new THREE9.Vector3(tx + gx, by + 0.2, tz + gz);
          const lenD = topPt.distanceTo(groundPt);
          const guy = new THREE9.Mesh(new THREE9.CylinderGeometry(0.02, 0.02, lenD, 4), steelMat);
          guy.position.copy(topPt).add(groundPt).multiplyScalar(0.5);
          guy.quaternion.setFromUnitVectors(new THREE9.Vector3(0, 1, 0), groundPt.clone().sub(topPt).normalize());
          staticRoot.add(guy);
        }
      }
      const dishMat = lam(14212578);
      for (const [dx, dz] of [[-9, 6], [10, 9]]) {
        const dpos = { x: tx + dx, z: tz + dz };
        const dy = terrainHeight(dpos.x, dpos.z);
        for (const [lx, lz] of [[-0.9, -0.5], [0.9, -0.5], [0, 1]]) {
          const leg = new THREE9.Mesh(new THREE9.CylinderGeometry(0.05, 0.06, 2.6, 6), steelMat);
          leg.position.set(dpos.x + lx, dy + 1.3, dpos.z + lz);
          leg.rotation.x = lz !== 0 ? -0.3 : 0.3;
          leg.castShadow = hi;
          staticRoot.add(leg);
        }
        const dish = new THREE9.Mesh(new THREE9.SphereGeometry(1.5, 14, 8, 0, Math.PI), dishMat);
        dish.position.set(dpos.x, dy + 2.8, dpos.z);
        dish.rotation.set(-Math.PI / 2 + 0.5, 0, 0);
        dish.scale.set(1, 1, 0.55);
        dish.castShadow = hi;
        staticRoot.add(dish);
        const feed = new THREE9.Mesh(new THREE9.CylinderGeometry(0.06, 0.06, 1.1, 6), steelMat);
        feed.position.set(dpos.x, dy + 3.3, dpos.z + 0.35);
        feed.rotation.x = 0.9;
        staticRoot.add(feed);
        colliders.push({ kind: "cylinder", cx: dpos.x, cz: dpos.z, y0: dy, y1: dy + 3.4, r: 1.7 });
        const rack = new THREE9.Mesh(boxGeo, lam(4870720));
        rack.scale.set(1.1, 0.8, 0.7);
        rack.position.set(dpos.x + 2.2, dy + 0.4, dpos.z + 1.4);
        rack.castShadow = hi;
        staticRoot.add(rack);
        colliders.push({ kind: "box", cx: dpos.x + 2.2, cz: dpos.z + 1.4, y0: dy, y1: dy + 0.8, hx: 0.55, hz: 0.35 });
        lootSpots.push({ x: dpos.x + 2.2, z: dpos.z + 1.4, y: dy + 0.9, tier: "military", inside: false });
      }
      {
        const gx = tx - 8, gz = tz - 4;
        const gy = terrainHeight(gx, gz);
        const gen = new THREE9.Mesh(boxGeo, lam(5529642));
        gen.scale.set(2.4, 1.5, 1.3);
        gen.position.set(gx, gy + 0.75, gz);
        gen.castShadow = hi;
        gen.receiveShadow = hi;
        staticRoot.add(gen);
        colliders.push({ kind: "box", cx: gx, cz: gz, y0: gy, y1: gy + 1.5, hx: 1.2, hz: 0.65 });
        const exhaust = new THREE9.Mesh(new THREE9.CylinderGeometry(0.07, 0.07, 1.1, 8), steelMat);
        exhaust.position.set(gx - 0.8, gy + 2, gz);
        staticRoot.add(exhaust);
        for (let i = 0; i < 4; i++) {
          const fin = new THREE9.Mesh(boxGeo, steelMat);
          fin.scale.set(0.08, 1, 1.1);
          fin.position.set(gx + 1.18, gy + 0.75, gz - 0.4 + i * 0.28);
          staticRoot.add(fin);
        }
        lootSpots.push({ x: gx, z: gz + 1.6, y: gy + 0.25, tier: "military", inside: false });
      }
      lootSpots.push({ x: tx + 0.9, z: L2Z - 0.6, y: by + 10.55, tier: "military", inside: false });
      lootSpots.push({ x: tx - 0.8, z: L2Z + 0.5, y: by + 10.55, tier: "military", inside: false });
      lootSpots.push({ x: tx - 0.7, z: L1Z + 0.4, y: by + 5.31, tier: "mid", inside: false });
    }
  }
  const beacons = [];
  const beaconMats = [];
  {
    const lh = towns.find((t) => t.kind === "lighthouse");
    if (lh) {
      const tx = lh.x, tz = lh.z;
      const by = terrainHeight(tx, tz);
      const stoneMat = lam(9407878);
      const whiteMat = lam(15262938);
      const redMat = lam(12595240);
      const darkMat = lam(3817282);
      const glassMat = new THREE9.MeshLambertMaterial({ color: 13624298, transparent: true, opacity: 0.5 });
      const LH_PROC = false;
      const lampY = LH_PROC ? by + 12.48 : by + 15.6;
      colliders.push({ kind: "box", cx: tx, cz: tz, y0: by, y1: by + 15, hx: 2.2, hz: 2.2 });
      const towerY1 = lampY - 1.35;
      const galY = lampY - 1.35;
      const lampY0 = galY;
      if (LH_PROC) {
        const plinth = new THREE9.Mesh(new THREE9.CylinderGeometry(3.4, 3.7, 1.1, 12), stoneMat);
        plinth.position.set(tx, by + 0.55, tz);
        plinth.castShadow = hi;
        plinth.receiveShadow = hi;
        staticRoot.add(plinth);
        colliders.push({ kind: "box", cx: tx, cz: tz, y0: by, y1: by + 1.1, hx: 3.2, hz: 3.2 });
        const TOWER_H = 9;
        const towerY0 = by + 1.1;
        const towerY12 = towerY0 + TOWER_H;
        for (let i = 0; i < 6; i++) {
          const seg = new THREE9.Mesh(
            new THREE9.CylinderGeometry(2.5 - i * 0.07, 2.55 - i * 0.07, TOWER_H / 6, 14),
            i % 2 === 0 ? whiteMat : redMat
          );
          seg.position.set(tx, towerY0 + TOWER_H / 6 * (i + 0.5), tz);
          seg.castShadow = hi;
          seg.receiveShadow = hi;
          staticRoot.add(seg);
        }
        const lhDoor = new THREE9.Mesh(boxGeo, darkMat);
        lhDoor.scale.set(1.1, 1.9, 0.12);
        lhDoor.position.set(tx, by + 1.05, tz + 3.32);
        staticRoot.add(lhDoor);
        for (let i = 1; i < 5; i++) {
          for (const [ox, oz, ry] of [[0, 2.42, 0], [2.42, 0, Math.PI / 2], [0, -2.42, Math.PI], [-2.42, 0, -Math.PI / 2]]) {
            const win = new THREE9.Mesh(boxGeo, darkMat);
            win.scale.set(0.5, 0.7, 0.1);
            win.position.set(tx + ox, towerY0 + TOWER_H / 6 * (i + 0.5), tz + oz);
            win.rotation.y = ry;
            staticRoot.add(win);
          }
        }
        const galY2 = towerY12 + 0.18;
        const gal = new THREE9.Mesh(new THREE9.CylinderGeometry(3.5, 3.5, 0.36, 16), stoneMat);
        gal.position.set(tx, towerY12, tz);
        gal.castShadow = hi;
        gal.receiveShadow = hi;
        staticRoot.add(gal);
        colliders.push({ kind: "box", cx: tx, cz: tz, y0: towerY12 - 0.18, y1: galY2, hx: 3.5, hz: 3.5 });
        for (let s = 0; s < 12; s++) {
          const ang = (s + 0.5) / 12 * Math.PI * 2;
          const deg = (ang * 180 / Math.PI % 360 + 360) % 360;
          if (deg > 30 && deg < 60) continue;
          const rx = tx + Math.cos(ang) * 3.32;
          const rz = tz + Math.sin(ang) * 3.32;
          const post = new THREE9.Mesh(boxGeo, darkMat);
          post.scale.set(0.09, 1.05, 0.09);
          post.position.set(rx, galY2 + 0.52, rz);
          staticRoot.add(post);
          const rail = new THREE9.Mesh(boxGeo, whiteMat);
          rail.scale.set(1.85, 0.07, 0.07);
          rail.position.set(tx + Math.cos(ang + Math.PI / 12) * 3.32, galY2 + 1, tz + Math.sin(ang + Math.PI / 12) * 3.32);
          rail.rotation.y = -ang - Math.PI / 12 + Math.PI / 2;
          staticRoot.add(rail);
          colliders.push({ kind: "box", cx: rx, cz: rz, y0: galY2, y1: galY2 + 1.05, hx: 0.5, hz: 0.5 });
        }
        const lampY02 = galY2;
        const drum = new THREE9.Mesh(new THREE9.CylinderGeometry(1.55, 1.55, 2.2, 12), glassMat);
        drum.position.set(tx, lampY02 + 1.1, tz);
        staticRoot.add(drum);
        for (let i = 0; i < 6; i++) {
          const ang = i / 6 * Math.PI * 2;
          const mull = new THREE9.Mesh(boxGeo, darkMat);
          mull.scale.set(0.09, 2.2, 0.09);
          mull.position.set(tx + Math.cos(ang) * 1.55, lampY02 + 1.1, tz + Math.sin(ang) * 1.55);
          staticRoot.add(mull);
        }
        const dome = new THREE9.Mesh(new THREE9.ConeGeometry(1.9, 1.3, 12), redMat);
        dome.position.set(tx, lampY02 + 2.2 + 0.62, tz);
        dome.castShadow = hi;
        staticRoot.add(dome);
        colliders.push({ kind: "box", cx: tx, cz: tz, y0: lampY02 + 2.2, y1: lampY02 + 3.4, hx: 1.9, hz: 1.9 });
      }
      const lamp = new THREE9.Mesh(new THREE9.SphereGeometry(0.5, 10, 8), new THREE9.MeshBasicMaterial({ color: 16771496 }));
      lamp.position.set(tx, lampY0 + 1.15, tz);
      staticRoot.add(lamp);
      const beacon = new THREE9.Group();
      beacon.position.set(tx, lampY0 + 1.15, tz);
      const beamMat = new THREE9.MeshBasicMaterial({
        color: 16772528,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        blending: THREE9.AdditiveBlending,
        side: THREE9.DoubleSide
      });
      beaconMats.push(beamMat);
      for (const sgn of [-1, 1]) {
        const beam = new THREE9.Mesh(new THREE9.ConeGeometry(1.9, 34, 8, 1, true), beamMat);
        beam.rotation.z = sgn * Math.PI / 2;
        beam.position.x = sgn * 17;
        beacon.add(beam);
      }
      scene2.add(beacon);
      beacons.push(beacon);
      if (LH_PROC) {
        const AX = tx + 3.8;
        const wingH = 11.2;
        const mkWall = (cx, cz, w, d, mat) => {
          const wall = new THREE9.Mesh(boxGeo, mat);
          wall.scale.set(w, wingH, d);
          wall.position.set(cx, by + wingH / 2, cz);
          wall.castShadow = hi;
          wall.receiveShadow = hi;
          staticRoot.add(wall);
          colliders.push({ kind: "box", cx, cz, y0: by, y1: by + wingH, hx: w / 2, hz: d / 2 });
        };
        mkWall(tx + 2.55, tz, 0.25, 9.1, whiteMat);
        mkWall(tx + 5.05, tz, 0.25, 9.1, whiteMat);
        mkWall(AX, tz - 4.55, 2.5, 0.25, whiteMat);
        mkWall(AX - 1, tz + 4.55, 1.1, 0.25, whiteMat);
        mkWall(AX + 1.15, tz + 4.55, 0.95, 0.25, whiteMat);
        const lintel = new THREE9.Mesh(boxGeo, redMat);
        lintel.scale.set(1.3, wingH - 2.15, 0.25);
        lintel.position.set(AX, by + 2.15 + (wingH - 2.15) / 2, tz + 4.55);
        lintel.castShadow = hi;
        staticRoot.add(lintel);
        {
          const wroof = new THREE9.Mesh(boxGeo, redMat);
          wroof.scale.set(2.9, 0.22, 3.6);
          wroof.position.set(AX, by + wingH + 0.11, tz - 2.7);
          wroof.castShadow = hi;
          staticRoot.add(wroof);
        }
        addStairs(AX - 0.62, tz + 4.3, by, 16, "n");
        addStairs(AX + 0.5, tz - 4.3, by + 5.12, 16, "s");
        {
          const land = new THREE9.Mesh(boxGeo, stoneMat);
          land.scale.set(2.3, 0.32, 1.7);
          land.position.set(AX, by + 4.98, tz - 3.85);
          land.castShadow = hi;
          land.receiveShadow = hi;
          staticRoot.add(land);
          colliders.push({ kind: "box", cx: AX, cz: tz - 3.85, y0: by + 4.82, y1: by + 5.14, hx: 1.15, hz: 0.85 });
        }
        {
          const gb = new THREE9.Mesh(boxGeo, stoneMat);
          gb.scale.set(1.7, 0.36, 2.2);
          gb.position.set(tx + 2.9, towerY1, tz + 2.8);
          gb.castShadow = hi;
          gb.receiveShadow = hi;
          staticRoot.add(gb);
          colliders.push({ kind: "box", cx: tx + 2.9, cz: tz + 2.8, y0: towerY1 - 0.18, y1: galY, hx: 0.85, hz: 1.1 });
        }
      }
      {
        const kx = tx + 13, kz = tz + 7;
        const keeper = { cx: kx, cz: kz, w: 6.5, d: 5.5, h: 3.4, rot: 0, doorSide: 3, type: "house" };
        buildHouse(keeper, terrainHeight(kx, kz), "common");
        allBuildings.push(keeper);
      }
      {
        addDock(tx - 72, tz, -1, 0, 26);
        BOAT_SPOTS.push({ x: tx - 100, z: tz + 3, yaw: Math.PI / 2 });
      }
      lootSpots.push({ x: tx - 1.2, z: tz + 1.6, y: galY + 0.3, tier: "military", inside: false });
      lootSpots.push({ x: tx + 1.4, z: tz - 1.2, y: galY + 0.3, tier: "military", inside: false });
      lootSpots.push({ x: tx + 0.8, z: tz + 2.6, y: galY + 0.3, tier: "mid", inside: false });
    }
  }
  {
    const st = towns.find((t) => t.kind === "railway");
    if (st) {
      const sx = st.x, sz = st.z;
      const railMat = lam(6975348);
      const sleeperMat = applyWorldTexture(lam(4864038), loadPhotoTexture("timber_sleepers_diff.webp", makePlankTexture), 0.5, 0.75);
      const rustMat = lam(8014386);
      const woodMat2 = lam(8019e3);
      const darkMat2 = lam(3027252);
      const ex = 92, ez = 283;
      const rlen = Math.hypot(ex - sx, ez - sz);
      const rux = (ex - sx) / rlen, ruz = (ez - sz) / rlen;
      const rpx = -ruz, rpz = rux;
      const RAIL_END_S = 195;
      const railY = (s) => Math.max(terrainHeight(sx + rux * s, sz + ruz * s), 0.4) + 0.09;
      for (let s = 6; s < RAIL_END_S; s += 1.4) {
        const cx = sx + rux * s, cz = sz + ruz * s;
        const cy = railY(s);
        const sl = new THREE9.Mesh(boxGeo, sleeperMat);
        sl.scale.set(0.85, 0.09, 0.22);
        sl.position.set(cx, cy - 0.045, cz);
        sl.rotation.y = Math.atan2(rux, ruz);
        staticRoot.add(sl);
      }
      for (let s = 6; s < RAIL_END_S; s += 5.6) {
        const segLen = Math.min(5.6, RAIL_END_S - s);
        for (const off of [-0.36, 0.36]) {
          const cx = sx + rux * (s + segLen / 2) + rpx * off;
          const cz = sz + ruz * (s + segLen / 2) + rpz * off;
          const cy = (railY(s) + railY(s + segLen)) / 2;
          const rg = new THREE9.Mesh(boxGeo, railMat);
          rg.scale.set(0.07, 0.12, segLen);
          rg.position.set(cx, cy + 0.02, cz);
          rg.rotation.y = Math.atan2(rux, ruz);
          rg.castShadow = hi;
          staticRoot.add(rg);
        }
      }
      {
        const bs = 194.2;
        const bx = sx + rux * bs, bz = sz + ruz * bs;
        const by = railY(bs);
        const beam = new THREE9.Mesh(boxGeo, darkMat2);
        beam.scale.set(1.7, 0.5, 0.4);
        beam.position.set(bx, by + 0.28, bz);
        beam.rotation.y = Math.atan2(rux, ruz);
        beam.castShadow = hi;
        staticRoot.add(beam);
        colliders.push({ kind: "box", cx: bx, cz: bz, y0: by, y1: by + 0.55, hx: 0.35, hz: 0.9 });
        for (const o of [-0.62, 0.62]) {
          const pile = new THREE9.Mesh(new THREE9.CylinderGeometry(0.09, 0.09, 1.7, 6), rustMat);
          pile.position.set(bx + rpx * o, by - 0.3, bz + rpz * o);
          pile.rotation.x = 0.3;
          staticRoot.add(pile);
        }
      }
      {
        const swS = 22;
        const offAt = (sl) => sl <= 0 ? 0.5 : sl >= 12 ? 4.6 : 0.5 + sl * (4.1 / 12);
        const rotAt = (sl) => Math.atan2(rux, ruz) + Math.min(sl, 12) * 0.028;
        for (let s = 0; s < 36; s += 1.4) {
          const cx = sx + rux * (swS + s) + rpx * offAt(s);
          const cz = sz + ruz * (swS + s) + rpz * offAt(s);
          const cy = railY(swS + s);
          const sl = new THREE9.Mesh(boxGeo, sleeperMat);
          sl.scale.set(0.85, 0.09, 0.22);
          sl.position.set(cx, cy - 0.045, cz);
          sl.rotation.y = rotAt(s);
          staticRoot.add(sl);
        }
        for (let s = 0; s < 33.2; s += 5.6) {
          const segLen = Math.min(5.6, 33.2 - s);
          for (const off of [-0.36, 0.36]) {
            const o1 = offAt(s), o2 = offAt(Math.min(33.2, s + segLen));
            const cx = sx + rux * (swS + s + segLen / 2) + rpx * ((o1 + o2) / 2 + off);
            const cz = sz + ruz * (swS + s + segLen / 2) + rpz * ((o1 + o2) / 2 + off);
            const cy = (railY(swS + s) + railY(swS + s + segLen)) / 2;
            const rg = new THREE9.Mesh(boxGeo, railMat);
            rg.scale.set(0.07, 0.12, segLen);
            rg.position.set(cx, cy + 0.02, cz);
            rg.rotation.y = rotAt(s + segLen / 2);
            rg.castShadow = hi;
            staticRoot.add(rg);
          }
        }
      }
      const mkFlatcar = (s, off, derailed) => {
        const cx = sx + rux * s + rpx * off, cz = sz + ruz * s + rpz * off;
        const baseY = railY(s) + 0.12;
        const g = new THREE9.Group();
        g.position.set(cx, 0, cz);
        g.rotation.y = Math.atan2(rux, ruz) + (derailed ? 0.55 : 0);
        const deck = new THREE9.Mesh(boxGeo, woodMat2);
        deck.scale.set(1.5, 0.16, 3.4);
        deck.position.set(0, baseY + 0.28, 0);
        deck.castShadow = hi;
        deck.receiveShadow = hi;
        g.add(deck);
        for (const bxs of [-0.68, 0.68]) {
          for (const bzs of [-1.55, 1.55]) {
            const post = new THREE9.Mesh(boxGeo, woodMat2);
            post.scale.set(0.1, 0.55, 0.1);
            post.position.set(bxs, baseY + 0.62, bzs);
            g.add(post);
          }
        }
        for (const wzs of [-1.15, 1.15]) {
          for (const wxs of [-0.55, 0.55]) {
            const wheel = new THREE9.Mesh(new THREE9.CylinderGeometry(0.26, 0.26, 0.08, 10), rustMat);
            wheel.rotation.z = Math.PI / 2;
            wheel.position.set(wxs, baseY + 0.02, wzs);
            g.add(wheel);
          }
        }
        const logMat2 = lam(7031343);
        for (let layer = 0; layer < 3; layer++) {
          const cnt = layer === 2 ? 1 : 2;
          for (let i = 0; i < cnt; i++) {
            const log = new THREE9.Mesh(new THREE9.CylinderGeometry(0.26, 0.26, 3, 8), logMat2);
            log.rotation.x = Math.PI / 2;
            log.rotation.z = layer % 2 * 0.06;
            log.position.set((i - (cnt - 1) / 2) * 0.55 + layer % 2 * 0.1, baseY + 0.52 + layer * 0.5, 0);
            log.castShadow = hi;
            g.add(log);
          }
        }
        const hook = new THREE9.Mesh(boxGeo, darkMat2);
        hook.scale.set(0.1, 0.1, 0.24);
        hook.position.set(0, baseY + 0.3, 1.75);
        g.add(hook);
        staticRoot.add(g);
        const ang = Math.atan2(rux, ruz) + (derailed ? 0.55 : 0);
        const hx = Math.abs(Math.sin(ang)) * 0.75 + Math.abs(Math.cos(ang)) * 1.7;
        const hz = Math.abs(Math.cos(ang)) * 0.75 + Math.abs(Math.sin(ang)) * 1.7;
        colliders.push({ kind: "box", cx, cz, y0: baseY - 0.1, y1: baseY + 0.62, hx, hz });
        colliders.push({ kind: "box", cx, cz, y0: baseY + 0.62, y1: baseY + 1.6, hx: hx * 0.9, hz: hz * 0.9 });
        return { x: cx, z: cz, y: baseY + 1.8 };
      };
      const car1 = mkFlatcar(38, 4.6, false);
      const car2 = mkFlatcar(42.4, 4.6, false);
      const car3 = mkFlatcar(46.8, 4.6, true);
      lootSpots.push({ x: car1.x + 0.3, z: car1.z, y: car1.y - 0.03, tier: "mid", inside: false });
      lootSpots.push({ x: car3.x - 0.3, z: car3.z + 0.3, y: car3.y - 0.03, tier: "military", inside: false });
      lootSpots.push({ x: car2.x, z: car2.z + 0.6, y: car2.y - 0.03, tier: "common", inside: false });
      {
        const wx = sx + 16, wz = sz - 32;
        const wy = terrainHeight(wx, wz);
        V46_DEBUG.towerWx = wx;
        V46_DEBUG.towerWz = wz;
        const legMat = lam(4867128);
        const tankMat = lam(8225416);
        const roofMat = lam(6044206);
        applyWorldTexture(tankMat, loadPhotoTexture("metal_plate_diff.webp", makeMetalTexture), 0.3, 0.62);
        for (const [lx, lz] of [[-2.1, -2.1], [2.1, -2.1], [-2.1, 2.1], [2.1, 2.1]]) {
          const leg = new THREE9.Mesh(new THREE9.CylinderGeometry(0.16, 0.19, 7.6, 8), legMat);
          leg.position.set(wx + lx, wy + 3.8, wz + lz);
          leg.castShadow = hi;
          staticRoot.add(leg);
          colliders.push({ kind: "cylinder", cx: wx + lx, cz: wz + lz, y0: wy, y1: wy + 7.6, r: 0.24 });
        }
        for (const [ax, az, rx, rz] of [[-2.1, -2.1, 2.1, 2.1], [2.1, -2.1, -2.1, 2.1]]) {
          const dx = wx + rx - (wx + ax), dz = wz + rz - (wz + az);
          const len = Math.hypot(dx, dz);
          const brace = new THREE9.Mesh(new THREE9.CylinderGeometry(0.07, 0.07, len * 0.9, 6), legMat);
          brace.position.set(wx + (ax + rx) / 2, wy + 2.6, wz + (az + rz) / 2);
          brace.rotation.z = Math.atan2(Math.abs(dz), Math.abs(dx));
          brace.rotation.y = Math.atan2(dz, dx);
          staticRoot.add(brace);
        }
        const platY = wy + 7.6;
        const plat = new THREE9.Mesh(boxGeo, woodMat2);
        plat.scale.set(5.4, 0.22, 5.4);
        plat.position.set(wx, platY, wz);
        plat.castShadow = hi;
        plat.receiveShadow = hi;
        staticRoot.add(plat);
        colliders.push({ kind: "box", cx: wx, cz: wz, y0: platY - 0.11, y1: platY + 0.11, hx: 2.7, hz: 2.7 });
        const railSides = [
          [-2.62, 0, 0.1, 5.4],
          [2.62, 0, 0.1, 5.4],
          [0, 2.62, 5.4, 0.1],
          [-0.8875, -2.62, 3.625, 0.1],
          [2.3875, -2.62, 0.625, 0.1]
        ];
        for (const [px, pz, pw, pd] of railSides) {
          const rail = new THREE9.Mesh(boxGeo, legMat);
          rail.scale.set(pw, 0.1, pd);
          rail.position.set(wx + px, platY + 0.95, wz + pz);
          staticRoot.add(rail);
          const rail2 = new THREE9.Mesh(boxGeo, legMat);
          rail2.scale.set(pw, 0.08, pd);
          rail2.position.set(wx + px, platY + 0.55, wz + pz);
          staticRoot.add(rail2);
          colliders.push({ kind: "box", cx: wx + px, cz: wz + pz, y0: platY, y1: platY + 1, hx: pw / 2, hz: pd / 2 });
        }
        for (const [px, pz] of [[-2.62, -2.62], [2.62, -2.62], [-2.62, 2.62], [2.62, 2.62], [0, -2.62], [0, 2.62], [-2.62, 0], [2.62, 0]]) {
          const post = new THREE9.Mesh(new THREE9.CylinderGeometry(0.06, 0.06, 1, 6), legMat);
          post.position.set(wx + px, platY + 0.5, wz + pz);
          staticRoot.add(post);
        }
        const tank = new THREE9.Mesh(new THREE9.CylinderGeometry(2, 2.2, 3.2, 12), tankMat);
        tank.position.set(wx, platY + 1.81, wz);
        tank.castShadow = hi;
        staticRoot.add(tank);
        colliders.push({ kind: "cylinder", cx: wx, cz: wz, y0: platY + 0.11, y1: platY + 3.4, r: 2.15 });
        const roof = new THREE9.Mesh(new THREE9.ConeGeometry(2.45, 1.5, 12), roofMat);
        roof.position.set(wx, platY + 4.15, wz);
        roof.castShadow = hi;
        staticRoot.add(roof);
        const pipe = new THREE9.Mesh(new THREE9.CylinderGeometry(0.12, 0.12, 1.6, 6), rustMat);
        pipe.position.set(wx + 1.4, platY + 4.6, wz);
        staticRoot.add(pipe);
        addStairs(wx + 1.5, wz - 14.5, wy, 24, "s");
        lootSpots.push({ x: wx - 1.2, z: wz - 1.2, y: platY + 0.35, tier: "military", inside: false });
        lootSpots.push({ x: wx + 1.4, z: wz + 1, y: platY + 0.35, tier: "mid", inside: false });
      }
      {
        const mx = sx + rux * 16 + rpx * 3.2;
        const mz = sz + ruz * 16 + rpz * 3.2;
        const my = terrainHeight(mx, mz);
        const mastMat = lam(13684164);
        const mast = new THREE9.Mesh(new THREE9.CylinderGeometry(0.12, 0.16, 6.4, 8), mastMat);
        mast.position.set(mx, my + 3.2, mz);
        mast.castShadow = hi;
        staticRoot.add(mast);
        colliders.push({ kind: "cylinder", cx: mx, cz: mz, y0: my, y1: my + 6.4, r: 0.2 });
        const wing = new THREE9.Mesh(boxGeo, lam(14196768));
        wing.scale.set(0.12, 0.3, 2.6);
        wing.position.set(mx, my + 4.6, mz + 0.55);
        wing.rotation.z = 0.5;
        wing.rotation.y = Math.atan2(rux, ruz);
        staticRoot.add(wing);
        const hinge = new THREE9.Mesh(boxGeo, darkMat2);
        hinge.scale.set(0.22, 0.22, 0.55);
        hinge.position.set(mx, my + 4.6, mz + 0.3);
        hinge.rotation.y = Math.atan2(rux, ruz);
        staticRoot.add(hinge);
        const lens = new THREE9.Mesh(new THREE9.CylinderGeometry(0.14, 0.14, 0.1, 8), new THREE9.MeshBasicMaterial({ color: 14168096 }));
        lens.rotation.x = Math.PI / 2;
        lens.position.set(mx, my + 5.4, mz + 0.3);
        staticRoot.add(lens);
        const counter = new THREE9.Mesh(new THREE9.SphereGeometry(0.18, 8, 6), lam(3355443));
        counter.position.set(mx - 0.5, my + 4.3, mz - 0.3);
        staticRoot.add(counter);
      }
      {
        const dx2 = sx + rux * 30 + rpx * 2.2;
        const dz2 = sz + ruz * 30 + rpz * 2.2;
        lootSpots.push({ x: dx2 + 1.2, z: dz2 + 0.4, y: railY(30) + 0.3, tier: "common", inside: false });
      }
      {
        const lx = sx + rux * (rlen - 10), lz = sz + ruz * (rlen - 10);
        const ly = terrainHeight(lx, lz);
        const ramp = new THREE9.Mesh(boxGeo, woodMat2);
        ramp.scale.set(2.2, 0.3, 6.5);
        ramp.position.set(lx + rpx * 3.4, ly + 0.55, lz + rpz * 3.4);
        ramp.rotation.order = "YXZ";
        ramp.rotation.y = Math.atan2(rux, ruz);
        ramp.rotation.x = 0.16;
        ramp.castShadow = hi;
        ramp.receiveShadow = hi;
        staticRoot.add(ramp);
        colliders.push({ kind: "box", cx: lx + rpx * 3.4, cz: lz + rpz * 3.4, y0: ly, y1: ly + 1.1, hx: 1.1, hz: 3.25 });
        const logMat3 = lam(7031343);
        for (let pile = 0; pile < 2; pile++) {
          const px2 = lx + rpx * (6 + pile * 5) + rux * (pile * 2);
          const pz2 = lz + rpz * (6 + pile * 5) + ruz * (pile * 2);
          const py2 = terrainHeight(px2, pz2);
          for (const [layer, count] of [[0, 3], [1, 2], [2, 1]]) {
            for (let i = 0; i < count; i++) {
              const log = new THREE9.Mesh(new THREE9.CylinderGeometry(0.3, 0.3, 5, 8), logMat3);
              log.rotation.z = Math.PI / 2;
              log.rotation.y = Math.atan2(rux, ruz);
              log.position.set(px2, py2 + 0.32 + layer * 0.6, pz2 - 0.75 + i * 0.75 + layer % 2 * 0.37);
              log.castShadow = hi;
              staticRoot.add(log);
            }
          }
          colliders.push({ kind: "box", cx: px2, cz: pz2, y0: py2, y1: py2 + 1.9, hx: 2.6, hz: 1.5 });
        }
        {
          const kx = lx + rpx * 3.4 - rux * 4;
          const kz = lz + rpz * 3.4 - ruz * 4;
          const ky = terrainHeight(kx, kz);
          const mast = new THREE9.Mesh(new THREE9.CylinderGeometry(0.18, 0.22, 6.5, 8), darkMat2);
          mast.position.set(kx, ky + 3.25, kz);
          mast.castShadow = hi;
          staticRoot.add(mast);
          colliders.push({ kind: "cylinder", cx: kx, cz: kz, y0: ky, y1: ky + 6.5, r: 0.26 });
          const jib = new THREE9.Mesh(boxGeo, lam(5593952));
          jib.scale.set(0.14, 0.14, 5.2);
          jib.position.set(kx + rux * 2.2, ky + 5.8, kz + ruz * 2.2);
          jib.rotation.y = Math.atan2(rux, ruz);
          jib.rotation.z = 0.22;
          staticRoot.add(jib);
          const cable = new THREE9.Mesh(new THREE9.CylinderGeometry(0.02, 0.02, 2.2, 4), lam(2236962));
          cable.position.set(kx + rux * 4, ky + 4.6, kz + ruz * 4);
          staticRoot.add(cable);
          const hook2 = new THREE9.Mesh(boxGeo, rustMat);
          hook2.scale.set(0.16, 0.3, 0.16);
          hook2.position.set(kx + rux * 4, ky + 3.4, kz + ruz * 4);
          staticRoot.add(hook2);
        }
        lootSpots.push({ x: lx + rpx * 5.2, z: lz + rpz * 5.2, y: ly + 0.25, tier: "mid", inside: false });
        lootSpots.push({ x: lx - rux * 6 + rpx * 2, z: lz - ruz * 6 + rpz * 2, y: terrainHeight(lx - rux * 6 + rpx * 2, lz - ruz * 6 + rpz * 2) + 0.25, tier: "common", inside: false });
      }
      {
        const rand2 = mulberry32(777);
        const logMat4 = lam(9071172);
        for (let pile = 0; pile < 2; pile++) {
          const px2 = sx - 24 + pile * 9;
          const pz2 = sz + 14 + pile * 4;
          const py2 = terrainHeight(px2, pz2);
          for (let layer = 0; layer < 3; layer++) {
            for (let i = 0; i < 4 - layer; i++) {
              const log = new THREE9.Mesh(new THREE9.CylinderGeometry(0.14, 0.14, 1.8, 6), logMat4);
              log.rotation.z = Math.PI / 2;
              log.position.set(px2, py2 + 0.16 + layer * 0.28, pz2 - 0.6 + i * 0.4);
              staticRoot.add(log);
            }
          }
          colliders.push({ kind: "box", cx: px2, cz: pz2, y0: py2, y1: py2 + 1.1, hx: 1, hz: 0.9 });
        }
        const lx2 = sx + 8, lz2 = sz - 8;
        const ly2 = terrainHeight(lx2, lz2);
        const pole2 = new THREE9.Mesh(new THREE9.CylinderGeometry(0.07, 0.09, 4.2, 6), darkMat2);
        pole2.position.set(lx2, ly2 + 2.1, lz2);
        pole2.castShadow = hi;
        staticRoot.add(pole2);
        colliders.push({ kind: "cylinder", cx: lx2, cz: lz2, y0: ly2, y1: ly2 + 4.2, r: 0.14 });
        const lantern = new THREE9.Mesh(new THREE9.BoxGeometry(0.26, 0.34, 0.26), new THREE9.MeshBasicMaterial({ color: 16769696 }));
        lantern.position.set(lx2, ly2 + 4, lz2);
        staticRoot.add(lantern);
        void rand2;
      }
    }
  }
  {
    const q = towns.find((t) => t.kind === "quarry");
    if (q) {
      const qx = QUARRY.x, qz = QUARRY.z;
      const rustMat = lam(8014386);
      const steelMat = lam(5659488);
      const darkMat2 = lam(3027252);
      const dirtMat = lam(7233606);
      const gravelMat = lam(8222830);
      {
        const curve = new THREE9.CatmullRomCurve3(
          DIRT_ROAD_PTS.map(([x, z]) => new THREE9.Vector3(x, 0, z)),
          false,
          "catmullrom",
          0.3
        );
        const NSEG = Math.max(8, Math.ceil(curve.getLength() / 3));
        const pts = curve.getSpacedPoints(NSEG);
        const HW = 4.25;
        const L = [], R = [];
        for (let i = 0; i <= NSEG; i++) {
          const p0 = pts[Math.max(0, i - 1)], p1 = pts[Math.min(NSEG, i + 1)];
          let dx = p1.x - p0.x, dz = p1.z - p0.z;
          const dl = Math.hypot(dx, dz) || 1e-6;
          dx /= dl;
          dz /= dl;
          L.push([pts[i].x - dz * HW, pts[i].z + dx * HW]);
          R.push([pts[i].x + dz * HW, pts[i].z - dx * HW]);
        }
        const pos2 = [], nrm = [];
        const pushQuad = (a, b, c, d) => {
          const yA = terrainHeight(a[0], a[1]) + 0.22;
          const yB = terrainHeight(b[0], b[1]) + 0.22;
          const yC = terrainHeight(c[0], c[1]) + 0.22;
          const yD = terrainHeight(d[0], d[1]) + 0.22;
          pos2.push(
            a[0],
            yA,
            a[1],
            b[0],
            yB,
            b[1],
            c[0],
            yC,
            c[1],
            a[0],
            yA,
            a[1],
            c[0],
            yC,
            c[1],
            d[0],
            yD,
            d[1]
          );
          const u = new THREE9.Vector3(c[0] - a[0], (yC + yD - yA - yB) / 2, c[1] - a[1]);
          const v = new THREE9.Vector3(b[0] - a[0], yB - yA, b[1] - a[1]);
          const nn = new THREE9.Vector3().crossVectors(u, v).normalize();
          if (nn.y < 0) nn.multiplyScalar(-1);
          for (let k = 0; k < 6; k++) nrm.push(nn.x, nn.y, nn.z);
        };
        for (let i = 0; i < NSEG; i++) {
          pushQuad(L[i], R[i], R[i + 1], L[i + 1]);
        }
        const g = new THREE9.BufferGeometry();
        g.setAttribute("position", new THREE9.BufferAttribute(new Float32Array(pos2), 3));
        g.setAttribute("normal", new THREE9.BufferAttribute(new Float32Array(nrm), 3));
        const ribbon = new THREE9.Mesh(g, dirtMat);
        ribbon.receiveShadow = hi;
        staticRoot.add(ribbon);
        {
          const padGeo = new THREE9.PlaneGeometry(16, 12);
          padGeo.rotateX(-Math.PI / 2);
          const p = padGeo.attributes.position;
          for (let i = 0; i < p.count; i++) {
            const wx = -350 + p.getX(i), wz = -70 + p.getZ(i);
            p.setY(i, terrainHeight(wx, wz) - terrainHeight(-350, -70) + 0.22);
          }
          padGeo.computeVertexNormals();
          const pad = new THREE9.Mesh(padGeo, gravelMat);
          pad.position.set(-350, terrainHeight(-350, -70), -70);
          pad.receiveShadow = hi;
          staticRoot.add(pad);
        }
      }
      {
        addTownSign(-347, 92, Math.atan2(0.58, -0.81), "\u0413\u041B\u0423\u0411\u0418\u041D\u0410", "quarry");
        addSpeedSign(-343, 95, Math.atan2(0.58, -0.81), 40);
        const wx = -333, wz = -66.5;
        const wy = meshHeight(wx, wz) + 0.12;
        if (wy > 1.6) {
          const g = new THREE9.Group();
          g.position.set(wx, wy, wz);
          g.rotation.y = Math.PI / 2;
          const pole = new THREE9.Mesh(signPoleGeo, signPoleMat);
          pole.position.set(0, 1.15, 0);
          g.add(pole);
          const panel = textPanel(1.5, 1.5, (gc, w, h) => {
            gc.fillStyle = "#e8c02a";
            gc.fillRect(0, 0, w, h);
            gc.strokeStyle = "#1a1a1a";
            gc.lineWidth = 8;
            gc.strokeRect(8, 8, w - 16, h - 16);
            gc.fillStyle = "#1a1a1a";
            gc.font = "bold 34px Arial";
            gc.textAlign = "center";
            gc.textBaseline = "middle";
            gc.fillText("!", w / 2, 46);
            gc.font = "bold 15px Arial";
            gc.fillText("\u0413\u041B\u0423\u0411\u0418\u041D\u0410", w / 2, 78);
            gc.fillText("9 \u041C", w / 2, 96);
          });
          panel.position.set(0, 2, 0.02);
          g.add(panel);
          const back = new THREE9.Mesh(new THREE9.PlaneGeometry(1.5, 1.5), lam(10133670));
          back.position.set(0, 2, -0.02);
          back.rotation.y = Math.PI;
          g.add(back);
          staticRoot.add(g);
          colliders.push({ kind: "cylinder", cx: wx, cz: wz, y0: wy, y1: wy + 2.4, r: 0.1 });
        }
      }
      {
        const ex = -428.2, ez = 5.7;
        const ey = terrainHeight(ex, ez);
        const g = new THREE9.Group();
        g.position.set(ex, ey, ez);
        g.rotation.y = 0.32;
        const paintMat = lam(12092970);
        const trackMat = applyWorldTexture(lam(2763822), loadPhotoTexture("rubber_track_diff.webp", makeMetalTexture), 0.4, 0.7);
        for (const tx of [-0.85, 0.85]) {
          const track = new THREE9.Mesh(boxGeo, trackMat);
          track.scale.set(0.9, 0.95, 4.2);
          track.position.set(tx, 0.48, 0);
          track.castShadow = hi;
          g.add(track);
          for (let i = 0; i < 5; i++) {
            const roller = new THREE9.Mesh(new THREE9.CylinderGeometry(0.3, 0.3, 0.94, 8), steelMat);
            roller.rotation.z = Math.PI / 2;
            roller.position.set(tx, 0.34, -1.6 + i * 0.8);
            g.add(roller);
          }
        }
        const house = new THREE9.Mesh(boxGeo, paintMat);
        house.scale.set(2.3, 1.35, 3.2);
        house.position.set(0, 1.75, -0.35);
        house.castShadow = hi;
        g.add(house);
        const cab = new THREE9.Mesh(boxGeo, paintMat);
        cab.scale.set(1.05, 1.25, 1.45);
        cab.position.set(0.62, 1.95, 0.75);
        cab.castShadow = hi;
        g.add(cab);
        const win = new THREE9.Mesh(boxGeo, lam(10467010, { transparent: true, opacity: 0.55 }));
        win.scale.set(0.9, 0.7, 0.08);
        win.position.set(0.62, 2.15, 1.5);
        g.add(win);
        const eng = new THREE9.Mesh(boxGeo, darkMat2);
        eng.scale.set(2, 0.8, 1.1);
        eng.position.set(0, 2, -1.9);
        g.add(eng);
        const exhaust = new THREE9.Mesh(new THREE9.CylinderGeometry(0.08, 0.08, 0.7, 6), darkMat2);
        exhaust.position.set(0.7, 2.75, -2);
        g.add(exhaust);
        const boom = new THREE9.Mesh(boxGeo, paintMat);
        boom.scale.set(0.42, 0.5, 3.4);
        boom.position.set(0, 2.6, 1.85);
        boom.rotation.x = 0.42;
        boom.castShadow = hi;
        g.add(boom);
        const stick = new THREE9.Mesh(boxGeo, paintMat);
        stick.scale.set(0.3, 0.34, 2.6);
        stick.position.set(0, 3.55, 3.6);
        stick.rotation.x = -0.62;
        g.add(stick);
        const bucket = new THREE9.Mesh(boxGeo, rustMat);
        bucket.scale.set(0.85, 0.9, 0.9);
        bucket.position.set(0, 2.6, 4.75);
        g.add(bucket);
        const cyl2 = new THREE9.Mesh(new THREE9.CylinderGeometry(0.11, 0.11, 1.6, 8), steelMat);
        cyl2.rotation.x = 1.05;
        cyl2.position.set(0.35, 2.5, 1.7);
        g.add(cyl2);
        staticRoot.add(g);
        colliders.push({ kind: "box", cx: ex, cz: ez, y0: ey, y1: ey + 0.96, hx: 1.35, hz: 2.1 });
        colliders.push({ kind: "box", cx: ex + Math.sin(0.32) * -0.35, cz: ez + Math.cos(0.32) * -0.35, y0: ey + 0.96, y1: ey + 2.45, hx: 1.2, hz: 1.7 });
        lootSpots.push({ x: ex - 2.2, z: ez - 1, y: ey + 0.25, tier: "mid", inside: false });
      }
      {
        const bx = qx - 74.9, bz = qz - 37;
        const tx = qx - 90.05, tz = qz - 44.42;
        const by = terrainHeight(bx, bz);
        const ty = QUARRY.rimH + 0.8;
        const len = Math.hypot(tx - bx, tz - bz);
        const yaw = Math.atan2(tx - bx, tz - bz);
        const g = new THREE9.Group();
        g.position.set((bx + tx) / 2, (by + ty) / 2, (bz + tz) / 2);
        g.rotation.y = yaw;
        const truss = new THREE9.Mesh(boxGeo, steelMat);
        truss.scale.set(1.1, 0.7, len + 1.2);
        truss.rotation.x = -Math.atan2(ty - by, len);
        truss.castShadow = hi;
        g.add(truss);
        const belt = new THREE9.Mesh(boxGeo, darkMat2);
        belt.scale.set(0.8, 0.12, len + 1);
        belt.rotation.x = -Math.atan2(ty - by, len);
        belt.position.set(0, 0.42, 0);
        g.add(belt);
        for (let i = 0; i <= 4; i++) {
          const t = i / 4;
          const lx = bx + (tx - bx) * t, lz = bz + (tz - bz) * t;
          const ly = terrainHeight(lx, lz);
          const legH = by + (ty - by) * t - ly + 0.6;
          if (legH < 0.4) continue;
          const leg = new THREE9.Mesh(new THREE9.CylinderGeometry(0.11, 0.14, legH, 6), rustMat);
          leg.position.set(lx, ly + legH / 2 - 0.3, lz);
          leg.castShadow = hi;
          staticRoot.add(leg);
          colliders.push({ kind: "cylinder", cx: lx, cz: lz, y0: ly, y1: ly + legH - 0.3, r: 0.18 });
        }
        const motor = new THREE9.Mesh(boxGeo, rustMat);
        motor.scale.set(1, 0.9, 1.4);
        motor.position.set(bx + Math.sin(yaw) * -1.4, by + 0.45, bz + Math.cos(yaw) * -1.4);
        motor.castShadow = hi;
        staticRoot.add(motor);
        colliders.push({ kind: "box", cx: bx + Math.sin(yaw) * -1.4, cz: bz + Math.cos(yaw) * -1.4, y0: by, y1: by + 0.9, hx: 0.55, hz: 0.75 });
        staticRoot.add(g);
        lootSpots.push({ x: bx + 2.2, z: bz + 1.5, y: by + 0.25, tier: "common", inside: false });
      }
      {
        const rubbleMat = lam(9078140);
        for (const [rx, rz, rs] of [[-527, -31.7, 2.4], [-489.4, -153.9, 2], [-468.1, -135.6, 1.7]]) {
          const ry = terrainHeight(rx, rz);
          const cone = new THREE9.Mesh(new THREE9.ConeGeometry(rs, rs * 1.15, 9), rubbleMat);
          cone.position.set(rx, ry + rs * 0.57, rz);
          cone.castShadow = hi;
          staticRoot.add(cone);
          colliders.push({ kind: "cylinder", cx: rx, cz: rz, y0: ry, y1: ry + rs * 0.8, r: rs * 0.55 });
        }
      }
      {
        const buoyMat = new THREE9.MeshLambertMaterial({ color: 14181406 });
        for (const [ux, uz] of [[-455, -105], [-475, -85], [-438, -60]]) {
          const buoy = new THREE9.Mesh(new THREE9.CylinderGeometry(0.32, 0.38, 0.55, 8), buoyMat);
          buoy.position.set(ux, 0.15, uz);
          staticRoot.add(buoy);
          const mast2 = new THREE9.Mesh(new THREE9.CylinderGeometry(0.03, 0.03, 0.7, 5), darkMat2);
          mast2.position.set(ux, 0.7, uz);
          staticRoot.add(mast2);
        }
      }
      {
        const px = -451;
        const shoreZ = -146, deckY0 = terrainHeight(px, shoreZ) + 0.15;
        const segs = 12;
        const segLen = 2.667;
        const walkEnd = shoreZ + segs * segLen;
        const benchEnd = -126;
        const topAt = (cz) => {
          if (cz >= benchEnd) return deckY0;
          const k = Math.max(0, Math.min(1, (benchEnd - cz) / (benchEnd - walkEnd)));
          return deckY0 * (1 - k) + 0.79 * k;
        };
        const plankMat = lam(9073746);
        for (let i = 0; i < segs; i++) {
          const cz = shoreZ + (i + 0.5) * segLen;
          const top = topAt(cz);
          const seg = new THREE9.Mesh(boxGeo, plankMat);
          seg.scale.set(2, 0.14, segLen + 0.05);
          seg.position.set(px, top - 0.07, cz);
          seg.castShadow = hi;
          seg.receiveShadow = hi;
          staticRoot.add(seg);
          colliders.push({ kind: "box", cx: px, cz, y0: top - 0.6, y1: top, hx: 1, hz: segLen / 2 });
          if (i % 2 === 0) {
            for (const sx of [-0.95, 0.95]) {
              const pile = new THREE9.Mesh(new THREE9.CylinderGeometry(0.09, 0.09, top + 2.6, 6), darkMat2);
              pile.position.set(px + sx, top - 1.3, cz);
              staticRoot.add(pile);
            }
          }
        }
        lootSpots.push({ x: px + 1.6, z: shoreZ - 2, y: deckY0 + 0.25, tier: "mid", inside: false });
        FISHING_SPOTS.push({ name: "\u041F\u041E\u041D\u0422\u041E\u041D\u042B \u041A\u0410\u0420\u042C\u0415\u0420\u0410", x: px, z: -116, y: topAt(-116) + 0.01, yaw: -Math.PI / 2 });
      }
      {
        const bx = -451, bz = -108;
        const deckY = 0.45;
        const g = new THREE9.Group();
        g.position.set(bx, 0, bz);
        const hullMat = lam(4873834);
        const houseMat = lam(11581114);
        const yellowMat = lam(14196768);
        const hull = new THREE9.Mesh(boxGeo, hullMat);
        hull.scale.set(3.6, 1, 12);
        hull.position.set(0, -0.05, 0);
        hull.castShadow = hi;
        g.add(hull);
        const bulwark = (w, d, x, z) => {
          const b = new THREE9.Mesh(boxGeo, hullMat);
          b.scale.set(w, 0.5, d);
          b.position.set(x, deckY + 0.25, z);
          g.add(b);
        };
        bulwark(0.18, 12, -1.71, 0);
        bulwark(0.18, 12, 1.71, 0);
        bulwark(3.6, 0.18, 0, 5.91);
        bulwark(1.3, 0.18, -1.15, -5.91);
        bulwark(1.3, 0.18, 1.15, -5.91);
        const house = new THREE9.Mesh(boxGeo, houseMat);
        house.scale.set(2.3, 2, 2.3);
        house.position.set(0, deckY + 1, -4.2);
        house.castShadow = hi;
        g.add(house);
        const hw = new THREE9.Mesh(boxGeo, lam(10467010, { transparent: true, opacity: 0.55 }));
        hw.scale.set(2.34, 0.7, 0.06);
        hw.position.set(0, deckY + 1.35, -3.05);
        g.add(hw);
        const roof2 = new THREE9.Mesh(boxGeo, hullMat);
        roof2.scale.set(2.5, 0.14, 2.5);
        roof2.position.set(0, deckY + 2.05, -4.2);
        g.add(roof2);
        const pipe2 = new THREE9.Mesh(new THREE9.CylinderGeometry(0.07, 0.07, 1, 6), darkMat2);
        pipe2.position.set(0.8, deckY + 2.6, -4.6);
        g.add(pipe2);
        for (const ax of [-1.3, 1.3]) {
          const leg = new THREE9.Mesh(new THREE9.CylinderGeometry(0.09, 0.11, 4.6, 6), yellowMat);
          leg.position.set(ax, deckY + 2.3, 2.6);
          leg.rotation.z = ax > 0 ? -0.22 : 0.22;
          g.add(leg);
        }
        const crossbeam = new THREE9.Mesh(boxGeo, yellowMat);
        crossbeam.scale.set(3.2, 0.22, 0.22);
        crossbeam.position.set(0, deckY + 4.35, 2.6);
        g.add(crossbeam);
        const suck = new THREE9.Mesh(new THREE9.CylinderGeometry(0.24, 0.24, 5.6, 8), rustMat);
        suck.position.set(0, deckY + 1.7, 5.6);
        suck.rotation.x = 1.05;
        g.add(suck);
        const head = new THREE9.Mesh(new THREE9.CylinderGeometry(0.4, 0.4, 0.6, 8), rustMat);
        head.position.set(0, -0.4, 7.9);
        g.add(head);
        const stacker = new THREE9.Mesh(boxGeo, steelMat);
        stacker.scale.set(0.8, 0.55, 4.4);
        stacker.position.set(0, deckY + 0.85, -1);
        stacker.rotation.x = -0.18;
        g.add(stacker);
        for (const [sx, sz] of [[-1.5, -5.4], [1.5, -5.4]]) {
          const spud = new THREE9.Mesh(new THREE9.CylinderGeometry(0.14, 0.14, 5.2, 8), yellowMat);
          spud.position.set(sx, deckY + 1.2, sz);
          g.add(spud);
        }
        for (const [kx, kz] of [[-1.6, 3.5], [1.6, 3.5], [-1.6, -2.5], [1.6, -2.5]]) {
          const bollard = new THREE9.Mesh(boxGeo, darkMat2);
          bollard.scale.set(0.22, 0.18, 0.5);
          bollard.position.set(kx, deckY + 0.12, kz);
          g.add(bollard);
        }
        staticRoot.add(g);
        colliders.push({ kind: "box", cx: bx, cz: bz, y0: -0.55, y1: deckY, hx: 1.8, hz: 6 });
        colliders.push({ kind: "box", cx: bx, cz: bz - 4.2, y0: deckY, y1: deckY + 2.05, hx: 1.15, hz: 1.15 });
        colliders.push({ kind: "box", cx: bx, cz: bz - 1, y0: deckY, y1: deckY + 1.15, hx: 0.4, hz: 2.2 });
        lootSpots.push({ x: bx - 0.8, z: bz + 1.6, y: deckY + 0.25, tier: "military", inside: false, guaranteed: true });
        lootSpots.push({ x: bx + 0.9, z: bz + 0.2, y: deckY + 0.25, tier: "military", inside: false, guaranteed: true });
        lootSpots.push({ x: bx - 0.4, z: bz - 2.6, y: deckY + 0.25, tier: "mid", inside: false });
      }
      addBarrel(-426, 10);
      addBarrel(-515, -80);
      addBarrel(-398, -68);
      addCrate(-428, 3, 1);
      addCrate(-512, -76, 2);
      addCrate(-362, -130, 1);
      lootSpots.push({ x: -527, z: -33, y: terrainHeight(-527, -33) + 0.25, tier: "mid", inside: false });
      lootSpots.push({ x: -480, z: -20.5, y: terrainHeight(-480, -20.5) + 0.25, tier: "common", inside: false });
      lootSpots.push({ x: -407.2, z: -42.2, y: terrainHeight(-407.2, -42.2) + 0.25, tier: "mid", inside: false });
      lootSpots.push({ x: -489.4, z: -151, y: terrainHeight(-489.4, -151) + 0.25, tier: "common", inside: false });
      {
        const tx = -455, tz = -25.4;
        const gy = 3.4;
        const DECK = 6;
        const R = 1.25;
        const N = 20, rise = 0.3;
        const DA = Math.PI * 2 / N;
        const a0 = -Math.PI / 2 - (N - 1) * DA;
        const woodMat2 = lam(9071170);
        const woodMat3 = lam(8019e3);
        const steel2Mat = lam(4870228);
        const concMat = lam(9407104);
        const trunk = new THREE9.Mesh(new THREE9.CylinderGeometry(0.3, 0.36, DECK + 1.2, 10), woodMat3);
        trunk.position.set(tx, gy + (DECK + 1.2) / 2, tz);
        trunk.castShadow = hi;
        staticRoot.add(trunk);
        colliders.push({ kind: "cylinder", cx: tx, cz: tz, y0: gy, y1: gy + DECK + 1.2, r: 0.36 });
        const boot = new THREE9.Mesh(new THREE9.CylinderGeometry(0.5, 0.56, 0.3, 10), concMat);
        boot.position.set(tx, gy + 0.15, tz);
        boot.receiveShadow = hi;
        staticRoot.add(boot);
        for (let i = 0; i < N; i++) {
          const a = a0 + i * DA;
          const sx = tx + Math.cos(a) * R;
          const sz = tz + Math.sin(a) * R;
          const y1 = gy + rise * (i + 1);
          const step = new THREE9.Mesh(boxGeo, woodMat2);
          step.scale.set(2.1, rise, 1.05);
          step.position.set(sx, y1 - rise / 2, sz);
          step.rotation.y = -a;
          step.castShadow = hi;
          step.receiveShadow = hi;
          staticRoot.add(step);
          const hx = Math.abs(Math.sin(a)) * 0.52 + Math.abs(Math.cos(a)) * 1.05;
          const hz = Math.abs(Math.cos(a)) * 0.52 + Math.abs(Math.sin(a)) * 1.05;
          colliders.push({ kind: "box", cx: sx, cz: sz, y0: y1 - rise, y1, hx, hz, stair: true });
          if (i % 3 === 0) {
            const bx = tx + Math.cos(a) * 1;
            const bz = tz + Math.sin(a) * 1;
            const br = new THREE9.Mesh(boxGeo, steel2Mat);
            br.scale.set(1.7, 0.5, 0.16);
            br.position.set(bx, y1 - rise - 0.25, bz);
            br.rotation.y = -a;
            staticRoot.add(br);
          }
        }
        const arrival = (a0 + (N - 1) * DA) % (Math.PI * 2);
        const platY = gy + DECK;
        const PR = 1.5;
        const SEGN = 10;
        for (let i = 0; i < SEGN; i++) {
          const a = (i + 0.5) / SEGN * Math.PI * 2;
          let daA = Math.abs(a - arrival);
          if (daA > Math.PI) daA = Math.PI * 2 - daA;
          const railHere = daA > 1.9;
          const hatch = daA < 1.9;
          if (hatch) continue;
          const cxp = tx + Math.cos(a) * PR;
          const czp = tz + Math.sin(a) * PR;
          const segLen = 2 * Math.PI * PR / SEGN - 0.09;
          const seg = new THREE9.Mesh(boxGeo, woodMat3);
          seg.scale.set(2.3, 0.18, segLen);
          seg.position.set(cxp, platY - 0.09, czp);
          seg.rotation.y = -a;
          seg.castShadow = hi;
          seg.receiveShadow = hi;
          staticRoot.add(seg);
          const hx = Math.abs(Math.sin(a)) * (segLen / 2) + Math.abs(Math.cos(a)) * 1.15;
          const hz = Math.abs(Math.cos(a)) * (segLen / 2) + Math.abs(Math.sin(a)) * 1.15;
          colliders.push({ kind: "box", cx: cxp, cz: czp, y0: platY - 0.18, y1: platY, hx, hz, stair: true });
          if (railHere) {
            const post = new THREE9.Mesh(boxGeo, steel2Mat);
            post.scale.set(0.09, 0.95, 0.09);
            post.position.set(tx + Math.cos(a) * (PR + 1), platY + 0.48, tz + Math.sin(a) * (PR + 1));
            staticRoot.add(post);
            const rail = new THREE9.Mesh(boxGeo, woodMat2);
            rail.scale.set(0.09, 0.09, segLen);
            rail.position.set(tx + Math.cos(a) * (PR + 1), platY + 0.95, tz + Math.sin(a) * (PR + 1));
            rail.rotation.y = -a;
            staticRoot.add(rail);
            const rail2 = new THREE9.Mesh(boxGeo, woodMat2);
            rail2.scale.set(0.07, 0.07, segLen);
            rail2.position.set(tx + Math.cos(a) * (PR + 1), platY + 0.55, tz + Math.sin(a) * (PR + 1));
            rail2.rotation.y = -a;
            staticRoot.add(rail2);
          }
        }
        for (let i = 0; i < 4; i++) {
          const a = arrival + Math.PI * 0.5 + i * (Math.PI / 2);
          const topX = tx + Math.cos(a) * (PR + 0.4);
          const topZ = tz + Math.sin(a) * (PR + 0.4);
          const topY = platY - 0.14;
          const botY = gy + 3.6;
          const dx = topX - tx, dy = topY - botY, dz = topZ - tz;
          const len = Math.hypot(dx, dy, dz);
          const rod = new THREE9.Mesh(new THREE9.CylinderGeometry(0.07, 0.07, len, 5), steel2Mat);
          rod.position.set((tx + topX) / 2, (botY + topY) / 2, (tz + topZ) / 2);
          rod.quaternion.setFromUnitVectors(
            new THREE9.Vector3(0, 1, 0),
            new THREE9.Vector3(dx / len, dy / len, dz / len)
          );
          staticRoot.add(rod);
        }
        {
          const jx = tx, jz = tz - PR - 1.7;
          const deck = new THREE9.Mesh(boxGeo, woodMat3);
          deck.scale.set(1.5, 0.14, 3.4);
          deck.position.set(jx, platY - 0.07, jz);
          deck.castShadow = hi;
          deck.receiveShadow = hi;
          staticRoot.add(deck);
          colliders.push({ kind: "box", cx: jx, cz: jz, y0: platY - 0.14, y1: platY, hx: 0.75, hz: 1.7, stair: true });
          const beam = new THREE9.Mesh(boxGeo, steel2Mat);
          beam.scale.set(0.16, 0.16, 3.6);
          beam.position.set(tx, platY - 0.25, (tz + jz) / 2);
          staticRoot.add(beam);
          for (const sz2 of [jz - 1.2, jz + 1.2]) {
            const bottom = terrainHeight(jx, sz2);
            const hPile = platY - 0.1 - bottom;
            const pile = new THREE9.Mesh(new THREE9.CylinderGeometry(0.11, 0.11, hPile, 8), steel2Mat);
            pile.position.set(jx, bottom + hPile / 2, sz2);
            pile.castShadow = hi;
            staticRoot.add(pile);
            colliders.push({ kind: "cylinder", cx: jx, cz: sz2, y0: bottom, y1: platY - 0.1, r: 0.12 });
          }
        }
        {
          const sg = new THREE9.Group();
          sg.position.set(tx + Math.cos(arrival + 2.2) * 1.3, platY, tz + Math.sin(arrival + 2.2) * 1.3);
          sg.rotation.y = Math.atan2(Math.cos(arrival + 2.2), Math.sin(arrival + 2.2));
          const sp = new THREE9.Mesh(boxGeo, steel2Mat);
          sp.scale.set(0.07, 1.15, 0.07);
          sp.position.set(0, 0.6, 0);
          sg.add(sp);
          const panel = textPanel(1.4, 0.9, (gc, w, h) => {
            gc.fillStyle = "#1d5c8c";
            gc.fillRect(0, 0, w, h);
            gc.strokeStyle = "#ffffff";
            gc.lineWidth = 5;
            gc.strokeRect(6, 6, w - 12, h - 12);
            gc.fillStyle = "#ffffff";
            gc.font = "bold 24px Arial";
            gc.textAlign = "center";
            gc.fillText("\u041F\u0420\u042B\u0413\u0410\u0419!", w / 2, 34);
            gc.font = "bold 16px Arial";
            gc.fillStyle = "#cfe8ff";
            gc.fillText("\u0413\u041B\u0423\u0411\u0418\u041D\u0410 9 \u041C", w / 2, 62);
            gc.font = "12px Arial";
            gc.fillText("\u0412\u041E\u0414\u0410 \u0413\u0410\u0421\u0418\u0422 \u041F\u0410\u0414\u0415\u041D\u0418\u0415", w / 2, h - 16);
          });
          panel.position.set(0, 1.35, 0.02);
          sg.add(panel);
          staticRoot.add(sg);
          colliders.push({ kind: "cylinder", cx: sg.position.x, cz: sg.position.z, y0: platY, y1: platY + 1.8, r: 0.09 });
        }
        {
          const g2 = new THREE9.Group();
          g2.position.set(tx + 1.9, gy, tz + 3.1);
          g2.rotation.y = Math.PI;
          const pole2 = new THREE9.Mesh(new THREE9.CylinderGeometry(0.06, 0.06, 2.4, 8), steel2Mat);
          pole2.position.set(0, 1.2, 0);
          g2.add(pole2);
          const p2 = textPanel(1.7, 1, (gc, w, h) => {
            gc.fillStyle = "#b8862a";
            gc.fillRect(0, 0, w, h);
            gc.strokeStyle = "#2a2118";
            gc.lineWidth = 5;
            gc.strokeRect(6, 6, w - 12, h - 12);
            gc.fillStyle = "#ffffff";
            gc.font = "bold 22px Arial";
            gc.textAlign = "center";
            gc.fillText("\u0412\u042B\u0428\u041A\u0410 \xAB\u0427\u0410\u0419\u041A\u0410\xBB", w / 2, 34);
            gc.font = "bold 15px Arial";
            gc.fillStyle = "#fff3d0";
            gc.fillText("\u041F\u0420\u042B\u0416\u041E\u041A \u0412 \u0412\u041E\u0414\u0423 \xB7 9 \u041C", w / 2, 60);
            gc.font = "12px Arial";
            gc.fillText("\u043F\u043E\u0434\u044A\u0451\u043C \u2014 \u0432\u0438\u043D\u0442\u043E\u0432\u0430\u044F \u043B\u0435\u0441\u0442\u043D\u0438\u0446\u0430", w / 2, h - 16);
          });
          p2.position.set(0, 1.75, 0.02);
          g2.add(p2);
          staticRoot.add(g2);
          colliders.push({ kind: "cylinder", cx: g2.position.x, cz: g2.position.z, y0: gy, y1: gy + 2.6, r: 0.08 });
        }
        lootSpots.push({ x: tx + Math.cos(arrival + 2.2) * 0.5, z: tz + Math.sin(arrival + 2.2) * 0.5, y: platY + 0.25, tier: "mid", inside: false });
        lootSpots.push({ x: tx + 1.5, z: tz + 2.2, y: gy + 0.25, tier: "common", inside: false });
      }
    }
  }
  {
    const o = towns.find((t) => t.kind === "observatory");
    if (o) {
      const O = OBSERVATORY;
      const ox = O.x, oz = O.z;
      const gy = O.baseH;
      const ivory = lam(14209732);
      const ivoryDark = lam(12169890);
      const concrete = lam(9407104);
      const steelM = lam(5659488);
      const darkM2 = lam(3027252);
      const woodM = lam(8019e3);
      {
        const R = O.domeR;
        const base = new THREE9.Mesh(new THREE9.CylinderGeometry(R, R + 0.35, O.domeH, 20), ivory);
        base.position.set(ox, gy + O.domeH / 2, oz);
        base.castShadow = hi;
        base.receiveShadow = hi;
        staticRoot.add(base);
        const belt = new THREE9.Mesh(new THREE9.CylinderGeometry(R + 0.14, R + 0.14, 0.55, 20), ivoryDark);
        belt.position.set(ox, gy + 2.3, oz);
        staticRoot.add(belt);
        const plinth = new THREE9.Mesh(new THREE9.CylinderGeometry(R + 0.55, R + 0.7, 0.35, 20), concrete);
        plinth.position.set(ox, gy + 0.17, oz);
        plinth.receiveShadow = hi;
        staticRoot.add(plinth);
        const dome = new THREE9.Mesh(new THREE9.SphereGeometry(R, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), ivory);
        dome.position.set(ox, gy + O.domeH, oz);
        dome.castShadow = hi;
        staticRoot.add(dome);
        const SLIT_AZ = 0.9;
        const slitMat = lam(2303530);
        for (let i = 0; i < 4; i++) {
          const phi = 0.55 - i * 0.28;
          const rr = Math.sin(phi) * (R + 0.07);
          const yy = gy + O.domeH + Math.cos(phi) * (R + 0.07);
          const seg = new THREE9.Mesh(boxGeo, slitMat);
          seg.scale.set(0.44, 0.07, 0.95);
          seg.position.set(ox + Math.sin(SLIT_AZ) * rr, yy, oz + Math.cos(SLIT_AZ) * rr);
          seg.rotation.y = SLIT_AZ;
          staticRoot.add(seg);
        }
        const shutter = new THREE9.Mesh(boxGeo, slitMat);
        shutter.scale.set(1.5, 1.1, 1.3);
        shutter.position.set(ox + Math.sin(SLIT_AZ) * R * 0.42, gy + O.domeH + R * 0.92, oz + Math.cos(SLIT_AZ) * R * 0.42);
        shutter.castShadow = hi;
        staticRoot.add(shutter);
        const mast = new THREE9.Mesh(new THREE9.CylinderGeometry(0.05, 0.05, 1.6, 6), steelM);
        mast.position.set(ox, gy + O.domeH + R + 0.7, oz);
        staticRoot.add(mast);
        colliders.push({ kind: "cylinder", cx: ox, cz: oz, y0: gy, y1: gy + O.domeH + R, r: R });
      }
      {
        const SEGN = 12;
        for (let i = 0; i < SEGN; i++) {
          const a = (i + 0.5) / SEGN * Math.PI * 2;
          const cx = ox + Math.cos(a) * O.galleryR;
          const cz = oz + Math.sin(a) * O.galleryR;
          const segLen = 2 * Math.PI * O.galleryR / SEGN - 0.15;
          const seg = new THREE9.Mesh(boxGeo, ivoryDark);
          seg.scale.set(1.6, 0.18, segLen);
          seg.position.set(cx, gy + O.domeH - 0.09, cz);
          seg.rotation.y = -a;
          seg.castShadow = hi;
          seg.receiveShadow = hi;
          staticRoot.add(seg);
          const post = new THREE9.Mesh(boxGeo, steelM);
          post.scale.set(0.07, 1, 0.07);
          post.position.set(ox + Math.cos(a) * (O.galleryR + 0.72), gy + O.domeH + 0.5, oz + Math.sin(a) * (O.galleryR + 0.72));
          staticRoot.add(post);
          const rail = new THREE9.Mesh(boxGeo, steelM);
          rail.scale.set(0.06, 0.06, 2 * Math.PI * (O.galleryR + 0.72) / SEGN - 0.1);
          rail.position.set(ox + Math.cos(a) * (O.galleryR + 0.72), gy + O.domeH + 0.98, oz + Math.sin(a) * (O.galleryR + 0.72));
          rail.rotation.y = -a;
          staticRoot.add(rail);
          const hx = Math.abs(Math.sin(a)) * (segLen / 2) + Math.abs(Math.cos(a)) * 0.8;
          const hz = Math.abs(Math.cos(a)) * (segLen / 2) + Math.abs(Math.sin(a)) * 0.8;
          colliders.push({ kind: "box", cx, cz, y0: gy + O.domeH - 0.18, y1: gy + O.domeH, hx, hz });
        }
        const STEPS = 16;
        const rise = O.domeH / STEPS;
        for (let i = 0; i < STEPS; i++) {
          const cz = oz - 20.4 + (i + 0.5) * 0.8;
          const top = gy + (i + 1) * rise;
          const step = new THREE9.Mesh(boxGeo, concrete);
          step.scale.set(1.5, top - gy, 0.8);
          step.position.set(ox, gy + (top - gy) / 2, cz);
          step.castShadow = hi;
          step.receiveShadow = hi;
          staticRoot.add(step);
          colliders.push({ kind: "box", cx: ox, cz, y0: gy, y1: top, hx: 0.75, hz: 0.4 });
        }
      }
      {
        const tx = ox + 13, tz = oz - 8;
        const pier = new THREE9.Mesh(boxGeo, concrete);
        pier.scale.set(1.1, 1.3, 1.1);
        pier.position.set(tx, gy + 0.65, tz);
        pier.castShadow = hi;
        pier.receiveShadow = hi;
        staticRoot.add(pier);
        const head = new THREE9.Mesh(boxGeo, darkM2);
        head.scale.set(0.55, 0.45, 0.55);
        head.position.set(tx, gy + 1.5, tz);
        staticRoot.add(head);
        const tube = new THREE9.Mesh(new THREE9.CylinderGeometry(0.34, 0.38, 2.6, 12), ivory);
        tube.rotation.z = Math.PI / 4;
        tube.position.set(tx + 0.75, gy + 2.35, tz);
        tube.castShadow = hi;
        staticRoot.add(tube);
        const finder = new THREE9.Mesh(new THREE9.CylinderGeometry(0.07, 0.07, 0.7, 8), darkM2);
        finder.rotation.z = Math.PI / 4;
        finder.position.set(tx + 0.5, gy + 2.62, tz);
        staticRoot.add(finder);
        const cw = new THREE9.Mesh(new THREE9.CylinderGeometry(0.16, 0.16, 0.5, 10), steelM);
        cw.position.set(tx - 0.55, gy + 1.9, tz);
        staticRoot.add(cw);
        colliders.push({ kind: "cylinder", cx: tx, cz: tz, y0: gy, y1: gy + 1.7, r: 0.62 });
        lootSpots.push({ x: tx + 1.3, z: tz + 0.9, y: gy + 0.25, tier: "mid", inside: false });
      }
      {
        const px = ox + 21, pz = oz - 3;
        const deckY = gy + 0.55;
        const deck = new THREE9.Mesh(boxGeo, woodM);
        deck.scale.set(4.4, 0.16, 3.2);
        deck.position.set(px, deckY - 0.08, pz);
        deck.castShadow = hi;
        deck.receiveShadow = hi;
        staticRoot.add(deck);
        for (const dx of [-1.9, 1.9]) for (const dz of [-1.3, 1.3]) {
          const post = new THREE9.Mesh(boxGeo, woodM);
          post.scale.set(0.16, deckY - gy, 0.16);
          post.position.set(px + dx, gy + (deckY - gy) / 2, pz + dz);
          staticRoot.add(post);
        }
        for (const side of [-1, 1]) {
          const rail = new THREE9.Mesh(boxGeo, woodM);
          rail.scale.set(0.08, 0.08, 3.2);
          rail.position.set(px, deckY + 0.95, pz + side * 1.56);
          staticRoot.add(rail);
          for (const rx of [-1.5, 0, 1.5]) {
            const post = new THREE9.Mesh(boxGeo, woodM);
            post.scale.set(0.07, 0.95, 0.07);
            post.position.set(px + rx, deckY + 0.475, pz + side * 1.56);
            staticRoot.add(post);
          }
        }
        {
          const rail = new THREE9.Mesh(boxGeo, woodM);
          rail.scale.set(4.4, 0.08, 0.08);
          rail.position.set(px - 2.16, deckY + 0.95, pz);
          staticRoot.add(rail);
          for (const rz of [-1.2, 0, 1.2]) {
            const post = new THREE9.Mesh(boxGeo, woodM);
            post.scale.set(0.07, 0.95, 0.07);
            post.position.set(px - 2.16, deckY + 0.475, pz + rz);
            staticRoot.add(post);
          }
        }
        colliders.push({ kind: "box", cx: px, cz: pz, y0: deckY - 0.16, y1: deckY, hx: 2.2, hz: 1.6 });
        lootSpots.push({ x: px + 0.6, z: pz + 0.4, y: deckY + 0.25, tier: "mid", inside: false });
      }
      {
        const mkBench = (bx, bz, rotY) => {
          if (NEW_PROPS) {
            benchSpot(ox + bx, gy, oz + bz, rotY, gy, gy + 0.5);
            return;
          }
          const g = new THREE9.Group();
          g.position.set(ox + bx, gy, oz + bz);
          g.rotation.y = rotY;
          const seat = new THREE9.Mesh(boxGeo, woodM);
          seat.scale.set(1.7, 0.09, 0.45);
          seat.position.set(0, 0.45, 0);
          seat.castShadow = hi;
          g.add(seat);
          const back = new THREE9.Mesh(boxGeo, woodM);
          back.scale.set(1.7, 0.5, 0.07);
          back.position.set(0, 0.78, -0.19);
          g.add(back);
          for (const lx of [-0.7, 0.7]) {
            const leg = new THREE9.Mesh(boxGeo, darkM2);
            leg.scale.set(0.09, 0.45, 0.4);
            leg.position.set(lx, 0.225, 0);
            g.add(leg);
          }
          staticRoot.add(g);
          colliders.push({ kind: "box", cx: ox + bx, cz: oz + bz, y0: gy, y1: gy + 0.5, hx: 0.85, hz: 0.3 });
        };
        mkBench(-10, 5, 0.5);
        mkBench(9, -14, -2.2);
        lootSpots.push({ x: ox + 4.5, z: oz + 28.5, y: gy + 0.25, tier: "common", inside: false });
        lootSpots.push({ x: ox + 7.5, z: oz + 28, y: gy + 0.25, tier: "common", inside: false });
      }
      {
        lootSpots.push({ x: ox, z: oz + O.galleryR, y: gy + O.domeH + 0.25, tier: "mid", inside: false, guaranteed: true, forceId: "binoc" });
        lootSpots.push({ x: ox + O.galleryR, z: oz, y: gy + O.domeH + 0.25, tier: "mid", inside: false });
        lootSpots.push({ x: ox - O.galleryR, z: oz, y: gy + O.domeH + 0.25, tier: "mid", inside: false });
      }
    }
  }
  {
    const s = towns.find((t) => t.kind === "sanatorium");
    if (s) {
      const S = SANATORIUM;
      const gy = S.baseH;
      allBuildings.push({ cx: S.corpsX, cz: S.corpsZ, w: S.corpsW, d: S.corpsD, h: 3 * S.floorH, rot: 0, doorSide: 0, type: "house" });
      allBuildings.push({ cx: S.gazeboX, cz: S.gazeboZ, w: 5.5, d: 5.5, h: 4.6, rot: 0, doorSide: 0, type: "house" });
      allBuildings.push({ cx: S.pierX - 4, cz: S.pierZ - 10, w: 5.5, d: 4.5, h: 3.2, rot: 0, doorSide: 0, type: "shed" });
      const cx = S.corpsX, cz = S.corpsZ;
      const W = S.corpsW, D = S.corpsD;
      const FH = S.floorH;
      const x0 = cx - W / 2, x1 = cx + W / 2;
      const z0 = cz - D / 2, z1 = cz + D / 2;
      const cream = lam(14603970);
      const creamDark = lam(12563612);
      const trim = lam(11050632);
      const roofGreen = lam(7241578);
      const glassM = lam(9414836, { transparent: true, opacity: 0.42 });
      const concM = lam(9407104);
      const woodM = lam(8019e3);
      const woodDarkM = lam(6046758);
      const steelM = lam(5659488);
      const whiteM = lam(15262420);
      {
        const upper = new THREE9.Mesh(boxGeo, cream);
        upper.scale.set(W, 2 * FH, D);
        upper.position.set(cx, gy + FH + FH, cz);
        upper.castShadow = hi;
        upper.receiveShadow = hi;
        staticRoot.add(upper);
        colliders.push({ kind: "box", cx, cz, y0: gy + FH, y1: gy + 3 * FH, hx: W / 2, hz: D / 2 });
        for (const [yy, hh] of [[gy + FH + 0.04, 0.3], [gy + 2 * FH + 0.04, 0.3], [gy + 3 * FH - 0.02, 0.4]]) {
          const belt = new THREE9.Mesh(boxGeo, trim);
          belt.scale.set(W + 0.5, hh, D + 0.5);
          belt.position.set(cx, yy + hh / 2, cz);
          staticRoot.add(belt);
        }
        for (const fx of [-W / 2 + 1.5, -W / 2 + 6.5, W / 2 - 6.5, W / 2 - 1.5]) {
          for (const sgn of [-1, 1]) {
            const pil = new THREE9.Mesh(boxGeo, creamDark);
            pil.scale.set(0.4, 2 * FH, 0.18);
            pil.position.set(cx + fx, gy + FH + FH, cz + sgn * (D / 2 + 0.09));
            staticRoot.add(pil);
            const pil2 = new THREE9.Mesh(boxGeo, creamDark);
            pil2.scale.set(0.18, 2 * FH, 0.4);
            pil2.position.set(cx + sgn * (W / 2 + 0.09), gy + FH + FH, cz + fx * D / W);
            staticRoot.add(pil2);
          }
        }
        const winW = 1.15, winH = 1.5;
        for (const floor of [0, 1]) {
          const wy = gy + FH + 0.85 + floor * FH;
          for (let i = 0; i < 7; i++) {
            const wx = cx - W / 2 + 2 + i * (W - 4) / 6;
            for (const sgn of [-1, 1]) {
              const wf = new THREE9.Mesh(boxGeo, glassM);
              wf.scale.set(winW, winH, 0.08);
              wf.position.set(wx, wy, cz + sgn * (D / 2 + 0.05));
              staticRoot.add(wf);
              const wf2 = new THREE9.Mesh(boxGeo, glassM);
              wf2.scale.set(0.08, winH, winW);
              wf2.position.set(cx + sgn * (W / 2 + 0.05), wy, wx);
              staticRoot.add(wf2);
            }
          }
          for (let i = 0; i < 4; i++) {
            const wz = cz - D / 2 + 1.8 + i * (D - 3.6) / 3;
            for (const sgn of [-1, 1]) {
              const wf = new THREE9.Mesh(boxGeo, glassM);
              wf.scale.set(0.08, winH, winW);
              wf.position.set(cx + sgn * (W / 2 + 0.05), wy, wz);
              staticRoot.add(wf);
            }
          }
        }
        const closedX1 = x1 - 4.5;
        const slb = new THREE9.Mesh(boxGeo, concM);
        slb.scale.set(closedX1 - x0 + 0.3, 0.25, D + 0.3);
        slb.position.set((x0 + closedX1) / 2, gy + 0.125, cz);
        slb.receiveShadow = hi;
        staticRoot.add(slb);
        const gsl = new THREE9.Mesh(boxGeo, concM);
        gsl.scale.set(x1 - closedX1 + 0.3, 0.25, D + 0.3);
        gsl.position.set((closedX1 + x1) / 2, gy + 0.125, cz);
        gsl.receiveShadow = hi;
        staticRoot.add(gsl);
        colliders.push({ kind: "box", cx: (x0 + closedX1) / 2, cz, y0: gy, y1: gy + 0.25, hx: (closedX1 - x0) / 2, hz: D / 2 });
        colliders.push({ kind: "box", cx: (closedX1 + x1) / 2, cz, y0: gy, y1: gy + 0.25, hx: (x1 - closedX1) / 2, hz: D / 2 });
        const mkWall = (wx, wz, ww, wd2, wh) => {
          const m = new THREE9.Mesh(boxGeo, cream);
          m.scale.set(ww, wh, wd2);
          m.position.set(wx, gy + 0.25 + wh / 2, wz);
          m.castShadow = hi;
          m.receiveShadow = hi;
          staticRoot.add(m);
        };
        mkWall(x0 + 0.15, cz, 0.3, D, FH - 0.25);
        mkWall((x0 + closedX1) / 2, z0 + 0.15, closedX1 - x0, 0.3, FH - 0.25);
        mkWall((x0 + closedX1) / 2, z1 - 0.15, closedX1 - x0, 0.3, FH - 0.25);
        mkWall(closedX1 + 0.15, (z0 + 191.95) / 2, 0.3, 191.95 - z0, FH - 0.25);
        mkWall(closedX1 + 0.15, cz, 0.3, 196.95 - 193.05, FH - 0.25);
        mkWall(closedX1 + 0.15, (198.05 + z1) / 2, 0.3, z1 - 198.05, FH - 0.25);
        for (const doorC of [191.95 + 0.55, 196.95 + 0.55]) {
          const lin = new THREE9.Mesh(boxGeo, cream);
          lin.scale.set(0.3, FH - 0.25 - 2.15, 1.1);
          lin.position.set(closedX1 + 0.15, gy + 0.25 + 2.15 + (FH - 0.25 - 2.15) / 2, doorC);
          staticRoot.add(lin);
          colliders.push({ kind: "box", cx: closedX1 + 0.15, cz: doorC, y0: gy + 0.25 + 2.15, y1: gy + FH, hx: 0.15, hz: 0.55 });
        }
        colliders.push({ kind: "box", cx: x0 + 0.15, cz, y0: gy + 0.25, y1: gy + FH, hx: 0.15, hz: D / 2 });
        colliders.push({ kind: "box", cx: (x0 + closedX1) / 2, cz: z0 + 0.15, y0: gy + 0.25, y1: gy + FH, hx: (closedX1 - x0) / 2, hz: 0.15 });
        colliders.push({ kind: "box", cx: (x0 + closedX1) / 2, cz: z1 - 0.15, y0: gy + 0.25, y1: gy + FH, hx: (closedX1 - x0) / 2, hz: 0.15 });
        colliders.push({ kind: "box", cx: closedX1 + 0.15, cz: (z0 + 191.95) / 2, y0: gy + 0.25, y1: gy + FH, hx: 0.15, hz: (191.95 - z0) / 2 });
        colliders.push({ kind: "box", cx: closedX1 + 0.15, cz, y0: gy + 0.25, y1: gy + FH, hx: 0.15, hz: (196.95 - 193.05) / 2 });
        colliders.push({ kind: "box", cx: closedX1 + 0.15, cz: (198.05 + z1) / 2, y0: gy + 0.25, y1: gy + FH, hx: 0.15, hz: (z1 - 198.05) / 2 });
        for (const doorC of [191.95 + 0.55, 196.95 + 0.55]) {
          const dr = new THREE9.Mesh(boxGeo, woodDarkM);
          dr.scale.set(0.09, 2.05, 1);
          dr.position.set(closedX1 + 0.15, gy + 0.25 + 1.025, doorC - 0.42);
          dr.rotation.y = 0.55;
          staticRoot.add(dr);
        }
        for (const side of [-1, 1]) {
          for (const fx of [-W / 2 + 4, -W / 2 + 9]) {
            const wf = new THREE9.Mesh(boxGeo, glassM);
            wf.scale.set(1, 1.1, 0.08);
            wf.position.set(cx + fx, gy + 1.6, cz + side * (D / 2 + 0.05));
            staticRoot.add(wf);
          }
        }
        const colGeo = new THREE9.CylinderGeometry(0.32, 0.36, FH - 0.25, 10);
        const capGeo = new THREE9.BoxGeometry(0.78, 0.22, 0.78);
        const mkCol = (px, pz) => {
          const c = new THREE9.Mesh(colGeo, whiteM);
          c.position.set(px, gy + 0.25 + (FH - 0.25) / 2, pz);
          c.castShadow = hi;
          staticRoot.add(c);
          const cap = new THREE9.Mesh(capGeo, trim);
          cap.position.set(px, gy + FH - 0.11, pz);
          staticRoot.add(cap);
          const base = new THREE9.Mesh(capGeo, trim);
          base.position.set(px, gy + 0.36, pz);
          staticRoot.add(base);
          colliders.push({ kind: "cylinder", cx: px, cz: pz, y0: gy, y1: gy + FH, r: 0.36 });
        };
        for (let i = 0; i < 7; i++) mkCol(x1 - 0.8, cz - 6 + i * 2);
        for (const pz of [z0 + 0.8, z1 - 0.8]) for (const px of [x1 - 0.8, x1 - 2.9]) mkCol(px, pz);
        const frieze = new THREE9.Mesh(boxGeo, trim);
        frieze.scale.set(0.9, 0.42, D + 0.4);
        frieze.position.set(x1 + 0.45, gy + FH + 0.21, cz);
        staticRoot.add(frieze);
        for (let i = 0; i < 2; i++) {
          const st = new THREE9.Mesh(boxGeo, concM);
          st.scale.set(3.2, 0.125, D + 0.2 - i * 0.3);
          st.position.set(x1 + 0.75 + i * 0.4, gy + 0.0625 + i * 0.125, cz);
          st.receiveShadow = hi;
          staticRoot.add(st);
          colliders.push({ kind: "box", cx: x1 + 0.75 + i * 0.4, cz, y0: gy, y1: gy + 0.125 * (i + 1), hx: 1.6, hz: (D + 0.2 - i * 0.3) / 2 });
        }
        lootSpots.push({ x: x1 - 1.2, z: cz - 3.5, y: gy + 0.5, tier: "mid", inside: false });
        lootSpots.push({ x: x1 - 1.2, z: cz + 3.5, y: gy + 0.5, tier: "mid", inside: false });
        const roofY = gy + 3 * FH;
        const rslab = new THREE9.Mesh(boxGeo, concM);
        rslab.scale.set(W + 0.5, 0.2, D + 0.5);
        rslab.position.set(cx, roofY + 0.1, cz);
        rslab.receiveShadow = hi;
        staticRoot.add(rslab);
        colliders.push({ kind: "box", cx, cz, y0: roofY, y1: roofY + 0.2, hx: W / 2 + 0.25, hz: D / 2 + 0.25 });
        const mkPar = (px, pz, pw, pd) => {
          const m = new THREE9.Mesh(boxGeo, cream);
          m.scale.set(pw, 1.05, pd);
          m.position.set(px, roofY + 0.2 + 0.525, pz);
          m.castShadow = hi;
          staticRoot.add(m);
          colliders.push({ kind: "box", cx: px, cz: pz, y0: roofY + 0.2, y1: roofY + 1.25, hx: pw / 2, hz: pd / 2 });
        };
        mkPar(x1 + 0.1, cz, 0.22, D);
        mkPar(cx, z0 - 0.1, W, 0.22);
        mkPar(cx, z1 + 0.1, W, 0.22);
        mkPar(x0 - 0.1, (z0 + z1 - 3.6) / 2, 0.22, z1 - 3.6 - z0);
        {
          const pvx = x0 + 2.2, pvz = z1 - 2.2;
          for (const [ox2, oz2] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) {
            const post = new THREE9.Mesh(boxGeo, whiteM);
            post.scale.set(0.16, 2.2, 0.16);
            post.position.set(pvx + ox2, roofY + 1.3, pvz + oz2);
            staticRoot.add(post);
          }
          const pvRoof = new THREE9.Mesh(new THREE9.ConeGeometry(2.1, 1.1, 4), roofGreen);
          pvRoof.rotation.y = Math.PI / 4;
          pvRoof.position.set(pvx, roofY + 2.95, pvz);
          pvRoof.castShadow = hi;
          staticRoot.add(pvRoof);
        }
        for (const lz of [cz - 4, cz - 1]) {
          const loung = new THREE9.Group();
          const seat = new THREE9.Mesh(boxGeo, woodM);
          seat.scale.set(0.55, 0.08, 1.7);
          seat.position.set(0, 0.35, 0);
          loung.add(seat);
          const back = new THREE9.Mesh(boxGeo, woodM);
          back.scale.set(0.55, 0.08, 0.8);
          back.position.set(0, 0.62, -0.68);
          back.rotation.x = -0.6;
          loung.add(back);
          for (const lx of [-0.24, 0.24]) {
            const leg = new THREE9.Mesh(boxGeo, steelM);
            leg.scale.set(0.06, 0.35, 1.55);
            leg.position.set(lx, 0.175, 0);
            loung.add(leg);
          }
          loung.position.set(x1 - 2.4, roofY + 0.2, lz);
          loung.rotation.y = -Math.PI / 2;
          staticRoot.add(loung);
          colliders.push({ kind: "box", cx: x1 - 2.4, cz: lz, y0: roofY + 0.2, y1: roofY + 0.6, hx: 0.85, hz: 0.3 });
        }
        lootSpots.push({ x: cx + 4, z: cz, y: roofY + 0.45, tier: "mid", inside: false, guaranteed: true, forceId: "medkit" });
        lootSpots.push({ x: x0 + 2.2, z: z1 - 2.2, y: roofY + 0.45, tier: "mid", inside: false });
        lootSpots.push({ x: cx - 4, z: cz - 3, y: gy + 0.5, tier: "mid", inside: true });
        lootSpots.push({ x: cx - 8, z: cz + 3, y: gy + 0.5, tier: "common", inside: true });
        const rise = FH * 3 / 32;
        const mkStep = (px, pz, top, fromY) => {
          const st = new THREE9.Mesh(boxGeo, concM);
          st.scale.set(1.5, top - fromY, 0.78);
          st.position.set(px, fromY + (top - fromY) / 2, pz);
          st.castShadow = hi;
          st.receiveShadow = hi;
          staticRoot.add(st);
          colliders.push({ kind: "box", cx: px, cz: pz, y0: fromY, y1: top, hx: 0.75, hz: 0.39 });
        };
        for (let i = 0; i < 16; i++) mkStep(x0 - 1.7, z1 - 0.5 - (i + 0.5) * 0.78, gy + (i + 1) * rise, gy);
        const land1 = new THREE9.Mesh(boxGeo, concM);
        land1.scale.set(1.5, 0.2, 2.2);
        land1.position.set(x0 - 1.7, gy + 16 * rise - 0.1, z0 + 1.1);
        land1.castShadow = hi;
        staticRoot.add(land1);
        colliders.push({ kind: "box", cx: x0 - 1.7, cz: z0 + 1.1, y0: gy, y1: gy + 16 * rise, hx: 0.75, hz: 1.1 });
        for (let i = 0; i < 16; i++) mkStep(x0 - 3.4, z0 + 0.5 + (i + 0.5) * 0.78, gy + 16 * rise + (i + 1) * rise, gy + 16 * rise);
        const bridge = new THREE9.Mesh(boxGeo, concM);
        bridge.scale.set(2.9, 0.2, 1.4);
        bridge.position.set(x0 - 1.6, roofY - 0.1, z1 - 1.6);
        staticRoot.add(bridge);
        colliders.push({ kind: "box", cx: x0 - 1.6, cz: z1 - 1.6, y0: roofY - 0.2, y1: roofY, hx: 1.45, hz: 0.7 });
      }
      {
        const N = S.stairN;
        const tread = S.stairTread;
        for (let i = 0; i < N; i++) {
          const px = S.stairX0 + (i + 0.5) * tread;
          const top = Math.max(S.shelfH + 0.14, Math.min(gy, terrainHeight(px, S.stairZ0) + 0.14));
          const st = new THREE9.Mesh(boxGeo, concM);
          st.scale.set(tread, top - S.shelfH, 8);
          st.position.set(px, S.shelfH + (top - S.shelfH) / 2, S.stairZ0);
          st.castShadow = hi;
          st.receiveShadow = hi;
          staticRoot.add(st);
          colliders.push({ kind: "box", cx: px, cz: S.stairZ0, y0: S.shelfH, y1: top, hx: tread / 2, hz: 4 });
        }
        for (const side of [-1, 1]) {
          for (let i = 0; i < N; i++) {
            const px = S.stairX0 + (i + 0.5) * tread;
            const top = Math.max(S.shelfH + 0.14, Math.min(gy, terrainHeight(px, S.stairZ0) + 0.14));
            const wall = new THREE9.Mesh(boxGeo, cream);
            wall.scale.set(tread, top - S.shelfH + 0.9, 0.25);
            wall.position.set(px, S.shelfH + (top - S.shelfH + 0.9) / 2, S.stairZ0 + side * 4.1);
            wall.castShadow = hi;
            staticRoot.add(wall);
          }
          colliders.push({ kind: "box", cx: S.stairX0 + N * tread / 2, cz: S.stairZ0 + side * 4.1, y0: S.shelfH, y1: gy + 0.9, hx: N * tread / 2, hz: 0.125 });
          const ballGeo2 = new THREE9.SphereGeometry(0.3, 10, 8);
          for (const ex of [S.stairX0, S.stairX0 + N * tread]) {
            const ball = new THREE9.Mesh(ballGeo2, whiteM);
            ball.position.set(ex, gy + 1.2, S.stairZ0 + side * 4.1);
            ball.castShadow = hi;
            staticRoot.add(ball);
          }
        }
        lootSpots.push({ x: S.stairX0 + N * tread + 1.2, z: S.stairZ0, y: S.shelfH + 0.25, tier: "common", inside: false });
      }
      {
        const fx = (S.corpsX + S.corpsW / 2 + S.stairX0) / 2, fz = S.stairZ0;
        const basin = new THREE9.Mesh(new THREE9.CylinderGeometry(2.6, 2.8, 0.75, 18), concM);
        basin.position.set(fx, gy + 0.375, fz);
        basin.castShadow = hi;
        staticRoot.add(basin);
        colliders.push({ kind: "cylinder", cx: fx, cz: fz, y0: gy, y1: gy + 0.75, r: 2.7 });
        const water = new THREE9.Mesh(new THREE9.CylinderGeometry(2.35, 2.35, 0.06, 18), lam(4884136));
        water.position.set(fx, gy + 0.73, fz);
        staticRoot.add(water);
        const ped = new THREE9.Mesh(new THREE9.CylinderGeometry(0.35, 0.5, 1.5, 10), whiteM);
        ped.position.set(fx, gy + 1.45, fz);
        ped.castShadow = hi;
        staticRoot.add(ped);
        const bowl = new THREE9.Mesh(new THREE9.CylinderGeometry(1.15, 0.7, 0.35, 14), whiteM);
        bowl.position.set(fx, gy + 2.3, fz);
        bowl.castShadow = hi;
        staticRoot.add(bowl);
        const jet = new THREE9.Mesh(new THREE9.CylinderGeometry(0.07, 0.07, 1.6, 8), lam(10473704));
        jet.material.transparent = true;
        jet.material.opacity = 0.55;
        jet.position.set(fx, gy + 3.2, fz);
        staticRoot.add(jet);
        lootSpots.push({ x: fx + 3.4, z: fz, y: gy + 0.25, tier: "common", inside: false });
      }
      {
        const mkBench2 = (bx, bz, rotY) => {
          if (NEW_PROPS) {
            benchSpot(bx, meshHeight(bx, bz), bz, rotY, S.shelfH, S.shelfH + 0.5);
            return;
          }
          const g = new THREE9.Group();
          g.position.set(bx, meshHeight(bx, bz), bz);
          g.rotation.y = rotY;
          const seat = new THREE9.Mesh(boxGeo, woodM);
          seat.scale.set(1.7, 0.09, 0.45);
          seat.position.set(0, 0.45, 0);
          seat.castShadow = hi;
          g.add(seat);
          const back = new THREE9.Mesh(boxGeo, woodM);
          back.scale.set(1.7, 0.5, 0.07);
          back.position.set(0, 0.78, -0.19);
          g.add(back);
          for (const lx of [-0.7, 0.7]) {
            const leg = new THREE9.Mesh(boxGeo, steelM);
            leg.scale.set(0.09, 0.45, 0.4);
            leg.position.set(lx, 0.225, 0);
            g.add(leg);
          }
          staticRoot.add(g);
          colliders.push({ kind: "box", cx: bx, cz: bz, y0: S.shelfH, y1: S.shelfH + 0.5, hx: 0.85, hz: 0.3 });
        };
        for (const bx of [197, 202, 207]) {
          mkBench2(bx, 191.8, Math.PI / 2);
          mkBench2(bx, 198.2, Math.PI / 2);
        }
        for (const [lx, lz] of [[195, 189.9], [204, 200.1], [210, 189.9], [S.stairX0 - 2, 201.5]]) {
          addStreetlight(lx, lz, lz < 195 ? Math.PI / 2 : -Math.PI / 2);
        }
        for (const side of [-1, 1]) {
          const curb = new THREE9.Mesh(boxGeo, concM);
          curb.scale.set(14, 0.3, 0.24);
          curb.position.set(203, S.shelfH + 0.15, 195 + side * 7.4);
          staticRoot.add(curb);
        }
        lootSpots.push({ x: 199, z: 196.6, y: S.shelfH + 0.25, tier: "common", inside: false });
        lootSpots.push({ x: 206, z: 193.4, y: S.shelfH + 0.25, tier: "common", inside: false });
      }
      {
        const gx = S.gazeboX, gz = S.gazeboZ;
        const floor = new THREE9.Mesh(new THREE9.CylinderGeometry(2.5, 2.6, 0.3, 6), woodM);
        floor.position.set(gx, gy + 0.15, gz);
        floor.castShadow = hi;
        floor.receiveShadow = hi;
        staticRoot.add(floor);
        colliders.push({ kind: "cylinder", cx: gx, cz: gz, y0: gy, y1: gy + 0.3, r: 2.5 });
        const postGeo2 = new THREE9.CylinderGeometry(0.09, 0.09, 2.7, 8);
        for (let k = 0; k < 6; k++) {
          const a = k / 6 * Math.PI * 2 + Math.PI / 6;
          const post = new THREE9.Mesh(postGeo2, whiteM);
          post.position.set(gx + Math.cos(a) * 2.3, gy + 1.65, gz + Math.sin(a) * 2.3);
          post.castShadow = hi;
          staticRoot.add(post);
          colliders.push({ kind: "cylinder", cx: gx + Math.cos(a) * 2.3, cz: gz + Math.sin(a) * 2.3, y0: gy + 0.3, y1: gy + 3, r: 0.1 });
          const a2 = a + Math.PI / 6;
          const seat = new THREE9.Mesh(boxGeo, woodM);
          seat.scale.set(1.9, 0.08, 0.4);
          seat.position.set(gx + Math.cos(a2) * 1.75, gy + 0.75, gz + Math.sin(a2) * 1.75);
          seat.rotation.y = -a2 + Math.PI / 2;
          staticRoot.add(seat);
        }
        const groof = new THREE9.Mesh(new THREE9.ConeGeometry(3, 1.5, 6), roofGreen);
        groof.position.set(gx, gy + 3.75, gz);
        groof.castShadow = hi;
        staticRoot.add(groof);
        const finial = new THREE9.Mesh(new THREE9.SphereGeometry(0.18, 8, 6), whiteM);
        finial.position.set(gx, gy + 4.55, gz);
        staticRoot.add(finial);
        lootSpots.push({ x: gx, z: gz, y: gy + 0.55, tier: "mid", inside: false });
      }
      {
        const PY = S.pierY;
        const deckMat = lam(9071170);
        const pileGeo = new THREE9.CylinderGeometry(0.16, 0.16, 1, 8);
        for (let px = S.pierX + 2.1; px < S.pierX + S.pierLen - 2; px += 4.2) {
          const deck = new THREE9.Mesh(boxGeo, deckMat);
          deck.scale.set(4.2, 0.22, 3.6);
          deck.position.set(px, PY - 0.11, S.pierZ);
          deck.castShadow = hi;
          deck.receiveShadow = hi;
          staticRoot.add(deck);
          colliders.push({ kind: "box", cx: px, cz: S.pierZ, y0: PY - 0.22, y1: PY, hx: 2.1, hz: 1.8 });
          for (const side of [-1, 1]) {
            const bed = terrainHeight(px, S.pierZ + side * 1.5);
            const pile = new THREE9.Mesh(pileGeo, woodDarkM);
            pile.scale.y = PY - bed + 0.6;
            pile.position.set(px, (PY + bed) / 2 - 0.2, S.pierZ + side * 1.5);
            staticRoot.add(pile);
          }
        }
        const headX = S.pierX + S.pierLen - 2;
        const head = new THREE9.Mesh(boxGeo, deckMat);
        head.scale.set(3.8, 0.22, 7);
        head.position.set(headX, PY - 0.11, S.pierZ);
        head.castShadow = hi;
        head.receiveShadow = hi;
        staticRoot.add(head);
        colliders.push({ kind: "box", cx: headX, cz: S.pierZ, y0: PY - 0.22, y1: PY, hx: 1.9, hz: 3.5 });
        for (const [dx2, dz2] of [[-1.5, -3], [1.5, -3], [-1.5, 3], [1.5, 3]]) {
          const bed = terrainHeight(headX + dx2, S.pierZ + dz2);
          const pile = new THREE9.Mesh(pileGeo, woodDarkM);
          pile.scale.y = PY - bed + 0.6;
          pile.position.set(headX + dx2, (PY + bed) / 2 - 0.2, S.pierZ + dz2);
          staticRoot.add(pile);
        }
        for (const side of [-1, 1]) {
          for (let px = S.pierX + 2; px < headX - 1; px += 3.2) {
            const post = new THREE9.Mesh(boxGeo, woodDarkM);
            post.scale.set(0.09, 0.95, 0.09);
            post.position.set(px, PY + 0.48, S.pierZ + side * 1.74);
            staticRoot.add(post);
          }
          const rail = new THREE9.Mesh(boxGeo, woodDarkM);
          rail.scale.set(headX - S.pierX - 2, 0.07, 0.07);
          rail.position.set((S.pierX + headX) / 2, PY + 0.95, S.pierZ + side * 1.74);
          staticRoot.add(rail);
        }
        lootSpots.push({ x: headX - 0.8, z: S.pierZ + 2, y: PY + 0.25, tier: "mid", inside: false });
        lootSpots.push({ x: S.pierX + 6, z: S.pierZ - 1, y: PY + 0.25, tier: "common", inside: false });
        FISHING_SPOTS.push({ name: "\u041F\u0418\u0420\u0421 \u0421\u0410\u041D\u0410\u0422\u041E\u0420\u0418\u042F", x: headX, z: S.pierZ, y: PY + 0.01, yaw: Math.PI / 2 });
        BOAT_SPOTS.push({ x: S.boatX, z: S.boatZ, yaw: 0 });
        {
          const bx = S.pierX - 4, bz = S.pierZ - 10;
          const floorY = meshHeight(bx, bz);
          const posts = [[-2.2, -1.8], [2.2, -1.8], [-2.2, 1.8], [2.2, 1.8]];
          for (const [ox2, oz2] of posts) {
            const py = meshHeight(bx + ox2, bz + oz2);
            const post = new THREE9.Mesh(boxGeo, woodDarkM);
            post.scale.set(0.22, py - floorY + 2.6, 0.22);
            post.position.set(bx + ox2, floorY + (py - floorY + 2.6) / 2, bz + oz2);
            post.castShadow = hi;
            staticRoot.add(post);
            colliders.push({ kind: "cylinder", cx: bx + ox2, cz: bz + oz2, y0: floorY - 1, y1: floorY + 2.6, r: 0.16 });
          }
          const roofG = new THREE9.Group();
          const rsl = new THREE9.Mesh(boxGeo, woodM);
          rsl.scale.set(5.6, 0.14, 4.6);
          rsl.position.set(0, 0.35, 0);
          rsl.castShadow = hi;
          roofG.add(rsl);
          const ridge2 = new THREE9.Mesh(boxGeo, roofGreen);
          ridge2.scale.set(5.8, 0.12, 0.5);
          ridge2.position.set(0, 0.62, 0);
          roofG.add(ridge2);
          roofG.position.set(bx, floorY + 2.6, bz);
          staticRoot.add(roofG);
          const backW = new THREE9.Mesh(boxGeo, woodM);
          backW.scale.set(4.6, 1.8, 0.14);
          backW.position.set(bx - 0.6, floorY + 1.3, bz - 2);
          backW.castShadow = hi;
          staticRoot.add(backW);
          colliders.push({ kind: "box", cx: bx - 0.6, cz: bz - 2, y0: floorY, y1: floorY + 2.2, hx: 2.3, hz: 0.07 });
          for (const side of [-1, 1]) {
            const slip = new THREE9.Mesh(boxGeo, woodDarkM);
            slip.scale.set(7, 0.12, 0.18);
            slip.position.set(bx + 5.2, 0.55, bz + side * 0.9);
            slip.rotation.z = -0.1;
            staticRoot.add(slip);
          }
          lootSpots.push({ x: bx, z: bz + 0.6, y: floorY + 0.25, tier: "mid", inside: false });
        }
      }
    }
  }
  {
    const poleM = lam(14210248);
    const umCols = [lam(14174280), lam(4749528), lam(15255624), lam(4892768), lam(14186680)];
    const woodB = lam(11569754);
    const woodBD = lam(9071170);
    const towelM = [lam(14174280), lam(4749528), lam(15259720)];
    const umbrellas = [
      [219.2, 188.2],
      [219.8, 190.8],
      [219.4, 199.4],
      [219.9, 201.6],
      [218.6, 203.2]
    ];
    const poleGeo = new THREE9.CylinderGeometry(0.045, 0.055, 2.2, 6);
    const canGeo = new THREE9.ConeGeometry(1.25, 0.55, 10);
    for (const [ux, uz] of umbrellas) {
      const gy = meshHeight(ux, uz);
      const pole = new THREE9.Mesh(poleGeo, poleM);
      pole.position.set(ux, gy + 1.1, uz);
      pole.castShadow = hi;
      staticRoot.add(pole);
      const can = new THREE9.Mesh(canGeo, umCols[(Math.abs(ux + uz) | 0) % umCols.length]);
      can.position.set(ux, gy + 2.3, uz);
      can.rotation.z = 0.12;
      can.castShadow = hi;
      staticRoot.add(can);
      colliders.push({ kind: "cylinder", cx: ux, cz: uz, y0: gy - 1, y1: gy + 2, r: 0.07 });
    }
    const loungers = [
      [217.6, 187.4, 0.12],
      [218.3, 189.6, -0.08],
      [220.3, 192.4, 0.2],
      [217.9, 198.2, -0.15],
      [218.6, 200.6, 0.1],
      [220.2, 201.8, -0.05],
      [218, 203.4, 0.16]
    ];
    for (const [lx, lz, rj] of loungers) {
      const gy = meshHeight(lx, lz);
      const g = new THREE9.Group();
      g.position.set(lx, gy, lz);
      g.rotation.y = Math.PI / 2 + rj;
      const seat = new THREE9.Mesh(boxGeo, woodB);
      seat.scale.set(0.62, 0.09, 1.15);
      seat.position.set(0, 0.34, 0.25);
      g.add(seat);
      const back = new THREE9.Mesh(boxGeo, woodB);
      back.scale.set(0.62, 0.09, 0.78);
      back.position.set(0, 0.56, -0.48);
      back.rotation.x = -0.62;
      g.add(back);
      for (const sz of [-1, 1]) {
        const runner = new THREE9.Mesh(boxGeo, woodBD);
        runner.scale.set(0.07, 0.3, 1.9);
        runner.position.set(sz * 0.26, 0.15, 0);
        g.add(runner);
      }
      g.traverse((o) => {
        if (o instanceof THREE9.Mesh) o.castShadow = hi;
      });
      staticRoot.add(g);
      colliders.push({ kind: "box", cx: lx, cz: lz, y0: gy, y1: gy + 0.4, hx: 0.95, hz: 0.4 });
    }
    const towels = [[217.4, 188.6, 0], [220.6, 199.2, 1], [217.2, 202.6, 2]];
    for (const [tx, tz, i] of towels) {
      const gy = meshHeight(tx, tz);
      const tw = new THREE9.Mesh(boxGeo, towelM[i]);
      tw.scale.set(0.78, 0.03, 0.5);
      tw.position.set(tx, gy + 0.03, tz);
      tw.rotation.y = i * 0.7;
      staticRoot.add(tw);
    }
    {
      const bmx = 219.4, bmz = 191.6;
      const gy = meshHeight(bmx, bmz);
      const ball = new THREE9.Mesh(new THREE9.SphereGeometry(0.23, 12, 10), lam(15262940));
      ball.position.set(bmx, gy + 0.23, bmz);
      ball.castShadow = hi;
      staticRoot.add(ball);
      for (const [ry, col] of [[0, 14174280], [Math.PI / 3, 4749528], [-Math.PI / 3, 15255624]]) {
        const band = new THREE9.Mesh(new THREE9.TorusGeometry(0.231, 0.012, 6, 20), lam(col));
        band.position.copy(ball.position);
        band.rotation.y = ry;
        staticRoot.add(band);
      }
      const ring = new THREE9.Mesh(new THREE9.TorusGeometry(0.45, 0.13, 10, 18), lam(15235760));
      const rg = meshHeight(218.2, 189.8);
      ring.position.set(218.2, rg + 0.15, 189.8);
      ring.rotation.x = Math.PI / 2 - 0.35;
      ring.castShadow = hi;
      staticRoot.add(ring);
    }
  }
  {
    const CC = CABLECAR;
    const yawRoute = Math.atan2(CABLE_UX, CABLE_UZ);
    const steel = lam(5922918);
    const steelDark = lam(3883078);
    const concrete = lam(9407104);
    const woodM3 = lam(8019e3);
    const redM = lam(11024432);
    for (const t of CABLE_TOWERS) {
      const gy = terrainHeight(t.x, t.z);
      const h = t.topY - gy;
      const g = new THREE9.Group();
      g.position.set(t.x, gy, t.z);
      g.rotation.y = yawRoute;
      const mast = new THREE9.Mesh(new THREE9.CylinderGeometry(0.4, 0.78, h, 4), steel);
      mast.rotation.y = Math.PI / 4;
      mast.position.y = h / 2;
      mast.castShadow = hi;
      g.add(mast);
      for (const dy of [h * 0.33, h * 0.66]) {
        const tie = new THREE9.Mesh(boxGeo, steelDark);
        tie.scale.set(1.5, 0.1, 0.1);
        tie.position.y = dy;
        g.add(tie);
      }
      const arm = new THREE9.Mesh(boxGeo, steel);
      arm.scale.set(4.6, 0.22, 0.26);
      arm.position.y = h - 0.35;
      arm.castShadow = hi;
      g.add(arm);
      for (const s of [-1, 1]) {
        const saddle = new THREE9.Mesh(boxGeo, steelDark);
        saddle.scale.set(0.5, 0.34, 0.5);
        saddle.position.set(s * CC.ropeOff, h - 0.12, 0);
        g.add(saddle);
      }
      for (const s of [-1, 1]) {
        const brace = new THREE9.Mesh(boxGeo, steel);
        brace.scale.set(0.1, 1.6, 0.1);
        brace.position.set(s * 1.4, h - 1.15, 0);
        brace.rotation.z = s * 0.5;
        g.add(brace);
      }
      staticRoot.add(g);
      colliders.push({ kind: "cylinder", cx: t.x, cz: t.z, y0: gy - 0.5, y1: t.topY - 0.3, r: 0.85 });
    }
    {
      const ropeM = lam(3027510);
      const pts = [];
      const WHEEL_OFF = 1.6;
      const sups = [-WHEEL_OFF, 0, ...CABLE_TOWERS.map((t) => t.d), CABLE_LEN, CABLE_LEN + WHEEL_OFF];
      for (const side of [-1, 1]) {
        for (let i = 0; i < sups.length - 1; i++) {
          const span = sups[i + 1] - sups[i];
          const NSEG = Math.max(4, Math.round(span / 9));
          pts.length = 0;
          for (let k = 0; k <= NSEG; k++) {
            pts.push(cablePoint(sups[i] + span * k / NSEG, side));
          }
          const curve = new THREE9.CatmullRomCurve3(pts);
          const tube = new THREE9.Mesh(
            new THREE9.TubeGeometry(curve, NSEG * 2, 0.15, 5),
            ropeM
          );
          staticRoot.add(tube);
        }
      }
    }
    const stations = [
      { x: CC.ax + CABLE_UX * 4.5, z: CC.az + CABLE_UZ * 4.5, padH: CC.aPadH, wheelD: -1.6, faceYaw: 0.35, name: "\u041A\u0410\u041D\u0410\u0422\u041A\u0410 \xAB\u0417\u0410\u0420\u042F\xBB", dest: "\u041E\u0411\u0421\u0415\u0420\u0412\u0410\u0422\u041E\u0420\u0418\u042F" },
      // v250 «ГЛАВНАЯ СТАНЦИЯ»: верхняя (Обсерватория) — ПРИВОДНАЯ:
      // эстакада на монолитной наклонной опоре-пилоне (как на скрине
      // юзера), а не палуба на сваях; шкив с приводом — машинное
      // отделение под палубой
      { x: CC.bx - CABLE_UX * 4.5, z: CC.bz - CABLE_UZ * 4.5, padH: CC.bPadH, wheelD: CABLE_LEN + 1.6, faceYaw: -2.2, name: "\u041A\u0410\u041D\u0410\u0422\u041A\u0410 \xAB\u0417\u0410\u0420\u042F\xBB \xB7 \u0413\u041B\u0410\u0412\u041D\u0410\u042F", dest: "\u0421\u0410\u041D\u0410\u0422\u041E\u0420\u0418\u0419", main: true }
    ];
    for (const st of stations) {
      const gy = st.padH;
      const deckY = gy + CC.deckH;
      const deck = new THREE9.Mesh(boxGeo, concrete);
      deck.scale.set(6.4, 0.5, 9);
      deck.position.set(st.x, gy + 0.8, st.z);
      deck.castShadow = hi;
      deck.receiveShadow = hi;
      staticRoot.add(deck);
      colliders.push({ kind: "box", cx: st.x, cz: st.z, y0: gy + 0.55, y1: deckY, hx: 3.2, hz: 4.5 });
      const floor = new THREE9.Mesh(boxGeo, woodM3);
      floor.scale.set(6.1, 0.06, 8.7);
      floor.position.set(st.x, deckY + 0.03, st.z);
      floor.receiveShadow = hi;
      staticRoot.add(floor);
      if (st.main) {
        const legH = deckY - gy;
        const py0 = terrainHeight(st.x, st.z);
        for (const side of [-1, 1]) {
          const leg = new THREE9.Mesh(boxGeo, concrete);
          leg.scale.set(1.1, legH * 1.04, 2.4);
          leg.position.set(st.x + side * 1.5, gy + legH / 2, st.z + side * 0.35);
          leg.rotation.z = -side * 0.14;
          leg.rotation.x = side * 0.1;
          leg.castShadow = hi;
          leg.receiveShadow = hi;
          staticRoot.add(leg);
          colliders.push({ kind: "box", cx: st.x + side * 1.5, cz: st.z + side * 0.35, y0: py0 - 0.4, y1: deckY, hx: 0.75, hz: 1.35 });
          const wing = new THREE9.Mesh(boxGeo, concrete);
          wing.scale.set(0.7, legH * 0.55, 3.4);
          wing.position.set(st.x + side * 2.35, gy + legH * 0.24, st.z + side * 1.1);
          wing.rotation.z = -side * 0.3;
          wing.castShadow = hi;
          staticRoot.add(wing);
        }
        const beam = new THREE9.Mesh(boxGeo, concrete);
        beam.scale.set(5, 0.7, 3);
        beam.position.set(st.x, deckY - 0.55, st.z);
        beam.castShadow = hi;
        staticRoot.add(beam);
        const machine = new THREE9.Mesh(boxGeo, new THREE9.MeshLambertMaterial({ color: 7172726 }));
        machine.scale.set(2.6, 1.15, 2);
        machine.position.set(st.x - 2.2, gy + legH - 1.35, st.z - 0.4);
        machine.castShadow = hi;
        staticRoot.add(machine);
        colliders.push({ kind: "box", cx: st.x - 2.2, cz: st.z - 0.4, y0: deckY - 2, y1: deckY - 0.85, hx: 1.3, hz: 1 });
        const duct = new THREE9.Mesh(new THREE9.CylinderGeometry(0.16, 0.16, 2.6, 8), steelDark);
        duct.rotation.z = Math.PI / 2 - 0.5;
        duct.position.set(st.x - 1.2, deckY + 0.4, st.z - 0.4);
        staticRoot.add(duct);
      } else {
        for (const sz of [-3.6, 0, 3.6]) for (const sx of [-3, 3]) {
          const px = st.x + sx, pz = st.z + sz;
          const py = terrainHeight(px, pz);
          const pile = new THREE9.Mesh(boxGeo, concrete);
          pile.scale.set(0.34, deckY - py + 0.6, 0.34);
          pile.position.set(px, (py + deckY + 0.6) / 2, pz);
          pile.castShadow = hi;
          staticRoot.add(pile);
          colliders.push({ kind: "cylinder", cx: px, cz: pz, y0: py - 0.5, y1: deckY, r: 0.24 });
        }
        for (const sz of [-4.2, 4.2]) {
          const px = st.x, pz = st.z + sz;
          const py = terrainHeight(px, pz);
          const pile = new THREE9.Mesh(boxGeo, concrete);
          pile.scale.set(0.34, deckY - py + 0.6, 0.34);
          pile.position.set(px, (py + deckY + 0.6) / 2, pz);
          pile.castShadow = hi;
          staticRoot.add(pile);
          colliders.push({ kind: "cylinder", cx: px, cz: pz, y0: py - 0.5, y1: deckY, r: 0.24 });
        }
      }
      for (const side of [-1, 1]) {
        for (let i = 0; i < 7; i++) {
          const topY = deckY - 0.15 * i;
          const sx = st.x + side * (3.2 + 0.18 + i * 0.34);
          const step = new THREE9.Mesh(boxGeo, concrete);
          step.scale.set(0.36, topY - gy + 0.3, 2.6);
          step.position.set(sx, gy + (topY - gy + 0.3) / 2 - 0.15, st.z);
          step.castShadow = hi;
          step.receiveShadow = hi;
          staticRoot.add(step);
          colliders.push({ kind: "box", cx: sx, cz: st.z, y0: gy - 0.3, y1: topY, hx: 0.19, hz: 1.3 });
        }
        for (const rz of [-1.25, 1.25]) {
          const rail = new THREE9.Mesh(boxGeo, steelDark);
          rail.scale.set(2.5, 0.07, 0.07);
          rail.position.set(st.x + side * 4.5, deckY + 0.75, st.z + rz);
          rail.rotation.z = side * 0.39;
          staticRoot.add(rail);
        }
      }
      for (const dz of [-4.35, 4.35]) {
        const rail = new THREE9.Mesh(boxGeo, steelDark);
        rail.scale.set(6.3, 0.08, 0.08);
        rail.position.set(st.x, deckY + 0.85, st.z + dz);
        staticRoot.add(rail);
      }
      for (const dz of [-4.3, -2.2, 0, 2.2, 4.3]) for (const dx of [-3.05, 3.05]) {
        const post = new THREE9.Mesh(boxGeo, steelDark);
        post.scale.set(0.08, 0.9, 0.08);
        post.position.set(st.x + dx, deckY + 0.45, st.z + dz);
        staticRoot.add(post);
      }
      if (NEW_PROPS) {
        NEW_SPOTS.benches.push({ x: st.x - 2.2, y: deckY, z: st.z + 2.8, yaw: 0 });
      } else {
        const bench = new THREE9.Mesh(boxGeo, woodM3);
        bench.scale.set(1.8, 0.1, 0.5);
        bench.position.set(st.x - 2.2, deckY + 0.45, st.z + 2.8);
        bench.castShadow = hi;
        staticRoot.add(bench);
        for (const dx of [-0.7, 0.7]) {
          const leg = new THREE9.Mesh(boxGeo, steelDark);
          leg.scale.set(0.1, 0.42, 0.42);
          leg.position.set(st.x - 2.2 + dx, deckY + 0.21, st.z + 2.8);
          staticRoot.add(leg);
        }
      }
      {
        const wp = cablePoint(st.wheelD, 0);
        const R = st.main ? 1.75 : 1.35;
        const frame = new THREE9.Group();
        frame.position.set(wp.x, wp.y - R, wp.z);
        frame.rotation.y = yawRoute;
        const wheel = new THREE9.Mesh(new THREE9.CylinderGeometry(R, R, 0.22, st.main ? 24 : 18), redM);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.y = 0;
        wheel.castShadow = hi;
        frame.add(wheel);
        const spokes = st.main ? [0, Math.PI / 6, Math.PI / 3, Math.PI / 2, 2 * Math.PI / 3, 5 * Math.PI / 6] : [0, Math.PI / 4];
        for (const ra of spokes) {
          const spoke = new THREE9.Mesh(boxGeo, steelDark);
          spoke.scale.set(0.1, st.main ? R * 2 - 0.25 : 2.6, 0.12);
          spoke.rotation.x = ra;
          spoke.position.y = 0;
          frame.add(spoke);
        }
        const axle = new THREE9.Mesh(new THREE9.CylinderGeometry(st.main ? 0.13 : 0.09, st.main ? 0.13 : 0.09, 3.4, 8), steel);
        axle.rotation.z = Math.PI / 2;
        frame.add(axle);
        if (st.main) {
          const band = new THREE9.Mesh(new THREE9.TorusGeometry(R + 0.04, 0.06, 6, 28), steelDark);
          band.rotation.y = Math.PI / 2;
          frame.add(band);
          const bearing = new THREE9.Mesh(new THREE9.CylinderGeometry(0.26, 0.26, 0.5, 10), steel);
          bearing.rotation.z = Math.PI / 2;
          bearing.position.x = 0.42;
          frame.add(bearing);
          const motor = new THREE9.Mesh(new THREE9.CylinderGeometry(0.24, 0.24, 0.9, 10), new THREE9.MeshLambertMaterial({ color: 4608604 }));
          motor.rotation.z = Math.PI / 2;
          motor.position.set(0.2, -R + 0.55, 0.95);
          motor.castShadow = hi;
          frame.add(motor);
          const guard2 = new THREE9.Mesh(new THREE9.TorusGeometry(R + 0.28, 0.045, 6, 22, Math.PI * 0.75), steelDark);
          guard2.rotation.y = Math.PI / 2;
          guard2.rotation.x = -Math.PI / 8;
          frame.add(guard2);
        }
        const legLen = wp.y - R - gy + 0.5;
        for (const s of [-1, 1]) {
          const leg2 = new THREE9.Mesh(boxGeo, steel);
          leg2.scale.set(st.main ? 0.24 : 0.18, legLen, st.main ? 0.24 : 0.18);
          leg2.position.set(0, -legLen / 2 + 0.2, s * 1.4);
          leg2.castShadow = hi;
          frame.add(leg2);
        }
        staticRoot.add(frame);
      }
      {
        const sx = st.x + 4.9, sz = st.z - 3.4;
        const sy = terrainHeight(sx, sz);
        const g = new THREE9.Group();
        g.position.set(sx, sy + 0.1, sz);
        g.rotation.y = st.faceYaw;
        for (const px of [-1.15, 1.15]) {
          const pole = new THREE9.Mesh(signPoleGeo, signPoleMat);
          pole.position.set(px, 1.3, 0);
          pole.castShadow = hi;
          g.add(pole);
        }
        const panel = textPanel(2.9, 1.5, (gc, w, h) => {
          gc.fillStyle = "#15508a";
          gc.fillRect(0, 0, w, h);
          gc.strokeStyle = "#ffe066";
          gc.lineWidth = 6;
          gc.strokeRect(8, 8, w - 16, h - 16);
          gc.fillStyle = "#ffffff";
          gc.font = "bold 22px Arial";
          gc.textAlign = "center";
          gc.fillText(st.name, w / 2, 34);
          gc.font = "bold 19px Arial";
          gc.fillStyle = "#ffe066";
          gc.fillText("\u2191 " + st.dest, w / 2, 66);
          gc.fillStyle = "#dfe8df";
          gc.font = "bold 17px Arial";
          gc.fillText("664 \u043C \xB7 6 \u043A\u0430\u0431\u0438\u043D", w / 2, 92);
          gc.font = "13px Arial";
          gc.fillText("\u041F\u041E\u0421\u0410\u0414\u041A\u0410 \u2014 [F] \u0423 \u041F\u041B\u0410\u0422\u0424\u041E\u0420\u041C\u042B", w / 2, h - 22);
        });
        panel.position.set(0, 2.1, 0.05);
        g.add(panel);
        staticRoot.add(g);
        colliders.push({ kind: "cylinder", cx: sx, cz: sz, y0: sy, y1: sy + 2.7, r: 0.13 });
      }
      lootSpots.push({ x: st.x - 2.2, z: st.z + 2, y: deckY + 0.28, tier: "mid", inside: false });
      lootSpots.push({ x: st.x + 1.6, z: st.z - 1.8, y: deckY + 0.28, tier: "mid", inside: false });
      lootSpots.push({ x: st.x + 4.4, z: st.z + 2.9, y: gy + 0.25, tier: "common", inside: false });
    }
  }
  const fieldMat = lam(12756046);
  const farm = towns[5];
  if (farm && farm.kind === "farm") {
    addTerrainFence(farm.x, farm.z, 52, "wood", [
      { side: 2, at: farm.x, w: 4 },
      // юг, калитка
      ...roadGates(farm.x, farm.z, 52, 10)
      // Р-18 с востока (z≈179) + на Центральный (север, x≈28.4)
    ]);
    addField(farm.x + 30, farm.z + 46, 34, 26);
    addField(farm.x - 34, farm.z + 20, 24, 18);
    let hayI = 0;
    for (const [hx, hz] of [[farm.x + 18, farm.z + 38], [farm.x + 42, farm.z + 55], [farm.x - 25, farm.z + 35], [farm.x + 30, farm.z + 30], [farm.x - 12, farm.z + 52]]) {
      const hy = terrainHeight(hx, hz);
      NEW_SPOTS.hays.push({ x: hx, y: hy, z: hz, yaw: hayI * 1.7 });
      hayI++;
    }
  }
  const saw = towns[8];
  if (saw && saw.kind === "sawmill") {
    const logMat = lam(7031343);
    const logGeo = new THREE9.CylinderGeometry(0.33, 0.33, 6, 8);
    const rand2 = mulberry32(313);
    for (let pile = 0; pile < 3; pile++) {
      let px = 0, pz = 0, ok = false;
      for (let tries = 0; tries < 12 && !ok; tries++) {
        px = saw.x + (rand2() - 0.5) * 70;
        pz = saw.z + (rand2() - 0.5) * 70;
        ok = !onAnyRoad(px, pz, 6);
      }
      if (!ok) continue;
      const py = terrainHeight(px, pz);
      const layers = [[0, 3], [1, 2], [2, 1]];
      for (const [layer, count] of layers) {
        for (let i = 0; i < count; i++) {
          const log = new THREE9.Mesh(logGeo, logMat);
          log.rotation.z = Math.PI / 2;
          log.position.set(px, py + 0.35 + layer * 0.62, pz - 0.75 + i * 0.75 + layer % 2 * 0.37);
          log.castShadow = hi;
          staticRoot.add(log);
        }
      }
      colliders.push({ kind: "box", cx: px, cz: pz, y0: py, y1: py + 2, hx: 3.1, hz: 1.5 });
      lootSpots.push({ x: px + 3.8, z: pz, y: py + 0.25, tier: "mid", inside: false });
    }
    const plankMat = lam(11045468);
    for (let i = 0; i < 2; i++) {
      let px = 0, pz = 0, ok = false;
      for (let tries = 0; tries < 12 && !ok; tries++) {
        px = saw.x + (rand2() - 0.5) * 60;
        pz = saw.z + (rand2() - 0.5) * 60;
        ok = !onAnyRoad(px, pz, 5);
      }
      if (!ok) continue;
      const py = terrainHeight(px, pz);
      const planks = new THREE9.Mesh(boxGeo, plankMat);
      planks.scale.set(3, 1.3, 1.6);
      planks.position.set(px, py + 0.65, pz);
      planks.rotation.y = rand2() * Math.PI;
      planks.castShadow = hi;
      staticRoot.add(planks);
      colliders.push({ kind: "box", cx: px, cz: pz, y0: py, y1: py + 1.3, hx: 1.6, hz: 0.9 });
    }
  }
  function addField(cx, cz, w, d) {
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const px = cx + sx * w / 2, pz = cz + sz * d / 2;
      for (const ax of ROAD_AXES) {
        const abx = ax.bx - ax.ax, abz = ax.bz - ax.az;
        const L2 = abx * abx + abz * abz || 1e-9;
        const t = Math.max(0, Math.min(1, ((px - ax.ax) * abx + (pz - ax.az) * abz) / L2));
        if (Math.hypot(px - (ax.ax + abx * t), pz - (ax.az + abz * t)) < 8.5) {
          console.warn(`[world] \u043F\u043E\u043B\u0435 (${cx},${cz}) \u043D\u0430 \u0434\u043E\u0440\u043E\u0433\u0435 \u2014 \u043F\u0440\u043E\u043F\u0443\u0449\u0435\u043D\u043E`);
          return;
        }
      }
    }
    const fg = new THREE9.PlaneGeometry(w, d, 8, 6);
    fg.rotateX(-Math.PI / 2);
    const fp = fg.attributes.position;
    for (let i = 0; i < fp.count; i++) {
      fp.setY(i, terrainHeight(fp.getX(i) + cx, fp.getZ(i) + cz) + 0.07);
    }
    fg.computeVertexNormals();
    const field = new THREE9.Mesh(fg, fieldMat);
    field.position.set(cx, 0, cz);
    staticRoot.add(field);
    FIELDS.push({ cx, cz, w, d });
  }
  addField(-259, -117, 28, 20);
  {
    const hayOk = (x, z) => {
      if (onAnyRoad(x, z, 5)) return false;
      if (terrainHeight(x, z) < 2) return false;
      for (const t of towns) {
        for (const b of t.buildings) {
          if (Math.abs(x - b.cx) < b.w / 2 + 3.2 && Math.abs(z - b.cz) < b.d / 2 + 3.2) return false;
        }
      }
      for (const p of HAMLET_PADS) {
        if (Math.abs(x - p.x) < p.hw + 3.2 && Math.abs(z - p.z) < p.hd + 3.2) return false;
      }
      return true;
    };
    const haySpots = [
      { x: -270, z: -111 },
      { x: -248, z: -114 },
      { x: -266, z: -124 },
      { x: 8, z: 236 },
      { x: 24, z: 246 },
      { x: 10, z: 260 }
    ];
    const hayM = lam(14201434);
    const hayD = lam(12227394);
    const hayGeoC = new THREE9.CylinderGeometry(1.05, 1.15, 1.5, 12);
    const hayGeoK = new THREE9.ConeGeometry(1.2, 1, 12);
    for (const sp of haySpots) {
      let x = sp.x, z = sp.z;
      {
        let ok = hayOk(x, z);
        for (let r = 4; !ok && r <= 12; r += 4) {
          for (let a = 0; a < 8 && !ok; a++) {
            const cx2 = sp.x + Math.cos(a * Math.PI / 4) * r;
            const cz2 = sp.z + Math.sin(a * Math.PI / 4) * r;
            if (hayOk(cx2, cz2)) {
              x = cx2;
              z = cz2;
              ok = true;
            }
          }
        }
        if (!ok) {
          console.warn(`[world] \u0441\u0442\u043E\u0433 (${sp.x},${sp.z}) \u043D\u0435 \u043D\u0430\u0448\u0451\u043B \u043C\u0435\u0441\u0442\u0430 \u2014 \u043F\u0440\u043E\u043F\u0443\u0449\u0435\u043D`);
          continue;
        }
      }
      const gy = meshHeight(x, z);
      const s = 0.92 + Math.abs(x * 7 + z * 3) % 10 * 0.02;
      const g = new THREE9.Group();
      g.position.set(x, gy, z);
      g.rotation.y = Math.abs(x + z) % 4 * 0.4;
      g.scale.setScalar(s);
      const cyl = new THREE9.Mesh(hayGeoC, hayM);
      cyl.position.y = 0.75;
      cyl.castShadow = hi;
      cyl.receiveShadow = hi;
      g.add(cyl);
      const cap = new THREE9.Mesh(hayGeoK, hayD);
      cap.position.y = 2;
      cap.castShadow = hi;
      g.add(cap);
      staticRoot.add(g);
      colliders.push({ kind: "cylinder", cx: x, cz: z, y0: gy, y1: gy + 2.4 * s, r: 1.12 * s });
      HAYSTACKS.push({ x, z });
    }
  }
  const powerPoleMat = lam(5919818);
  const powerWireMat = new THREE9.LineBasicMaterial({ color: 2236962 });
  const powerPoleGeo = new THREE9.CylinderGeometry(0.18, 0.24, 9, 6);
  const wireObstacles = [];
  for (const t of towns) {
    for (const b of t.buildings) {
      wireObstacles.push({ cx: b.cx, cz: b.cz, hw: b.w / 2, hd: b.d / 2, top: terrainHeight(b.cx, b.cz) + b.h + 0.7 });
    }
  }
  for (const p of HAMLET_PADS) {
    wireObstacles.push({ cx: p.x, cz: p.z, hw: p.hw, hd: p.hd, top: p.h + 5.5 });
  }
  for (const sf of [
    { x: -131, z: -134, hw: 5, hz: 5, h: 8 },
    // сруб ЛУГОВОЕ (6.5 м модель + конёк)
    { x: -576, z: 500, hw: 7, hz: 6, h: 7 },
    // дача КАМЕНКА
    { x: 442, z: -492, hw: 7, hz: 6, h: 7 },
    // дача ДУБКИ
    { x: 66, z: 200, hw: 5, hz: 5, h: 5 },
    // rural_house ЗАРЕЧЬЕ
    { x: -64, z: 76, hw: 4, hz: 4, h: 5 }
    // магазин
  ]) {
    wireObstacles.push({ cx: sf.x, cz: sf.z, hw: sf.hw, hd: sf.hz, top: terrainHeight(sf.x, sf.z) + sf.h + 0.7 });
  }
  function powerLineAlong(ai, bi) {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const count = Math.floor(len / 46);
    const perpX = -(b.z - a.z) / len, perpZ = (b.x - a.x) / len;
    const off = 8.5;
    const poles = [];
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const x = a.x + (b.x - a.x) * t + perpX * off;
      const z = a.z + (b.z - a.z) * t + perpZ * off;
      const y = terrainHeight(x, z);
      if (y < 2) continue;
      if (onAnyRoad(x, z, 4.8)) continue;
      poles.push({ x, z, y, top: y + 8.4 });
    }
    const wireSag = (span) => Math.min(6.5, span / 14);
    for (let iter = 0; iter < 8; iter++) {
      for (let i = 0; i < poles.length - 1; i++) {
        const A = poles[i], B = poles[i + 1];
        const sag = wireSag(Math.hypot(B.x - A.x, B.z - A.z));
        let need = 0;
        for (let s = 1; s < 32; s++) {
          const t = s / 32;
          const wx = A.x + (B.x - A.x) * t, wz = A.z + (B.z - A.z) * t;
          const wy = A.top + (B.top - A.top) * t - sag * 4 * t * (1 - t);
          const minClear = onAnyRoad(wx, wz, 6.5) ? 6 : 4.5;
          need = Math.max(need, terrainHeight(wx, wz) + minClear - wy);
          for (const ob of wireObstacles) {
            if (Math.abs(wx - ob.cx) < ob.hw && Math.abs(wz - ob.cz) < ob.hd) {
              need = Math.max(need, ob.top + 0.8 - wy);
            }
          }
        }
        if (need > 0) {
          A.top += need + 0.1;
          B.top += need + 0.1;
        }
      }
    }
    for (const p of poles) NEW_SPOTS.powerpoles.push({ x: p.x, y: p.y, z: p.z, top: p.top });
    const wirePts = [];
    for (let i = 0; i < poles.length - 1; i++) {
      const A = poles[i], B = poles[i + 1];
      const sag = wireSag(Math.hypot(B.x - A.x, B.z - A.z));
      for (const wo of [-1.1, 1.1]) {
        for (let s = 0; s < 24; s++) {
          const t0 = s / 24, t1 = (s + 1) / 24;
          const x0 = A.x + (B.x - A.x) * t0, z0 = A.z + (B.z - A.z) * t0;
          const x1 = A.x + (B.x - A.x) * t1, z1 = A.z + (B.z - A.z) * t1;
          const y0 = A.top + (B.top - A.top) * t0 - sag * 4 * t0 * (1 - t0);
          const y1 = A.top + (B.top - A.top) * t1 - sag * 4 * t1 * (1 - t1);
          wirePts.push(x0 + wo, y0, z0, x1 + wo, y1, z1);
        }
      }
    }
    if (wirePts.length) {
      const geo2 = new THREE9.BufferGeometry();
      geo2.setAttribute("position", new THREE9.Float32BufferAttribute(wirePts, 3));
      scene2.add(new THREE9.LineSegments(geo2, powerWireMat));
      for (let i = 0; i < wirePts.length; i += 3) {
        POWER_WIRE_PTS.push(wirePts[i], wirePts[i + 1], wirePts[i + 2]);
      }
    }
  }
  const turbines = [];
  const windProc = [];
  const turbineProcHide = [];
  const searchlights = [];
  {
    const wf = towns.find((t) => t.kind === "windfarm");
    if (wf) {
      let taperedBladeGeo2 = function(len, wRoot, wTip, thick) {
        const SEGS = 12, RING = 16;
        const posArr = [], idx = [];
        const profile = [];
        for (let k = 0; k <= 8; k++) {
          const t = k / 8;
          profile.push([t, 0.3 * Math.sin(Math.PI * Math.pow(t, 0.62))]);
        }
        for (let k = 7; k >= 0; k--) {
          const t = k / 8;
          profile.push([t, -0.22 * Math.sin(Math.PI * Math.pow(t, 0.72))]);
        }
        const RINGS = profile.length;
        for (let s = 0; s <= SEGS; s++) {
          const t = s / SEGS;
          const yy = t * len;
          const chord = wRoot + (wTip - wRoot) * t;
          const twist = 0.42 - 0.28 * t;
          const cx = Math.cos(twist), sx = Math.sin(twist);
          for (let r = 0; r < RINGS; r++) {
            const [px, py] = profile[r];
            const x = px * chord, y = py * thick;
            posArr.push(x * cx - y * sx, yy, x * sx + y * cx);
          }
        }
        for (let s = 0; s < SEGS; s++) {
          for (let r = 0; r < RINGS - 1; r++) {
            const a = s * RINGS + r, b = a + 1, c = a + RINGS, d = c + 1;
            idx.push(a, c, b, b, c, d);
          }
        }
        const geo2 = new THREE9.BufferGeometry();
        geo2.setAttribute("position", new THREE9.Float32BufferAttribute(posArr, 3));
        const uvArr = [];
        for (let s = 0; s <= SEGS; s++) {
          for (let r = 0; r < RINGS; r++) {
            uvArr.push(r / (RINGS - 1), s / SEGS);
          }
        }
        geo2.setAttribute("uv", new THREE9.Float32BufferAttribute(uvArr, 2));
        geo2.setIndex(idx);
        geo2.computeVertexNormals();
        return geo2;
      };
      var taperedBladeGeo = taperedBladeGeo2;
      const gy = WINDFARM.baseH;
      const whiteMat = lam(14277854);
      const whiteMat2 = lam(12896460);
      const concreteMat = lam(9407362);
      const darkMat = lam(3027252);
      const steelGreen = lam(4149058);
      const rustMat2 = lam(8016704);
      const rotorGeoParts = [];
      {
        const hub = new THREE9.CylinderGeometry(0.3, 0.72, 1.35, 10);
        hub.rotateX(Math.PI / 2);
        hub.translate(0, 0, -0.55);
        rotorGeoParts.push(hub);
        const spinner = new THREE9.SphereGeometry(0.62, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
        spinner.applyMatrix4(new THREE9.Matrix4().makeRotationX(Math.PI));
        spinner.translate(0, 0, -1.05);
        rotorGeoParts.push(spinner);
        for (let b = 0; b < 3; b++) {
          const bg = taperedBladeGeo2(WINDFARM.bladeLen, 0.72, 0.16, 0.22);
          bg.translate(0, 1.15 + WINDFARM.bladeLen / 2, 0);
          bg.rotateZ(b * Math.PI * 2 / 3);
          rotorGeoParts.push(bg);
        }
      }
      const rotorGeo = mergeGeometries2(rotorGeoParts, false);
      const rotorMat = whiteMat2;
      for (const tw of WINDFARM.turbines) {
        const tx = tw.x, tz = tw.z;
        const found = new THREE9.Mesh(new THREE9.CylinderGeometry(2.3, 2.5, 0.35, 14), concreteMat);
        found.position.set(tx, gy + 0.17, tz);
        found.castShadow = hi;
        found.receiveShadow = hi;
        staticRoot.add(found);
        colliders.push({ kind: "cylinder", cx: tx, cz: tz, y0: gy, y1: gy + 0.35, r: 2.3 });
        const turbineProc = new THREE9.Group();
        turbineProc.position.set(0, 0, 0);
        const tower = new THREE9.Mesh(new THREE9.CylinderGeometry(WINDFARM.towerR1, WINDFARM.towerR0, WINDFARM.towerH, 20), whiteMat);
        tower.position.set(tx, gy + WINDFARM.towerH / 2, tz);
        tower.castShadow = hi;
        tower.receiveShadow = hi;
        turbineProc.add(tower);
        colliders.push({ kind: "cylinder", cx: tx, cz: tz, y0: gy, y1: gy + WINDFARM.towerH + 2.2, r: 1.5 });
        for (const fy of [10, 20]) {
          const flange = new THREE9.Mesh(new THREE9.CylinderGeometry(1.08 - fy * 0.012, 1.08 - fy * 0.012, 0.28, 16), whiteMat2);
          flange.position.set(tx, gy + fy, tz);
          turbineProc.add(flange);
        }
        const hatch = new THREE9.Mesh(boxGeo, darkMat);
        hatch.scale.set(0.9, 1.5, 0.1);
        hatch.position.set(tx, gy + 0.9, tz + 1.38);
        staticRoot.add(hatch);
        const nacY = gy + WINDFARM.towerH + 0.95;
        {
          const SEGN = 14, LEN = 5.6, MAXW = 1.05, MAXH = 1.1;
          const npos = [], nidx = [];
          for (let s = 0; s <= SEGN; s++) {
            const t = s / SEGN;
            const w = MAXW * Math.sin(Math.PI * (0.12 + 0.88 * t)) * (1 - 0.25 * t * t);
            const h = MAXH * Math.sin(Math.PI * (0.12 + 0.88 * t)) * (1 - 0.2 * t * t);
            const zloc = (t - 0.5) * LEN;
            for (let r = 0; r < 12; r++) {
              const a = r / 12 * Math.PI * 2;
              npos.push(Math.cos(a) * w, Math.sin(a) * h, zloc);
            }
          }
          for (let s = 0; s < SEGN; s++) {
            for (let r = 0; r < 12; r++) {
              const a = s * 12 + r, b = s * 12 + (r + 1) % 12;
              const c = a + 12, d = s * 12 + (r + 1) % 12 + 12;
              nidx.push(a, c, b, b, c, d);
            }
          }
          const nacGeo = new THREE9.BufferGeometry();
          nacGeo.setAttribute("position", new THREE9.Float32BufferAttribute(npos, 3));
          const nuv = [];
          for (let s = 0; s <= SEGN; s++) for (let r = 0; r < 12; r++) nuv.push(r / 12, s / SEGN);
          nacGeo.setAttribute("uv", new THREE9.Float32BufferAttribute(nuv, 2));
          nacGeo.setIndex(nidx);
          nacGeo.computeVertexNormals();
          const nac = new THREE9.Mesh(nacGeo, whiteMat2);
          nac.position.set(tx, nacY, tz - 0.9);
          nac.castShadow = hi;
          turbineProc.add(nac);
        }
        const shaft = new THREE9.Mesh(new THREE9.CylinderGeometry(0.17, 0.17, 2, 10), whiteMat2);
        shaft.rotation.x = Math.PI / 2;
        shaft.position.set(tx, nacY, tz - 3.95);
        turbineProc.add(shaft);
        const tail = new THREE9.Mesh(boxGeo, steelGreen);
        tail.scale.set(1.6, 1.4, 0.5);
        tail.position.set(tx, nacY, tz + 1.35);
        turbineProc.add(tail);
        const avi = new THREE9.Mesh(new THREE9.SphereGeometry(0.16, 8, 6), new THREE9.MeshBasicMaterial({ color: 16722458 }));
        avi.position.set(tx, nacY + 1.05, tz - 0.9);
        turbineProc.add(avi);
        const rotor = new THREE9.Group();
        rotor.position.set(tx, nacY, tz - 4.9);
        const rotorMesh = new THREE9.Mesh(rotorGeo, rotorMat);
        rotorMesh.castShadow = hi;
        rotor.add(rotorMesh);
        rotor.rotation.z = (tx * 0.37 + tz * 0.11) % (Math.PI * 2);
        rotor.userData.spin = tw.spin;
        scene2.add(rotor);
        turbines.push(rotor);
        turbineProcHide.push(rotor);
        scene2.add(turbineProc);
        windProc.push(turbineProc);
      }
      {
        const ft = WINDFARM.turbines[2];
        const cx = ft.x, cz = ft.z;
        const stairMat = concreteMat;
        const N = WINDFARM.stairSteps, rise = WINDFARM.stairRise;
        const R = WINDFARM.stairR;
        {
          const lx = cx + Math.cos(WINDFARM.stairA0) * (R + 1.2);
          const lz = cz + Math.sin(WINDFARM.stairA0) * (R + 1.2);
          const land = new THREE9.Mesh(new THREE9.CylinderGeometry(1.7, 1.85, 0.16, 12), stairMat);
          land.position.set(lx, gy + 0.08, lz);
          land.castShadow = hi;
          land.receiveShadow = hi;
          staticRoot.add(land);
          colliders.push({ kind: "cylinder", cx: lx, cz: lz, y0: gy, y1: gy + 0.16, r: 1.7 });
        }
        for (let i = 0; i < N; i++) {
          const a = WINDFARM.stairA0 + i * WINDFARM.stairDA;
          const sx = cx + Math.cos(a) * R;
          const sz = cz + Math.sin(a) * R;
          const y1 = gy + rise * (i + 1);
          const step = new THREE9.Mesh(boxGeo, stairMat);
          step.scale.set(2.7, rise, 1.5);
          step.position.set(sx, y1 - rise / 2, sz);
          step.rotation.y = -a;
          step.castShadow = hi;
          step.receiveShadow = hi;
          staticRoot.add(step);
          const hx = Math.abs(Math.sin(a)) * 0.75 + Math.abs(Math.cos(a)) * 1.35;
          const hz = Math.abs(Math.cos(a)) * 0.75 + Math.abs(Math.sin(a)) * 1.35;
          colliders.push({ kind: "box", cx: sx, cz: sz, y0: y1 - rise, y1, hx, hz, stair: true });
          if (i % 7 === 0) {
            const bx = cx + Math.cos(a) * 1.75;
            const bz = cz + Math.sin(a) * 1.75;
            const br = new THREE9.Mesh(boxGeo, darkMat);
            br.scale.set(1.3, 0.55, 0.14);
            br.position.set(bx, y1 - rise - 0.27, bz);
            br.rotation.y = -a;
            staticRoot.add(br);
          }
        }
        const platY = gy + rise * N;
        const arrival = WINDFARM.stairA0 + (N - 1) * WINDFARM.stairDA;
        const SEGN = 12;
        for (let i = 0; i < SEGN; i++) {
          const a = (i + 0.5) / SEGN * Math.PI * 2;
          let da = Math.abs(a - arrival % (Math.PI * 2));
          if (da > Math.PI) da = Math.PI * 2 - da;
          const railHere = da > 0.45;
          const hatch = da < 1.6;
          if (hatch) continue;
          const cxp = cx + Math.cos(a) * WINDFARM.platR;
          const czp = cz + Math.sin(a) * WINDFARM.platR;
          const segLen = 2 * Math.PI * WINDFARM.platR / SEGN - 0.15;
          const seg = new THREE9.Mesh(boxGeo, stairMat);
          seg.scale.set(2.7, 0.2, segLen);
          seg.position.set(cxp, platY - 0.1, czp);
          seg.rotation.y = -a;
          seg.castShadow = hi;
          seg.receiveShadow = hi;
          staticRoot.add(seg);
          const hx = Math.abs(Math.sin(a)) * (segLen / 2) + Math.abs(Math.cos(a)) * 1.35;
          const hz = Math.abs(Math.cos(a)) * (segLen / 2) + Math.abs(Math.sin(a)) * 1.35;
          colliders.push({ kind: "box", cx: cxp, cz: czp, y0: platY - 0.2, y1: platY, hx, hz, stair: true });
          if (railHere) {
            const post = new THREE9.Mesh(boxGeo, darkMat);
            post.scale.set(0.08, 1.05, 0.08);
            post.position.set(cx + Math.cos(a) * (WINDFARM.platR + 1), platY + 0.52, cz + Math.sin(a) * (WINDFARM.platR + 1));
            staticRoot.add(post);
            const rail = new THREE9.Mesh(boxGeo, darkMat);
            rail.scale.set(0.07, 0.07, segLen);
            rail.position.set(cx + Math.cos(a) * (WINDFARM.platR + 1), platY + 1, cz + Math.sin(a) * (WINDFARM.platR + 1));
            rail.rotation.y = -a;
            staticRoot.add(rail);
          }
        }
        lootSpots.push({ x: cx + 2.2, z: cz - 1.6, y: platY + 0.25, tier: "military", inside: false });
        lootSpots.push({ x: cx - 2.3, z: cz + 1.8, y: platY + 0.25, tier: "mid", inside: false });
        {
          const z5 = ZIPLINES[4];
          const rdx = z5.ax - cx, rdz = z5.az - cz;
          const rr = Math.hypot(rdx, rdz);
          const armY5 = z5.ay - 0.15;
          const arm5 = new THREE9.Mesh(new THREE9.CylinderGeometry(0.055, 0.055, rr - 1, 6), darkMat);
          arm5.position.set(cx + (rr + 1) / 2 * (rdx / rr), armY5, cz + (rr + 1) / 2 * (rdz / rr));
          arm5.quaternion.setFromUnitVectors(
            new THREE9.Vector3(0, 1, 0),
            new THREE9.Vector3(rdx / rr, 0, rdz / rr)
          );
          arm5.castShadow = hi;
          staticRoot.add(arm5);
          const topY = gy + WINDFARM.towerH + 2.2;
          const dxT = z5.ax - cx, dyT = z5.ay - topY, dzT = z5.az - cz;
          const lenT = Math.hypot(dxT, dyT, dzT);
          const tie5 = new THREE9.Mesh(new THREE9.CylinderGeometry(0.03, 0.03, lenT, 5), darkMat);
          tie5.position.set((cx + z5.ax) / 2, (topY + z5.ay) / 2, (cz + z5.az) / 2);
          tie5.quaternion.setFromUnitVectors(
            new THREE9.Vector3(0, 1, 0),
            new THREE9.Vector3(dxT / lenT, dyT / lenT, dzT / lenT)
          );
          staticRoot.add(tie5);
          const aM5 = new THREE9.Mesh(boxGeo, darkMat);
          aM5.scale.set(0.26, 0.26, 0.26);
          aM5.position.set(z5.ax, z5.ay, z5.az);
          aM5.castShadow = hi;
          staticRoot.add(aM5);
          const tag5 = textPanel(1.3, 0.55, (gc, w, h) => {
            gc.fillStyle = "#3c4046";
            gc.fillRect(0, 0, w, h);
            gc.strokeStyle = "#ffe066";
            gc.lineWidth = 4;
            gc.strokeRect(4, 4, w - 8, h - 8);
            gc.fillStyle = "#ffffff";
            gc.font = "bold 16px Arial";
            gc.textAlign = "center";
            gc.textBaseline = "middle";
            gc.fillText("\u0422\u0420\u041E\u0421 \xAB\u0421\u0415\u0412\u0415\u0420\xBB", w / 2, 18);
            gc.font = "11px Arial";
            gc.fillStyle = "#ffe066";
            gc.fillText("\u2192 \u0420\u0423\u0418\u041D\u042B \xB7 223 \u041C \xB7 [F]", w / 2, 37);
          });
          tag5.position.set(cx + rdx / rr * 3.6, platY + 1.25, cz + rdz / rr * 3.6);
          tag5.rotation.y = Math.atan2(-rdx / rr, -rdz / rr);
          staticRoot.add(tag5);
        }
      }
      {
        const sx = WINDFARM.shedX, sz = WINDFARM.shedZ;
        const W = WINDFARM.shedW, D = WINDFARM.shedD, H = WINDFARM.shedH;
        const wallMat = lam(12170408);
        const roofMat2 = lam(6975090);
        const slab2 = new THREE9.Mesh(boxGeo, concreteMat);
        slab2.scale.set(W + 0.6, 0.14, D + 0.6);
        slab2.position.set(sx, gy + 0.07, sz);
        slab2.receiveShadow = hi;
        staticRoot.add(slab2);
        colliders.push({ kind: "box", cx: sx, cz: sz, y0: gy, y1: gy + 0.14, hx: (W + 0.6) / 2, hz: (D + 0.6) / 2 });
        const T = 0.3;
        const nz = sz - D / 2;
        for (const [cxw, wSeg] of [[sx - W / 2 + 1.55, 3.1], [sx + W / 2 - 1.55, 3.1]]) {
          const seg = new THREE9.Mesh(boxGeo, wallMat);
          seg.scale.set(wSeg, H, T);
          seg.position.set(cxw, gy + H / 2, nz);
          seg.castShadow = hi;
          seg.receiveShadow = hi;
          staticRoot.add(seg);
          colliders.push({ kind: "box", cx: cxw, cz: nz, y0: gy, y1: gy + H, hx: wSeg / 2, hz: T / 2 });
        }
        const header = new THREE9.Mesh(boxGeo, wallMat);
        header.scale.set(4.4, H - 2.6, T);
        header.position.set(sx, gy + 2.6 + (H - 2.6) / 2, nz);
        header.castShadow = hi;
        staticRoot.add(header);
        colliders.push({ kind: "box", cx: sx, cz: nz, y0: gy + 2.6, y1: gy + H, hx: 2.2, hz: T / 2 });
        const roll = new THREE9.Mesh(new THREE9.CylinderGeometry(0.32, 0.32, 4.5, 10), lam(9080982));
        roll.rotation.z = Math.PI / 2;
        roll.position.set(sx, gy + 2.75, nz);
        staticRoot.add(roll);
        const south = new THREE9.Mesh(boxGeo, wallMat);
        south.scale.set(W, H, T);
        south.position.set(sx, gy + H / 2, sz + D / 2);
        south.castShadow = hi;
        south.receiveShadow = hi;
        staticRoot.add(south);
        colliders.push({ kind: "box", cx: sx, cz: sz + D / 2, y0: gy, y1: gy + H, hx: W / 2, hz: T / 2 });
        for (const wx of [sx - 2.4, sx + 2.4]) {
          const win = new THREE9.Mesh(boxGeo, lam(1976882, { basic: false }));
          win.scale.set(1.5, 1, 0.08);
          win.position.set(wx, gy + 1.9, sz + D / 2 - 0.18);
          staticRoot.add(win);
        }
        for (const [side, dz] of [[0, -1], [1, 1]]) {
          void side;
          const ex = side === 0 ? sx - W / 2 : sx + W / 2;
          const seg = new THREE9.Mesh(boxGeo, wallMat);
          seg.scale.set(T, H, D);
          seg.position.set(ex, gy + H / 2, sz);
          seg.castShadow = hi;
          seg.receiveShadow = hi;
          staticRoot.add(seg);
          colliders.push({ kind: "box", cx: ex, cz: sz, y0: gy, y1: gy + H, hx: T / 2, hz: D / 2 });
        }
        const doorV = new THREE9.Mesh(boxGeo, darkMat);
        doorV.scale.set(0.1, 1.9, 1);
        doorV.position.set(sx + W / 2 - 0.18, gy + 0.95, sz - 1.5);
        staticRoot.add(doorV);
        const roof = new THREE9.Mesh(boxGeo, roofMat2);
        roof.scale.set(W + 0.7, 0.26, D + 0.7);
        roof.position.set(sx, gy + H + 0.13, sz);
        roof.castShadow = hi;
        roof.receiveShadow = hi;
        staticRoot.add(roof);
        colliders.push({ kind: "box", cx: sx, cz: sz, y0: gy + H, y1: gy + H + 0.26, hx: (W + 0.7) / 2, hz: (D + 0.7) / 2 });
        const benchMat = lam(8019e3);
        const bench = new THREE9.Mesh(boxGeo, benchMat);
        bench.scale.set(3.4, 0.9, 1);
        bench.position.set(sx - 2.2, gy + 0.14 + 0.45, sz + 2.2);
        bench.castShadow = hi;
        staticRoot.add(bench);
        colliders.push({ kind: "box", cx: sx - 2.2, cz: sz + 2.2, y0: gy + 0.14, y1: gy + 1.04, hx: 1.7, hz: 0.5 });
        const vice = new THREE9.Mesh(boxGeo, darkMat);
        vice.scale.set(0.34, 0.26, 0.3);
        vice.position.set(sx - 3.3, gy + 1.2, sz + 2.2);
        staticRoot.add(vice);
        const shelf = new THREE9.Mesh(boxGeo, benchMat);
        shelf.scale.set(2.6, 0.08, 0.55);
        shelf.position.set(sx + 3.2, gy + 2.1, sz + 3.1);
        staticRoot.add(shelf);
        for (const px of [sx + 2.2, sx + 3.2, sx + 4.2]) {
          const leg = new THREE9.Mesh(boxGeo, darkMat);
          leg.scale.set(0.07, 2, 0.07);
          leg.position.set(px, gy + 1.14, sz + 3.3);
          staticRoot.add(leg);
        }
        const spool = new THREE9.Mesh(new THREE9.CylinderGeometry(0.55, 0.55, 0.5, 10), rustMat2);
        spool.rotation.z = Math.PI / 2;
        spool.position.set(sx + 3.6, gy + 0.55, sz - 2.2);
        spool.castShadow = hi;
        staticRoot.add(spool);
        colliders.push({ kind: "box", cx: sx + 3.6, cz: sz - 2.2, y0: gy, y1: gy + 1.1, hx: 0.3, hz: 0.55 });
        lootSpots.push({ x: sx - 2, z: sz + 2.2, y: gy + 1.24, tier: "mid", inside: true, guaranteed: true, forceId: "saiga12" });
        lootSpots.push({ x: sx + 1.2, z: sz - 1.6, y: gy + 0.4, tier: "mid", inside: true });
        lootSpots.push({ x: sx - 3.4, z: sz - 1.8, y: gy + 0.4, tier: "common", inside: true });
        lootSpots.push({ x: sx + 3.4, z: sz - 3.6, y: gy + 0.3, tier: "mid", inside: false });
        barrelSpots.push({ x: sx - 6.2, z: sz - 2 });
        barrelSpots.push({ x: sx - 6.2, z: sz + 0.6 });
        barrelSpots.push({ x: sx - 6.6, z: sz + 3 });
      }
      {
        const px = WINDFARM.subX, pz = WINDFARM.subZ;
        const pad = new THREE9.Mesh(boxGeo, concreteMat);
        pad.scale.set(9.5, 0.3, 7.5);
        pad.position.set(px, gy + 0.15, pz);
        pad.receiveShadow = hi;
        staticRoot.add(pad);
        colliders.push({ kind: "box", cx: px, cz: pz, y0: gy, y1: gy + 0.3, hx: 4.75, hz: 3.75 });
        for (const [ox, oz] of [[-1.9, -1.2], [1.9, 1.2]]) {
          const body = new THREE9.Mesh(boxGeo, steelGreen);
          body.scale.set(2, 2.2, 1.6);
          body.position.set(px + ox, gy + 1.4, pz + oz);
          body.castShadow = hi;
          body.receiveShadow = hi;
          staticRoot.add(body);
          colliders.push({ kind: "box", cx: px + ox, cz: pz + oz, y0: gy, y1: gy + 2.6, hx: 1, hz: 0.8 });
          for (const fx of [-1.06, 1.06]) {
            for (let r = 0; r < 4; r++) {
              const fin = new THREE9.Mesh(boxGeo, steelGreen);
              fin.scale.set(0.1, 1.7, 0.28);
              fin.position.set(px + ox + fx, gy + 1.35, pz + oz - 0.54 + r * 0.36);
              staticRoot.add(fin);
            }
          }
          for (let k = -1; k <= 1; k++) {
            const ins = new THREE9.Mesh(new THREE9.CylinderGeometry(0.09, 0.13, 0.55, 8), lam(8016712));
            ins.position.set(px + ox + k * 0.55, gy + 2.95, pz + oz);
            staticRoot.add(ins);
          }
        }
        const fenceMat = lam(6975090);
        for (const [fx, fz, fw, fd] of [
          [0, -3.6, 9, 0.08],
          [0, 3.6, 9, 0.08],
          [-4.4, 0, 0.08, 7.2],
          [4.4, -2.55, 0.08, 2.1],
          [4.4, 2.55, 0.08, 2.1]
        ]) {
          const fence = new THREE9.Mesh(boxGeo, fenceMat);
          fence.scale.set(fw, 1.9, fd);
          fence.position.set(px + fx, gy + 0.95, pz + fz);
          fence.castShadow = hi;
          staticRoot.add(fence);
          colliders.push({ kind: "box", cx: px + fx, cz: pz + fz, y0: gy, y1: gy + 1.9, hx: Math.max(fw / 2, 0.05), hz: Math.max(fd / 2, 0.05) });
        }
        {
          const g2 = new THREE9.Group();
          g2.position.set(px + 4.4, gy + 1.9, pz + 1.2);
          g2.rotation.y = Math.PI / 2;
          const panel = textPanel(1.3, 1.3, (gc, w, h) => {
            gc.fillStyle = "#e8c020";
            gc.fillRect(0, 0, w, h);
            gc.strokeStyle = "#111";
            gc.lineWidth = 5;
            gc.strokeRect(4, 4, w - 8, h - 8);
            gc.fillStyle = "#111";
            gc.font = "bold 13px Arial";
            gc.textAlign = "center";
            gc.fillText("\u041D\u0415", w / 2, 24);
            gc.fillText("\u0412\u041B\u0415\u0417\u0410\u0419", w / 2, 40);
            gc.beginPath();
            gc.moveTo(w / 2 + 7, 52);
            gc.lineTo(w / 2 - 9, 72);
            gc.lineTo(w / 2 - 1, 72);
            gc.lineTo(w / 2 - 7, 92);
            gc.lineTo(w / 2 + 9, 68);
            gc.lineTo(w / 2 + 1, 68);
            gc.closePath();
            gc.fill();
            gc.font = "bold 13px Arial";
            gc.fillText("\u0423\u0411\u042C\u0401\u0422!", w / 2, 110);
          });
          g2.add(panel);
          staticRoot.add(g2);
        }
        lootSpots.push({ x: px + 0.6, z: pz - 2.6, y: gy + 0.55, tier: "mid", inside: false });
        lootSpots.push({ x: px - 3.4, z: pz + 2.8, y: gy + 0.55, tier: "common", inside: false });
      }
    }
  }
  powerLineAlong(0, 4);
  powerLineAlong(3, 4);
  powerLineAlong(18, 16);
  const parkAnim = {
    wheel: new THREE9.Group(),
    gondolas: [],
    carousel: new THREE9.Group(),
    horses: [],
    horseBaseY: [],
    wheelSpin: PARK.wheelSpin,
    carouselSpin: PARK.carouselSpin,
    jet: null,
    balloons: null,
    towerSock: null,
    towerSockCone: null
  };
  {
    const pk = towns.find((t) => t.kind === "park");
    if (pk) {
      const gy = PARK.baseH;
      const steelMat = lam(9080726);
      const steel2Mat = lam(6383214);
      const redMat = lam(11546664);
      const whiteMat = lam(15262938);
      const woodMat = lam(8214584);
      const darkMat = lam(3027252);
      const gravelMat = lam(10129798);
      {
        const mkDisc = (cx, cz, r) => {
          const geo2 = new THREE9.CircleGeometry(r, 24);
          geo2.rotateX(-Math.PI / 2);
          const p = geo2.attributes.position;
          for (let i = 0; i < p.count; i++) p.setY(i, terrainHeight(p.getX(i) + cx, p.getZ(i) + cz) - gy + 0.04);
          geo2.computeVertexNormals();
          const m = new THREE9.Mesh(geo2, gravelMat);
          m.position.set(cx, gy, cz);
          m.receiveShadow = hi;
          staticRoot.add(m);
        };
        const mkStrip = (ax, az, bx, bz, w) => {
          const dx = bx - ax, dz = bz - az;
          const len = Math.hypot(dx, dz);
          const geo2 = new THREE9.PlaneGeometry(w, len, 2, 8);
          geo2.rotateX(-Math.PI / 2);
          const p = geo2.attributes.position;
          for (let i = 0; i < p.count; i++) {
            const lx = p.getX(i), lz = p.getZ(i);
            p.setY(i, terrainHeight(ax + lx, az + lz) - gy + 0.04);
          }
          geo2.computeVertexNormals();
          const m = new THREE9.Mesh(geo2, gravelMat);
          m.position.set((ax + bx) / 2, gy, (az + bz) / 2);
          m.rotation.y = Math.atan2(dx, dz);
          m.receiveShadow = hi;
          staticRoot.add(m);
        };
        mkDisc(PARK.x, PARK.plazaZ, PARK.plazaR);
        mkStrip(PARK.x, 506, PARK.wheelX, PARK.wheelZ - 5.5, 3.4);
        mkStrip(112, PARK.plazaZ - 4, PARK.carouselX + 6.5, PARK.carouselZ, 3);
        mkStrip(128, PARK.plazaZ + 2, PARK.swingX - 5, PARK.swingZ - 3, 2.6);
      }
      const wheel = parkAnim.wheel;
      wheel.position.set(PARK.wheelX, gy + PARK.hubH, PARK.wheelZ);
      const gondolas = parkAnim.gondolas;
      {
        const R = PARK.wheelR;
        const parts = [];
        const rim = new THREE9.TorusGeometry(R, 0.15, 6, 28);
        parts.push(rim);
        const rimIn = new THREE9.TorusGeometry(R * 0.58, 0.09, 6, 20);
        parts.push(rimIn);
        for (let k = 0; k < 8; k++) {
          const a = k * Math.PI / 4;
          const spoke = new THREE9.BoxGeometry(0.14, R, 0.12);
          spoke.translate(0, R / 2, 0);
          spoke.rotateZ(a);
          parts.push(spoke);
          const brace = new THREE9.BoxGeometry(0.09, R * 0.42, 0.09);
          brace.translate(Math.cos(a + Math.PI / 8) * R * 0.79, Math.sin(a + Math.PI / 8) * R * 0.79, 0);
          brace.rotateZ(a + Math.PI / 8 + Math.PI / 2);
          parts.push(brace);
        }
        const wheelMesh = new THREE9.Mesh(mergeGeometries2(parts, false), steelMat);
        wheelMesh.castShadow = hi;
        wheel.add(wheelMesh);
        const hub = new THREE9.Mesh(new THREE9.CylinderGeometry(0.85, 0.85, 0.8, 12), steel2Mat);
        hub.rotation.x = Math.PI / 2;
        wheel.add(hub);
        for (let k = 0; k < PARK.gondolas; k++) {
          const a = k * Math.PI * 2 / PARK.gondolas;
          const g = new THREE9.Group();
          g.position.set(Math.cos(a) * R, Math.sin(a) * R, 0);
          const col = lam(PARK.gondolaColors[k % PARK.gondolaColors.length]);
          for (const sgn of [-1, 1]) {
            const arm = new THREE9.Mesh(new THREE9.BoxGeometry(0.06, 1.35, 0.06), steel2Mat);
            arm.position.set(0, -0.72, sgn * 0.5);
            g.add(arm);
          }
          const cab = new THREE9.Mesh(new THREE9.BoxGeometry(1.15, 1, 0.95), col);
          cab.position.y = -1.85;
          cab.castShadow = hi;
          g.add(cab);
          const roof = new THREE9.Mesh(new THREE9.CylinderGeometry(0.62, 0.72, 0.18, 10), whiteMat);
          roof.position.y = -1.28;
          g.add(roof);
          const seat = new THREE9.Mesh(new THREE9.BoxGeometry(0.95, 0.12, 0.7), woodMat);
          seat.position.y = -2.1;
          g.add(seat);
          const winMat2 = new THREE9.MeshLambertMaterial({
            color: 10470352,
            transparent: true,
            opacity: 0.42
          });
          for (const sgn of [-1, 1]) {
            const win = new THREE9.Mesh(new THREE9.BoxGeometry(0.02, 0.55, 0.75), winMat2);
            win.position.set(sgn * 0.585, -1.8, 0);
            g.add(win);
          }
          wheel.add(g);
          gondolas.push(g);
        }
        for (const sz of [PARK.wheelZ - 2.2, PARK.wheelZ + 2.2]) {
          for (const sx of [-1, 1]) {
            const legLen = Math.hypot(4.2, PARK.hubH) * 1.03;
            const leg = new THREE9.Mesh(new THREE9.CylinderGeometry(0.22, 0.3, legLen, 8), steel2Mat);
            leg.position.set(PARK.wheelX + sx * 2.1, gy + PARK.hubH / 2, sz);
            leg.rotation.z = sx * Math.atan2(4.2, PARK.hubH);
            leg.castShadow = hi;
            staticRoot.add(leg);
            colliders.push({ kind: "cylinder", cx: PARK.wheelX + sx * 4, cz: sz, y0: gy, y1: gy + 3.2, r: 0.55 });
          }
          const tie = new THREE9.Mesh(new THREE9.BoxGeometry(8.4, 0.16, 0.16), steel2Mat);
          tie.position.set(PARK.wheelX, gy + 0.9, sz);
          staticRoot.add(tie);
        }
        const axle = new THREE9.Mesh(new THREE9.CylinderGeometry(0.28, 0.28, 5.4, 10), steelMat);
        axle.rotation.x = Math.PI / 2;
        axle.position.set(PARK.wheelX, gy + PARK.hubH, PARK.wheelZ);
        staticRoot.add(axle);
        const motor = new THREE9.Mesh(new THREE9.BoxGeometry(1.5, 1.1, 1.2), darkMat);
        motor.position.set(PARK.wheelX, gy + PARK.hubH - 0.5, PARK.wheelZ + 3.1);
        motor.castShadow = hi;
        staticRoot.add(motor);
        colliders.push({ kind: "box", cx: PARK.wheelX, cz: PARK.wheelZ + 3.1, y0: gy + PARK.hubH - 1.05, y1: gy + PARK.hubH + 0.55, hx: 0.75, hz: 0.6 });
        scene2.add(wheel);
      }
      {
        const by = gy + PARK.balconyY;
        const plat = new THREE9.Mesh(new THREE9.BoxGeometry(3, 0.16, 1.9), steel2Mat);
        plat.position.set(PARK.wheelX + 4.6, by, PARK.wheelZ + 2.2);
        plat.castShadow = hi;
        plat.receiveShadow = hi;
        staticRoot.add(plat);
        colliders.push({ kind: "box", cx: PARK.wheelX + 4.6, cz: PARK.wheelZ + 2.2, y0: by - 0.08, y1: by + 0.08, hx: 1.5, hz: 0.95 });
        {
          const railW = new THREE9.Mesh(new THREE9.BoxGeometry(0.12, 1, 1.9), steel2Mat);
          railW.position.set(PARK.wheelX + 4.6 - 1.45, by + 0.58, PARK.wheelZ + 2.2);
          staticRoot.add(railW);
          const railS = new THREE9.Mesh(new THREE9.BoxGeometry(3, 1, 0.12), steel2Mat);
          railS.position.set(PARK.wheelX + 4.6, by + 0.58, PARK.wheelZ + 2.2 + 1);
          staticRoot.add(railS);
        }
        for (const sgn of [-0.7, 0.7]) {
          const strut = new THREE9.Mesh(new THREE9.BoxGeometry(0.14, PARK.balconyY, 0.14), steel2Mat);
          strut.position.set(PARK.wheelX + 4.6 + sgn, gy + PARK.balconyY / 2, PARK.wheelZ + 2.2 + 0.8);
          staticRoot.add(strut);
        }
        addStairs(PARK.wheelX + 4.6, PARK.wheelZ + 11.9, gy, 18, "n");
        lootSpots.push({ x: PARK.wheelX + 4.6, z: PARK.wheelZ + 2.2, y: by + 0.6, tier: "mid", inside: false });
      }
      const carousel = parkAnim.carousel;
      carousel.position.set(PARK.carouselX, gy, PARK.carouselZ);
      const horses = parkAnim.horses;
      if (NEW_PROPS) {
        parkAnim.clipSpin = true;
        colliders.push({ kind: "cylinder", cx: PARK.carouselX, cz: PARK.carouselZ, y0: gy, y1: gy + 0.45, r: 4.15 });
        lootSpots.push({ x: PARK.carouselX, z: PARK.carouselZ, y: gy + 0.6, tier: "common", inside: false });
      } else {
        {
          const CR = PARK.carouselR;
          const pole = new THREE9.Mesh(new THREE9.CylinderGeometry(0.3, 0.36, 4.7, 10), steel2Mat);
          pole.position.set(PARK.carouselX, gy + 2.35, PARK.carouselZ);
          pole.castShadow = hi;
          staticRoot.add(pole);
          colliders.push({ kind: "cylinder", cx: PARK.carouselX, cz: PARK.carouselZ, y0: gy, y1: gy + 4.7, r: 0.4 });
          const roof = new THREE9.Mesh(new THREE9.ConeGeometry(CR + 1.2, 2.3, 16), redMat);
          roof.position.set(PARK.carouselX, gy + 5.6, PARK.carouselZ);
          roof.castShadow = hi;
          staticRoot.add(roof);
          const finial = new THREE9.Mesh(new THREE9.SphereGeometry(0.3, 10, 8), whiteMat);
          finial.position.set(PARK.carouselX, gy + 6.85, PARK.carouselZ);
          staticRoot.add(finial);
          for (let k = 0; k < 6; k++) {
            const a = k * Math.PI / 3 + 0.26;
            const rp = new THREE9.Mesh(new THREE9.CylinderGeometry(0.08, 0.08, 4.4, 8), steelMat);
            rp.position.set(PARK.carouselX + Math.cos(a) * (CR + 0.6), gy + 2.2, PARK.carouselZ + Math.sin(a) * (CR + 0.6));
            staticRoot.add(rp);
          }
          const platf = new THREE9.Mesh(new THREE9.CylinderGeometry(CR, CR, 0.3, 20), woodMat);
          platf.position.y = 0.32;
          platf.receiveShadow = hi;
          carousel.add(platf);
          const skirt = new THREE9.Mesh(new THREE9.CylinderGeometry(CR + 0.06, CR + 0.06, 0.5, 20), redMat);
          skirt.position.y = 0.14;
          carousel.add(skirt);
          for (let k = 0; k < PARK.horses; k++) {
            const a = k * Math.PI * 2 / PARK.horses;
            const h = new THREE9.Group();
            h.position.set(Math.cos(a) * 3.9, 1.05, Math.sin(a) * 3.9);
            h.rotation.y = -a + Math.PI / 2;
            const horseCol = lam([14209216, 11546664, 14209216, 2779802, 14209216, 4160058][k]);
            const body = new THREE9.Mesh(new THREE9.BoxGeometry(1.05, 0.5, 0.34), horseCol);
            body.castShadow = hi;
            h.add(body);
            const neck = new THREE9.Mesh(new THREE9.BoxGeometry(0.22, 0.5, 0.24), horseCol);
            neck.position.set(0.48, 0.32, 0);
            neck.rotation.z = -0.5;
            h.add(neck);
            const head = new THREE9.Mesh(new THREE9.BoxGeometry(0.34, 0.22, 0.22), horseCol);
            head.position.set(0.68, 0.52, 0);
            h.add(head);
            for (const [lx, lz] of [[-0.38, 0.13], [-0.38, -0.13], [0.38, 0.13], [0.38, -0.13]]) {
              const legH = new THREE9.Mesh(new THREE9.BoxGeometry(0.09, 0.55, 0.09), horseCol);
              legH.position.set(lx, -0.5, lz);
              legH.rotation.z = lx > 0 ? -0.45 : 0.45;
              h.add(legH);
            }
            const saddle = new THREE9.Mesh(new THREE9.BoxGeometry(0.4, 0.12, 0.4), lam(7227954));
            saddle.position.y = 0.3;
            h.add(saddle);
            const stick = new THREE9.Mesh(new THREE9.CylinderGeometry(0.05, 0.05, 3.1, 8), steelMat);
            stick.position.y = 1.55;
            h.add(stick);
            carousel.add(h);
            horses.push(h);
            parkAnim.horseBaseY.push(1.05);
          }
          colliders.push({ kind: "cylinder", cx: PARK.carouselX, cz: PARK.carouselZ, y0: gy, y1: gy + 0.6, r: CR });
          scene2.add(carousel);
          lootSpots.push({ x: PARK.carouselX, z: PARK.carouselZ, y: gy + 0.75, tier: "common", inside: false });
        }
      }
      {
        const sx = PARK.swingX, sz = PARK.swingZ;
        const yaw = -0.62;
        void yaw;
        colliders.push({ kind: "box", cx: sx, cz: sz, y0: gy, y1: gy + 2.6, hx: 3, hz: 1.2 });
        lootSpots.push({ x: sx, z: sz, y: gy + 0.55, tier: "common", inside: false });
        if (false) {
          const c = Math.cos(yaw), s = Math.sin(yaw);
          const L = (lx, lz) => [sx + lx * c + lz * s, sz - lx * s + lz * c];
          for (const px of [-2.6, 2.6]) {
            for (const sgn of [-1, 1]) {
              const leg = new THREE9.Mesh(new THREE9.CylinderGeometry(0.09, 0.11, 3.1, 8), steelMat);
              const [wx, wz] = L(px, sgn * 1.7);
              leg.position.set(wx, gy + 1.55, wz);
              leg.rotation.x = -sgn * 0.45 * (px < 0 ? 1 : 1);
              leg.rotation.y = -yaw;
              leg.castShadow = hi;
              staticRoot.add(leg);
            }
            const [cx2, cz2] = L(px, 0);
            colliders.push({ kind: "cylinder", cx: cx2, cz: cz2, y0: gy, y1: gy + 2.6, r: 0.3 });
          }
          const beam = new THREE9.Mesh(new THREE9.CylinderGeometry(0.1, 0.1, 6, 8), steelMat);
          const [bxm, bzm] = L(0, 0);
          beam.position.set(bxm, gy + 2.95, bzm);
          beam.rotation.set(0, -yaw, Math.PI / 2);
          beam.castShadow = hi;
          staticRoot.add(beam);
          for (const px of [-1.8, 0, 1.8]) {
            for (const sgn of [-1, 1]) {
              const chain2 = new THREE9.Mesh(new THREE9.CylinderGeometry(0.025, 0.025, 1.45, 6), darkMat);
              const [wx2, wz2] = L(px, sgn * 0.28);
              chain2.position.set(wx2, gy + 2.2, wz2);
              staticRoot.add(chain2);
            }
            const seat = new THREE9.Mesh(new THREE9.BoxGeometry(0.5, 0.07, 0.34), woodMat);
            const [wx, wz] = L(px, 0);
            seat.position.set(wx, gy + 1.48, wz);
            seat.rotation.y = -yaw;
            seat.castShadow = hi;
            staticRoot.add(seat);
          }
        }
      }
      {
        const TX = PARK.jumpTowerX, TZ = PARK.jumpTowerZ;
        const gy2 = terrainHeight(TX, TZ);
        const H1 = 12.16, H2 = 24.32;
        const deckMat = lam(9071170);
        applyWorldTexture(deckMat, loadPhotoTexture("planks_oak_diff.webp", makePlankTexture), 0.35, 0.5, "xz");
        const steel2 = lam(4870228);
        const mkPlat = (cx, cz, w, d, topY) => {
          const plat = new THREE9.Mesh(boxGeo, deckMat);
          plat.scale.set(w, 0.22, d);
          plat.position.set(cx, topY - 0.11, cz);
          plat.castShadow = hi;
          plat.receiveShadow = hi;
          staticRoot.add(plat);
          colliders.push({ kind: "box", cx, cz, y0: topY - 0.22, y1: topY, hx: w / 2, hz: d / 2 });
        };
        mkPlat(TX + 7.5, TZ + 0.5, 6.4, 6, gy2 + H1);
        mkPlat(TX - 9, TZ, 6.2, 6.2, gy2 + H2);
        const mkRail = (cx, cz, len, alongX, topY, hgt = 1) => {
          const r = new THREE9.Mesh(boxGeo, steel2);
          r.scale.set(alongX ? len : 0.08, hgt, alongX ? 0.08 : len);
          r.position.set(cx, topY + hgt / 2, cz);
          r.castShadow = hi;
          staticRoot.add(r);
          colliders.push({ kind: "box", cx, cz, y0: topY, y1: topY + hgt, hx: alongX ? len / 2 : 0.04, hz: alongX ? 0.04 : len / 2 });
        };
        mkRail(151.45, TZ + 3.4, 8.1, true, gy2 + H1);
        mkRail(158.1, TZ + 3.4, 1.2, true, gy2 + H1);
        mkRail(158.25, TZ - 2.4, 0.7, true, gy2 + H1);
        mkRail(152.34, TZ + 0.5, 6, false, gy2 + H1);
        mkRail(158.66, TZ + 0.5, 6, false, gy2 + H1);
        mkRail(136.6, TZ + 3.1, 1.4, true, gy2 + H2);
        mkRail(141, TZ + 3.1, 2.2, true, gy2 + H2);
        mkRail(138.6, TZ + 3.1, 2.6, true, gy2 + H2, 0.45);
        mkRail(135.94, TZ, 6.2, false, gy2 + H2);
        mkRail(142.06, TZ, 6.2, false, gy2 + H2);
        addStairs(TX - 10, TZ + 4.3, gy2, 38, "e");
        addStairs(TX + 9.5, TZ - 3, gy2 + H1, 38, "w");
        for (const [lx, lz, lh] of [
          [TX - 11.5, TZ - 2.5, H2],
          [TX - 6.5, TZ - 2.5, H2],
          [TX - 11.5, TZ + 2.5, H2],
          [TX - 6.5, TZ + 2.5, H2],
          [TX + 5, TZ - 2, H1],
          [TX + 10.2, TZ - 2, H1],
          [TX + 5, TZ + 2.5, H1],
          [TX + 10.2, TZ + 2.5, H1]
        ]) {
          const leg = new THREE9.Mesh(new THREE9.CylinderGeometry(0.13, 0.17, lh + 0.3, 8), steel2);
          leg.position.set(lx, gy2 + (lh + 0.3) / 2, lz);
          leg.castShadow = hi;
          staticRoot.add(leg);
          colliders.push({ kind: "cylinder", cx: lx, cz: lz, y0: gy2, y1: gy2 + lh + 0.3, r: 0.19 });
        }
        for (const fx of [143, 148, 153, 156.5]) {
          const i = Math.round((fx - TX + 10 - 0.25) / 0.5);
          const sh = Math.max(0.5, 0.32 * (i + 1));
          const sup = new THREE9.Mesh(boxGeo, steel2);
          sup.scale.set(0.14, sh, 0.14);
          sup.position.set(fx, gy2 + sh / 2, TZ + 4.3);
          staticRoot.add(sup);
        }
        for (const fx of [152, 147, 142]) {
          const i = Math.round((TX + 9.5 - 0.25 - fx) / 0.5);
          const sh = H1 + Math.max(0.5, 0.32 * (i + 1));
          const sup = new THREE9.Mesh(boxGeo, steel2);
          sup.scale.set(0.14, sh, 0.14);
          sup.position.set(fx, gy2 + sh / 2, TZ - 3);
          staticRoot.add(sup);
        }
        {
          const wx = TX - 7, wz = TZ + 2;
          const pole = new THREE9.Mesh(new THREE9.CylinderGeometry(0.05, 0.06, 1.5, 8), whiteMat);
          pole.position.set(wx, gy2 + H2 + 0.75, wz);
          staticRoot.add(pole);
          const sock = new THREE9.Mesh(new THREE9.ConeGeometry(0.34, 2.1, 8, 1, true), lam(14181418));
          sock.rotation.z = -Math.PI / 2;
          sock.position.set(1.05, 0, 0);
          const hinge = new THREE9.Group();
          hinge.position.set(0.25, 0, 0);
          hinge.add(sock);
          for (const off of [-0.7, 0.25]) {
            const ring = new THREE9.Mesh(new THREE9.TorusGeometry(0.3, 0.04, 6, 10), lam(15262938));
            ring.rotation.y = Math.PI / 2;
            ring.position.set(1.05 + off, 0, 0);
            hinge.add(ring);
          }
          const wsGroup = new THREE9.Group();
          wsGroup.position.set(wx, gy2 + H2 + 1.45, wz);
          wsGroup.rotation.y = 0.9;
          wsGroup.add(hinge);
          scene2.add(wsGroup);
          parkAnim.towerSock = wsGroup;
          parkAnim.towerSockCone = hinge;
        }
        {
          const sx = TX - 9, sz = TZ + 11;
          const sand = new THREE9.Mesh(
            new THREE9.CircleGeometry(4.2, 22),
            applyWorldTexture(lam(14207136), loadPhotoTexture("sand_beach_diff.webp", makeConcreteTexture), 0.35, 0.8, "xz")
          );
          sand.rotation.x = -Math.PI / 2;
          sand.position.set(sx, gy2 + 0.05, sz);
          sand.receiveShadow = hi;
          staticRoot.add(sand);
          const bull = new THREE9.Mesh(new THREE9.CircleGeometry(1.5, 18), lam(15262932));
          bull.rotation.x = -Math.PI / 2;
          bull.position.set(sx, gy2 + 0.07, sz);
          staticRoot.add(bull);
          for (const [mxp, mzp] of [[sx - 4.5, sz - 2], [sx + 4.5, sz - 2]]) {
            const mat = new THREE9.Mesh(boxGeo, lam(13150314));
            mat.scale.set(2.4, 0.55, 1.6);
            mat.position.set(mxp, gy2 + 0.275, mzp);
            mat.castShadow = hi;
            mat.receiveShadow = hi;
            staticRoot.add(mat);
            colliders.push({ kind: "box", cx: mxp, cz: mzp, y0: gy2, y1: gy2 + 0.55, hx: 1.2, hz: 0.8 });
          }
        }
        {
          const px = TX - 11, pz = TZ + 6;
          const py = terrainHeight(px, pz);
          const pole = new THREE9.Mesh(new THREE9.CylinderGeometry(0.09, 0.11, 2.6, 8), steel2);
          pole.position.set(px, py + 1.3, pz);
          pole.castShadow = hi;
          staticRoot.add(pole);
          const panel = textPanel(3.6, 1.15, (gc, w, h) => {
            gc.fillStyle = "#2e5a8a";
            gc.fillRect(0, 0, w, h);
            gc.strokeStyle = "#ffe9a8";
            gc.lineWidth = 5;
            gc.strokeRect(7, 7, w - 14, h - 14);
            gc.fillStyle = "#ffe9a8";
            gc.font = "bold 30px Arial";
            gc.textAlign = "center";
            gc.textBaseline = "middle";
            gc.fillText("\u0412\u042B\u0428\u041A\u0410 \u0414\u0415\u0421\u0410\u041D\u0422\u0410 \xAB\u041F\u0420\u042B\u0416\u041E\u041A\xBB", w / 2, h / 2 - 14);
            gc.font = "bold 17px Arial";
            gc.fillStyle = "#ffffff";
            gc.fillText("\u041F\u0420\u042B\u0416\u041E\u041A \u041D\u0410 \u041C\u0418\u0428\u0415\u041D\u042C \xB7 \u041F\u0420\u041E\u0411\u0415\u041B \u2014 \u0424\u041B\u0410\u0420\u0415", w / 2, h / 2 + 18);
          });
          panel.position.set(px + 0.06, py + 2.25, pz);
          panel.rotation.y = -Math.PI / 2;
          staticRoot.add(panel);
          colliders.push({ kind: "box", cx: px, cz: pz, y0: py, y1: py + 2.6, hx: 0.15, hz: 0.15 });
        }
        lootSpots.push({ x: TX - 10.6, z: TZ - 1.6, y: gy2 + H2 + 0.3, tier: "mid", inside: false });
        lootSpots.push({ x: TX - 7.4, z: TZ - 1.8, y: gy2 + H2 + 0.12, tier: "mid", inside: false, guaranteed: true, forceId: "energy" });
        lootSpots.push({ x: TX + 6.2, z: TZ - 1.4, y: gy2 + H1 + 0.3, tier: "common", inside: false });
        lootSpots.push({ x: TX - 9.2, z: TZ - 1.9, y: gy2 + H2 + 0.12, tier: "mid", inside: false, guaranteed: true, forceId: "flare" });
        lootSpots.push({ x: TX - 8, z: TZ + 0.9, y: gy2 + H2 + 0.12, tier: "mid", inside: false, guaranteed: true, forceId: "flare", forceKind: "ammo" });
      }
      {
        const PGX = 133, PGZ = 466;
        const gyP = terrainHeight(PGX, PGZ);
        const bagM = lam(11049584);
        const bag2M = lam(9077086);
        const woodP = lam(8214584);
        const steelP = lam(5922660);
        for (const off of [-5, 0, 5]) {
          const bx = PGX + off, bz = PGZ + 0.6;
          for (let row = 0; row < 2; row++) {
            const bags = row === 0 ? 3 : 2;
            for (let i = 0; i < bags; i++) {
              const bag = new THREE9.Mesh(boxGeo, row === 0 ? bagM : bag2M);
              bag.scale.set(0.85, 0.28, 0.42);
              bag.position.set(bx + (i - (bags - 1) / 2) * 0.9 + (row === 1 ? 0.45 : 0), gyP + 0.14 + row * 0.28, bz + row * 0.46);
              bag.rotation.y = i % 2 ? 0.03 : -0.02;
              bag.castShadow = hi;
              bag.receiveShadow = hi;
              staticRoot.add(bag);
            }
          }
          colliders.push({ kind: "box", cx: bx, cz: bz + 0.25, y0: gyP, y1: gyP + 0.58, hx: 1.45, hz: 0.55 });
        }
        for (const [cx2, cz2] of [[PGX - 2.5, PGZ - 1.6], [PGX + 2.5, PGZ - 1.6]]) {
          const crate = new THREE9.Mesh(boxGeo, woodP);
          crate.scale.set(0.9, 0.5, 0.55);
          crate.position.set(cx2, gyP + 0.25, cz2);
          crate.castShadow = hi;
          crate.receiveShadow = hi;
          staticRoot.add(crate);
          colliders.push({ kind: "box", cx: cx2, cz: cz2, y0: gyP, y1: gyP + 0.5, hx: 0.45, hz: 0.28 });
        }
        for (const off of [-5, 0, 5]) {
          const tx = PGX + off, tz = PGZ + 22;
          const ty = terrainHeight(tx, tz);
          for (const [px2, pz2] of [[-0.55, 0], [0.55, 0]]) {
            const post = new THREE9.Mesh(boxGeo, woodP);
            post.scale.set(0.1, 2.2, 0.1);
            post.position.set(tx + px2, ty + 1.1, tz + pz2);
            post.castShadow = hi;
            staticRoot.add(post);
            colliders.push({ kind: "box", cx: tx + px2, cz: tz, y0: ty, y1: ty + 2.2, hx: 0.06, hz: 0.06 });
          }
          const board = textPanel(1.35, 1.6, (gc, w, h) => {
            gc.fillStyle = "#d9cdb0";
            gc.fillRect(0, 0, w, h);
            const cxr = w / 2, cyr = h / 2;
            for (const [r, col] of [[0.46, "#2a2a2a"], [0.32, "#c03028"], [0.19, "#2a2a2a"], [0.07, "#c03028"]]) {
              gc.fillStyle = col;
              gc.beginPath();
              gc.arc(cxr, cyr, Math.min(w, h) * r, 0, Math.PI * 2);
              gc.fill();
            }
            gc.fillStyle = "#2a2a2a";
            gc.font = "bold 13px Arial";
            gc.textAlign = "center";
            gc.fillText("\u0421\u0418\u0413\u041D\u0410\u041B\u042C\u041D\u042B\u0415 \u0423\u0427\u0415\u041D\u0418\u042F", w / 2, h - 8);
          });
          board.position.set(tx, ty + 1.55, tz);
          board.rotation.y = Math.PI;
          staticRoot.add(board);
        }
        {
          const mx = PGX + 12.5, mz = PGZ - 0.5;
          const my = terrainHeight(mx, mz);
          const mast = new THREE9.Mesh(new THREE9.CylinderGeometry(0.05, 0.08, 6.4, 8), woodP);
          mast.position.set(mx, my + 3.2, mz);
          mast.castShadow = hi;
          staticRoot.add(mast);
          colliders.push({ kind: "cylinder", cx: mx, cz: mz, y0: my, y1: my + 6.4, r: 0.12 });
          const flag = new THREE9.Mesh(new THREE9.BufferGeometry().setFromPoints([
            new THREE9.Vector3(0, 0, 0),
            new THREE9.Vector3(0, -0.5, 0),
            new THREE9.Vector3(1.2, -0.25, 0)
          ]), new THREE9.MeshBasicMaterial({ color: 12595240, side: THREE9.DoubleSide }));
          flag.position.set(mx + 0.04, my + 6.1, mz);
          staticRoot.add(flag);
        }
        {
          const sx = PGX, sz = PGZ - 4.2;
          const sy = terrainHeight(sx, sz);
          const pole = new THREE9.Mesh(new THREE9.CylinderGeometry(0.08, 0.1, 2.5, 8), steelP);
          pole.position.set(sx, sy + 1.25, sz);
          pole.castShadow = hi;
          staticRoot.add(pole);
          const panel = textPanel(3.5, 1.15, (gc, w, h) => {
            gc.fillStyle = "#8a3a20";
            gc.fillRect(0, 0, w, h);
            gc.strokeStyle = "#ffe0b0";
            gc.lineWidth = 5;
            gc.strokeRect(7, 7, w - 14, h - 14);
            gc.fillStyle = "#ffe0b0";
            gc.font = "bold 30px Arial";
            gc.textAlign = "center";
            gc.textBaseline = "middle";
            gc.fillText("\u041F\u041E\u041B\u0418\u0413\u041E\u041D \xAB\u0417\u0410\u0420\u041D\u0418\u0426\u0410\xBB", w / 2, h / 2 - 14);
            gc.font = "bold 17px Arial";
            gc.fillStyle = "#ffffff";
            gc.fillText("\u0421\u0418\u0413\u041D\u0410\u041B\u042C\u041D\u042B\u0419 \u041E\u0413\u041E\u041D\u042C \xB7 \u0420\u0410\u041A\u0415\u0422\u041E\u041C \u2014 \u0412 \u041D\u0415\u0411\u041E", w / 2, h / 2 + 18);
          });
          panel.position.set(sx, sy + 2.15, sz);
          panel.rotation.y = 0;
          staticRoot.add(panel);
          colliders.push({ kind: "box", cx: sx, cz: sz, y0: sy, y1: sy + 2.5, hx: 0.14, hz: 0.14 });
        }
        lootSpots.push({ x: PGX - 2.5, z: PGZ - 1.6, y: gyP + 0.52, tier: "common", inside: false });
        lootSpots.push({ x: PGX + 2.5, z: PGZ - 1.6, y: gyP + 0.52, tier: "common", inside: false, guaranteed: true, forceId: "flare", forceKind: "ammo" });
      }
      {
        const rx = 143, rz = 470.5;
        const ry = terrainHeight(rx, rz);
        const steel = lam(5922660);
        const wood = lam(8214584);
        for (const off of [-1.5, 1.5]) {
          const rail = new THREE9.Mesh(new THREE9.CylinderGeometry(0.05, 0.05, 3.6, 8), steel);
          rail.rotation.z = Math.PI / 2;
          rail.position.set(rx, ry + 0.55, rz + off);
          staticRoot.add(rail);
          for (const px of [-1.8, 0, 1.8]) {
            const post = new THREE9.Mesh(new THREE9.CylinderGeometry(0.045, 0.045, 0.62, 6), steel);
            post.position.set(rx + px, ry + 0.31, rz + off);
            staticRoot.add(post);
          }
        }
        for (const hOff of [0.55, 0.35]) {
          const cross = new THREE9.Mesh(boxGeo, steel);
          cross.scale.set(3.8, 0.08, 0.08);
          cross.position.set(rx, ry + hOff, rz);
          staticRoot.add(cross);
        }
        const panel = textPanel(1.9, 1, (gc, w, h) => {
          gc.fillStyle = "#3f6a30";
          gc.fillRect(0, 0, w, h);
          gc.strokeStyle = "#ffd84d";
          gc.lineWidth = 4;
          gc.strokeRect(4, 4, w - 8, h - 8);
          gc.fillStyle = "#ffffff";
          gc.font = "bold 15px Arial";
          gc.textAlign = "center";
          gc.textBaseline = "middle";
          gc.fillText("\u0412\u0415\u041B\u041E\u041F\u0420\u041E\u041A\u0410\u0422", w / 2, h / 2 - 9);
          gc.fillStyle = "#ffd84d";
          gc.fillText("\xAB\u0421\u0422\u0420\u0415\u041B\u0410\xBB", w / 2, h / 2 + 11);
        });
        panel.position.set(rx, ry + 1.75, rz - 1.6);
        staticRoot.add(panel);
        const back = new THREE9.Mesh(new THREE9.PlaneGeometry(1.9, 1), lam(3361068));
        back.position.set(rx, ry + 1.75, rz - 1.65);
        back.rotation.y = Math.PI;
        staticRoot.add(back);
        const pole = new THREE9.Mesh(new THREE9.CylinderGeometry(0.08, 0.08, 1.2, 6), wood);
        pole.position.set(rx, ry + 0.6, rz - 2.05);
        staticRoot.add(pole);
      }
      {
        const bx = PARK.boothX, bz = PARK.boothZ;
        const gyB = meshHeight(bx, bz) - 0.05;
        V46_DEBUG.boothY = gyB;
        const body = new THREE9.Mesh(new THREE9.BoxGeometry(2.4, 2.5, 2.4), lam(13222578));
        body.position.set(bx, gyB + 1.25, bz);
        body.castShadow = hi;
        body.receiveShadow = hi;
        staticRoot.add(body);
        const roofB = new THREE9.Mesh(new THREE9.BoxGeometry(2.9, 0.18, 2.9), redMat);
        roofB.position.set(bx, gyB + 2.6, bz);
        roofB.castShadow = hi;
        staticRoot.add(roofB);
        const win = new THREE9.Mesh(new THREE9.BoxGeometry(1.3, 0.8, 0.06), lam(1975854));
        win.position.set(bx - 0.72, gyB + 1.5, bz);
        win.rotation.y = Math.PI / 2;
        staticRoot.add(win);
        const awn = new THREE9.Mesh(
          new THREE9.BoxGeometry(1.2, 0.1, 0.9),
          applyWorldTexture(lam(13157560), loadPhotoTexture("tarp_diff.webp", makePlasterTexture), 0.8, 0.75)
        );
        awn.position.set(bx - 1.35, gyB + 2.12, bz);
        awn.rotation.z = 0.3;
        staticRoot.add(awn);
        colliders.push({ kind: "box", cx: bx, cz: bz, y0: gyB, y1: gyB + 2.5, hx: 1.2, hz: 1.2 });
        lootSpots.push({ x: bx, z: bz, y: gyB + 0.55, tier: "mid", inside: false });
        const kiosk = (kx, kz) => {
          const kb = new THREE9.Mesh(new THREE9.BoxGeometry(3.2, 2.3, 2.2), lam(12562068));
          kb.position.set(kx, gy + 1.15, kz);
          kb.castShadow = hi;
          kb.receiveShadow = hi;
          staticRoot.add(kb);
          const counter = new THREE9.Mesh(new THREE9.BoxGeometry(2.4, 0.5, 0.5), woodMat);
          counter.position.set(kx, gy + 1, kz + 1.25);
          staticRoot.add(counter);
          const awn2 = new THREE9.Mesh(new THREE9.BoxGeometry(3.6, 0.12, 1.5), redMat);
          awn2.position.set(kx, gy + 2.5, kz + 0.55);
          awn2.rotation.x = -0.22;
          awn2.castShadow = hi;
          staticRoot.add(awn2);
          for (const sx3 of [-1.55, 1.55]) {
            const awnY = gy + 2.5 - 1.25 * Math.sin(0.22);
            const post2 = new THREE9.Mesh(boxGeo, woodMat);
            post2.scale.set(0.07, awnY - gy, 0.07);
            post2.position.set(kx + sx3, gy + (awnY - gy) / 2, kz + 1.22);
            staticRoot.add(post2);
          }
          colliders.push({ kind: "box", cx: kx, cz: kz, y0: gy, y1: gy + 2.3, hx: 1.6, hz: 1.1 });
          lootSpots.push({ x: kx, z: kz + 0.5, y: gy + 0.55, tier: "common", inside: false });
        };
        kiosk(PARK.kiosk1X, PARK.kiosk1Z);
        kiosk(PARK.kiosk2X, PARK.kiosk2Z);
      }
      {
        const zh = TOWNS_LAYOUT[3];
        const dx = zh.x - PARK.x, dz = zh.z - PARK.z;
        const len = Math.hypot(dx, dz);
        const ux = dx / len, uz = dz / len;
        const px = PARK.x + ux * 28, pz = PARK.z + uz * 28;
        const py = terrainHeight(px, pz);
        const rotY = Math.atan2(uz, ux);
        const g2 = new THREE9.Group();
        g2.position.set(px, py, pz);
        g2.rotation.y = rotY;
        for (const sgn of [-1, 1]) {
          const pillar = new THREE9.Mesh(new THREE9.BoxGeometry(0.7, 5.2, 0.7), whiteMat);
          pillar.position.set(0, 2.6, sgn * 6.3);
          pillar.castShadow = hi;
          g2.add(pillar);
          const cap = new THREE9.Mesh(new THREE9.BoxGeometry(0.95, 0.35, 0.95), redMat);
          cap.position.set(0, 5.35, sgn * 6.3);
          g2.add(cap);
          const pcx = px + Math.sin(rotY) * sgn * 6.3, pcz = pz + Math.cos(rotY) * sgn * 6.3;
          colliders.push({ kind: "box", cx: pcx, cz: pcz, y0: py, y1: py + 5.2, hx: 0.45, hz: 0.45 });
        }
        const beam = new THREE9.Mesh(new THREE9.BoxGeometry(0.8, 1, 13.5), redMat);
        beam.position.set(0, 5, 0);
        beam.castShadow = hi;
        g2.add(beam);
        const panel = textPanel(6.4, 1.5, (gc, w, h) => {
          gc.fillStyle = "#b03028";
          gc.fillRect(0, 0, w, h);
          gc.strokeStyle = "#ffe9a8";
          gc.lineWidth = 6;
          gc.strokeRect(8, 8, w - 16, h - 16);
          gc.fillStyle = "#ffe9a8";
          gc.font = "bold 34px Arial";
          gc.textAlign = "center";
          gc.textBaseline = "middle";
          gc.fillText("\u041F\u0410\u0420\u041A \xAB\u041B\u0423\u0427\xBB", w / 2, h / 2 - 18);
          gc.font = "bold 18px Arial";
          gc.fillStyle = "#ffffff";
          gc.fillText("\u041E\u0421\u041D. 1961", w / 2, h / 2 + 22);
        });
        panel.position.set(0.45, 5, 0);
        panel.rotation.y = Math.PI / 2;
        g2.add(panel);
        staticRoot.add(g2);
      }
      {
        const roadA = Math.atan2(TOWNS_LAYOUT[3].z - PARK.z, TOWNS_LAYOUT[3].x - PARK.x);
        const hedgeMat = lam(4876858);
        for (let k = 0; k < 16; k++) {
          const a = k * Math.PI / 8 + Math.PI / 16;
          let da = Math.abs(a - roadA);
          if (da > Math.PI) da = Math.PI * 2 - da;
          const hx = PARK.x + Math.cos(a) * PARK.hedgeR;
          const hz = PARK.z + Math.sin(a) * PARK.hedgeR;
          if (Math.hypot(hx - PARK.jumpTowerX, hz - PARK.jumpTowerZ) < 15) continue;
          if (da < 0.42) continue;
          const hy = terrainHeight(hx, hz) - 0.06;
          const hedge = new THREE9.Mesh(new THREE9.BoxGeometry(17.5, 1, 1.1), hedgeMat);
          hedge.position.set(hx, hy + 0.5, hz);
          hedge.rotation.y = -a + Math.PI / 2;
          hedge.castShadow = hi;
          hedge.receiveShadow = hi;
          staticRoot.add(hedge);
          for (const tt of [-0.4, -0.24, -0.08, 0.08, 0.24, 0.4]) {
            colliders.push({
              kind: "box",
              cx: hx + -Math.sin(a) * 17.5 * tt,
              cz: hz + Math.cos(a) * 17.5 * tt,
              y0: hy,
              y1: hy + 1,
              hx: 1.3,
              hz: 1.3
            });
          }
        }
        const topMat = lam(4155952);
        for (const [tx, tz] of [[PARK.x + 38, PARK.z - 18], [PARK.x + 38, PARK.z + 14], [PARK.x + 20, PARK.z - 34], [PARK.x + 16, PARK.z + 34]]) {
          const ty = terrainHeight(tx, tz);
          const stem = new THREE9.Mesh(new THREE9.CylinderGeometry(0.12, 0.14, 1.1, 8), woodMat);
          stem.position.set(tx, ty + 0.55, tz);
          staticRoot.add(stem);
          const ball = new THREE9.Mesh(new THREE9.SphereGeometry(0.85, 12, 10), topMat);
          ball.position.set(tx, ty + 1.7, tz);
          ball.castShadow = hi;
          staticRoot.add(ball);
          colliders.push({ kind: "cylinder", cx: tx, cz: tz, y0: ty, y1: ty + 2.4, r: 0.5 });
        }
      }
      {
        const zh = TOWNS_LAYOUT[3];
        const dx = zh.x - PARK.x, dz = zh.z - PARK.z;
        const len = Math.hypot(dx, dz);
        const ux = dx / len, uz = dz / len;
        const lampSpotsPark = [
          [PARK.x + ux * 14 - uz * 6, PARK.z + uz * 14 + ux * 6],
          [PARK.x + ux * 28 + uz * 6, PARK.z + uz * 28 - ux * 6],
          [PARK.x + ux * 42 - uz * 6, PARK.z + uz * 42 + ux * 6],
          [PARK.x - 4, PARK.z + 6],
          [PARK.x + 6, PARK.z + 20],
          [PARK.x - 10, PARK.z - 2]
        ];
        for (const [lx, lz] of lampSpotsPark) {
          const ly = terrainHeight(lx, lz);
          const pole = new THREE9.Mesh(new THREE9.CylinderGeometry(0.06, 0.09, 3.1, 8), darkMat);
          pole.position.set(lx, ly + 1.55, lz);
          pole.castShadow = hi;
          staticRoot.add(pole);
          const globeMat = new THREE9.MeshLambertMaterial({ color: 9078138 });
          const globe = new THREE9.Mesh(new THREE9.SphereGeometry(0.26, 10, 8), globeMat);
          globe.position.set(lx, ly + 3.25, lz);
          staticRoot.add(globe);
          lampGlowMats.push(globeMat);
          lampSpots.push({ x: lx, z: lz, y: ly + 3.25 });
          colliders.push({ kind: "cylinder", cx: lx, cz: lz, y0: ly, y1: ly + 3.1, r: 0.16 });
        }
      }
      {
        for (const [bx, bz, ry] of [
          [PARK.x - 9, PARK.z + 10, Math.PI / 2],
          [PARK.x + 9, PARK.z + 12, -Math.PI / 2],
          [PARK.x - 2, PARK.z + 18, 0]
        ]) {
          if (NEW_PROPS) {
            benchSpot(bx, gy, bz, ry, gy, gy + 0.55, 1.15, 0.3);
            continue;
          }
          const bench = new THREE9.Mesh(new THREE9.BoxGeometry(2.2, 0.12, 0.55), woodMat);
          bench.position.set(bx, gy + 0.5, bz);
          bench.rotation.y = ry;
          bench.castShadow = hi;
          staticRoot.add(bench);
          for (const sgn of [-0.9, 0.9]) {
            const leg = new THREE9.Mesh(new THREE9.BoxGeometry(0.14, 0.45, 0.5), darkMat);
            leg.position.set(bx + Math.cos(ry) * sgn, gy + 0.23, bz - Math.sin(ry) * sgn);
            staticRoot.add(leg);
          }
          colliders.push({ kind: "box", cx: bx, cz: bz, y0: gy, y1: gy + 0.55, hx: 1.15, hz: 0.3 });
        }
      }
      {
        const fx = PARK.x, fz = PARK.plazaZ;
        const fy = terrainHeight(fx, fz);
        const stoneMat = whiteMat;
        const waterMat2 = new THREE9.MeshLambertMaterial({
          color: isWinter() ? 11784159 : 5936312,
          transparent: !isWinter(),
          opacity: 0.82
        });
        const basin = new THREE9.Mesh(new THREE9.CylinderGeometry(PARK.fountainR, PARK.fountainR + 0.2, 0.78, 20), stoneMat);
        basin.position.set(fx, fy + 0.39, fz);
        basin.castShadow = hi;
        basin.receiveShadow = hi;
        staticRoot.add(basin);
        const water = new THREE9.Mesh(new THREE9.CylinderGeometry(PARK.fountainR - 0.28, PARK.fountainR - 0.28, 0.06, 20), waterMat2);
        water.position.set(fx, fy + 0.66, fz);
        staticRoot.add(water);
        const pedestal = new THREE9.Mesh(new THREE9.CylinderGeometry(0.34, 0.44, 1.35, 12), stoneMat);
        pedestal.position.set(fx, fy + 0.7, fz);
        pedestal.castShadow = hi;
        staticRoot.add(pedestal);
        const bowl = new THREE9.Mesh(new THREE9.CylinderGeometry(1, 0.78, 0.24, 14), stoneMat);
        bowl.position.set(fx, fy + 1.42, fz);
        bowl.castShadow = hi;
        staticRoot.add(bowl);
        const bowlWater = new THREE9.Mesh(new THREE9.CylinderGeometry(0.88, 0.88, 0.05, 14), waterMat2);
        bowlWater.position.set(fx, fy + 1.55, fz);
        staticRoot.add(bowlWater);
        const jetGeo = new THREE9.ConeGeometry(0.3, 1.75, 10);
        jetGeo.translate(0, 0.875, 0);
        const jet = new THREE9.Mesh(jetGeo, waterMat2);
        jet.position.set(fx, fy + 1.58, fz);
        jet.visible = !isWinter();
        scene2.add(jet);
        parkAnim.jet = jet;
        for (let k = 0; k < 8; k++) {
          const a = k * Math.PI / 4;
          const spout = new THREE9.Mesh(new THREE9.ConeGeometry(0.05, 0.5, 6), waterMat2);
          spout.position.set(fx + Math.cos(a) * 0.82, fy + 1.32, fz + Math.sin(a) * 0.82);
          spout.rotation.x = Math.PI + 0.6 * Math.sin(a);
          spout.rotation.z = 0.6 * Math.cos(a);
          staticRoot.add(spout);
        }
        colliders.push({ kind: "cylinder", cx: fx, cz: fz, y0: fy, y1: fy + 0.82, r: PARK.fountainR + 0.1 });
        colliders.push({ kind: "cylinder", cx: fx, cz: fz, y0: fy, y1: fy + 1.55, r: 0.55 });
      }
      {
        const soilMat = lam(4864038);
        const flowerCols = [14170168, 15255602, 15235760, 15790304, 14182432];
        const spots = [
          [135, 504],
          // южнее развилки к качелям (аллея на (128,500)→(147,502) — ≥3.2 м)
          [109, 496],
          // у аллеи к карусели
          [124, 504],
          // южный край плазы (у фонтана)
          [97, 515],
          // у ларьков
          [146, 486],
          // подход к качелям с востока
          [85, 478]
          // северо-запад, к ТИРу
        ];
        for (const [bx2, bz2] of spots) {
          const by = terrainHeight(bx2, bz2);
          const rim = new THREE9.Mesh(new THREE9.CylinderGeometry(1.15, 1.22, 0.28, 12), woodMat);
          rim.position.set(bx2, by + 0.14, bz2);
          rim.castShadow = hi;
          rim.receiveShadow = hi;
          staticRoot.add(rim);
          const soil = new THREE9.Mesh(new THREE9.CylinderGeometry(1.05, 1.05, 0.08, 12), soilMat);
          soil.position.set(bx2, by + 0.3, bz2);
          staticRoot.add(soil);
          for (let f = 0; f < 10; f++) {
            const fa = f * Math.PI * 2 / 10 + (bx2 + bz2) * 0.13;
            const fr = 0.3 + f % 3 * 0.28;
            const flower = new THREE9.Mesh(
              new THREE9.SphereGeometry(0.1, 8, 6),
              lam(flowerCols[(f + bx2) % flowerCols.length])
            );
            flower.position.set(bx2 + Math.cos(fa) * fr, by + 0.42 + f % 2 * 0.06, bz2 + Math.sin(fa) * fr);
            staticRoot.add(flower);
          }
        }
      }
      {
        const zh = TOWNS_LAYOUT[3];
        const dx = zh.x - PARK.x, dz = zh.z - PARK.z;
        const len = Math.hypot(dx, dz);
        const ux = dx / len, uz = dz / len;
        const px = PARK.x + ux * 28, pz = PARK.z + uz * 28;
        const py = terrainHeight(px, pz);
        const rotY = Math.atan2(uz, ux);
        const balloons = new THREE9.Group();
        balloons.position.set(px, py, pz);
        balloons.rotation.y = rotY;
        const balloonCols = [14170168, 3700952, 15255602, 4169808, 15235760, 15790320];
        const stringMat = new THREE9.MeshBasicMaterial({ color: 14210248 });
        for (let b = 0; b < 6; b++) {
          const bg = new THREE9.Group();
          const bx3 = (b % 3 - 1) * 0.95;
          const bz3 = (b < 3 ? -1 : 1) * 0.8;
          const bh = 6.6 + b % 3 * 0.85;
          const balloon = new THREE9.Mesh(
            new THREE9.SphereGeometry(0.42, 12, 10),
            lam(balloonCols[b])
          );
          balloon.scale.y = 1.18;
          balloon.position.set(bx3, bh, bz3);
          bg.add(balloon);
          const sLen = bh - 5.5;
          const str = new THREE9.Mesh(new THREE9.CylinderGeometry(0.012, 0.012, sLen, 4), stringMat);
          str.position.set(bx3, 5.5 + sLen / 2, bz3);
          bg.add(str);
          bg.userData.baseY = bh;
          balloons.add(bg);
        }
        scene2.add(balloons);
        parkAnim.balloons = balloons;
      }
      lootSpots.push({ x: TIR.x - 2.4, z: TIR.z + 0.9, y: gy + 0.55, tier: "common", inside: false });
      lootSpots.push({ x: TIR.x + 2.4, z: TIR.z + 0.9, y: gy + 0.55, tier: "common", inside: false });
    }
  }
  {
    const entX = -639, entZ = 477;
    const baseY = meshHeight(entX, entZ);
    const STEPS = 3;
    const deckY = baseY + 0.32 * STEPS + 0.02;
    const headX = entX - 21;
    V46_DEBUG.pierDeckY = deckY;
    const pierMat = lam(9073746);
    const pileMat = lam(6048308);
    addStairs(entX + 1.5, entZ, baseY, STEPS, "w");
    for (let px = entX - 1.75; px > headX + 1.6; px -= 3.5) {
      const deck = new THREE9.Mesh(boxGeo, pierMat);
      deck.scale.set(3.5, 0.16, 2.2);
      deck.position.set(px, deckY - 0.08, entZ);
      deck.castShadow = hi;
      deck.receiveShadow = hi;
      staticRoot.add(deck);
      colliders.push({ kind: "box", cx: px, cz: entZ, y0: deckY - 0.16, y1: deckY, hx: 1.75, hz: 1.1 });
      for (const side of [-1, 1]) {
        const bed = meshHeight(px, entZ + side * 1.05);
        const pile = new THREE9.Mesh(new THREE9.CylinderGeometry(0.14, 0.16, 1, 8), pileMat);
        pile.scale.y = Math.max(0.8, deckY - bed + 0.5);
        pile.position.set(px, (deckY + Math.min(bed, deckY)) / 2 - 0.15, entZ + side * 1.05);
        pile.castShadow = hi;
        staticRoot.add(pile);
      }
    }
    const head = new THREE9.Mesh(boxGeo, pierMat);
    head.scale.set(3.2, 0.18, 3.2);
    head.position.set(headX, deckY - 0.09, entZ);
    head.castShadow = hi;
    head.receiveShadow = hi;
    staticRoot.add(head);
    colliders.push({ kind: "box", cx: headX, cz: entZ, y0: deckY - 0.18, y1: deckY, hx: 1.6, hz: 1.6 });
    for (const [dx2, dz2] of [[-1.25, -1.25], [1.25, -1.25], [-1.25, 1.25], [1.25, 1.25]]) {
      const bed = meshHeight(headX + dx2, entZ + dz2);
      const pile = new THREE9.Mesh(new THREE9.CylinderGeometry(0.15, 0.17, 1, 8), pileMat);
      pile.scale.y = Math.max(1, deckY - bed + 0.6);
      pile.position.set(headX + dx2, (deckY + Math.min(bed, deckY)) / 2 - 0.2, entZ + dz2);
      staticRoot.add(pile);
    }
    for (const side of [-1, 1]) {
      for (let px = entX - 1; px > headX + 1.7; px -= 3.5) {
        const post = new THREE9.Mesh(boxGeo, pileMat);
        post.scale.set(0.09, 0.9, 0.09);
        post.position.set(px, deckY + 0.45, entZ + side * 1.02);
        staticRoot.add(post);
      }
      const rail = new THREE9.Mesh(boxGeo, pileMat);
      rail.scale.set(entX - headX - 2.5, 0.07, 0.07);
      rail.position.set((entX + headX) / 2, deckY + 0.9, entZ + side * 1.02);
      staticRoot.add(rail);
      colliders.push({ kind: "box", cx: (entX + headX) / 2, cz: entZ + side * 1.02, y0: deckY, y1: deckY + 0.95, hx: (entX - headX - 2.5) / 2, hz: 0.06 });
    }
    lootSpots.push({ x: entX - 6, z: entZ + 0.6, y: deckY + 0.25, tier: "common", inside: false });
    FISHING_SPOTS.push({ name: "\u0420\u042B\u0411\u0410\u0426\u041A\u0418\u0419 \u041F\u0418\u0420\u0421 \xAB\u041A\u0410\u041C\u0415\u041D\u041A\u0410\xBB", x: headX + 0.4, z: entZ, y: deckY + 0.01, yaw: -Math.PI / 2 + 0.5, pier: true });
    BOAT_SPOTS.push({ x: -667, z: 477, yaw: -Math.PI / 2 });
  }
  {
    const sandMat = lam(14075030);
    const rockMat2 = lam(7301734);
    const darkRock = lam(5854287);
    const woodMat3 = lam(7230006);
    const netMat = lam(3951164);
    const rockGeo2 = new THREE9.DodecahedronGeometry(1, 0);
    const sandGeo = new THREE9.CylinderGeometry(1, 1.15, 1, 12);
    for (let ii = 0; ii < ISLETS.length; ii++) {
      const isl = ISLETS[ii];
      const topY = terrainHeight(isl.x, isl.z);
      const cap = new THREE9.Mesh(sandGeo, sandMat);
      cap.scale.set(isl.r * 0.62, 0.5, isl.r * 0.62);
      cap.position.set(isl.x, topY - 0.06, isl.z);
      cap.receiveShadow = hi;
      staticRoot.add(cap);
      const nRocks = 7 + ii * 2;
      for (let ri = 0; ri < nRocks; ri++) {
        const ang = ri / nRocks * Math.PI * 2 + ii * 0.7;
        const rr = isl.r * (0.72 + (ri * 37 + ii * 11) % 23 / 23 * 0.26);
        const rx = isl.x + Math.cos(ang) * rr;
        const rz = isl.z + Math.sin(ang) * rr;
        const rh = terrainHeight(rx, rz);
        if (rh < 0.25) continue;
        const s = 0.9 + (ri * 53 + ii * 29) % 17 / 17 * 1.6;
        const flatY = 0.55 + (ri * 13 + ii * 7) % 40 / 40 * 0.4;
        const rock = new THREE9.Mesh(rockGeo2, ri % 3 === 0 ? darkRock : rockMat2);
        rock.scale.set(s, s * flatY, s * (0.85 + ri * 19 % 30 / 30 * 0.3));
        rock.rotation.y = ang + ri;
        rock.rotation.x = (ri * 29 + ii * 3) % 31 / 31 * 0.32 - 0.16;
        rock.rotation.z = (ri * 11 + ii * 17) % 23 / 23 * 0.32 - 0.16;
        rock.position.set(rx, rh + 0.35 * s * flatY, rz);
        rock.castShadow = hi;
        rock.receiveShadow = hi;
        staticRoot.add(rock);
        if (s > 1.5) colliders.push({ kind: "cylinder", cx: rx, cz: rz, y0: rh, y1: rh + s * flatY * 0.9, r: s * 0.85 });
      }
      if (ii === 2) lootSpots.push({ x: isl.x + 1.5, z: isl.z - 0.9, y: topY + 0.25, tier: isl.tier, inside: false, guaranteed: true });
      else lootSpots.push({ x: isl.x, z: isl.z, y: topY + 0.25, tier: isl.tier, inside: false, guaranteed: true });
    }
    {
      const isl = ISLETS[0];
      for (const [ox, oz, s] of [[-6.5, 4.5, 1.15], [7.5, -3.5, 0.9]]) {
        const px = isl.x + ox, pz = isl.z + oz;
        const py = terrainHeight(px, pz);
        colliders.push({ kind: "cylinder", cx: px, cz: pz, y0: py, y1: py + 4 * s, r: 0.4 });
      }
      const wx = isl.x + 2, wz = isl.z + 7.5;
      const wy = terrainHeight(wx, wz);
      const hull = new THREE9.Mesh(new THREE9.CylinderGeometry(0.62, 0.62, 3.4, 8, 1, false, 0, Math.PI), woodMat3);
      hull.rotation.z = Math.PI / 2;
      hull.rotation.y = 0.6;
      hull.position.set(wx, wy + 0.52, wz);
      hull.castShadow = hi;
      staticRoot.add(hull);
      const keel = new THREE9.Mesh(new THREE9.BoxGeometry(3.3, 0.12, 0.14), woodMat3);
      keel.rotation.y = 0.6 + Math.PI / 2;
      keel.position.set(wx, wy + 1.14, wz);
      staticRoot.add(keel);
      colliders.push({ kind: "box", cx: wx, cz: wz, y0: wy, y1: wy + 1.15, hx: 1.7, hz: 0.75 });
    }
    {
      const isl = ISLETS[2];
      const topY = terrainHeight(isl.x, isl.z);
      const crate = new THREE9.Mesh(boxGeo, lam(4870976));
      crate.scale.set(1.6, 0.9, 0.9);
      crate.position.set(isl.x, topY + 0.45, isl.z);
      crate.castShadow = hi;
      staticRoot.add(crate);
      colliders.push({ kind: "box", cx: isl.x, cz: isl.z, y0: topY, y1: topY + 0.9, hx: 0.8, hz: 0.45 });
      const net = new THREE9.Mesh(new THREE9.CylinderGeometry(1.5, 1.5, 2.6, 10, 1, true, 0, Math.PI * 0.85), netMat);
      net.rotation.z = Math.PI / 2;
      net.rotation.y = 0.3;
      net.position.set(isl.x, topY + 0.75, isl.z);
      net.material = new THREE9.MeshLambertMaterial({ color: 3951164, transparent: true, opacity: 0.85 });
      staticRoot.add(net);
      lootSpots.push({ x: isl.x - 1.9, z: isl.z + 1.2, y: topY + 0.25, tier: "mid", inside: false, guaranteed: true });
    }
    {
      const isl = ISLETS[1];
      const topY = terrainHeight(isl.x, isl.z);
      const mast = new THREE9.Mesh(new THREE9.CylinderGeometry(0.06, 0.09, 3.1, 6), lam(12103844));
      mast.position.set(isl.x, topY + 1.55, isl.z);
      mast.castShadow = hi;
      staticRoot.add(mast);
      const mark = new THREE9.Mesh(new THREE9.ConeGeometry(0.3, 0.5, 6), lam(13647920));
      mark.position.set(isl.x, topY + 3.3, isl.z);
      staticRoot.add(mark);
      colliders.push({ kind: "cylinder", cx: isl.x, cz: isl.z, y0: topY, y1: topY + 3, r: 0.2 });
    }
  }
  {
    const pr = towns.find((t) => t.kind === "prison");
    if (pr) {
      const gy = PRISON.baseH;
      const P = (dx, dz) => [PRISON.x + dx, PRISON.z + dz];
      const wallMat = lam(10131084);
      const wallMat2 = lam(9144190);
      const slabMat = lam(9407622);
      const lineMat = lam(14210248);
      const steelMat = lam(4869973);
      const barMat = lam(3159098);
      const woodMat = lam(6967864);
      const rustMat = lam(7227954);
      const roofMat = lam(5922404);
      const glassMat = lam(9414836, { transparent: true, opacity: 0.42 });
      {
        const [px, pz] = P(-10, -5);
        const slab2 = new THREE9.Mesh(boxGeo, slabMat);
        slab2.scale.set(22, 0.14, 16);
        slab2.position.set(px, gy + 0.07, pz);
        slab2.receiveShadow = hi;
        staticRoot.add(slab2);
        colliders.push({ kind: "box", cx: px, cz: pz, y0: gy, y1: gy + 0.14, hx: 11, hz: 8 });
        for (const [lx, lz, lw, ld] of [
          [-10, -12.6, 21, 0.14],
          [-10, 2.6, 21, 0.14],
          [-20.4, -5, 0.14, 15],
          [0.4, -5, 0.14, 15]
        ]) {
          const [mx, mz] = P(lx, lz);
          const strip = new THREE9.Mesh(boxGeo, lineMat);
          strip.scale.set(lw, 0.02, ld);
          strip.position.set(mx, gy + 0.15, mz);
          staticRoot.add(strip);
        }
      }
      {
        const [fx, fz] = P(-10, -5);
        const mast = new THREE9.Mesh(new THREE9.CylinderGeometry(0.07, 0.1, 8.5, 8), steelMat);
        mast.position.set(fx, gy + 4.25, fz);
        mast.castShadow = hi;
        staticRoot.add(mast);
        colliders.push({ kind: "cylinder", cx: fx, cz: fz, y0: gy, y1: gy + 8.5, r: 0.12 });
        const flag = new THREE9.Mesh(new THREE9.PlaneGeometry(1.9, 1.1), lam(9080726, { side: THREE9.DoubleSide }));
        flag.position.set(fx + 0.98, gy + 7.7, fz);
        staticRoot.add(flag);
        const band = new THREE9.Mesh(new THREE9.PlaneGeometry(1.9, 0.28), lam(3489864, { side: THREE9.DoubleSide }));
        band.position.set(fx + 0.98, gy + 7.45, fz);
        staticRoot.add(band);
      }
      {
        const H = PRISON.wallH, T = PRISON.wallT;
        const segs = [
          // северная стена: 2 сегмента вокруг проёма ворот (x=0)
          [-(PRISON.halfX - PRISON.gateW / 2) / 2 - PRISON.gateW / 2, -PRISON.halfZ, PRISON.halfX - PRISON.gateW / 2, 0],
          [(PRISON.halfX - PRISON.gateW / 2) / 2 + PRISON.gateW / 2, -PRISON.halfZ, PRISON.halfX - PRISON.gateW / 2, 0],
          // южная (сплошная)
          [0, PRISON.halfZ, PRISON.halfX * 2, 0],
          // западная / восточная (между северной и южной)
          [-PRISON.halfX, 0, 0, PRISON.halfZ * 2 - T * 2],
          [PRISON.halfX, 0, 0, PRISON.halfZ * 2 - T * 2]
        ];
        for (const [lx, lz, sw, sd] of segs) {
          const [wx, wz] = P(lx, lz);
          const wall = new THREE9.Mesh(boxGeo, wallMat);
          wall.scale.set(sw || T, H, sd || T);
          wall.position.set(wx, gy + H / 2, wz);
          wall.castShadow = hi;
          wall.receiveShadow = hi;
          staticRoot.add(wall);
          colliders.push({ kind: "box", cx: wx, cz: wz, y0: gy, y1: gy + H, hx: sw ? sw / 2 : T / 2, hz: sd ? sd / 2 : T / 2 });
        }
        for (const [lx, lz, sw, sd] of [
          [0, -PRISON.halfZ, PRISON.halfX * 2 - 2, 0],
          [0, PRISON.halfZ, PRISON.halfX * 2 - 2, 0],
          [-PRISON.halfX, 0, 0, PRISON.halfZ * 2 - 2],
          [PRISON.halfX, 0, 0, PRISON.halfZ * 2 - 2]
        ]) {
          const [wx, wz] = P(lx, lz);
          const plinth = new THREE9.Mesh(boxGeo, wallMat2);
          plinth.scale.set(sw ? sw : 0.8, 0.7, sd ? sd : 0.8);
          plinth.position.set(wx, gy + 0.35, wz);
          staticRoot.add(plinth);
        }
        for (const side of [-1, 1]) {
          for (let lx = -24; lx <= 24; lx += 8) {
            const [wx, wz] = P(lx, side * (PRISON.halfZ + 0.45));
            const pil = new THREE9.Mesh(boxGeo, wallMat2);
            pil.scale.set(0.7, H + 0.4, 0.7);
            pil.position.set(wx, gy + (H + 0.4) / 2, wz);
            pil.castShadow = hi;
            staticRoot.add(pil);
          }
        }
        const armMat = lam(3817284);
        const coilRuns = [
          // [lx1, lz1, lx2, lz2] — вдоль стены, минуя проём ворот
          [-PRISON.halfX, -PRISON.halfZ, -PRISON.gateW / 2 - 0.3, -PRISON.halfZ],
          [PRISON.gateW / 2 + 0.3, -PRISON.halfZ, PRISON.halfX, -PRISON.halfZ],
          [-PRISON.halfX, PRISON.halfZ, PRISON.halfX, PRISON.halfZ],
          [-PRISON.halfX, -PRISON.halfZ, -PRISON.halfX, PRISON.halfZ],
          [PRISON.halfX, -PRISON.halfZ, PRISON.halfX, PRISON.halfZ]
        ];
        for (const [x1, z1, x2, z2] of coilRuns) {
          const len = Math.hypot(x2 - x1, z2 - z1);
          const ux = (x2 - x1) / len, uz = (z2 - z1) / len;
          const [wx, wz] = P((x1 + x2) / 2, (z1 + z2) / 2);
          PRISON_WIRE.push({
            x: wx,
            z: wz,
            y: gy + H,
            sx: len,
            dir: [ux, 0, uz]
          });
          const n = Math.max(2, Math.floor(len / 2.1));
          for (let i = 0; i <= n; i++) {
            const lx = x1 + ux * (len * i / n), lz = z1 + uz * (len * i / n);
            const [ax, az] = P(lx, lz);
            const arm = new THREE9.Mesh(boxGeo, armMat);
            arm.scale.set(Math.abs(ux) > Math.abs(uz) ? 0.06 : 0.75, 0.06, Math.abs(ux) > Math.abs(uz) ? 0.75 : 0.06);
            arm.position.set(ax, gy + H + 0.28, az);
            staticRoot.add(arm);
            const post = new THREE9.Mesh(boxGeo, armMat);
            post.scale.set(0.06, 0.62, 0.06);
            post.position.set(ax, gy + H + 0.3, az);
            staticRoot.add(post);
          }
        }
        {
          const g = new THREE9.Group();
          const [gx, gz] = P(0, -PRISON.halfZ);
          g.position.set(gx, gy, gz);
          const panel = textPanel(3.4, 1.1, (gc, w, h) => {
            gc.fillStyle = "#2e3438";
            gc.fillRect(0, 0, w, h);
            gc.strokeStyle = "#d8d4c8";
            gc.lineWidth = 4;
            gc.strokeRect(5, 5, w - 10, h - 10);
            gc.fillStyle = "#d8d4c8";
            gc.font = "bold 22px Arial";
            gc.textAlign = "center";
            gc.fillText("\u0418\u0422\u041A-9 \xAB\u042E\u0416\u041D\u0410\u042F\xBB", w / 2, h / 2 + 8);
          });
          panel.position.set(0, H - 0.7, 0.29);
          g.add(panel);
          staticRoot.add(g);
          const leaf = new THREE9.Group();
          const [lx, lz] = P(-PRISON.gateW / 2 - 2.1, -PRISON.halfZ);
          leaf.position.set(lx, gy, lz);
          for (let i = 0; i <= 8; i++) {
            const bar = new THREE9.Mesh(new THREE9.CylinderGeometry(0.035, 0.035, H - 0.6, 6), barMat);
            bar.position.set(-1.9 + i * 0.48, (H - 0.6) / 2 + 0.3, 0);
            leaf.add(bar);
          }
          for (const hy of [1, 2.5, 4]) {
            const rail = new THREE9.Mesh(boxGeo, barMat);
            rail.scale.set(4, 0.07, 0.07);
            rail.position.set(0, hy, 0);
            leaf.add(rail);
          }
          staticRoot.add(leaf);
          const [bx, bz] = P(PRISON.gateW / 2 + 0.4, -PRISON.halfZ + 1.2);
          const bpost = new THREE9.Mesh(boxGeo, steelMat);
          bpost.scale.set(0.18, 1.1, 0.18);
          bpost.position.set(bx, gy + 0.55, bz);
          staticRoot.add(bpost);
          const boomWhite = lam(15263456);
          for (let si = 0; si < 5; si++) {
            const seg = new THREE9.Mesh(
              new THREE9.CylinderGeometry(0.065, 0.065, 3.6 / 5, 8),
              si % 2 === 0 ? lam(12597547) : boomWhite
            );
            seg.rotation.z = Math.PI / 2 - 0.5;
            const sOff = (si - 2) * 0.72;
            seg.position.set(
              bx - 1.3 - Math.cos(0.5) * sOff,
              gy + 1.55 - Math.sin(0.5) * sOff,
              bz
            );
            seg.castShadow = hi;
            staticRoot.add(seg);
          }
        }
      }
      const useGlbTowers = NEW_PROPS;
      for (let ti = 0; ti < PRISON.towers.length; ti++) {
        const tw = PRISON.towers[ti];
        const [tx, tz] = P(tw.x, tw.z);
        const th = PRISON.towerH;
        if (useGlbTowers) {
          PRISON_TOWER_SPOTS.push({ x: tx, z: tz, y: gy, yaw: 0 });
          const deck2 = new THREE9.Mesh(boxGeo, steelMat);
          deck2.scale.set(3.6, 0.16, 3.6);
          deck2.position.set(tx, gy + th + 0.08, tz);
          deck2.castShadow = hi;
          deck2.receiveShadow = hi;
          staticRoot.add(deck2);
          colliders.push({ kind: "box", cx: tx, cz: tz, y0: gy + th, y1: gy + th + 0.16, hx: 1.8, hz: 1.8 });
          colliders.push({ kind: "box", cx: tx, cz: tz, y0: gy + th + 0.16, y1: gy + th + 1.1, hx: 1.62, hz: 0.07, stair: false });
          continue;
        }
        for (const [ox, oz] of [[-1.25, -1.25], [1.25, -1.25], [-1.25, 1.25], [1.25, 1.25]]) {
          const leg = new THREE9.Mesh(new THREE9.CylinderGeometry(0.09, 0.11, th, 7), steelMat);
          leg.position.set(tx + ox, gy + th / 2, tz + oz);
          leg.castShadow = hi;
          staticRoot.add(leg);
          colliders.push({ kind: "cylinder", cx: tx + ox, cz: tz + oz, y0: gy, y1: gy + th, r: 0.14 });
        }
        for (const lvl of [0.28, 0.62]) {
          for (const [ax, az] of [[-1.25, -1.25], [1.25, 1.25]]) {
            const brace = new THREE9.Mesh(boxGeo, steelMat);
            brace.scale.set(2.6, 0.07, 0.07);
            brace.position.set(tx, gy + th * lvl, tz);
            brace.rotation.y = Math.atan2(az, ax);
            brace.rotation.z = 0.72;
            staticRoot.add(brace);
          }
        }
        const deck = new THREE9.Mesh(boxGeo, steelMat);
        deck.scale.set(3.6, 0.16, 3.6);
        deck.position.set(tx, gy + th + 0.08, tz);
        deck.castShadow = hi;
        deck.receiveShadow = hi;
        staticRoot.add(deck);
        colliders.push({ kind: "box", cx: tx, cz: tz, y0: gy + th, y1: gy + th + 0.16, hx: 1.8, hz: 1.8 });
        for (const [px2, pz2, pw, pd] of [
          [0, -1.62, 3.6, 0.14],
          [0, 1.62, 3.6, 0.14],
          [-1.62, 0, 0.14, 3.6],
          [1.62, 0, 0.14, 3.6]
        ]) {
          const par = new THREE9.Mesh(boxGeo, wallMat2);
          par.scale.set(pw, 0.95, pd);
          par.position.set(tx + px2, gy + th + 0.16 + 0.475, tz + pz2);
          par.castShadow = hi;
          staticRoot.add(par);
          colliders.push({ kind: "box", cx: tx + px2, cz: tz + pz2, y0: gy + th + 0.16, y1: gy + th + 1.1, hx: pw / 2, hz: pd / 2 });
        }
        for (const [ox, oz] of [[-1.55, -1.55], [1.55, -1.55], [-1.55, 1.55], [1.55, 1.55]]) {
          const post = new THREE9.Mesh(new THREE9.CylinderGeometry(0.055, 0.055, PRISON.cabH - 0.9, 6), steelMat);
          post.position.set(tx + ox, gy + th + 0.16 + (PRISON.cabH - 0.9) / 2, tz + oz);
          staticRoot.add(post);
        }
        const roof = new THREE9.Mesh(new THREE9.ConeGeometry(2.9, 1.15, 4), roofMat);
        roof.rotation.y = Math.PI / 4;
        roof.position.set(tx, gy + th + 0.16 + PRISON.cabH - 0.9 + 0.575, tz);
        roof.castShadow = hi;
        staticRoot.add(roof);
        {
          const dirX = PRISON.x - tx, dirZ = PRISON.z - tz;
          const ang = Math.atan2(dirX, dirZ);
          const hx = tx + Math.sin(ang) * 1.75, hz = tz + Math.cos(ang) * 1.75;
          const box2 = new THREE9.Mesh(boxGeo, steelMat);
          box2.scale.set(0.42, 0.36, 0.34);
          box2.position.set(hx, gy + th + 1.35, hz);
          box2.rotation.y = ang;
          staticRoot.add(box2);
          const lens = new THREE9.Mesh(new THREE9.CircleGeometry(0.15, 12), new THREE9.MeshBasicMaterial({ color: 16772524 }));
          lens.position.set(hx + Math.sin(ang) * 0.18, gy + th + 1.35, hz + Math.cos(ang) * 0.18);
          lens.rotation.y = ang;
          staticRoot.add(lens);
          const bracket = new THREE9.Mesh(boxGeo, steelMat);
          bracket.scale.set(0.06, 0.5, 0.06);
          bracket.position.set(hx, gy + th + 0.95, hz);
          staticRoot.add(bracket);
          {
            const grp = new THREE9.Group();
            grp.position.set(hx, gy + th + 1.35, hz);
            grp.rotation.y = ang;
            const beamMat = new THREE9.MeshBasicMaterial({
              color: 16773316,
              transparent: true,
              opacity: 0,
              blending: THREE9.AdditiveBlending,
              depthWrite: false,
              side: THREE9.DoubleSide
            });
            const beamLen = 16, tilt = 0.593;
            const beam = new THREE9.Mesh(new THREE9.CylinderGeometry(0.22, 3.8, beamLen, 10, 1, true), beamMat);
            beam.rotation.x = tilt - Math.PI / 2;
            beam.position.set(0, -Math.sin(tilt) * beamLen / 2, Math.cos(tilt) * beamLen / 2);
            grp.add(beam);
            const spotMat = new THREE9.MeshBasicMaterial({
              color: 16773316,
              transparent: true,
              opacity: 0,
              blending: THREE9.AdditiveBlending,
              depthWrite: false
            });
            const groundDy = gy + 0.06 - (gy + th + 1.35);
            const reach = -groundDy / Math.tan(tilt);
            const spot = new THREE9.Mesh(new THREE9.CircleGeometry(4.6, 18), spotMat);
            spot.rotation.x = -Math.PI / 2;
            spot.position.set(0, groundDy, reach);
            grp.add(spot);
            grp.visible = false;
            scene2.add(grp);
            searchlights.push({ group: grp, baseAng: ang, speed: 0.55 + ti * 0.09, phase: ti * 1.7, beamMat, spotMat });
          }
        }
        if (ti === 3) {
          const zP = ZIPLINES.find((z) => z.name === "\u041F\u041E\u0411\u0415\u0413");
          if (zP) {
            const shelf = new THREE9.Mesh(boxGeo, steelMat);
            shelf.scale.set(0.62, 0.09, 0.56);
            shelf.position.set(tx - 1.62, gy + th + 1.02, tz + 1.58);
            shelf.castShadow = hi;
            staticRoot.add(shelf);
            for (const sz2 of [-0.21, 0.21]) {
              const strut = new THREE9.Mesh(boxGeo, steelMat);
              strut.scale.set(0.08, 0.82, 0.08);
              strut.position.set(tx - 1.62, gy + th + 0.61, tz + 1.58 - sz2);
              staticRoot.add(strut);
            }
            const anchorP = new THREE9.Mesh(boxGeo, steelMat);
            anchorP.scale.set(0.26, 0.26, 0.26);
            anchorP.position.set(zP.ax, zP.ay, zP.az);
            anchorP.castShadow = hi;
            staticRoot.add(anchorP);
            const pennant = new THREE9.Mesh(
              new THREE9.PlaneGeometry(0.62, 0.3),
              new THREE9.MeshLambertMaterial({ color: 12595240, side: THREE9.DoubleSide })
            );
            pennant.position.set(zP.ax, zP.ay + 0.42, zP.az);
            pennant.rotation.y = Math.PI / 2;
            staticRoot.add(pennant);
          }
        }
        {
          const ux = Math.cos(tw.stairA), uz = Math.sin(tw.stairA);
          const runLen = PRISON.stairSteps * PRISON.stairRun;
          for (let i = 0; i < PRISON.stairSteps; i++) {
            const d = 1.9 + runLen - (i + 0.5) * PRISON.stairRun;
            const sx = tx + ux * d, sz = tz + uz * d;
            const y1 = gy + (i + 1) * PRISON.stairRise;
            const step = new THREE9.Mesh(boxGeo, steelMat);
            step.scale.set(ux !== 0 ? 0.46 : 1.05, 0.07, ux !== 0 ? 1.05 : 0.46);
            step.position.set(sx, y1 - 0.035, sz);
            step.castShadow = hi;
            staticRoot.add(step);
            colliders.push({
              kind: "box",
              cx: sx,
              cz: sz,
              y0: y1 - PRISON.stairRise,
              y1,
              hx: ux !== 0 ? 0.23 : 0.52,
              hz: ux !== 0 ? 0.52 : 0.23
            });
          }
          for (const side of [-0.55, 0.55]) {
            const str = new THREE9.Mesh(boxGeo, steelMat);
            const len2 = Math.hypot(runLen, PRISON.stairSteps * PRISON.stairRise) + 0.4;
            str.scale.set(0.09, len2, 0.07);
            const midD = 1.9 + runLen / 2;
            const mx = tx + ux * midD + (ux !== 0 ? 0 : side), mz = tz + uz * midD + (ux !== 0 ? side : 0);
            str.position.set(mx, gy + PRISON.stairSteps * PRISON.stairRise / 2, mz);
            str.rotation.x = 0;
            if (ux !== 0) str.rotation.z = ux * Math.atan2(PRISON.stairRise, PRISON.stairRun);
            else str.rotation.x = -uz * Math.atan2(PRISON.stairRise, PRISON.stairRun);
            staticRoot.add(str);
          }
        }
        lootSpots.push({ x: tx + Math.cos(tw.stairA + Math.PI / 2) * 0.9, z: tz + Math.sin(tw.stairA + Math.PI / 2) * 0.9, y: gy + th + 0.4, tier: "mid", inside: true });
        addTurret(tx, tz, gy + th + 0.16, TURRET_SPOTS[ti].baseYaw, true);
      }
      {
        const B = PRISON;
        const [bx, bz] = P(B.blkX, B.blkZ);
        const W = B.blkW, D = B.blkD, H = B.blkH;
        const base = new THREE9.Mesh(boxGeo, slabMat);
        base.scale.set(W + 1.2, 0.25, D + 1.2);
        base.position.set(bx, gy + 0.12, bz);
        base.receiveShadow = hi;
        staticRoot.add(base);
        const halfD = D / 2;
        {
          const segsN = [[-(W / 2), -1.05], [1.05, W / 2]];
          for (const [xa, xb] of segsN) {
            const cx2 = (xa + xb) / 2, sw = xb - xa;
            const wall = new THREE9.Mesh(boxGeo, wallMat);
            wall.scale.set(sw, H, 0.4);
            wall.position.set(bx + cx2, gy + H / 2, bz - halfD);
            wall.castShadow = hi;
            wall.receiveShadow = hi;
            staticRoot.add(wall);
            colliders.push({ kind: "box", cx: bx + cx2, cz: bz - halfD, y0: gy, y1: gy + H, hx: sw / 2, hz: 0.2 });
          }
          const lint = new THREE9.Mesh(boxGeo, wallMat);
          lint.scale.set(2.1, H - 2.2, 0.4);
          lint.position.set(bx, gy + 2.2 + (H - 2.2) / 2, bz - halfD);
          staticRoot.add(lint);
          colliders.push({ kind: "box", cx: bx, cz: bz - halfD, y0: gy + 2.2, y1: gy + H, hx: 1.05, hz: 0.2 });
          for (const wx of [-8.7, -4.35, 4.35, 8.7]) {
            const win = new THREE9.Mesh(boxGeo, glassMat);
            win.scale.set(1.3, 0.9, 0.08);
            win.position.set(bx + wx, gy + 1.9, bz - halfD + 0.21);
            staticRoot.add(win);
          }
        }
        {
          const wall = new THREE9.Mesh(boxGeo, wallMat);
          wall.scale.set(W, H, 0.4);
          wall.position.set(bx, gy + H / 2, bz + halfD);
          wall.castShadow = hi;
          wall.receiveShadow = hi;
          staticRoot.add(wall);
          colliders.push({ kind: "box", cx: bx, cz: bz + halfD, y0: gy, y1: gy + H, hx: W / 2, hz: 0.2 });
          for (const wx of [-10.4, -5.2, 0, 5.2, 10.4]) {
            const win = new THREE9.Mesh(boxGeo, glassMat);
            win.scale.set(1.1, 0.9, 0.08);
            win.position.set(bx + wx, gy + 1.9, bz + halfD - 0.21);
            staticRoot.add(win);
          }
        }
        for (const side of [-1, 1]) {
          const ex = bx + side * W / 2;
          for (const [za, zb] of [[-halfD, -0.8], [0.8, halfD]]) {
            const cz2 = (za + zb) / 2, sd = zb - za;
            const wall = new THREE9.Mesh(boxGeo, wallMat);
            wall.scale.set(0.4, H, sd);
            wall.position.set(ex, gy + H / 2, bz + cz2);
            wall.castShadow = hi;
            staticRoot.add(wall);
            colliders.push({ kind: "box", cx: ex, cz: bz + cz2, y0: gy, y1: gy + H, hx: 0.2, hz: sd / 2 });
          }
          const lint = new THREE9.Mesh(boxGeo, wallMat);
          lint.scale.set(0.4, H - 2.2, 1.6);
          lint.position.set(ex, gy + 2.2 + (H - 2.2) / 2, bz);
          staticRoot.add(lint);
          colliders.push({ kind: "box", cx: ex, cz: bz, y0: gy + 2.2, y1: gy + H, hx: 0.2, hz: 0.8 });
        }
        const ceil = new THREE9.Mesh(boxGeo, slabMat);
        ceil.scale.set(W + 0.6, 0.3, D + 0.6);
        ceil.position.set(bx, gy + H + 0.15, bz);
        ceil.castShadow = hi;
        ceil.receiveShadow = hi;
        staticRoot.add(ceil);
        colliders.push({ kind: "box", cx: bx, cz: bz, y0: gy + H, y1: gy + H + 0.3, hx: (W + 0.6) / 2, hz: (D + 0.6) / 2 });
        const cellW = W / B.cellsN;
        const corrHalf = 0.95;
        const barGeo = new THREE9.CylinderGeometry(0.032, 0.032, 2.55, 6);
        for (let c = 0; c < B.cellsN; c++) {
          for (const sideN of [-1, 1]) {
            const faceZ = bz + sideN * corrHalf;
            if (c > 0) {
              const dxw = bx - W / 2 + c * cellW;
              const wallZfrom = bz + sideN * corrHalf, wallZto = bz + sideN * halfD;
              const seg = new THREE9.Mesh(boxGeo, wallMat2);
              seg.scale.set(0.28, H - 0.3, Math.abs(wallZto - wallZfrom));
              seg.position.set(dxw, gy + (H - 0.3) / 2, (wallZfrom + wallZto) / 2);
              staticRoot.add(seg);
              colliders.push({ kind: "box", cx: dxw, cz: (wallZfrom + wallZto) / 2, y0: gy, y1: gy + H - 0.3, hx: 0.14, hz: Math.abs(wallZto - wallZfrom) / 2 });
            }
            const cx2 = bx - W / 2 + c * cellW + cellW / 2;
            const doorHalf = 0.45;
            const doorShift = sideN === -1 ? -0.6 : 0.6;
            for (const [xa, xb2] of [
              [cx2 - cellW / 2 + 0.14, cx2 + doorShift - doorHalf],
              [cx2 + doorShift + doorHalf, cx2 + cellW / 2 - 0.14]
            ]) {
              if (xb2 - xa < 0.05) continue;
              const pl = new THREE9.Mesh(boxGeo, wallMat2);
              pl.scale.set(xb2 - xa, 0.55, 0.22);
              pl.position.set((xa + xb2) / 2, gy + 0.275, faceZ);
              staticRoot.add(pl);
              colliders.push({ kind: "box", cx: (xa + xb2) / 2, cz: faceZ, y0: gy, y1: gy + 0.55, hx: (xb2 - xa) / 2, hz: 0.11 });
              const top = new THREE9.Mesh(boxGeo, barMat);
              top.scale.set(xb2 - xa, 0.12, 0.14);
              top.position.set((xa + xb2) / 2, gy + 3.05, faceZ);
              staticRoot.add(top);
            }
            for (const [xa, xb2] of [
              [cx2 - cellW / 2 + 0.14, cx2 + doorShift - doorHalf],
              [cx2 + doorShift + doorHalf, cx2 + cellW / 2 - 0.14]
            ]) {
              const n2 = Math.max(2, Math.floor((xb2 - xa) / 0.34));
              for (let i2 = 0; i2 <= n2; i2++) {
                const px3 = xa + (xb2 - xa) * i2 / n2;
                const bar = new THREE9.Mesh(barGeo, barMat);
                bar.position.set(px3, gy + 0.55 + 2.55 / 2, faceZ);
                staticRoot.add(bar);
              }
              for (const hy of [1.15, 1.85, 2.55]) {
                const rail = new THREE9.Mesh(boxGeo, barMat);
                rail.scale.set(xb2 - xa, 0.05, 0.05);
                rail.position.set((xa + xb2) / 2, gy + hy, faceZ);
                staticRoot.add(rail);
              }
              colliders.push({ kind: "box", cx: (xa + xb2) / 2, cz: faceZ, y0: gy, y1: gy + H - 0.3, hx: (xb2 - xa) / 2, hz: 0.08 });
            }
            const door = new THREE9.Group();
            door.position.set(cx2 + doorShift - doorHalf, gy, faceZ);
            door.rotation.y = sideN === -1 ? -1.2 : 1.2;
            for (let i2 = 0; i2 <= 5; i2++) {
              const bar = new THREE9.Mesh(new THREE9.CylinderGeometry(0.03, 0.03, 2.45, 6), barMat);
              bar.position.set(0.08 + i2 * 0.16, 0.55 + 2.45 / 2, 0);
              door.add(bar);
            }
            for (const hy of [1.3, 2.4]) {
              const rail = new THREE9.Mesh(boxGeo, barMat);
              rail.scale.set(0.05, 0.05, 0.95);
              rail.position.set(0.48, hy, 0);
              door.add(rail);
            }
            staticRoot.add(door);
            const bunkX = cx2 - cellW / 2 + 1.1;
            const bunkZ = bz + sideN * (halfD - 0.75);
            for (const tierY of [0.45, 1.55]) {
              const bunk = new THREE9.Mesh(boxGeo, woodMat);
              bunk.scale.set(2, 0.09, 0.75);
              bunk.position.set(bunkX, gy + tierY, bunkZ);
              bunk.castShadow = hi;
              staticRoot.add(bunk);
              colliders.push({ kind: "box", cx: bunkX, cz: bunkZ, y0: gy + tierY - 0.4, y1: gy + tierY + 0.05, hx: 1, hz: 0.375 });
              for (const lx of [-0.85, 0.85]) {
                const leg = new THREE9.Mesh(boxGeo, steelMat);
                leg.scale.set(0.07, 0.42, 0.07);
                leg.position.set(bunkX + lx, gy + tierY - 0.25, bunkZ);
                staticRoot.add(leg);
              }
            }
            const lock = new THREE9.Mesh(boxGeo, woodMat);
            lock.scale.set(0.5, 0.62, 0.45);
            lock.position.set(cx2 + cellW / 2 - 0.55, gy + 0.31, bz + sideN * (halfD - 0.45));
            lock.castShadow = hi;
            staticRoot.add(lock);
            colliders.push({ kind: "box", cx: cx2 + cellW / 2 - 0.55, cz: bz + sideN * (halfD - 0.45), y0: gy, y1: gy + 0.62, hx: 0.25, hz: 0.225 });
            if ((c + (sideN === -1 ? 0 : 5)) % 3 === 1) {
              lootSpots.push({ x: bunkX, z: bunkZ, y: gy + 0.62, tier: "common", inside: true });
            }
          }
        }
        lootSpots.push({ x: bx - W / 2 + 3, z: bz, y: gy + 0.35, tier: "mid", inside: true });
      }
      {
        const [cx2, cz2] = P(PRISON.cantX, PRISON.cantZ);
        const W = PRISON.cantW, D = PRISON.cantD, H = PRISON.cantH;
        const halfD = D / 2;
        const base = new THREE9.Mesh(boxGeo, slabMat);
        base.scale.set(W + 1, 0.22, D + 1);
        base.position.set(cx2, gy + 0.11, cz2);
        base.receiveShadow = hi;
        staticRoot.add(base);
        const walls = [
          // север: 2 сегмента — дверной проём 1.6 по центру
          [-(W + 1.6) / 4, -halfD, (W - 1.6) / 2, 0],
          [(W + 1.6) / 4, -halfD, (W - 1.6) / 2, 0],
          [0, halfD, W, 0],
          // юг
          [-W / 2, 0, 0, D],
          // запад
          [W / 2, 0, 0, D]
          // восток (сплошная — раздатка внутри)
        ];
        for (const [lx, lz, sw, sd] of walls) {
          const [wx, wz] = [cx2 + lx, cz2 + lz];
          const wall = new THREE9.Mesh(boxGeo, wallMat);
          wall.scale.set(sw || 0.35, H, sd || 0.35);
          wall.position.set(wx, gy + H / 2, wz);
          wall.castShadow = hi;
          wall.receiveShadow = hi;
          staticRoot.add(wall);
          colliders.push({ kind: "box", cx: wx, cz: wz, y0: gy, y1: gy + H, hx: sw ? sw / 2 : 0.175, hz: sd ? sd / 2 : 0.175 });
        }
        const lint = new THREE9.Mesh(boxGeo, wallMat);
        lint.scale.set(1.7, H - 2.2, 0.35);
        lint.position.set(cx2, gy + 2.2 + (H - 2.2) / 2, cz2 - halfD);
        staticRoot.add(lint);
        for (const [wx, wz, ww, wd2] of [
          [cx2 - 2.8, cz2 + halfD - 0.19, 1.4, 0.08],
          [cx2 + 2.8, cz2 + halfD - 0.19, 1.4, 0.08],
          [cx2 - W / 2 + 0.19, cz2 - 1.6, 0.08, 1.4],
          [cx2 - W / 2 + 0.19, cz2 + 1.6, 0.08, 1.4]
        ]) {
          const win = new THREE9.Mesh(boxGeo, glassMat);
          win.scale.set(ww, 0.9, wd2);
          win.position.set(wx, gy + 1.85, wz);
          staticRoot.add(win);
        }
        const roof = new THREE9.Mesh(boxGeo, roofMat);
        roof.scale.set(W + 0.5, 0.28, D + 0.5);
        roof.position.set(cx2, gy + H + 0.14, cz2);
        roof.castShadow = hi;
        roof.receiveShadow = hi;
        staticRoot.add(roof);
        colliders.push({ kind: "box", cx: cx2, cz: cz2, y0: gy + H, y1: gy + H + 0.28, hx: (W + 0.5) / 2, hz: (D + 0.5) / 2 });
        for (const dz of [-1.6, 1.6]) {
          const table = new THREE9.Mesh(boxGeo, woodMat);
          table.scale.set(5.6, 0.09, 0.85);
          table.position.set(cx2, gy + 0.82, cz2 + dz);
          table.castShadow = hi;
          staticRoot.add(table);
          colliders.push({ kind: "box", cx: cx2, cz: cz2 + dz, y0: gy, y1: gy + 0.87, hx: 2.8, hz: 0.425 });
          for (const sdz of [-0.75, 0.75]) {
            const bench = new THREE9.Mesh(boxGeo, woodMat);
            bench.scale.set(5, 0.07, 0.32);
            bench.position.set(cx2, gy + 0.48, cz2 + dz + sdz);
            staticRoot.add(bench);
          }
          for (const dx of [-2.5, 2.5]) {
            const leg = new THREE9.Mesh(boxGeo, steelMat);
            leg.scale.set(0.09, 0.8, 0.09);
            leg.position.set(cx2 + dx, gy + 0.4, cz2 + dz);
            staticRoot.add(leg);
          }
        }
        barrelSpots.push({ x: cx2 + 3.2, z: cz2 + halfD + 1 });
        barrelSpots.push({ x: cx2 - 3.2, z: cz2 + halfD + 1 });
        lootSpots.push({ x: cx2 + 1.2, z: cz2 - 1, y: gy + 0.95, tier: "mid", inside: true });
        lootSpots.push({ x: cx2 - 2, z: cz2 + 1.6, y: gy + 0.95, tier: "common", inside: true });
      }
      {
        const [cx2, cz2] = P(PRISON.armX, PRISON.armZ);
        const W = PRISON.armW, D = PRISON.armD, H = PRISON.armH;
        const halfD = D / 2;
        const base = new THREE9.Mesh(boxGeo, slabMat);
        base.scale.set(W + 1, 0.24, D + 1);
        base.position.set(cx2, gy + 0.12, cz2);
        base.receiveShadow = hi;
        staticRoot.add(base);
        const walls = [
          [-(W - 1.1) / 4 - 0.55, -halfD, (W - 1.1) / 2, 0],
          [(W - 1.1) / 4 + 0.55, -halfD, (W - 1.1) / 2, 0],
          [0, halfD, W, 0],
          [-W / 2, 0, 0, D],
          [W / 2, 0, 0, D]
        ];
        for (const [lx, lz, sw, sd] of walls) {
          const [wx, wz] = [cx2 + lx, cz2 + lz];
          const wall = new THREE9.Mesh(boxGeo, wallMat);
          wall.scale.set(sw || 0.45, H, sd || 0.45);
          wall.position.set(wx, gy + H / 2, wz);
          wall.castShadow = hi;
          wall.receiveShadow = hi;
          staticRoot.add(wall);
          colliders.push({ kind: "box", cx: wx, cz: wz, y0: gy, y1: gy + H, hx: sw ? sw / 2 : 0.225, hz: sd ? sd / 2 : 0.225 });
        }
        const lint = new THREE9.Mesh(boxGeo, wallMat);
        lint.scale.set(1.3, H - 2, 0.45);
        lint.position.set(cx2, gy + 2 + (H - 2) / 2, cz2 - halfD);
        staticRoot.add(lint);
        colliders.push({ kind: "box", cx: cx2, cz: cz2 - halfD, y0: gy + 2, y1: gy + H, hx: 0.65, hz: 0.225 });
        const roof = new THREE9.Mesh(boxGeo, roofMat);
        roof.scale.set(W + 0.5, 0.28, D + 0.5);
        roof.position.set(cx2, gy + H + 0.14, cz2);
        roof.castShadow = hi;
        roof.receiveShadow = hi;
        staticRoot.add(roof);
        colliders.push({ kind: "box", cx: cx2, cz: cz2, y0: gy + H, y1: gy + H + 0.28, hx: (W + 0.5) / 2, hz: (D + 0.5) / 2 });
        const door = new THREE9.Mesh(boxGeo, steelMat);
        door.scale.set(1.05, 1.95, 0.09);
        door.position.set(cx2 - 0.75, gy + 0.98, cz2 - halfD + 0.55);
        door.rotation.y = -0.9;
        door.castShadow = hi;
        staticRoot.add(door);
        const rack = new THREE9.Mesh(boxGeo, woodMat);
        rack.scale.set(W - 1.6, 0.08, 0.5);
        rack.position.set(cx2, gy + 1.25, cz2 + halfD - 0.45);
        staticRoot.add(rack);
        for (const dx of [-(W - 1.6) / 2, (W - 1.6) / 2]) {
          const post = new THREE9.Mesh(boxGeo, steelMat);
          post.scale.set(0.08, 1.25, 0.08);
          post.position.set(cx2 + dx, gy + 0.62, cz2 + halfD - 0.45);
          staticRoot.add(post);
        }
        for (let i = 0; i <= 6; i++) {
          const slot = new THREE9.Mesh(boxGeo, steelMat);
          slot.scale.set(0.05, 1.15, 0.4);
          slot.position.set(cx2 - (W - 1.6) / 2 + i * (W - 1.6) / 6, gy + 0.62, cz2 + halfD - 0.45);
          staticRoot.add(slot);
        }
        const bench = new THREE9.Mesh(boxGeo, woodMat);
        bench.scale.set(0.9, 0.08, 2.6);
        bench.position.set(cx2 - W / 2 + 0.55, gy + 0.85, cz2);
        bench.castShadow = hi;
        staticRoot.add(bench);
        colliders.push({ kind: "box", cx: cx2 - W / 2 + 0.55, cz: cz2, y0: gy, y1: gy + 0.89, hx: 0.45, hz: 1.3 });
        const safe = new THREE9.Mesh(boxGeo, steelMat);
        safe.scale.set(0.8, 1.1, 0.7);
        safe.position.set(cx2 + W / 2 - 0.7, gy + 0.55, cz2 - halfD + 0.6);
        safe.castShadow = hi;
        staticRoot.add(safe);
        colliders.push({ kind: "box", cx: cx2 + W / 2 - 0.7, cz: cz2 - halfD + 0.6, y0: gy, y1: gy + 1.1, hx: 0.4, hz: 0.35 });
        lootSpots.push({ x: cx2 + 0.4, z: cz2 + halfD - 0.45, y: gy + 1.55, tier: "military", inside: true, guaranteed: true, forceId: "crossbow" });
        lootSpots.push({ x: cx2 - W / 2 + 0.55, z: cz2 - 0.8, y: gy + 1.05, tier: "military", inside: true, guaranteed: true, forceId: "bolt" });
        lootSpots.push({ x: cx2 - 1.4, z: cz2 + halfD - 0.45, y: gy + 1.55, tier: "military", inside: true });
        lootSpots.push({ x: cx2 + 1.8, z: cz2 - 0.6, y: gy + 0.4, tier: "military", inside: true });
        barrelSpots.push({ x: cx2 + W / 2 + 0.9, z: cz2 + halfD + 0.8 });
      }
      {
        const [cx2, cz2] = P(PRISON.kppX, PRISON.kppZ);
        const W = PRISON.kppW, D = PRISON.kppD, H = PRISON.kppH;
        const halfD = D / 2;
        const walls = [
          [0, -halfD, W, 0],
          // север (к воротам)
          [-(W - 1.2) / 4 - 0.6, halfD, (W - 1.2) / 2, 0],
          // юг: дверь
          [(W - 1.2) / 4 + 0.6, halfD, (W - 1.2) / 2, 0],
          [-W / 2, 0, 0, D],
          // запад
          [W / 2, 0, 0, D]
          // восток
        ];
        for (const [lx, lz, sw, sd] of walls) {
          const [wx, wz] = [cx2 + lx, cz2 + lz];
          const wall = new THREE9.Mesh(boxGeo, wallMat);
          wall.scale.set(sw || 0.32, H, sd || 0.32);
          wall.position.set(wx, gy + H / 2, wz);
          wall.castShadow = hi;
          wall.receiveShadow = hi;
          staticRoot.add(wall);
          colliders.push({ kind: "box", cx: wx, cz: wz, y0: gy, y1: gy + H, hx: sw ? sw / 2 : 0.16, hz: sd ? sd / 2 : 0.16 });
        }
        const lint = new THREE9.Mesh(boxGeo, wallMat);
        lint.scale.set(1.3, H - 2.1, 0.32);
        lint.position.set(cx2, gy + 2.1 + (H - 2.1) / 2, cz2 + halfD);
        staticRoot.add(lint);
        const win = new THREE9.Mesh(boxGeo, glassMat);
        win.scale.set(1.6, 0.8, 0.08);
        win.position.set(cx2 - 1.2, gy + 1.7, cz2 - halfD + 0.17);
        staticRoot.add(win);
        const roof = new THREE9.Mesh(boxGeo, roofMat);
        roof.scale.set(W + 0.4, 0.26, D + 0.4);
        roof.position.set(cx2, gy + H + 0.13, cz2);
        roof.castShadow = hi;
        roof.receiveShadow = hi;
        staticRoot.add(roof);
        colliders.push({ kind: "box", cx: cx2, cz: cz2, y0: gy + H, y1: gy + H + 0.26, hx: (W + 0.4) / 2, hz: (D + 0.4) / 2 });
        const desk = new THREE9.Mesh(boxGeo, woodMat);
        desk.scale.set(1.7, 0.08, 0.7);
        desk.position.set(cx2 - 1.2, gy + 0.78, cz2 - halfD + 0.75);
        desk.castShadow = hi;
        staticRoot.add(desk);
        colliders.push({ kind: "box", cx: cx2 - 1.2, cz: cz2 - halfD + 0.75, y0: gy, y1: gy + 0.82, hx: 0.85, hz: 0.35 });
        lootSpots.push({ x: cx2 - 1.2, z: cz2 + 0.6, y: gy + 0.35, tier: "common", inside: true });
      }
      {
        const [gx2, gz2] = P(-10, 2);
        for (const sx of [-2, 2]) {
          const post = new THREE9.Mesh(new THREE9.CylinderGeometry(0.06, 0.06, 2, 8), steelMat);
          post.position.set(gx2 + sx, gy + 1, gz2);
          post.castShadow = hi;
          staticRoot.add(post);
          colliders.push({ kind: "cylinder", cx: gx2 + sx, cz: gz2, y0: gy, y1: gy + 2, r: 0.09 });
        }
        const cross = new THREE9.Mesh(new THREE9.CylinderGeometry(0.05, 0.05, 4, 8), steelMat);
        cross.rotation.z = Math.PI / 2;
        cross.position.set(gx2, gy + 2, gz2);
        staticRoot.add(cross);
        const net = new THREE9.Mesh(new THREE9.PlaneGeometry(4, 2), lam(14211280, { transparent: true, opacity: 0.35, side: THREE9.DoubleSide }));
        net.position.set(gx2, gy + 1, gz2 + 0.06);
        staticRoot.add(net);
        const [tx2, tz2] = P(-8, -11);
        for (const sx of [-1.1, 1.1]) {
          const post = new THREE9.Mesh(new THREE9.CylinderGeometry(0.055, 0.055, 2.3, 8), steelMat);
          post.position.set(tx2 + sx, gy + 1.15, tz2);
          post.castShadow = hi;
          staticRoot.add(post);
          colliders.push({ kind: "cylinder", cx: tx2 + sx, cz: tz2, y0: gy, y1: gy + 2.3, r: 0.08 });
        }
        const bar = new THREE9.Mesh(new THREE9.CylinderGeometry(0.035, 0.035, 2.2, 8), steelMat);
        bar.rotation.z = Math.PI / 2;
        bar.position.set(tx2, gy + 2.25, tz2);
        staticRoot.add(bar);
        for (const sx of [-6, 6]) {
          const [bx3, bz3] = P(sx, -14.5);
          const bench = new THREE9.Mesh(boxGeo, woodMat);
          bench.scale.set(2.4, 0.08, 0.4);
          bench.position.set(bx3, gy + 0.45, bz3);
          bench.castShadow = hi;
          staticRoot.add(bench);
          colliders.push({ kind: "box", cx: bx3, cz: bz3, y0: gy, y1: gy + 0.49, hx: 1.2, hz: 0.2 });
          for (const lx of [-1, 1]) {
            const leg = new THREE9.Mesh(boxGeo, steelMat);
            leg.scale.set(0.08, 0.45, 0.32);
            leg.position.set(bx3 + lx, gy + 0.22, bz3);
            staticRoot.add(leg);
          }
          lootSpots.push({ x: bx3, z: bz3 + 0.6, y: gy + 0.3, tier: "common", inside: false });
        }
      }
    }
  }
  {
    const pr34 = towns.find((t) => t.kind === "prison");
    if (pr34) {
      const T = TUNNEL;
      const TX = T.x, F = T.floorY;
      const hx = T.clearW / 2;
      const wallT = 0.2;
      const gy = PRISON.baseH;
      const dirtFloorMat = lam(4865582);
      const dirtCeilMat = lam(3352863);
      const lagMat = lam(4535334);
      const beamMat = lam(6047024);
      const rungMat = lam(7033400);
      const lidMat = lam(5196346);
      const lampMat = new THREE9.MeshBasicMaterial({ color: 16763e3 });
      const glowMat = new THREE9.MeshBasicMaterial({
        color: 16760952,
        transparent: true,
        opacity: 0.1,
        blending: THREE9.AdditiveBlending,
        depthWrite: false
      });
      const netMat = new THREE9.MeshBasicMaterial({
        color: 3753518,
        transparent: true,
        opacity: 0.35,
        side: THREE9.FrontSide
      });
      void netMat;
      const bushMat = lam(3097638);
      const rockMat2 = lam(7236191);
      const pitMat = new THREE9.MeshBasicMaterial({ color: 657414 });
      const buildShaft = (cz, mouthSide) => {
        const zN = cz - T.shaftHalfZ, zS = cz + T.shaftHalfZ;
        for (const sx of [-(hx + wallT / 2), hx + wallT / 2]) {
          const wall = new THREE9.Mesh(boxGeo, lagMat);
          wall.scale.set(wallT, gy + 0.15 - (F - 0.05), T.shaftHalfZ * 2);
          wall.position.set(TX + sx, (F - 0.05 + gy + 0.15) / 2, cz);
          staticRoot.add(wall);
          colliders.push({ kind: "box", cx: TX + sx, cz, y0: F - 0.05, y1: gy + 0.15, hx: wallT / 2, hz: T.shaftHalfZ });
        }
        {
          const solidZ = mouthSide === 1 ? zN - wallT / 2 : zS + wallT / 2;
          const wall = new THREE9.Mesh(boxGeo, lagMat);
          wall.scale.set(T.clearW + wallT * 2, gy + 0.15 - (F - 0.05), wallT);
          wall.position.set(TX, (F - 0.05 + gy + 0.15) / 2, solidZ);
          staticRoot.add(wall);
          colliders.push({ kind: "box", cx: TX, cz: solidZ, y0: F - 0.05, y1: gy + 0.15, hx: hx + wallT, hz: wallT / 2 });
        }
        {
          const mouthZ = mouthSide === 1 ? zS + wallT / 2 : zN - wallT / 2;
          const lint = new THREE9.Mesh(boxGeo, beamMat);
          lint.scale.set(T.clearW + wallT * 2, gy + 0.15 - (F + T.ceilClear), wallT);
          lint.position.set(TX, (F + T.ceilClear + gy + 0.15) / 2, mouthZ);
          staticRoot.add(lint);
          colliders.push({ kind: "box", cx: TX, cz: mouthZ, y0: F + T.ceilClear, y1: gy + 0.15, hx: hx + wallT, hz: wallT / 2 });
        }
        {
          const fl = new THREE9.Mesh(boxGeo, dirtFloorMat);
          fl.scale.set(T.clearW + wallT * 2, 0.12, T.shaftHalfZ * 2);
          fl.position.set(TX, F - 0.06, cz);
          fl.receiveShadow = hi;
          staticRoot.add(fl);
        }
        {
          const pit = new THREE9.Mesh(
            new THREE9.PlaneGeometry(T.clearW, T.shaftHalfZ * 2 - 0.2),
            pitMat
          );
          pit.rotation.x = -Math.PI / 2;
          pit.position.set(TX, gy + 0.03, cz);
          staticRoot.add(pit);
        }
        for (let i = 0; i < T.rungs; i++) {
          const ry = mouthSide === 1 ? gy - i * T.rise : F + i * T.rise;
          const rz = cz - T.shaftHalfZ + (i + 0.5) * T.run;
          const rung = new THREE9.Mesh(boxGeo, rungMat);
          rung.scale.set(T.clearW, 0.11, T.run);
          rung.position.set(TX, ry - 0.055, rz);
          rung.castShadow = hi;
          staticRoot.add(rung);
          colliders.push({ kind: "box", cx: TX, cz: rz, y0: ry - T.rise, y1: ry, hx, hz: T.run / 2, stair: true });
        }
        {
          const len = Math.hypot(T.rungs * T.run, T.rungs * T.rise) + 0.4;
          const midZ = cz - T.shaftHalfZ + T.rungs * T.run / 2;
          const midY = mouthSide === 1 ? (gy + gy - T.rungs * T.rise) / 2 : (F + gy) / 2;
          for (const sx of [-hx + 0.07, hx - 0.07]) {
            const str = new THREE9.Mesh(boxGeo, beamMat);
            str.scale.set(0.1, len, 0.09);
            str.position.set(TX + sx, midY, midZ);
            str.rotation.x = mouthSide === 1 ? -Math.atan2(T.rise, T.run) : Math.atan2(T.rise, T.run);
            staticRoot.add(str);
          }
        }
        for (const [sx, sz, w, d] of [
          [-(hx + 0.275), 0, 0.55, T.shaftHalfZ * 2 + 0.5],
          [hx + 0.275, 0, 0.55, T.shaftHalfZ * 2 + 0.5],
          [0, -(T.shaftHalfZ + 0.15), T.clearW + wallT + 1, 0.6],
          [0, T.shaftHalfZ + 0.15, T.clearW + wallT + 1, 0.6]
        ]) {
          const deck = new THREE9.Mesh(boxGeo, rungMat);
          deck.scale.set(w, 0.15, d);
          deck.position.set(TX + sx, gy + 0.075, cz + sz);
          deck.castShadow = hi;
          deck.receiveShadow = hi;
          staticRoot.add(deck);
          colliders.push({ kind: "box", cx: TX + sx, cz: cz + sz, y0: gy, y1: gy + 0.15, hx: w / 2, hz: d / 2 });
        }
      };
      buildShaft(T.inZ, 1);
      {
        const lid = new THREE9.Mesh(boxGeo, lidMat);
        lid.scale.set(T.clearW, 0.1, T.shaftHalfZ * 2 - 0.3);
        lid.position.set(TX - 2.6, gy + 0.06, T.inZ - 0.2);
        lid.rotation.x = -0.04;
        lid.castShadow = hi;
        staticRoot.add(lid);
        for (const [dx, dz] of [[-2.75, -0.9], [-1.75, -1.4]]) {
          const plank = new THREE9.Mesh(boxGeo, beamMat);
          plank.scale.set(0.16, 0.07, 1.9);
          plank.position.set(TX + dx, gy + 0.05, T.inZ + dz);
          plank.rotation.y = 0.3 * (dx < 0 ? 1 : -1);
          staticRoot.add(plank);
        }
      }
      {
        const z0 = T.tubeZ0, z1 = T.tubeZ1;
        const nSeg = 12;
        const segLen = (z1 - z0) / nSeg;
        for (let s = 0; s < nSeg; s++) {
          const sz = z0 + (s + 0.5) * segLen;
          {
            const fl = new THREE9.Mesh(boxGeo, dirtFloorMat);
            fl.scale.set(T.clearW + wallT * 2, 0.12, segLen);
            fl.position.set(TX, F - 0.06, sz);
            fl.receiveShadow = hi;
            staticRoot.add(fl);
          }
          {
            const ce = new THREE9.Mesh(boxGeo, dirtCeilMat);
            ce.scale.set(T.clearW + wallT * 2, 0.2, segLen);
            ce.position.set(TX, F + T.ceilClear + 0.1, sz);
            staticRoot.add(ce);
            colliders.push({ kind: "box", cx: TX, cz: sz, y0: F + T.ceilClear, y1: F + T.ceilClear + 0.2, hx: hx + wallT, hz: segLen / 2 });
          }
          for (const sx of [-(hx + wallT / 2), hx + wallT / 2]) {
            const wall = new THREE9.Mesh(boxGeo, lagMat);
            wall.scale.set(wallT, T.ceilClear + 0.1, segLen);
            wall.position.set(TX + sx, F + (T.ceilClear + 0.1) / 2 - 0.05, sz);
            staticRoot.add(wall);
            colliders.push({ kind: "box", cx: TX + sx, cz: sz, y0: F - 0.05, y1: F + T.ceilClear + 0.05, hx: wallT / 2, hz: segLen / 2 });
          }
          if (s % 2 === 1) {
            for (const sx of [-hx + 0.08, hx - 0.08]) {
              const post = new THREE9.Mesh(boxGeo, beamMat);
              post.scale.set(0.15, T.ceilClear - 0.05, 0.15);
              post.position.set(TX + sx, F + (T.ceilClear - 0.05) / 2, sz);
              post.castShadow = hi;
              staticRoot.add(post);
              colliders.push({ kind: "box", cx: TX + sx, cz: sz, y0: F, y1: F + T.ceilClear - 0.05, hx: 0.075, hz: 0.075 });
            }
            const cap = new THREE9.Mesh(boxGeo, beamMat);
            cap.scale.set(T.clearW, 0.16, 0.16);
            cap.position.set(TX, F + T.ceilClear - 0.08, sz);
            cap.castShadow = hi;
            staticRoot.add(cap);
          }
        }
        {
          const wz = 652;
          const tray = new THREE9.Mesh(boxGeo, beamMat);
          tray.scale.set(0.62, 0.26, 0.95);
          tray.position.set(TX + 0.64, F + 0.2, wz);
          tray.rotation.x = 0.06;
          tray.castShadow = hi;
          staticRoot.add(tray);
          colliders.push({ kind: "box", cx: TX + 0.64, cz: wz, y0: F, y1: F + 0.34, hx: 0.31, hz: 0.5 });
          const wheel = new THREE9.Mesh(new THREE9.CylinderGeometry(0.16, 0.16, 0.06, 10), lidMat);
          wheel.rotation.z = Math.PI / 2;
          wheel.position.set(TX + 0.64, F + 0.16, wz - 0.6);
          staticRoot.add(wheel);
          for (const [lx, lz] of [[-0.22, 0.42], [0.22, 0.42], [-0.22, -0.35], [0.22, -0.35]]) {
            const leg = new THREE9.Mesh(boxGeo, beamMat);
            leg.scale.set(0.05, 0.14, 0.05);
            leg.position.set(TX + 0.64 + lx, F + 0.07, wz + lz);
            staticRoot.add(leg);
          }
          const handle = new THREE9.Mesh(boxGeo, beamMat);
          handle.scale.set(0.05, 0.05, 0.8);
          handle.position.set(TX + 0.64, F + 0.42, wz + 0.85);
          handle.rotation.x = 0.45;
          staticRoot.add(handle);
          const pile = new THREE9.Mesh(new THREE9.SphereGeometry(0.45, 8, 6), dirtCeilMat);
          pile.scale.set(1.1, 0.5, 1);
          pile.position.set(TX + 0.55, F + 0.1, wz + 1.5);
          staticRoot.add(pile);
          for (let b = 0; b < 4; b++) {
            const board = new THREE9.Mesh(boxGeo, beamMat);
            board.scale.set(0.24, 0.06, 2.2);
            board.position.set(TX - 0.62, F + 0.1 + b * 0.07, 664 + b * 0.16);
            board.rotation.y = 0.12 * (b % 2 ? 1 : -1);
            board.castShadow = hi;
            staticRoot.add(board);
          }
          colliders.push({ kind: "box", cx: TX - 0.62, cz: 664.2, y0: F, y1: F + 0.4, hx: 0.14, hz: 1.2 });
          const bucket = new THREE9.Mesh(new THREE9.CylinderGeometry(0.16, 0.12, 0.3, 8), lidMat);
          bucket.position.set(TX + 0.68, F + 0.15, 671);
          staticRoot.add(bucket);
        }
        for (const [lz, side] of [[645.2, -1], [684.2, -1]]) {
          const lamp = new THREE9.Mesh(boxGeo, lampMat);
          lamp.scale.set(0.13, 0.2, 0.13);
          lamp.position.set(TX + side * (hx - 0.02), F + 1.5, lz);
          staticRoot.add(lamp);
          const arm = new THREE9.Mesh(boxGeo, beamMat);
          arm.scale.set(0.16, 0.05, 0.05);
          arm.position.set(TX + side * (hx - 0.12), F + 1.52, lz);
          staticRoot.add(arm);
          const hook = new THREE9.Mesh(boxGeo, beamMat);
          hook.scale.set(0.05, 0.16, 0.05);
          hook.position.set(TX + side * (hx + 0.06), F + 1.44, lz);
          staticRoot.add(hook);
          const glow = new THREE9.Mesh(new THREE9.CircleGeometry(1.7, 14), glowMat);
          glow.rotation.x = -Math.PI / 2;
          glow.position.set(TX, F + 0.02, lz);
          staticRoot.add(glow);
        }
      }
      buildShaft(T.outZ, -1);
      {
        const cz = T.outZ;
        const crate = new THREE9.Mesh(boxGeo, beamMat);
        crate.scale.set(0.95, 0.55, 0.65);
        crate.position.set(TX - 0.5, F + 0.28, cz + 0.9);
        crate.castShadow = hi;
        staticRoot.add(crate);
        colliders.push({ kind: "box", cx: TX - 0.5, cz: cz + 0.9, y0: F, y1: F + 0.56, hx: 0.475, hz: 0.325 });
        const crate2 = new THREE9.Mesh(boxGeo, beamMat);
        crate2.scale.set(0.55, 0.4, 0.5);
        crate2.position.set(TX - 0.5, F + 0.75, cz + 0.85);
        crate2.rotation.y = 0.3;
        staticRoot.add(crate2);
        lootSpots.push({ x: TX - 0.5, z: cz + 0.9, y: F + 0.62, tier: "military", inside: true, guaranteed: true, forceId: "crossbow" });
        lootSpots.push({ x: TX + 0.55, z: cz + 0.6, y: F + 0.35, tier: "military", inside: true, guaranteed: true, forceId: "bolt" });
        lootSpots.push({ x: TX - 0.5, z: cz + 1.6, y: F + 0.62, tier: "military", inside: true, guaranteed: true, forceId: "medkit" });
        lootSpots.push({ x: TX + 0.55, z: cz + 1.6, y: F + 0.62, tier: "military", inside: true, guaranteed: true, forceId: "pnv" });
        lootSpots.push({ x: TX + 0.55, z: cz + 1.6, y: F + 0.35, tier: "military", inside: true, guaranteed: true });
        lootSpots.push({ x: TX - 0.55, z: 664.2, y: F + 0.42, tier: "mid", inside: true, guaranteed: true });
        {
          const lid = new THREE9.Mesh(boxGeo, lidMat);
          lid.scale.set(T.clearW, 0.1, T.shaftHalfZ * 2 - 0.3);
          lid.position.set(TX, gy + 0.06, cz + T.shaftHalfZ + 2.6);
          lid.rotation.x = -0.04;
          lid.castShadow = hi;
          staticRoot.add(lid);
        }
        for (const [dx, dz, r] of [
          [-2.9, -2.1, 0.75],
          [3, -1.8, 0.9],
          [-3.6, 3.4, 0.7],
          [3.4, 3, 0.7],
          [2.4, 4.4, 0.8]
        ]) {
          const bush = new THREE9.Group();
          for (let k = 0; k < 3; k++) {
            const blob = new THREE9.Mesh(new THREE9.SphereGeometry(r * (0.55 + k * 0.18), 7, 5), bushMat);
            blob.position.set((k - 1) * r * 0.5, (r * 0.42 + k * 0.16) * 0.82, (k % 2 ? 0.3 : -0.3) * r);
            blob.castShadow = hi;
            bush.add(blob);
          }
          bush.position.set(TX + dx, gy + 0.12, cz + dz);
          staticRoot.add(bush);
        }
        for (const [dx, dz, s] of [[-3.6, 0.6, 0.5], [3.5, -0.5, 0.38]]) {
          const rock = new THREE9.Mesh(new THREE9.SphereGeometry(s, 6, 4), rockMat2);
          rock.scale.y = 0.55;
          rock.position.set(TX + dx, gy + 0.05, cz + dz);
          rock.castShadow = hi;
          staticRoot.add(rock);
        }
      }
    }
  }
  {
    const ch = towns.find((t) => t.kind === "watertower");
    if (ch) {
      const gy = WATERTOWER.baseH;
      const P = (dx, dz) => [WATERTOWER.x + dx, WATERTOWER.z + dz];
      const brickMat = lam(9068359);
      const brickMat2 = lam(8214080);
      const concMat = lam(9407364);
      const steelMat = lam(10133670);
      const roofMat = lam(5330255);
      const woodMat = lam(7230006);
      const darkMat = new THREE9.MeshBasicMaterial({ color: 2367258 });
      const W = WATERTOWER.sW, D = WATERTOWER.sD, H = WATERTOWER.sH, T = WATERTOWER.wallT;
      const [tx, tz] = P(0, 0);
      {
        const f = new THREE9.Mesh(boxGeo, concMat);
        f.scale.set(W + 1.8, 0.5, D + 1.8);
        f.position.set(tx, gy + 0.25, tz);
        f.castShadow = hi;
        f.receiveShadow = hi;
        staticRoot.add(f);
      }
      {
        const dW = WATERTOWER.doorW, dH = WATERTOWER.doorH;
        const sides = [
          { dx: 0, dz: -D / 2, sx: W, sz: T },
          // север
          { dx: W / 2, dz: 0, sx: T, sz: D },
          // восток
          { dx: 0, dz: D / 2, sx: W, sz: T },
          // юг — вход
          { dx: -W / 2, dz: 0, sx: T, sz: D }
          // запад
        ];
        sides.forEach((sd, idx) => {
          const wx = tx + sd.dx, wz = tz + sd.dz;
          const mat = idx % 2 === 0 ? brickMat : brickMat2;
          if (idx === 2) {
            const segW = (sd.sx - dW) / 2;
            addWall(wx - (dW / 2 + segW / 2), gy + H / 2, wz, segW, H, T, 0, mat);
            addWall(wx + (dW / 2 + segW / 2), gy + H / 2, wz, segW, H, T, 0, mat);
            addWall(wx, gy + (dH + H) / 2, wz, dW, H - dH, T, 0, mat);
            addTrim(wx - (dW / 2 + 0.11), gy + dH / 2, wz, 0.22, dH, T + 0.16);
            addTrim(wx + (dW / 2 + 0.11), gy + dH / 2, wz, 0.22, dH, T + 0.16);
            addTrim(wx, gy + dH + 0.1, wz, dW + 0.44, 0.2, T + 0.16);
            const oz = wz + (T / 2 + 0.5);
            const step = new THREE9.Mesh(boxGeo, concMat);
            step.scale.set(dW + 0.6, 0.18, 1);
            step.position.set(wx, gy + 0.09, oz);
            step.castShadow = hi;
            step.receiveShadow = hi;
            staticRoot.add(step);
            colliders.push({ kind: "box", cx: wx, cz: oz, y0: gy, y1: gy + 0.18, hx: (dW + 0.6) / 2, hz: 0.5 });
            const back = new THREE9.Mesh(boxGeo, darkMat);
            back.scale.set(dW - 0.04, dH - 0.04, 0.06);
            back.position.set(wx, gy + dH / 2, wz);
            staticRoot.add(back);
          } else {
            addWall(wx, gy + H / 2, wz, sd.sx, H, sd.sz, 0, mat);
          }
        });
        const fl = new THREE9.Mesh(boxGeo, concMat);
        fl.scale.set(W - 2 * T + 0.1, 0.1, D - 2 * T + 0.1);
        fl.position.set(tx, gy + 0.05, tz);
        fl.receiveShadow = hi;
        staticRoot.add(fl);
        const belt = new THREE9.Mesh(boxGeo, concMat);
        belt.scale.set(W + 0.5, 0.34, D + 0.5);
        belt.position.set(tx, gy + H - 0.45, tz);
        belt.castShadow = hi;
        staticRoot.add(belt);
      }
      {
        const riser = new THREE9.Mesh(new THREE9.CylinderGeometry(0.45, 0.45, H, 10), steelMat);
        riser.position.set(tx, gy + H / 2, tz);
        riser.castShadow = hi;
        staticRoot.add(riser);
        colliders.push({ kind: "cylinder", cx: tx, cz: tz, y0: gy, y1: gy + H, r: 0.55 });
        for (const fy2 of [gy + 2.2, gy + 8.2]) {
          const flange = new THREE9.Mesh(new THREE9.CylinderGeometry(0.62, 0.62, 0.16, 10), roofMat);
          flange.position.set(tx, fy2, tz);
          staticRoot.add(flange);
        }
      }
      {
        const gHalf = WATERTOWER.gHalf;
        const platY = gy + H;
        const plat = new THREE9.Mesh(boxGeo, concMat);
        plat.scale.set(gHalf * 2, 0.4, gHalf * 2);
        plat.position.set(tx, platY + 0.2, tz);
        plat.castShadow = hi;
        plat.receiveShadow = hi;
        staticRoot.add(plat);
        colliders.push({ kind: "box", cx: tx, cz: tz, y0: platY, y1: platY + 0.4, hx: gHalf, hz: gHalf });
        const railSides = [
          [0, -gHalf, gHalf * 2, 0.1],
          [-gHalf, 0, 0.1, gHalf * 2],
          [gHalf, 0, 0.1, gHalf * 2],
          [-0.8, gHalf, 7, 0.1]
        ];
        for (const [px, pz, pw, pd] of railSides) {
          for (const [ry, rh] of [[0.95, 0.1], [0.55, 0.08]]) {
            const rail = new THREE9.Mesh(boxGeo, woodMat);
            rail.scale.set(pw, rh, pd);
            rail.position.set(tx + px, platY + 0.4 + ry, tz + pz);
            staticRoot.add(rail);
          }
          colliders.push({ kind: "box", cx: tx + px, cz: tz + pz, y0: platY + 0.4, y1: platY + 1.4, hx: pw / 2, hz: pd / 2 });
        }
        for (const [px, pz] of [[-gHalf, -gHalf], [gHalf, -gHalf], [-gHalf, gHalf], [gHalf, gHalf], [0, -gHalf], [-gHalf, 0], [gHalf, 0], [-4, gHalf], [2.7, gHalf]]) {
          const post = new THREE9.Mesh(new THREE9.CylinderGeometry(0.07, 0.07, 1, 6), woodMat);
          post.position.set(tx + px, platY + 0.9, tz + pz);
          staticRoot.add(post);
        }
      }
      {
        const tankR = WATERTOWER.tankR, tankH = WATERTOWER.tankH;
        const bY = gy + H + 0.4;
        const tank = new THREE9.Mesh(new THREE9.CylinderGeometry(tankR, tankR, tankH, 14), steelMat);
        tank.position.set(tx, bY + tankH / 2, tz);
        tank.castShadow = hi;
        staticRoot.add(tank);
        colliders.push({ kind: "cylinder", cx: tx, cz: tz, y0: bY, y1: bY + tankH, r: tankR + 0.05 });
        for (const hy of [bY + tankH * 0.3, bY + tankH * 0.75]) {
          const hoop = new THREE9.Mesh(new THREE9.TorusGeometry(tankR + 0.03, 0.05, 6, 18), roofMat);
          hoop.rotation.x = Math.PI / 2;
          hoop.position.set(tx, hy, tz);
          staticRoot.add(hoop);
        }
        const hatch = new THREE9.Mesh(new THREE9.CylinderGeometry(0.4, 0.4, 0.08, 10), darkMat);
        hatch.rotation.z = Math.PI / 2;
        hatch.position.set(tx + tankR - 0.18, bY + tankH - 0.55, tz);
        staticRoot.add(hatch);
        const roof = new THREE9.Mesh(new THREE9.ConeGeometry(WATERTOWER.roofR, WATERTOWER.roofH, 14), roofMat);
        roof.position.set(tx, bY + tankH + WATERTOWER.roofH / 2, tz);
        roof.castShadow = hi;
        staticRoot.add(roof);
        const spikeY = bY + tankH + WATERTOWER.roofH;
        const spike = new THREE9.Mesh(new THREE9.CylinderGeometry(0.06, 0.06, WATERTOWER.spireH, 6), roofMat);
        spike.position.set(tx, spikeY + WATERTOWER.spireH / 2, tz);
        staticRoot.add(spike);
        const vane = new THREE9.Mesh(boxGeo, roofMat);
        vane.scale.set(0.72, 0.09, 0.16);
        vane.position.set(tx + 0.3, spikeY + WATERTOWER.spireH - 0.12, tz);
        staticRoot.add(vane);
        const vane2 = new THREE9.Mesh(boxGeo, roofMat);
        vane2.scale.set(0.16, 0.09, 0.5);
        vane2.position.set(tx - 0.3, spikeY + WATERTOWER.spireH - 0.12, tz);
        staticRoot.add(vane2);
      }
      addStairs(tx + 3.4, tz + 22, gy, 35, "n");
      lootSpots.push({ x: tx - 3.2, z: tz - 3.2, y: gy + H + 0.75, tier: "military", inside: false, guaranteed: true });
      lootSpots.push({ x: tx + 2.8, z: tz - 2.6, y: gy + H + 0.75, tier: "military", inside: false });
      lootSpots.push({ x: tx - 2.9, z: tz + 2.4, y: gy + H + 0.75, tier: "mid", inside: false });
      lootSpots.push({ x: tx + 1.3, z: tz + 1.3, y: gy + 0.3, tier: "mid", inside: true });
      lootSpots.push({ x: tx - 1.2, z: tz - 1, y: gy + 0.3, tier: "common", inside: true });
      lootSpots.push({ x: tx + 1.5, z: tz + 6.5, y: gy + 0.25, tier: "common", inside: false });
      {
        const [sx, sz] = P(2.2, 8.4);
        const sy = terrainHeight(sx, sz);
        const g = new THREE9.Group();
        g.position.set(sx, sy + 0.1, sz);
        g.rotation.y = 0.15;
        for (const px of [-1.05, 1.05]) {
          const pole = new THREE9.Mesh(signPoleGeo, signPoleMat);
          pole.position.set(px, 1.3, 0);
          pole.castShadow = hi;
          g.add(pole);
        }
        const panel = textPanel(2.3, 1.3, (gc, w, h) => {
          gc.fillStyle = "#15508a";
          gc.fillRect(0, 0, w, h);
          gc.strokeStyle = "#ffe066";
          gc.lineWidth = 6;
          gc.strokeRect(8, 8, w - 16, h - 16);
          gc.fillStyle = "#ffffff";
          gc.font = "bold 26px Arial";
          gc.textAlign = "center";
          gc.fillText("\u0411\u0410\u0428\u041D\u042F \xAB\u0410\u0420\u0422\u0415\u0417\u0418\u0410\u041D\xBB", w / 2, 40);
          gc.font = "bold 18px Arial";
          gc.fillStyle = "#ffe066";
          gc.fillText("\u0412\u041E\u0414\u041E\u041D\u0410\u041F\u041E\u0420\u041D\u0410\u042F \xB7 1927", w / 2, 70);
          gc.fillStyle = "#dfe8df";
          gc.font = "13px Arial";
          gc.fillText("\u0413\u0410\u041B\u0415\u0420\u0415\u042F 11 \u041C \xB7 \u0421\u0425\u0420\u041E\u041D \u041D\u0410\u0412\u0415\u0420\u0425\u0423", w / 2, h - 22);
        });
        panel.position.set(0, 2, 0.05);
        g.add(panel);
        staticRoot.add(g);
        colliders.push({ kind: "cylinder", cx: sx, cz: sz, y0: sy, y1: sy + 2.6, r: 0.13 });
      }
      {
        const dirtMat2 = lam(7824972);
        const dirtGeo2 = new THREE9.PlaneGeometry(1, 1);
        dirtGeo2.rotateX(-Math.PI / 2);
        const path = [...ARTESIAN_PATH];
        for (let s = 0; s < path.length - 1; s++) {
          const [ax, az] = path[s], [bx2, bz2] = path[s + 1];
          const segLen = Math.hypot(bx2 - ax, bz2 - az);
          const steps = Math.ceil(segLen / 4);
          for (let i = 0; i < steps; i++) {
            const x0 = ax + (bx2 - ax) * i / steps, z0 = az + (bz2 - az) * i / steps;
            const x1 = ax + (bx2 - ax) * (i + 1) / steps, z1 = az + (bz2 - az) * (i + 1) / steps;
            const yA = terrainHeight(x0, z0) + 0.22;
            const yB = terrainHeight(x1, z1) + 0.22;
            const len = Math.hypot(x1 - x0, z1 - z0);
            const plate = new THREE9.Mesh(dirtGeo2, dirtMat2);
            plate.scale.set(4.6, 1, len + 0.6);
            plate.rotation.order = "YXZ";
            plate.rotation.y = Math.atan2(x1 - x0, z1 - z0);
            plate.rotation.x = -Math.atan2(yB - yA, len);
            plate.position.set((x0 + x1) / 2, (yA + yB) / 2, (z0 + z1) / 2);
            plate.receiveShadow = hi;
            staticRoot.add(plate);
          }
        }
        {
          const [sx, sz] = P(-9, 3.4);
          const post = new THREE9.Mesh(new THREE9.CylinderGeometry(0.05, 0.05, 1.6, 6), lam(4868682));
          post.position.set(sx, terrainHeight(sx, sz) + 0.8, sz);
          staticRoot.add(post);
          const board = new THREE9.Mesh(new THREE9.PlaneGeometry(1.1, 0.5), new THREE9.MeshLambertMaterial({ color: 3037742 }));
          board.position.set(sx, terrainHeight(sx, sz) + 1.45, sz);
          board.rotation.y = Math.PI / 2;
          staticRoot.add(board);
        }
      }
    }
  }
  {
    const sg = towns.find((t) => t.kind === "signal");
    if (sg) {
      const CX = SIGNAL.x, CZ2 = SIGNAL.z;
      const gy = SIGNAL.baseH;
      const H1 = 9.28, HC = SIGNAL.cabY;
      const woodM = lam(7230006);
      const wood2M = lam(8214584);
      const darkM = lam(4864550);
      const steelM = lam(9080724);
      const redM = lam(11547672);
      const sandM = lam(10129528);
      for (const [lx, lz] of [[-11, -2], [-7, -2], [-7, 2], [-11, 2]]) {
        const bx = CX + lx * 1, bz = CZ2 + lz * 1.3;
        const tx = CX + lx * 1, tz = CZ2 + lz * 0.86;
        const dy = HC + 0.5;
        const dx = tx - bx, dz = tz - bz;
        const len = Math.hypot(dx, dy, dz);
        const leg = new THREE9.Mesh(new THREE9.CylinderGeometry(0.15, 0.2, len, 8), woodM);
        leg.position.set((bx + tx) / 2, gy + dy / 2, (bz + tz) / 2);
        leg.quaternion.setFromUnitVectors(
          new THREE9.Vector3(0, 1, 0),
          new THREE9.Vector3(dx / len, dy / len, dz / len)
        );
        leg.castShadow = hi;
        staticRoot.add(leg);
        colliders.push({ kind: "cylinder", cx: (bx + tx) / 2, cz: (bz + tz) / 2, y0: gy, y1: gy + HC, r: 0.26 });
      }
      for (const zz of [-2.55, 2.55]) {
        for (const tilt of [0.42, -0.42]) {
          const brace = new THREE9.Mesh(boxGeo, wood2M);
          brace.scale.set(0.09, 8.6, 0.16);
          brace.position.set(CX - 9, gy + 4.8, CZ2 + zz);
          brace.rotation.x = tilt * (zz > 0 ? 1 : -1);
          brace.castShadow = hi;
          staticRoot.add(brace);
        }
      }
      for (const by of [5.2, 10.4, 15.6]) {
        for (const [ax2, az2, alongX] of [[CX - 9, CZ2 - 2.35, true], [CX - 9, CZ2 + 2.35, true], [CX - 10.8, CZ2, false], [CX - 7.2, CZ2, false]]) {
          const beam = new THREE9.Mesh(boxGeo, wood2M);
          beam.scale.set(alongX ? 4.2 : 0.13, 0.15, alongX ? 0.13 : 4.2);
          beam.position.set(ax2, gy + by, az2);
          staticRoot.add(beam);
        }
      }
      for (const [lx, lz] of [[4.8, -0.6], [9.2, -0.6], [9.2, 2.8], [4.8, 2.8]]) {
        const leg = new THREE9.Mesh(new THREE9.CylinderGeometry(0.12, 0.16, H1 + 0.4, 8), woodM);
        leg.position.set(CX + lx, gy + (H1 + 0.4) / 2, CZ2 + lz);
        leg.castShadow = hi;
        staticRoot.add(leg);
        colliders.push({ kind: "cylinder", cx: CX + lx, cz: CZ2 + lz, y0: gy, y1: gy + H1, r: 0.22 });
      }
      {
        const plat = new THREE9.Mesh(boxGeo, wood2M);
        plat.scale.set(4.6, 0.22, 5.2);
        plat.position.set(CX + 7, gy + H1 - 0.11, CZ2 + 1.1);
        plat.castShadow = hi;
        plat.receiveShadow = hi;
        staticRoot.add(plat);
        colliders.push({ kind: "box", cx: CX + 7, cz: CZ2 + 1.1, y0: gy + H1 - 0.22, y1: gy + H1, hx: 2.3, hz: 2.6 });
        const mkRail = (cx2, cz2, len, alongX, hgt = 1) => {
          const r = new THREE9.Mesh(boxGeo, woodM);
          r.scale.set(alongX ? len : 0.09, hgt, alongX ? 0.09 : len);
          r.position.set(cx2, gy + H1 + hgt / 2, cz2);
          r.castShadow = hi;
          staticRoot.add(r);
          colliders.push({ kind: "box", cx: cx2, cz: cz2, y0: gy + H1, y1: gy + H1 + hgt, hx: alongX ? len / 2 : 0.05, hz: alongX ? 0.05 : len / 2 });
        };
        mkRail(CX + 7.55, CZ2 + 3.7, 3.5, true);
        mkRail(CX + 5.2, CZ2 + 3.7, 1.2, true, 0.45);
        mkRail(CX + 7.7, CZ2 - 1.5, 3.2, true);
        mkRail(CX + 5.5, CZ2 - 1.5, 1.2, true, 0.45);
        mkRail(CX + 4.7, CZ2 + 1.1, 5.2, false);
        mkRail(CX + 9.3, CZ2 + 1.1, 5.2, false);
      }
      {
        const plat = new THREE9.Mesh(boxGeo, wood2M);
        plat.scale.set(4.4, 0.22, 4.4);
        plat.position.set(CX - 9, gy + HC - 0.11, CZ2);
        plat.castShadow = hi;
        plat.receiveShadow = hi;
        staticRoot.add(plat);
        colliders.push({ kind: "box", cx: CX - 9, cz: CZ2, y0: gy + HC - 0.22, y1: gy + HC, hx: 2.2, hz: 2.2 });
        const mkPar = (cx2, cz2, len, alongX, hgt = 1.15) => {
          const w = new THREE9.Mesh(boxGeo, woodM);
          w.scale.set(alongX ? len : 0.12, hgt, alongX ? 0.12 : len);
          w.position.set(cx2, gy + HC + hgt / 2, cz2);
          w.castShadow = hi;
          staticRoot.add(w);
          colliders.push({ kind: "box", cx: cx2, cz: cz2, y0: gy + HC, y1: gy + HC + hgt, hx: alongX ? len / 2 : 0.06, hz: alongX ? 0.06 : len / 2 });
        };
        mkPar(CX - 10.9, CZ2 + 2.2, 2.6, true);
        mkPar(CX - 7.6, CZ2 + 2.2, 1.6, true);
        mkPar(CX - 10.2, CZ2 - 0.85, 2, true);
        mkPar(CX - 7.3, CZ2 - 0.85, 1, true);
        mkPar(CX - 8.5, CZ2 - 0.85, 1.4, true, 0.45);
        mkPar(CX - 11.1, CZ2 - 1.15, 1.6, false);
        mkPar(CX - 6.9, CZ2 - 1.15, 1.6, false);
        mkPar(CX - 11.1, CZ2 + 1.15, 1.6, false);
        mkPar(CX - 6.9, CZ2 + 1.15, 1.6, false);
        for (const [px2, pz2] of [[-11, -2], [-7, -2], [-7, 2], [-11, 2]]) {
          const post = new THREE9.Mesh(boxGeo, woodM);
          post.scale.set(0.16, 2.05, 0.16);
          post.position.set(CX + px2, gy + HC + 1.02, CZ2 + pz2);
          post.castShadow = hi;
          staticRoot.add(post);
        }
        const roof = new THREE9.Mesh(new THREE9.ConeGeometry(3.6, 1.9, 4), darkM);
        roof.position.set(CX - 9, gy + HC + 2.05 + 0.95, CZ2);
        roof.rotation.y = Math.PI / 4;
        roof.castShadow = hi;
        staticRoot.add(roof);
        const lampPole = new THREE9.Mesh(new THREE9.CylinderGeometry(0.03, 0.03, 0.5, 6), steelM);
        lampPole.position.set(CX - 9, gy + HC + 3.3, CZ2);
        staticRoot.add(lampPole);
        const lamp = new THREE9.Mesh(new THREE9.SphereGeometry(0.14, 10, 8), redM);
        lamp.position.set(CX - 9, gy + HC + 3.6, CZ2);
        staticRoot.add(lamp);
        const table = new THREE9.Mesh(boxGeo, wood2M);
        table.scale.set(1.1, 0.08, 0.75);
        table.position.set(CX - 9, gy + HC + 0.82, CZ2 + 2.05);
        table.castShadow = hi;
        staticRoot.add(table);
        for (const [tx2, tz2] of [[-9.45, 2.05 - 0.28], [-8.55, 2.05 - 0.28], [-9.45, 2.05 + 0.28], [-8.55, 2.05 + 0.28]]) {
          const leg = new THREE9.Mesh(boxGeo, woodM);
          leg.scale.set(0.07, 0.78, 0.07);
          leg.position.set(CX + tx2, gy + HC + 0.39, CZ2 + tz2);
          staticRoot.add(leg);
        }
        {
          const z4 = ZIPLINES[3];
          const yaw4 = Math.atan2(z4.bx - z4.ax, z4.bz - z4.az);
          const strut = new THREE9.Mesh(boxGeo, steelM);
          strut.scale.set(0.14, 0.62, 0.14);
          strut.position.set(498.25, gy + HC + 1.46, -235.35);
          strut.castShadow = hi;
          staticRoot.add(strut);
          const armB = new THREE9.Mesh(new THREE9.CylinderGeometry(0.05, 0.05, 0.85, 6), steelM);
          armB.rotation.z = Math.PI / 2;
          armB.rotation.y = yaw4;
          armB.position.set((498.1 + z4.ax) / 2, z4.ay - 0.05, (CZ2 + z4.az) / 2);
          armB.castShadow = hi;
          staticRoot.add(armB);
          const rdx = z4.ax - (CX - 9), rdz = z4.az - CZ2;
          const rr = Math.hypot(rdx, rdz);
          const eaveX = CX - 9 + rdx / rr * 3.6, eaveZ = CZ2 + rdz / rr * 3.6;
          const eaveY = gy + HC + 2.05 + 0.95 - 1.9 / 2;
          const dxT = z4.ax - eaveX, dyT = z4.ay - eaveY, dzT = z4.az - eaveZ;
          const lenT = Math.hypot(dxT, dyT, dzT);
          const tie4 = new THREE9.Mesh(new THREE9.CylinderGeometry(0.028, 0.028, lenT, 5), steelM);
          tie4.position.set((eaveX + z4.ax) / 2, (eaveY + z4.ay) / 2, (eaveZ + z4.az) / 2);
          tie4.quaternion.setFromUnitVectors(
            new THREE9.Vector3(0, 1, 0),
            new THREE9.Vector3(dxT / lenT, dyT / lenT, dzT / lenT)
          );
          staticRoot.add(tie4);
          const aM4 = new THREE9.Mesh(boxGeo, steelM);
          aM4.scale.set(0.24, 0.24, 0.24);
          aM4.position.set(z4.ax, z4.ay, z4.az);
          aM4.castShadow = hi;
          staticRoot.add(aM4);
          const tag = textPanel(1.15, 0.5, (gc, w, h) => {
            gc.fillStyle = "#5a3a20";
            gc.fillRect(0, 0, w, h);
            gc.strokeStyle = "#ffe066";
            gc.lineWidth = 4;
            gc.strokeRect(4, 4, w - 8, h - 8);
            gc.fillStyle = "#ffe066";
            gc.font = "bold 15px Arial";
            gc.textAlign = "center";
            gc.textBaseline = "middle";
            gc.fillText("\u0422\u0420\u041E\u0421 \xAB\u0424\u0410\u041A\u0415\u041B\xBB", w / 2, 16);
            gc.font = "11px Arial";
            gc.fillStyle = "#e8dcc8";
            gc.fillText("\u2192 \u0410\u042D\u0420\u041E\u0414\u0420\u041E\u041C \xB7 [F]", w / 2, 34);
          });
          tag.position.set(CX - 9, gy + HC + 0.92, CZ2 + 1.7);
          tag.rotation.y = 0;
          staticRoot.add(tag);
        }
      }
      addStairs(CX - 9.05, CZ2 + 4.3, gy, 29, "e");
      addStairs(CX + 5.75, CZ2 - 2, gy + H1, 29, "w");
      {
        const fx = CX - 2.5, fz = CZ2 + 6.5;
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * Math.PI * 2;
          const stone = new THREE9.Mesh(new THREE9.DodecahedronGeometry(0.22 + i % 2 * 0.07, 0), sandM);
          stone.position.set(fx + Math.cos(a) * 0.85, gy + 0.14, fz + Math.sin(a) * 0.85);
          stone.rotation.set(i, i * 0.7, 0);
          stone.castShadow = hi;
          staticRoot.add(stone);
        }
        const ash = new THREE9.Mesh(new THREE9.CircleGeometry(0.7, 14), darkM);
        ash.rotation.x = -Math.PI / 2;
        ash.position.set(fx, gy + 0.03, fz);
        staticRoot.add(ash);
        for (const la of [0.4, 1.9, 3.4]) {
          const log = new THREE9.Mesh(new THREE9.CylinderGeometry(0.09, 0.09, 1.5, 6), darkM);
          log.position.set(fx + Math.cos(la) * 0.3, gy + 0.12, fz + Math.sin(la) * 0.3);
          log.rotation.set(Math.PI / 2 - 0.35, la, 0);
          staticRoot.add(log);
        }
        const mastX = CX + 3.2, mastZ = CZ2 - 6;
        const mast = new THREE9.Mesh(new THREE9.CylinderGeometry(0.06, 0.09, 7.2, 8), woodM);
        mast.position.set(mastX, gy + 3.6, mastZ);
        mast.castShadow = hi;
        staticRoot.add(mast);
        colliders.push({ kind: "cylinder", cx: mastX, cz: mastZ, y0: gy, y1: gy + 7.2, r: 0.14 });
        const pennant = new THREE9.Mesh(new THREE9.BufferGeometry().setFromPoints([
          new THREE9.Vector3(0, 0, 0),
          new THREE9.Vector3(0, -0.55, 0),
          new THREE9.Vector3(1.35, -0.27, 0)
        ]), new THREE9.MeshBasicMaterial({ color: 14174752, side: THREE9.DoubleSide }));
        pennant.position.set(mastX + 0.05, gy + 6.9, mastZ);
        staticRoot.add(pennant);
        const crate = new THREE9.Mesh(boxGeo, wood2M);
        crate.scale.set(1.1, 0.62, 0.7);
        crate.position.set(CX - 4.6, gy + 0.31, CZ2 + 7.4);
        crate.castShadow = hi;
        crate.receiveShadow = hi;
        staticRoot.add(crate);
        colliders.push({ kind: "box", cx: CX - 4.6, cz: CZ2 + 7.4, y0: gy, y1: gy + 0.62, hx: 0.55, hz: 0.35 });
      }
      lootSpots.push({ x: CX - 9.6, z: CZ2 - 1.3, y: gy + HC + 0.12, tier: "mid", inside: true, guaranteed: true });
      lootSpots.push({ x: CX - 8.2, z: CZ2 - 1.3, y: gy + HC + 0.12, tier: "mid", inside: true, guaranteed: true });
      lootSpots.push({ x: CX - 9, z: CZ2 + 2.05, y: gy + HC + 0.86, tier: "mid", inside: true, guaranteed: true, forceId: "flare", forceKind: "ammo" });
      lootSpots.push({ x: CX - 4.6, z: CZ2 + 7.4, y: gy + 0.64, tier: "common", inside: false });
      lootSpots.push({ x: CX + 7, z: CZ2 + 1.1, y: gy + H1 + 0.12, tier: "common", inside: false });
      {
        const px = CX - 9.05, pz = CZ2 + 6.2;
        const pole = new THREE9.Mesh(new THREE9.CylinderGeometry(0.09, 0.11, 2.6, 8), woodM);
        pole.position.set(px, gy + 1.3, pz);
        pole.castShadow = hi;
        staticRoot.add(pole);
        const panel = textPanel(3.4, 1.1, (gc, w, h) => {
          gc.fillStyle = "#5a3d22";
          gc.fillRect(0, 0, w, h);
          gc.strokeStyle = "#ffd9a0";
          gc.lineWidth = 5;
          gc.strokeRect(7, 7, w - 14, h - 14);
          gc.fillStyle = "#ffd9a0";
          gc.font = "bold 30px Arial";
          gc.textAlign = "center";
          gc.textBaseline = "middle";
          gc.fillText("\u0412\u042B\u0428\u041A\u0410 \xAB\u0424\u0410\u041A\u0415\u041B\xBB \xB7 \u041F\u041E\u0416\u0410\u0420\u041D\u042B\u0419 \u0414\u041E\u0417\u041E\u0420", w / 2, h / 2 - 14);
          gc.font = "bold 17px Arial";
          gc.fillStyle = "#ffffff";
          gc.fillText("\u0421\u0418\u0413\u041D\u0410\u041B\u042C\u041D\u042B\u0415 26,5 \u041C\u041C \u2014 \u041D\u0410\u0412\u0415\u0420\u0425\u0423 \xB7 138 \u0421\u0422\u0423\u041F\u0415\u041D\u0415\u0419", w / 2, h / 2 + 18);
        });
        panel.position.set(px, gy + 2.25, pz);
        panel.rotation.y = 0;
        staticRoot.add(panel);
        colliders.push({ kind: "box", cx: px, cz: pz, y0: gy, y1: gy + 2.6, hx: 0.15, hz: 0.15 });
      }
    }
  }
  {
    const ev = towns.find((t) => t.kind === "elevator");
    if (ev) {
      const CX = ELEVATOR.x, CZ2 = ELEVATOR.z;
      const gy = ELEVATOR.baseH;
      const P = (dx, dz) => [CX + dx, CZ2 + dz];
      const brickM = lam(10117704);
      const brickM2 = lam(9066302);
      applyWorldTexture(brickM, loadPhotoTexture("brick_wall02_diff.webp", makeBrickTexture), 0.42, 0.62);
      applyWorldTexture(brickM2, loadPhotoTexture("brick_wall02_diff.webp", makeBrickTexture), 0.4, 0.6);
      const concM = lam(9407364);
      const steelM = lam(10133670);
      const steelDkM = lam(5659488);
      const roofM = lam(5330255);
      const woodM = lam(7230006);
      const grainM = lam(14202954);
      const sackM = lam(11047010);
      const darkM = new THREE9.MeshBasicMaterial({ color: 2367258 });
      const redM = lam(12595240);
      const addSteelStairs = (x, z, baseY, steps, dir) => {
        for (let i = 0; i < steps; i++) {
          const y1 = baseY + 0.32 * (i + 1);
          const m = new THREE9.Mesh(boxGeo, steelDkM);
          m.scale.set(1.15, 0.32, 0.5);
          const off = 0.25 + i * 0.5;
          let px = x, pz = z;
          if (dir === "n") pz = z - off;
          else if (dir === "s") pz = z + off;
          else if (dir === "w") px = x - off;
          else px = x + off;
          m.position.set(px, y1 - 0.16, pz);
          if (dir === "e" || dir === "w") m.rotation.y = Math.PI / 2;
          m.castShadow = hi;
          staticRoot.add(m);
          const ew = dir === "e" || dir === "w";
          colliders.push({ kind: "box", cx: px, cz: pz, y0: y1 - 0.32, y1, hx: ew ? 0.25 : 0.575, hz: ew ? 0.575 : 0.25, stair: true });
        }
      };
      const addBrace = (x0, y0, z0, x1, y1, z1) => {
        const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
        const len = Math.hypot(dx, dy, dz);
        const rod = new THREE9.Mesh(new THREE9.CylinderGeometry(0.05, 0.05, len, 6), steelDkM);
        rod.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
        rod.quaternion.setFromUnitVectors(
          new THREE9.Vector3(0, 1, 0),
          new THREE9.Vector3(dx / len, dy / len, dz / len)
        );
        rod.castShadow = hi;
        staticRoot.add(rod);
      };
      const addLanding = (dx, dz, topY) => {
        const [lx, lz] = P(dx, dz);
        const plat = new THREE9.Mesh(boxGeo, steelDkM);
        plat.scale.set(1.7, 0.2, 1.7);
        plat.position.set(lx, topY - 0.1, lz);
        plat.castShadow = hi;
        plat.receiveShadow = hi;
        staticRoot.add(plat);
        colliders.push({ kind: "box", cx: lx, cz: lz, y0: topY - 0.2, y1: topY, hx: 0.85, hz: 0.85 });
        const leg = new THREE9.Mesh(new THREE9.CylinderGeometry(0.09, 0.09, topY - 0.2, 8), steelDkM);
        leg.position.set(lx, gy + (topY - 0.2) / 2, lz);
        leg.castShadow = hi;
        staticRoot.add(leg);
        colliders.push({ kind: "cylinder", cx: lx, cz: lz, y0: gy, y1: topY - 0.2, r: 0.12 });
        for (const [ox, oz] of [[0.7, 0.7], [-0.7, -0.7]]) {
          const post = new THREE9.Mesh(boxGeo, steelDkM);
          post.scale.set(0.07, 0.9, 0.07);
          post.position.set(lx + ox, topY + 0.45, lz + oz);
          staticRoot.add(post);
        }
      };
      {
        const W = 7, D = 7, H = 22.08, T = 0.35;
        const dW = 1.4, dH = 2.3;
        const f = new THREE9.Mesh(boxGeo, concM);
        f.scale.set(W + 1.6, 0.4, D + 1.6);
        f.position.set(CX, gy + 0.2, CZ2);
        f.castShadow = hi;
        f.receiveShadow = hi;
        staticRoot.add(f);
        colliders.push({ kind: "box", cx: CX, cz: CZ2, y0: gy, y1: gy + 0.4, hx: (W + 1.6) / 2, hz: (D + 1.6) / 2 });
        addWall(CX, gy + 0.4 + H / 2, CZ2 - D / 2, W, H, T, 0, brickM);
        addWall(CX + W / 2, gy + 0.4 + H / 2, CZ2, T, H, D, 0, brickM2);
        addWall(CX, gy + 0.4 + H / 2, CZ2 + D / 2, W, H, T, 0, brickM2);
        {
          const ax = CX - W / 2, az = CZ2;
          const segW = (D - dW) / 2;
          addWall(ax, gy + 0.4 + H / 2, az - (dW / 2 + segW / 2), T, H, segW, 0, brickM);
          addWall(ax, gy + 0.4 + H / 2, az + (dW / 2 + segW / 2), T, H, segW, 0, brickM);
          addWall(ax, gy + 0.4 + (dH + H) / 2, az, T, H - dH, dW, 0, brickM);
          addTrim(ax, gy + 0.4 + dH / 2, az - (dW / 2 + 0.11), T + 0.16, dH, 0.22);
          addTrim(ax, gy + 0.4 + dH / 2, az + (dW / 2 + 0.11), T + 0.16, dH, 0.22);
          addTrim(ax, gy + 0.4 + dH + 0.1, az, T + 0.16, 0.2, dW + 0.44);
          const step = new THREE9.Mesh(boxGeo, concM);
          step.scale.set(1, 0.2, dW + 0.6);
          step.position.set(ax - 0.85, gy + 0.1, az);
          step.castShadow = hi;
          step.receiveShadow = hi;
          staticRoot.add(step);
          colliders.push({ kind: "box", cx: ax - 0.85, cz: az, y0: gy, y1: gy + 0.2, hx: 0.5, hz: (dW + 0.6) / 2 });
          const back = new THREE9.Mesh(boxGeo, darkM);
          back.scale.set(0.06, dH - 0.04, dW - 0.04);
          back.position.set(ax, gy + 0.4 + dH / 2, az);
          staticRoot.add(back);
        }
        for (const wy of [5.5, 11, 16.5]) {
          for (const [wdx, wdz, hor] of [[0, -D / 2 - 0.03, true], [W / 2 + 0.03, 0, false], [0, D / 2 + 0.03, true]]) {
            const win = new THREE9.Mesh(boxGeo, darkM);
            win.scale.set(hor ? 0.7 : 0.06, 1.1, hor ? 0.06 : 0.7);
            win.position.set(CX + wdx, gy + 0.4 + wy, CZ2 + wdz);
            staticRoot.add(win);
          }
        }
        for (const by of [7.4, 14.7]) {
          const belt = new THREE9.Mesh(boxGeo, concM);
          belt.scale.set(W + 0.3, 0.34, D + 0.3);
          belt.position.set(CX, gy + 0.4 + by, CZ2);
          belt.castShadow = hi;
          staticRoot.add(belt);
        }
        const riser = new THREE9.Mesh(new THREE9.CylinderGeometry(0.55, 0.55, 21.1, 10), steelDkM);
        riser.position.set(CX, gy + 0.4 + 21.1 / 2, CZ2);
        riser.castShadow = hi;
        staticRoot.add(riser);
        colliders.push({ kind: "cylinder", cx: CX, cz: CZ2, y0: gy + 0.4, y1: gy + 21.5, r: 0.62 });
        const hopper = new THREE9.Mesh(new THREE9.ConeGeometry(1.15, 0.9, 10), steelM);
        hopper.rotation.x = Math.PI;
        hopper.position.set(CX, gy + 0.85, CZ2);
        hopper.castShadow = hi;
        staticRoot.add(hopper);
        lootSpots.push({ x: CX + 1.9, z: CZ2 + 1.4, y: gy + 0.7, tier: "mid", inside: true });
        lootSpots.push({ x: CX - 1.9, z: CZ2 + 1.6, y: gy + 0.7, tier: "common", inside: true });
      }
      {
        addSteelStairs(CX - 4.65, CZ2 + 4.35, gy, 16, "e");
        addBrace(CX - 0.5, gy, CZ2 + 5.6, CX - 0.5, gy + 2.6, CZ2 + 4.35);
        addLanding(4.25, 4.25, gy + 5.12);
        addSteelStairs(CX + 4.35, CZ2 + 4.65, gy + 5.12, 16, "n");
        addBrace(CX + 5.6, gy + 5.12, CZ2 + 0, CX + 4.35, gy + 7.7, CZ2 + 0);
        addLanding(4.25, -4.25, gy + 10.24);
        addSteelStairs(CX + 4.65, CZ2 - 4.35, gy + 10.24, 16, "w");
        addBrace(CX + 0, gy + 10.24, CZ2 - 5.6, CX + 0, gy + 12.8, CZ2 - 4.35);
        addLanding(-4.25, -4.25, gy + 15.36);
        addSteelStairs(CX - 4.35, CZ2 - 4.65, gy + 15.36, 20, "s");
        addBrace(CX - 5.6, gy + 15.36, CZ2 - 0.5, CX - 4.35, gy + 18.4, CZ2 - 0.5);
      }
      {
        const platY = gy + ELEVATOR.galleryY;
        const plat = new THREE9.Mesh(boxGeo, concM);
        plat.scale.set(9, 0.4, 9);
        plat.position.set(CX, platY - 0.2, CZ2);
        plat.castShadow = hi;
        plat.receiveShadow = hi;
        staticRoot.add(plat);
        colliders.push({ kind: "box", cx: CX, cz: CZ2, y0: platY - 0.4, y1: platY, hx: 4.5, hz: 4.5 });
        const mkRail = (dx, dz, len, alongX) => {
          for (const [ry, rh] of [[0.95, 0.1], [0.55, 0.08]]) {
            const rail = new THREE9.Mesh(boxGeo, steelDkM);
            rail.scale.set(alongX ? len : 0.09, rh, alongX ? 0.09 : len);
            rail.position.set(CX + dx, platY + ry, CZ2 + dz);
            staticRoot.add(rail);
          }
          colliders.push({ kind: "box", cx: CX + dx, cz: CZ2 + dz, y0: platY, y1: platY + 1.05, hx: alongX ? len / 2 : 0.05, hz: alongX ? 0.05 : len / 2 });
        };
        mkRail(0, -4.5, 9, true);
        mkRail(4.5, 0, 9, false);
        mkRail(0.55, 4.5, 7.9, true);
        mkRail(-4.5, -3.25, 2.5, false);
        mkRail(-4.5, 2.25, 4.5, false);
        for (const [px, pz] of [[-4.5, -4.5], [4.5, -4.5], [-4.5, 4.5], [4.5, 4.5], [0, -4.5], [4.5, 0], [-1.9, 4.5], [-3.4, 4.5], [-4.5, -2], [-4.5, 0]]) {
          const post = new THREE9.Mesh(boxGeo, steelDkM);
          post.scale.set(0.08, 1.05, 0.08);
          post.position.set(CX + px, platY + 0.52, CZ2 + pz);
          staticRoot.add(post);
        }
        const head = new THREE9.Mesh(boxGeo, steelDkM);
        head.scale.set(1.4, 1.2, 1.4);
        head.position.set(CX, platY + 0.6, CZ2);
        head.castShadow = hi;
        staticRoot.add(head);
        colliders.push({ kind: "box", cx: CX, cz: CZ2, y0: platY, y1: platY + 1.2, hx: 0.7, hz: 0.7 });
        const motor = new THREE9.Mesh(new THREE9.CylinderGeometry(0.3, 0.3, 0.9, 10), steelM);
        motor.rotation.z = Math.PI / 2;
        motor.position.set(CX + 1.15, platY + 0.5, CZ2);
        motor.castShadow = hi;
        staticRoot.add(motor);
        for (const [gx, gz] of [[-2.4, -2.4], [2.4, 1.2], [0.8, 2.6]]) {
          const stem = new THREE9.Mesh(new THREE9.CylinderGeometry(0.16, 0.16, 0.5, 8), steelDkM);
          stem.position.set(CX + gx, platY + 0.25, CZ2 + gz);
          staticRoot.add(stem);
          const cap = new THREE9.Mesh(new THREE9.ConeGeometry(0.42, 0.28, 10), steelM);
          cap.position.set(CX + gx, platY + 0.62, CZ2 + gz);
          cap.castShadow = hi;
          staticRoot.add(cap);
        }
        const mast = new THREE9.Mesh(new THREE9.CylinderGeometry(0.03, 0.03, 2.6, 6), steelM);
        mast.position.set(CX + 4.1, platY + 1.3, CZ2 - 3.9);
        staticRoot.add(mast);
        lootSpots.push({ x: CX + 3.4, z: CZ2 - 3.4, y: platY + 0.3, tier: "military", inside: false });
        lootSpots.push({ x: CX - 0.9, z: CZ2 + 2.6, y: platY + 0.3, tier: "mid", inside: false });
      }
      {
        const [wx, wz] = P(-9.5, 11);
        const wW = 4, wD = 3.2, wH = 2.7, wT = 0.2;
        const wf = new THREE9.Mesh(boxGeo, concM);
        wf.scale.set(wW + 0.6, 0.2, wD + 0.6);
        wf.position.set(wx, gy + 0.1, wz);
        wf.castShadow = hi;
        wf.receiveShadow = hi;
        staticRoot.add(wf);
        colliders.push({ kind: "box", cx: wx, cz: wz, y0: gy, y1: gy + 0.2, hx: (wW + 0.6) / 2, hz: (wD + 0.6) / 2 });
        addWall(wx, gy + 0.2 + wH / 2, wz - wD / 2, wW, wH, wT, 0, brickM);
        addWall(wx, gy + 0.2 + wH / 2, wz + wD / 2, wW, wH, wT, 0, brickM);
        addWall(wx - wW / 2, gy + 0.2 + wH / 2, wz, wT, wH, wD, 0, brickM);
        const segW = (wW - 1.1) / 2;
        addWall(wx + wW / 2, gy + 0.2 + wH / 2, wz - (1.1 / 2 + segW / 2), wT, wH, segW, 0, brickM);
        addWall(wx + wW / 2, gy + 0.2 + wH / 2, wz + (1.1 / 2 + segW / 2), wT, wH, segW, 0, brickM);
        addWall(wx + wW / 2, gy + 0.2 + (2.05 + wH) / 2, wz, wT, wH - 2.05, 1.1, 0, brickM);
        const kppGlass = new THREE9.MeshLambertMaterial({ color: 14216436, transparent: true, opacity: 0.45, depthWrite: false });
        for (const ox of [-1.1, 1.1]) {
          const win = new THREE9.Mesh(boxGeo, kppGlass);
          win.scale.set(0.8, 0.6, 0.06);
          win.position.set(wx + ox, gy + 0.2 + 1.5, wz + wD / 2 + 0.03);
          staticRoot.add(win);
        }
        const wr = new THREE9.Mesh(boxGeo, roofM);
        wr.scale.set(wW + 0.4, 0.15, wD + 0.4);
        wr.position.set(wx, gy + 0.2 + wH + 0.075, wz);
        wr.castShadow = hi;
        staticRoot.add(wr);
        colliders.push({ kind: "box", cx: wx, cz: wz, y0: gy + 0.2 + wH, y1: gy + 0.2 + wH + 0.15, hx: (wW + 0.4) / 2, hz: (wD + 0.4) / 2 });
        const cab = new THREE9.Mesh(boxGeo, steelDkM);
        cab.scale.set(0.5, 0.7, 0.18);
        cab.position.set(wx, gy + 0.2 + 1.15, wz - wD / 2 + 0.2);
        cab.castShadow = hi;
        staticRoot.add(cab);
        const lever = new THREE9.Mesh(new THREE9.CylinderGeometry(0.03, 0.03, 0.34, 6), redM);
        lever.position.set(wx, gy + 0.2 + 1.2, wz - wD / 2 + 0.34);
        lever.rotation.x = 0.7;
        staticRoot.add(lever);
        const leverKnob = new THREE9.Mesh(new THREE9.SphereGeometry(0.05, 8, 6), redM);
        leverKnob.position.set(wx, gy + 0.2 + 1.31, wz - wD / 2 + 0.44);
        staticRoot.add(leverKnob);
        const tag = textPanel(0.5, 0.28, (gc, w2, h2) => {
          gc.fillStyle = "#c8b92a";
          gc.fillRect(0, 0, w2, h2);
          gc.strokeStyle = "#2a2620";
          gc.lineWidth = 3;
          gc.strokeRect(2, 2, w2 - 4, h2 - 4);
          gc.fillStyle = "#1e1c16";
          gc.font = "bold 15px Arial";
          gc.textAlign = "center";
          gc.textBaseline = "middle";
          gc.fillText("\u041D\u041E\u0420\u0418\u042F [F]", w2 / 2, h2 / 2);
        });
        tag.position.set(wx, gy + 0.2 + 1.62, wz - wD / 2 + 0.31);
        staticRoot.add(tag);
        const table = new THREE9.Mesh(boxGeo, woodM);
        table.scale.set(1.2, 0.08, 0.6);
        table.position.set(wx + 0.9, gy + 0.2 + 0.75, wz + 0.4);
        table.castShadow = hi;
        staticRoot.add(table);
        colliders.push({ kind: "box", cx: wx + 0.9, cz: wz + 0.4, y0: gy + 0.2, y1: gy + 0.2 + 0.79, hx: 0.6, hz: 0.3 });
        for (const lx of [0.5, 1.3]) {
          const leg = new THREE9.Mesh(boxGeo, woodM);
          leg.scale.set(0.07, 0.75, 0.07);
          leg.position.set(wx + lx, gy + 0.2 + 0.375, wz + 0.4);
          staticRoot.add(leg);
        }
        const stool = new THREE9.Mesh(new THREE9.CylinderGeometry(0.22, 0.22, 0.45, 8), woodM);
        stool.position.set(wx + 0.9, gy + 0.2 + 0.225, wz - 0.8);
        stool.castShadow = hi;
        staticRoot.add(stool);
        colliders.push({ kind: "cylinder", cx: wx + 0.9, cz: wz - 0.8, y0: gy + 0.2, y1: gy + 0.65, r: 0.24 });
        const scales = new THREE9.Mesh(boxGeo, steelM);
        scales.scale.set(1.5, 0.12, 1.5);
        scales.position.set(wx + wW / 2 + 1.4, gy + 0.26, wz);
        scales.castShadow = hi;
        scales.receiveShadow = hi;
        staticRoot.add(scales);
        colliders.push({ kind: "box", cx: wx + wW / 2 + 1.4, cz: wz, y0: gy, y1: gy + 0.32, hx: 0.75, hz: 0.75 });
        const wsign = textPanel(1, 0.5, (gc, w2, h2) => {
          gc.fillStyle = "#2e5a2e";
          gc.fillRect(0, 0, w2, h2);
          gc.strokeStyle = "#ffe066";
          gc.lineWidth = 4;
          gc.strokeRect(4, 4, w2 - 8, h2 - 8);
          gc.fillStyle = "#ffffff";
          gc.font = "bold 22px Arial";
          gc.textAlign = "center";
          gc.textBaseline = "middle";
          gc.fillText("\u0412\u0415\u0421\u041E\u0412\u0410\u042F", w2 / 2, h2 / 2);
        });
        wsign.position.set(wx + wW / 2 + 0.12, gy + 0.2 + 2.35, wz);
        wsign.rotation.y = Math.PI / 2;
        staticRoot.add(wsign);
        lootSpots.push({ x: wx + 0.9, z: wz + 0.4, y: gy + 1.05, tier: "mid", inside: true });
        lootSpots.push({ x: wx - 0.6, z: wz - 0.9, y: gy + 0.5, tier: "mid", inside: true, guaranteed: true, forceId: "medkit" });
      }
      {
        const hatch = new THREE9.Mesh(boxGeo, darkM);
        hatch.scale.set(0.6, 0.5, 0.08);
        hatch.position.set(CX - 0.8, gy + 6.2, CZ2 - 3.55);
        staticRoot.add(hatch);
        const hatchFrame = new THREE9.Mesh(boxGeo, steelDkM);
        hatchFrame.scale.set(0.72, 0.62, 0.1);
        hatchFrame.position.set(CX - 0.8, gy + 6.2, CZ2 - 3.58);
        staticRoot.add(hatchFrame);
        const gx0 = CX - 0.8, gz0 = CZ2 - 3.75;
        const gx1 = CX + 0.8, gz1 = CZ2 - 10.2;
        const gy0 = gy + 6, gy1 = gy + 3.9;
        const glen = Math.hypot(gx1 - gx0, gz1 - gz0, gy1 - gy0);
        const chute = new THREE9.Mesh(new THREE9.BoxGeometry(0.52, 0.12, glen), steelM);
        chute.rotation.order = "YXZ";
        chute.rotation.y = Math.atan2(gx1 - gx0, gz1 - gz0);
        chute.rotation.x = -Math.atan2(gy1 - gy0, Math.hypot(gx1 - gx0, gz1 - gz0));
        chute.position.set((gx0 + gx1) / 2, (gy0 + gy1) / 2, (gz0 + gz1) / 2);
        chute.castShadow = hi;
        staticRoot.add(chute);
        for (const sgn of [-1, 1]) {
          const board = new THREE9.Mesh(new THREE9.BoxGeometry(0.06, 0.2, glen), steelM);
          board.rotation.order = "YXZ";
          board.rotation.y = Math.atan2(gx1 - gx0, gz1 - gz0);
          board.rotation.x = -Math.atan2(gy1 - gy0, Math.hypot(gx1 - gx0, gz1 - gz0));
          board.position.set((gx0 + gx1) / 2 + sgn * 0.29 * Math.cos(chute.rotation.y), (gy0 + gy1) / 2 + 0.13, (gz0 + gz1) / 2 - sgn * 0.29 * Math.sin(chute.rotation.y));
          staticRoot.add(board);
        }
        for (const [ox, oz, len] of [[CX - 0.8, CZ2 - 5.6, 5.4], [CX + 0.35, CZ2 - 8.9, 4.3]]) {
          const leg = new THREE9.Mesh(new THREE9.CylinderGeometry(0.05, 0.05, len, 6), steelDkM);
          leg.position.set(ox, gy + len / 2, oz);
          leg.castShadow = hi;
          staticRoot.add(leg);
          colliders.push({ kind: "cylinder", cx: ox, cz: oz, y0: gy, y1: gy + len, r: 0.07 });
        }
        const hx = CX + 1.2, hz = CZ2 - 11.2;
        const mound = new THREE9.Mesh(new THREE9.ConeGeometry(2.4, 1.3, 14), grainM);
        mound.position.set(hx, gy + 0.65, hz);
        mound.castShadow = hi;
        mound.receiveShadow = hi;
        staticRoot.add(mound);
        const skirt = new THREE9.Mesh(new THREE9.CylinderGeometry(3.1, 3.3, 0.08, 14), grainM);
        skirt.position.set(hx, gy + 0.04, hz);
        skirt.receiveShadow = hi;
        staticRoot.add(skirt);
        colliders.push({ kind: "cylinder", cx: hx, cz: hz, y0: gy, y1: gy + 1.3, r: 2.4 });
        for (const [mx, mz, mr] of [[-2.9, -1.4, 0.4], [-1.8, 2.2, 1.1], [2.4, 1.6, 0.2], [3, -0.8, 0.5], [-0.6, -3.1, 0.9], [1.7, 3.1, 1.6]]) {
          const sx2 = hx + mx, sz2 = hz + mz;
          const sack = new THREE9.Mesh(boxGeo, sackM);
          sack.scale.set(0.8, 0.42, 0.45);
          sack.position.set(sx2, gy + 0.21, sz2);
          sack.rotation.y = mr;
          sack.castShadow = hi;
          staticRoot.add(sack);
          colliders.push({ kind: "box", cx: sx2, cz: sz2, y0: gy, y1: gy + 0.42, hx: 0.42, hz: 0.26 });
        }
        const bin = new THREE9.Mesh(boxGeo, steelDkM);
        bin.scale.set(0.9, 0.5, 0.6);
        bin.position.set(hx + 3.6, gy + 0.25, hz + 0.8);
        staticRoot.add(bin);
        colliders.push({ kind: "box", cx: hx + 3.6, cz: hz + 0.8, y0: gy, y1: gy + 0.5, hx: 0.45, hz: 0.3 });
        const binGrain = new THREE9.Mesh(boxGeo, grainM);
        binGrain.scale.set(0.82, 0.08, 0.52);
        binGrain.position.set(hx + 3.6, gy + 0.52, hz + 0.8);
        staticRoot.add(binGrain);
        const grainGeo = new THREE9.PlaneGeometry(0.16, 0.16);
        const grainMat = new THREE9.MeshBasicMaterial({ color: 15255648, side: THREE9.DoubleSide });
        for (let i = 0; i < 8; i++) {
          const g = new THREE9.Mesh(grainGeo, grainMat);
          g.position.set(gx1 + Math.cos(i * 0.785) * 0.22, ELEVATOR.grainY0, gz1 + Math.sin(i * 0.785) * 0.22);
          g.visible = false;
          scene2.add(g);
          ELEVATOR_ANIM.grains.push(g);
        }
        lootSpots.push({ x: hx - 2.9, z: hz - 1.4, y: gy + 0.6, tier: "common", inside: false });
        lootSpots.push({ x: hx + 3.6, z: hz + 0.8, y: gy + 0.75, tier: "common", inside: false });
      }
      {
        const [sx, sz] = P(-6.2, 2.6);
        const sy = terrainHeight(sx, sz);
        const g = new THREE9.Group();
        g.position.set(sx, sy + 0.1, sz);
        g.rotation.y = -0.5;
        for (const px of [-1.05, 1.05]) {
          const pole = new THREE9.Mesh(signPoleGeo, signPoleMat);
          pole.position.set(px, 1.3, 0);
          pole.castShadow = hi;
          g.add(pole);
        }
        const panel = textPanel(2.3, 1.3, (gc, w, h) => {
          gc.fillStyle = "#8a6a42";
          gc.fillRect(0, 0, w, h);
          gc.strokeStyle = "#3a2a18";
          gc.lineWidth = 5;
          gc.strokeRect(6, 6, w - 12, h - 12);
          gc.fillStyle = "#ffd9a0";
          gc.font = "bold 26px Arial";
          gc.textAlign = "center";
          gc.fillText("\u042D\u041B\u0415\u0412\u0410\u0422\u041E\u0420 \xAB\u041A\u041E\u041B\u041E\u0421\xBB", w / 2, 40);
          gc.font = "bold 18px Arial";
          gc.fillStyle = "#fff4dc";
          gc.fillText("\u0417\u0410\u0413\u041E\u0422\u041F\u0423\u041D\u041A\u0422 \xB7 \u041F\u0420\u0418\u0401\u041C \u0417\u0415\u0420\u041D\u0410 8\u201320", w / 2, 70);
          gc.font = "13px Arial";
          gc.fillStyle = "#e8dcc8";
          gc.fillText("\u0413\u0410\u041B\u0415\u0420\u0415\u042F 22 \u041C \xB7 \u041D\u041E\u0420\u0418\u042F [F] \u2014 \u0412 \u0412\u0415\u0421\u041E\u0412\u041E\u0419", w / 2, h - 22);
        });
        panel.position.set(0, 2, 0.05);
        g.add(panel);
        staticRoot.add(g);
        colliders.push({ kind: "cylinder", cx: sx, cz: sz, y0: sy, y1: sy + 2.6, r: 0.13 });
      }
      {
        const pad = new THREE9.Mesh(boxGeo, steelM);
        pad.scale.set(2.6, 0.12, 2.6);
        pad.position.set(CX - 5.6, gy + 0.46, CZ2);
        pad.castShadow = hi;
        pad.receiveShadow = hi;
        staticRoot.add(pad);
        colliders.push({ kind: "box", cx: CX - 5.6, cz: CZ2, y0: gy + 0.4, y1: gy + 0.52, hx: 1.3, hz: 1.3 });
        for (const [mx, mz, mr] of [[-5.4, 1.6, 0.3], [-5.9, -1.4, 1]]) {
          const [sx2, sz2] = P(mx, mz);
          const sack = new THREE9.Mesh(boxGeo, sackM);
          sack.scale.set(0.8, 0.42, 0.45);
          sack.position.set(sx2, gy + 0.73, sz2);
          sack.rotation.y = mr;
          sack.castShadow = hi;
          staticRoot.add(sack);
          colliders.push({ kind: "box", cx: sx2, cz: sz2, y0: gy + 0.52, y1: gy + 0.94, hx: 0.42, hz: 0.26 });
        }
      }
    }
  }
  {
    const gk = towns.find((t) => t.kind === "garages");
    if (gk) {
      const CX = GARAGES.x, CZ2 = GARAGES.z, gy = GARAGES.baseH;
      const asphM = lam(4408906);
      const shedA = lam(7832444);
      const shedB = lam(7174768);
      const gateM = lam(5858398);
      const rustM2 = lam(8018498);
      const tireM = lam(2302758);
      const steelM2 = lam(10133670);
      const woodM3 = lam(7230006);
      const darkM3 = new THREE9.MeshBasicMaterial({ color: 1842719 });
      const shedSideA = new THREE9.MeshLambertMaterial({ color: 7832444, side: THREE9.DoubleSide });
      const shedSideB = new THREE9.MeshLambertMaterial({ color: 7174768, side: THREE9.DoubleSide });
      {
        const plate = new THREE9.Mesh(boxGeo, asphM);
        plate.scale.set(48, 0.06, 34);
        plate.position.set(CX, gy + 0.03, CZ2);
        plate.receiveShadow = hi;
        staticRoot.add(plate);
      }
      const _gskUnused = { shedA, shedB, gateM, shedSideA, shedSideB };
      void _gskUnused;
      {
        const [rx, rz] = [GARAGES.rampX, GARAGES.rampZ];
        const plat = new THREE9.Mesh(boxGeo, steelM2);
        plat.scale.set(4, 0.28, 2.4);
        plat.position.set(rx, gy + 0.42, rz);
        plat.castShadow = hi;
        plat.receiveShadow = hi;
        staticRoot.add(plat);
        colliders.push({ kind: "box", cx: rx, cz: rz, y0: gy, y1: gy + 0.56, hx: 2, hz: 1.2 });
        for (const [ox, oz] of [[-1.7, -0.9], [1.7, -0.9], [-1.7, 0.9], [1.7, 0.9]]) {
          const leg = new THREE9.Mesh(new THREE9.CylinderGeometry(0.09, 0.09, 0.42, 8), steelM2);
          leg.position.set(rx + ox, gy + 0.21, rz + oz);
          staticRoot.add(leg);
        }
        const pit = new THREE9.Mesh(boxGeo, darkM3);
        pit.scale.set(2.6, 0.03, 1);
        pit.position.set(rx + 3.2, gy + 0.02, rz);
        staticRoot.add(pit);
      }
      {
        const bx = -599.2, bz = -114.6;
        const bench = new THREE9.Mesh(boxGeo, woodM3);
        bench.scale.set(2.2, 0.09, 0.85);
        bench.position.set(bx, gy + 0.94, bz);
        bench.castShadow = hi;
        bench.receiveShadow = hi;
        staticRoot.add(bench);
        for (const [ox, oz] of [[-0.95, -0.3], [0.95, -0.3], [-0.95, 0.3], [0.95, 0.3]]) {
          const leg = new THREE9.Mesh(new THREE9.CylinderGeometry(0.05, 0.05, 0.9, 6), woodM3);
          leg.position.set(bx + ox, gy + 0.45, bz + oz);
          staticRoot.add(leg);
        }
        colliders.push({ kind: "box", cx: bx, cz: bz, y0: gy, y1: gy + 0.98, hx: 1.1, hz: 0.42 });
        const vice = new THREE9.Mesh(boxGeo, steelM2);
        vice.scale.set(0.22, 0.26, 0.12);
        vice.position.set(bx + 0.7, gy + 1.13, bz - 0.1);
        vice.castShadow = hi;
        staticRoot.add(vice);
        const can = new THREE9.Mesh(boxGeo, rustM2);
        can.scale.set(0.36, 0.44, 0.22);
        can.position.set(bx - 1.5, gy + 0.22, bz + 0.3);
        can.rotation.y = 0.4;
        can.castShadow = hi;
        staticRoot.add(can);
        colliders.push({ kind: "box", cx: bx - 1.5, cz: bz + 0.3, y0: gy, y1: gy + 0.44, hx: 0.2, hz: 0.14 });
        lootSpots.push({ x: bx, z: bz, y: gy + 1.1, tier: "common", inside: false });
        lootSpots.push({ x: bx - 0.8, z: bz + 0.1, y: gy + 1.1, tier: "common", inside: false });
      }
      {
        const stacks = [[-608, -97.2, 3], [-616, -96.6, 2], [-623, -97.4, 3]];
        for (const [tx, tz, n] of stacks) {
          for (let k = 0; k < n; k++) {
            const tire = new THREE9.Mesh(new THREE9.CylinderGeometry(0.34, 0.34, 0.21, 12), tireM);
            tire.position.set(tx + k % 2 * 0.05, gy + 0.11 + k * 0.21, tz);
            tire.rotation.y = k * 0.35;
            tire.castShadow = hi;
            staticRoot.add(tire);
          }
          colliders.push({ kind: "box", cx: tx, cz: tz, y0: gy, y1: gy + 0.21 * n, hx: 0.38, hz: 0.38 });
        }
      }
      {
        for (const [bx, bz] of [[-598.2, -107.2], [-597.2, -108.6]]) {
          const barrel = new THREE9.Mesh(new THREE9.CylinderGeometry(0.3, 0.3, 0.88, 12), rustM2);
          barrel.position.set(bx, gy + 0.44, bz);
          barrel.castShadow = hi;
          staticRoot.add(barrel);
          colliders.push({ kind: "cylinder", cx: bx, cz: bz, y0: gy, y1: gy + 0.88, r: 0.34 });
        }
        const [sx, sz] = [-610.4, -116.6];
        const shelf = new THREE9.Mesh(boxGeo, steelM2);
        shelf.scale.set(1.8, 0.06, 0.5);
        shelf.position.set(sx, gy + 0.5, sz);
        shelf.castShadow = hi;
        staticRoot.add(shelf);
        const shelf2 = shelf.clone();
        shelf2.position.y = gy + 0.98;
        staticRoot.add(shelf2);
        for (const px of [-0.8, 0, 0.8]) {
          const post = new THREE9.Mesh(boxGeo, steelM2);
          post.scale.set(0.06, 1.05, 0.06);
          post.position.set(sx + px, gy + 0.52, sz - 0.22);
          staticRoot.add(post);
        }
        for (const px of [-0.55, 0.1, 0.62]) {
          const bat = new THREE9.Mesh(boxGeo, darkM3);
          bat.scale.set(0.28, 0.2, 0.2);
          bat.position.set(sx + px, gy + 0.63, sz);
          staticRoot.add(bat);
        }
        colliders.push({ kind: "box", cx: sx, cz: sz, y0: gy, y1: gy + 1.05, hx: 0.9, hz: 0.3 });
        lootSpots.push({ x: sx, z: sz, y: gy + 1.1, tier: "common", inside: false });
      }
      {
        for (const [lx, lz] of [[-626, -114.6], [-602, -105.4]]) {
          const pole = new THREE9.Mesh(new THREE9.CylinderGeometry(0.07, 0.09, 4.2, 8), steelM2);
          pole.position.set(lx, gy + 2.1, lz);
          pole.castShadow = hi;
          staticRoot.add(pole);
          colliders.push({ kind: "cylinder", cx: lx, cz: lz, y0: gy, y1: gy + 4.2, r: 0.12 });
          const head = new THREE9.Mesh(boxGeo, darkM3);
          head.scale.set(0.5, 0.14, 0.24);
          head.position.set(lx, gy + 4.22, lz);
          staticRoot.add(head);
          const lens = new THREE9.Mesh(boxGeo, new THREE9.MeshBasicMaterial({ color: 14207120 }));
          lens.scale.set(0.42, 0.05, 0.16);
          lens.position.set(lx, gy + 4.14, lz);
          staticRoot.add(lens);
        }
      }
      {
        const ax = -638;
        for (const az of [-114.4, -105.6]) {
          const post = new THREE9.Mesh(new THREE9.CylinderGeometry(0.13, 0.16, 3.4, 8), woodM3);
          post.position.set(ax, gy + 1.7, az);
          post.castShadow = hi;
          staticRoot.add(post);
          colliders.push({ kind: "cylinder", cx: ax, cz: az, y0: gy, y1: gy + 3.4, r: 0.2 });
        }
        const beam = new THREE9.Mesh(boxGeo, steelM2);
        beam.scale.set(0.24, 0.24, 9.2);
        beam.position.set(ax, gy + 3.5, -110);
        beam.castShadow = hi;
        staticRoot.add(beam);
        const sign = textPanel(2.6, 1, (gc, w, h) => {
          gc.fillStyle = "#2e5a35";
          gc.fillRect(0, 0, w, h);
          gc.strokeStyle = "#ffffff";
          gc.lineWidth = 5;
          gc.strokeRect(5, 5, w - 10, h - 10);
          gc.fillStyle = "#ffd84d";
          gc.font = "bold 17px Arial";
          gc.textAlign = "center";
          gc.textBaseline = "middle";
          gc.fillText("\u0413\u0421\u041A", w / 2, 24);
          gc.fillStyle = "#ffffff";
          gc.font = "bold 13px Arial";
          gc.fillText("\u0411\u041E\u041A\u0421\u041E\u0412 14 \xB7 \u0428\u0418\u041D\u041E\u041C\u041E\u041D\u0422\u0410\u0416", w / 2, 50);
          gc.fillStyle = "#a8c4a0";
          gc.font = "11px Arial";
          gc.fillText("\u041F\u0420\u041E\u041F\u0423\u0421\u041A \u041E\u0411\u042F\u0417\u0410\u0422\u0415\u041B\u0415\u041D", w / 2, h - 16);
        });
        sign.position.set(ax, gy + 4.1, -110);
        sign.rotation.y = Math.PI / 2;
        staticRoot.add(sign);
      }
      {
        lootSpots.push({ x: -619.5, z: -118.8, y: gy + 0.3, tier: "mid", inside: true });
        lootSpots.push({ x: -608, z: -119.4, y: gy + 0.3, tier: "common", inside: true });
        lootSpots.push({ x: -606.6, z: -118.2, y: gy + 0.3, tier: "mid", inside: true });
        lootSpots.push({ x: -607.3, z: -101.5, y: gy + 0.3, tier: "military", inside: true, guaranteed: true });
        lootSpots.push({ x: -608.4, z: -100.6, y: gy + 0.3, tier: "mid", inside: true });
        lootSpots.push({ x: GARAGES.rampX, z: GARAGES.rampZ, y: gy + 0.75, tier: "mid", inside: false });
        lootSpots.push({ x: -635.8, z: -121.2, y: gy + 0.35, tier: "mid", inside: true, guaranteed: true, forceId: "firstaid" });
      }
    }
  }
  {
    const hr = towns.find((t) => t.kind === "highrise");
    if (hr) {
      const G = 10.5;
      const CX = 478, CZ2 = 428;
      const R = 7.5;
      const FLOOR_H = 3, FLOORS = 22;
      const TOP = G + 69;
      const SEG2 = 24;
      const SEGANG = Math.PI * 2 / SEG2;
      const SEG_LEN = 2 * Math.PI * R / SEG2;
      const HX = 478, HZ = 437.4;
      const concreteM = lam(10196362);
      const concreteDkM = lam(8156780);
      const steelM = lam(6448748);
      const steelDkM = lam(4672338);
      const rustM = lam(9064238);
      const plankM = lam(9071170);
      const sackM = lam(12759178);
      const zincM = lam(6187615);
      const crateM = lam(10255440);
      const darkM = new THREE9.MeshBasicMaterial({ color: 1316635 });
      const partM = lam(9406845);
      const stepM = lam(8749178);
      const lampM = new THREE9.MeshBasicMaterial({ color: 16764782 });
      const prop2 = (px, pz, sx, sy, sz, mat, withCol, baseY = G) => {
        const m = new THREE9.Mesh(boxGeo, mat);
        m.scale.set(sx, sy, sz);
        m.position.set(px, baseY + sy / 2, pz);
        m.castShadow = hi;
        staticRoot.add(m);
        if (withCol) colliders.push({ kind: "box", cx: px, cz: pz, y0: baseY, y1: baseY + sy, hx: sx / 2, hz: sz / 2 });
      };
      const facadeTex2 = (variant) => {
        const cv = document.createElement("canvas");
        cv.width = 512;
        cv.height = 512;
        const fc = cv.getContext("2d");
        const base = ["#a39a86", "#b5ab93", "#968d7c", "#aca08a"][variant % 4];
        const joint = ["#847c6c", "#7a7264"][variant % 2];
        fc.fillStyle = base;
        fc.fillRect(0, 0, 512, 512);
        for (let i = 0; i < 2600; i++) {
          fc.fillStyle = `rgba(${60 + i * 7 % 40},${55 + i * 5 % 35},${48 + i * 3 % 28},0.07)`;
          fc.fillRect(i * 173 % 512, i * 311 % 512, 3, 3);
        }
        for (let y = 0; y < 512; y += 256) {
          const beltY = y + 232;
          fc.fillStyle = joint;
          fc.fillRect(0, beltY, 512, 22);
          fc.fillStyle = "rgba(0,0,0,0.13)";
          fc.fillRect(0, beltY + 22, 512, 5);
          fc.fillStyle = "rgba(255,244,220,0.16)";
          fc.fillRect(0, beltY - 4, 512, 4);
          for (const wo of [0.155, 0.5, 0.845]) {
            const wx = wo * 512 - 34, wy = y + 52;
            fc.fillStyle = joint;
            fc.fillRect(wx - 10, wy + 128, 88, 12);
            fc.fillStyle = "rgba(0,0,0,0.22)";
            fc.fillRect(wx - 10, wy + 140, 88, 4);
            const roll = (wx * 31 + y * 17 + variant * 53) % 20;
            if (roll < 4) {
              fc.fillStyle = "#20242a";
              fc.fillRect(wx, wy, 68, 128);
              fc.save();
              fc.translate(wx + 34, wy + 64);
              fc.rotate(0.5);
              fc.fillStyle = "#6e5a3c";
              fc.fillRect(-58, -7, 116, 14);
              fc.restore();
              fc.save();
              fc.translate(wx + 34, wy + 64);
              fc.rotate(-0.55);
              fc.fillStyle = "#7a6544";
              fc.fillRect(-58, -6, 116, 12);
              fc.restore();
              fc.fillStyle = "#5c4a30";
              fc.fillRect(wx - 2, wy - 4, 72, 8);
            } else if (roll < 7) {
              fc.fillStyle = "rgba(0,0,0,0.10)";
              fc.fillRect(wx - 6, wy - 6, 80, 140);
              fc.strokeStyle = "rgba(70,64,54,0.5)";
              fc.lineWidth = 3;
              fc.strokeRect(wx - 6, wy - 6, 80, 140);
            } else {
              const grd = fc.createLinearGradient(0, wy, 0, wy + 128);
              grd.addColorStop(0, "#2e3b46");
              grd.addColorStop(0.55, "#1d2530");
              grd.addColorStop(1, "#141a22");
              fc.fillStyle = grd;
              fc.fillRect(wx, wy, 68, 128);
              fc.fillStyle = "rgba(190,215,235,0.20)";
              fc.fillRect(wx + 4, wy + 4, 26, 44);
              fc.fillStyle = "rgba(190,215,235,0.10)";
              fc.fillRect(wx + 36, wy + 8, 22, 30);
              fc.strokeStyle = "#4c4a44";
              fc.lineWidth = 4;
              fc.strokeRect(wx, wy, 68, 128);
              fc.fillStyle = "#6a6458";
              fc.fillRect(wx + 32, wy, 4, 128);
              fc.fillRect(wx, wy + 62, 68, 3);
            }
          }
          for (const jx of [0.325, 0.675]) {
            fc.fillStyle = "rgba(0,0,0,0.10)";
            fc.fillRect(jx * 512 - 3, y, 6, 232);
            fc.fillStyle = "rgba(255,244,220,0.10)";
            fc.fillRect(jx * 512 + 3, y, 3, 232);
          }
        }
        const tex = new THREE9.CanvasTexture(cv);
        tex.colorSpace = THREE9.SRGBColorSpace;
        tex.wrapS = THREE9.RepeatWrapping;
        tex.wrapT = THREE9.RepeatWrapping;
        tex.anisotropy = 8;
        return tex;
      };
      for (let s = 0; s < SEG2; s++) {
        const a = (s + 0.5) * SEGANG - Math.PI / 2;
        const ftex = facadeTex2(s);
        ftex.repeat.set(1, FLOORS / 2);
        const w = new THREE9.Mesh(boxGeo, new THREE9.MeshLambertMaterial({ map: ftex }));
        w.scale.set(SEG_LEN * 1.24, FLOOR_H * FLOORS, 0.4);
        w.position.set(CX + Math.cos(a) * R, G + FLOOR_H * FLOORS / 2, CZ2 + Math.sin(a) * R);
        w.rotation.y = -a - Math.PI / 2;
        w.castShadow = hi;
        w.receiveShadow = hi;
        staticRoot.add(w);
        const xdom = Math.abs(Math.cos(a)) > 0.5;
        colliders.push({
          kind: "box",
          cx: CX + Math.cos(a) * R,
          cz: CZ2 + Math.sin(a) * R,
          y0: G,
          y1: G + FLOOR_H * FLOORS,
          hx: xdom ? SEG_LEN / 2 : 0.35,
          hz: xdom ? 0.35 : SEG_LEN / 2
        });
      }
      for (const a of [-Math.PI / 2, 0, Math.PI / 2, Math.PI]) {
        const band = new THREE9.Mesh(boxGeo, concreteDkM);
        band.scale.set(1.15, FLOOR_H * FLOORS - 1, 0.14);
        band.position.set(CX + Math.cos(a) * (R + 0.28), G + (FLOOR_H * FLOORS - 1) / 2, CZ2 + Math.sin(a) * (R + 0.28));
        band.rotation.y = -a - Math.PI / 2;
        band.castShadow = hi;
        staticRoot.add(band);
      }
      {
        const balcM = new THREE9.MeshLambertMaterial({ color: 9406586 });
        for (let k = 3; k <= 21; k += 3) {
          const ly = G + 3 * (k - 1) - 0.02;
          for (let s = 0; s < SEG2; s++) {
            if (k <= 6 && s >= 11 && s <= 13) continue;
            const a = (s + 0.5) * SEGANG - Math.PI / 2;
            const bf = new THREE9.Mesh(boxGeo, balcM);
            bf.scale.set(SEG_LEN * 1.14, 0.16, 1.1);
            bf.position.set(CX + Math.cos(a) * (R + 0.55), ly, CZ2 + Math.sin(a) * (R + 0.55));
            bf.rotation.y = -a - Math.PI / 2;
            bf.castShadow = hi;
            bf.receiveShadow = hi;
            staticRoot.add(bf);
            for (const rp of [0.28, 0.55, 0.82]) {
              const bar = new THREE9.Mesh(boxGeo, steelM);
              bar.scale.set(SEG_LEN * 1.06, 0.045, 0.045);
              bar.position.set(CX + Math.cos(a) * (R + 0.55 + 0.5), ly + rp, CZ2 + Math.sin(a) * (R + 0.55 + 0.5));
              bar.rotation.y = -a - Math.PI / 2;
              staticRoot.add(bar);
            }
            const rail = new THREE9.Mesh(boxGeo, steelDkM);
            rail.scale.set(SEG_LEN * 1.1, 0.07, 0.09);
            rail.position.set(CX + Math.cos(a) * (R + 1.05), ly + 0.92, CZ2 + Math.sin(a) * (R + 1.05));
            rail.rotation.y = -a - Math.PI / 2;
            rail.castShadow = hi;
            staticRoot.add(rail);
            const curb = new THREE9.Mesh(boxGeo, balcM);
            curb.scale.set(SEG_LEN * 1.14, 0.3, 0.1);
            curb.position.set(CX + Math.cos(a) * (R + 1.02), ly + 0.15, CZ2 + Math.sin(a) * (R + 1.02));
            curb.rotation.y = -a - Math.PI / 2;
            staticRoot.add(curb);
            const apr = new THREE9.Mesh(boxGeo, balcM);
            apr.scale.set(SEG_LEN * 1.14, 0.5, 0.08);
            apr.position.set(CX + Math.cos(a) * (R + 1.05), ly - 0.3, CZ2 + Math.sin(a) * (R + 1.05));
            apr.rotation.y = -a - Math.PI / 2;
            staticRoot.add(apr);
          }
        }
      }
      for (const s of [9, 11, 13, 15]) {
        const a = (s + 0.5) * SEGANG - Math.PI / 2;
        for (let fy = 0; fy < 2; fy++) {
          const gl = new THREE9.Mesh(boxGeo, new THREE9.MeshBasicMaterial({ color: 15254122 }));
          gl.scale.set(0.9, 1.4, 0.06);
          gl.position.set(CX + Math.cos(a) * (R + 0.24), G + 1.1 + fy * 3, CZ2 + Math.sin(a) * (R + 0.24));
          gl.rotation.y = -a - Math.PI / 2;
          staticRoot.add(gl);
        }
      }
      for (let s = 0; s < SEG2; s++) {
        if (s === 12) continue;
        const a = (s + 0.5) * SEGANG - Math.PI / 2;
        addWall(
          CX + Math.cos(a) * (R + 0.85),
          G + 1,
          CZ2 + Math.sin(a) * (R + 0.85),
          SEG_LEN * 1.28,
          2,
          1.5,
          -a - Math.PI / 2,
          concreteDkM
        );
      }
      {
        const drum = new THREE9.Mesh(new THREE9.CylinderGeometry(R + 0.3, R + 0.3, 3, SEG2, 1, true), concreteM);
        drum.position.set(CX, G + 67.5, CZ2);
        drum.castShadow = hi;
        staticRoot.add(drum);
        colliders.push({ kind: "cylinder", cx: CX, cz: CZ2, y0: G + 66, y1: G + 69, r: R + 0.3 });
        for (let s = 0; s < SEG2; s += 2) {
          const a = (s + 0.5) * SEGANG - Math.PI / 2;
          const slit = new THREE9.Mesh(boxGeo, darkM);
          slit.scale.set(0.7, 1.6, 0.06);
          slit.position.set(CX + Math.cos(a) * (R + 0.31), G + 67.5, CZ2 + Math.sin(a) * (R + 0.31));
          slit.rotation.y = -a - Math.PI / 2;
          staticRoot.add(slit);
        }
      }
      {
        const dr = new THREE9.Mesh(boxGeo, darkM);
        dr.scale.set(2.8, 2.6, 0.5);
        dr.position.set(CX, G + 1.4, CZ2 + R + 0.02);
        staticRoot.add(dr);
        for (let gi = 0; gi < 4; gi++) {
          const gl = new THREE9.Mesh(boxGeo, new THREE9.MeshBasicMaterial({
            color: gi === 1 || gi === 2 ? 15979928 : 15254122
          }));
          gl.scale.set(1.1, 0.98, 0.08);
          gl.position.set(CX + (gi % 2 === 0 ? -0.58 : 0.58), G + 0.62 + Math.floor(gi / 2) * 1.04, CZ2 + R + 0.05);
          staticRoot.add(gl);
        }
        for (const s of [-1, 1]) {
          const jamb = new THREE9.Mesh(boxGeo, steelDkM);
          jamb.scale.set(0.16, 2.8, 0.5);
          jamb.position.set(CX + s * 1.55, G + 1.4, CZ2 + R + 0.06);
          staticRoot.add(jamb);
        }
        const mull = new THREE9.Mesh(boxGeo, steelDkM);
        mull.scale.set(0.08, 2.2, 0.42);
        mull.position.set(CX, G + 1.3, CZ2 + R + 0.05);
        staticRoot.add(mull);
        for (let si = 0; si < 2; si++) {
          const st = new THREE9.Mesh(boxGeo, concreteM);
          st.scale.set(4.4 - si * 0.5, 0.18, 1.5 - si * 0.45);
          st.position.set(CX, G + 0.09 - si * 0.17, CZ2 + R + 1.05 + si * 0.4);
          st.receiveShadow = hi;
          staticRoot.add(st);
        }
        colliders.push({ kind: "box", cx: CX, cz: CZ2 + R + 1.05, y0: G - 0.1, y1: G + 0.18, hx: 2.2, hz: 0.75 });
        const lint = new THREE9.Mesh(boxGeo, steelDkM);
        lint.scale.set(4, 0.2, 1.3);
        lint.position.set(CX, G + 3, CZ2 + R + 0.35);
        lint.castShadow = hi;
        staticRoot.add(lint);
        for (const s of [-1, 1]) {
          const pole = new THREE9.Mesh(boxGeo, steelM);
          pole.scale.set(0.1, 2.9, 0.1);
          pole.position.set(CX + s * 1.8, G + 1.45, CZ2 + R + 0.9);
          pole.castShadow = hi;
          staticRoot.add(pole);
        }
        const sign = textPanel(3.2, 0.62, (gc, w2, h2) => {
          gc.fillStyle = "#1c2128";
          gc.fillRect(0, 0, w2, h2);
          gc.fillStyle = "#f3d598";
          gc.font = "bold 44px Arial";
          gc.textAlign = "center";
          gc.textBaseline = "middle";
          gc.fillText("\u0416\u0418\u041B\u041E\u0419 \u041A\u041E\u041C\u041F\u041B\u0415\u041A\u0421 \xAB\u041A\u041E\u041B\u042C\u0426\u041E\xBB", w2 / 2, h2 / 2);
        });
        sign.position.set(CX, G + 3.45, CZ2 + R + 0.5);
        staticRoot.add(sign);
      }
      const SHX0 = 471.6, SHX1 = 475.8;
      const SHZ0 = 424, SHZ1 = 427;
      const STX_A = 472.6, STX_B = 474.8;
      const LVL = (k) => G + 3 * (k - 1);
      const stepBox = (cx, cz, topY) => {
        const m = new THREE9.Mesh(boxGeo, stepM);
        m.scale.set(1.15, 0.3, 0.45);
        m.position.set(cx, topY - 0.15, cz);
        m.castShadow = hi;
        m.receiveShadow = hi;
        staticRoot.add(m);
        colliders.push({ kind: "box", cx, cz, y0: topY - 0.3, y1: topY, hx: 0.575, hz: 0.225, stair: true });
      };
      const platBox = (cx, cz, topY, sx, sz) => {
        const m = new THREE9.Mesh(boxGeo, stepM);
        m.scale.set(sx, 0.3, sz);
        m.position.set(cx, topY - 0.15, cz);
        m.castShadow = hi;
        m.receiveShadow = hi;
        staticRoot.add(m);
        colliders.push({ kind: "box", cx, cz, y0: topY - 0.3, y1: topY, hx: sx / 2, hz: sz / 2 });
      };
      const wallDoor = (axis, c, from, to, L, door) => {
        const lo = door - 0.55 - from, hi2 = to - door - 0.55;
        if (lo > 0.02) {
          if (axis === "x") addWall(from + lo / 2, L + 1.5, c, lo, 3, 0.3, 0, partM);
          else addWall(c, L + 1.5, from + lo / 2, 0.3, 3, lo, 0, partM);
        }
        if (hi2 > 0.02) {
          if (axis === "x") addWall(door + 0.55 + hi2 / 2, L + 1.5, c, hi2, 3, 0.3, 0, partM);
          else addWall(c, L + 1.5, door + 0.55 + hi2 / 2, 0.3, 3, hi2, 0, partM);
        }
        if (axis === "x") addWall(door, L + 2.55, c, 1.1, 0.9, 0.3, 0, partM);
        else addWall(c, L + 2.55, door, 0.3, 0.9, 1.1, 0, partM);
      };
      const wallSolid = (axis, c, from, to, L) => {
        const len = to - from;
        if (len <= 0.02) return;
        if (axis === "x") addWall((from + to) / 2, L + 1.5, c, len, 3, 0.3, 0, partM);
        else addWall(c, L + 1.5, (from + to) / 2, 0.3, 3, len, 0, partM);
      };
      const lampAt = (lx, lz, ly, alongX) => {
        const lm = new THREE9.Mesh(boxGeo, lampM);
        lm.scale.set(alongX ? 0.7 : 0.12, 0.18, alongX ? 0.12 : 0.7);
        lm.position.set(lx, ly, lz);
        staticRoot.add(lm);
      };
      for (let k = 1; k <= 21; k++) {
        const L = LVL(k);
        const upTo = LVL(k + 1);
        for (let i = 0; i < 5; i++) stepBox(STX_A, 425.7 - 0.45 * i, L + 0.3 * (i + 1));
        platBox(473.7, 423.4, L + 1.5, 4.6, 2);
        for (let i = 0; i < 5; i++) stepBox(STX_B, 424.15 + 0.45 * i, L + 1.5 + 0.3 * (i + 1));
        platBox(473.7, 426.7, upTo, 4.6, 1.3);
      }
      {
        const L = G + 66;
        for (let i = 0; i < 5; i++) stepBox(STX_A, 425.7 - 0.45 * i, L + 0.3 * (i + 1));
        platBox(473.7, 423.4, L + 1.5, 4.6, 2);
        for (let i = 0; i < 5; i++) stepBox(STX_B, 424.15 + 0.45 * i, L + 1.5 + 0.3 * (i + 1));
        platBox(473.7, 426.7, G + 69, 4.6, 1.3);
      }
      {
        const L = G + 0.2;
        wallSolid("z", SHX1, SHZ0, SHZ1, L);
        wallSolid("z", SHX0, SHZ0, SHZ1, L);
        wallSolid("x", SHZ0, SHX0, SHX1, L);
        wallDoor("x", SHZ1, SHX0, SHX1, L, 474);
        addSafe(472.4, L, 426.4);
        prop2(474.2, 425.4, 0.9, 0.55, 0.55, crateM, true, L);
        lootSpots.push({ x: 474.2, z: 425.4, y: L + 0.6, tier: "mid", inside: true });
        lampAt(475.82, 425.5, L + 2.38, false);
        lampAt(478, 422.6, L + 2.38, true);
        {
          const [f, t] = [Math.max(472.5, CX - 6.25), Math.min(483.5, CX + 6.25)];
          wallDoor("x", 429, f, t, L, 478.6);
        }
        for (const [cx2, cz2] of [[473.8, 423.8], [482.2, 423.8], [473.8, 432.2], [482.2, 432.2]]) {
          const col = new THREE9.Mesh(boxGeo, concreteDkM);
          col.scale.set(0.5, 2.7, 0.5);
          col.position.set(cx2, G + 1.35, cz2);
          col.castShadow = hi;
          staticRoot.add(col);
          colliders.push({ kind: "box", cx: cx2, cz: cz2, y0: G + 0.2, y1: G + 2.9, hx: 0.25, hz: 0.25 });
        }
        const board2 = textPanel(2.4, 1.3, (gc, w2, h2) => {
          gc.fillStyle = "#c8b25a";
          gc.fillRect(0, 0, w2, h2);
          gc.strokeStyle = "#211a08";
          gc.lineWidth = 6;
          gc.strokeRect(6, 6, w2 - 12, h2 - 12);
          gc.fillStyle = "#211a08";
          gc.font = "bold 40px Arial";
          gc.textAlign = "center";
          gc.textBaseline = "middle";
          gc.fillText("\u041E\u0421\u0422\u041E\u0420\u041E\u0416\u041D\u041E!", w2 / 2, 34);
          gc.font = "bold 26px Arial";
          gc.fillText("\u0420\u0410\u0411\u041E\u0422\u0410\u0415\u0422 \u041F\u041E\u0414\u042A\u0401\u041C\u041D\u0418\u041A", w2 / 2, 72);
          gc.font = "bold 22px Arial";
          gc.fillText("[F] \u2014 \u0421\u041B\u0415\u0414\u0423\u042E\u0429\u0418\u0419 \u042D\u0422\u0410\u0416", w2 / 2, 102);
        });
        board2.position.set(CX, G + 1.75, CZ2 - R + 0.35);
        staticRoot.add(board2);
        prop2(471.5, 431.5, 1.2, 0.15, 1, plankM, true, G + 0.2);
        prop2(472.3, 433.5, 1.1, 0.35, 0.5, zincM, true, G + 0.2);
        prop2(478, 432.8, 0.85, 0.55, 0.85, crateM, true, G + 0.2);
        prop2(482.5, 431.5, 1.2, 0.15, 1, plankM, true, G + 0.2);
        prop2(483.4, 432.2, 0.7, 0.5, 0.5, sackM, false, G + 0.2);
        prop2(484.1, 431.9, 0.7, 0.4, 0.5, sackM, false, G + 0.2);
        prop2(485.5, 430.5, 1.3, 0.9, 0.55, crateM, true, G + 0.2);
        const fl = new THREE9.Mesh(new THREE9.CylinderGeometry(R - 0.6, R - 0.6, 0.2, SEG2), concreteM);
        fl.position.set(CX, G + 0.1, CZ2);
        fl.receiveShadow = hi;
        staticRoot.add(fl);
        colliders.push({ kind: "cylinder", cx: CX, cz: CZ2, y0: G, y1: G + 0.2, r: R - 0.6 });
      }
      for (let k = 2; k <= 22; k++) {
        const L = LVL(k);
        {
          const rr = R - 0.45;
          const hx0 = 471, hx1 = 476.5;
          const hz0 = 422.5, hz1 = 427.5;
          for (let zs = 420.5; zs < 435.5; zs += 0.5) {
            const zMid = zs + 0.25;
            const dz = zMid - CZ2;
            if (Math.abs(dz) > rr - 0.2) continue;
            const lim = Math.sqrt(Math.max(0, rr * rr - dz * dz)) + 0.3;
            const inHole = zs + 0.5 > hz0 + 1e-9 && zs < hz1 - 1e-9;
            const ranges = inHole ? [[CX - lim, Math.min(hx0, CX + lim)], [Math.max(hx1, CX - lim), CX + lim]] : [[CX - lim, CX + lim]];
            for (const [x0, x1] of ranges) {
              if (x1 - x0 < 0.05) continue;
              const w228 = new THREE9.Mesh(boxGeo, concreteM);
              w228.scale.set(x1 - x0, 0.2, 0.5);
              w228.position.set((x0 + x1) / 2, L - 0.1, zMid);
              w228.castShadow = hi;
              w228.receiveShadow = hi;
              staticRoot.add(w228);
              colliders.push({
                kind: "box",
                cx: (x0 + x1) / 2,
                cz: zMid,
                y0: L - 0.2,
                y1: L,
                hx: (x1 - x0) / 2,
                hz: 0.25
              });
            }
          }
        }
        wallSolid("z", SHX1, SHZ0, SHZ1, L);
        wallSolid("z", SHX0, SHZ0, SHZ1, L);
        wallSolid("x", SHZ0, SHX0, SHX1, L);
        wallDoor("x", SHZ1, SHX0, SHX1, L, 474);
        {
          const f = Math.max(472.5, CX - 6.25), t = Math.min(483.5, CX + 6.25);
          wallDoor("x", 429, f, t, L, k % 2 === 0 ? 478.6 : 476.4);
        }
        if (k !== 7 && k !== 14) {
          if (k % 2 === 0) {
            wallDoor("z", 479.9, 429.3, 434.3, L, 432);
            wallSolid("z", 479.9, 422.6, 429, L);
          } else {
            wallSolid("z", 479.9, 432, 434.3, L);
            wallDoor("z", 479.9, 429.3, 434.3, L, 431);
            wallDoor("z", 479.9, 422.6, 429, L, 426);
          }
        } else {
          wallSolid("z", 479.9, 429.3, 434.3, L);
        }
        lampAt(475.82, 425.5, L + 2.42, false);
        lampAt(478, 422.6, L + 2.42, true);
        const V = k % 4;
        if (V === 0) {
          prop2(483.5, 433.5, 1.2, 0.15, 1, plankM, true, L);
          prop2(483.2, 423.8, 1.1, 0.35, 0.5, zincM, true, L);
        } else if (V === 1) {
          prop2(476.5, 433.2, 0.85, 0.55, 0.85, crateM, true, L);
          prop2(481.9, 431.9, 0.7, 0.5, 0.5, sackM, false, L);
        } else if (V === 2) {
          prop2(481.5, 425.6, 1.2, 0.15, 1, plankM, true, L);
          prop2(484.2, 433, 1.3, 0.9, 0.55, crateM, true, L);
        } else {
          prop2(483.2, 424.5, 1.1, 0.35, 0.5, zincM, true, L);
          prop2(477.2, 433.2, 0.7, 0.5, 0.5, sackM, false, L);
          prop2(478, 433.9, 0.7, 0.4, 0.5, sackM, false, L);
        }
        const t1 = k <= 7 ? "common" : k <= 15 ? "mid" : "military";
        const t2 = k <= 7 ? "common" : "mid";
        const swap = k % 2 === 0;
        lootSpots.push({ x: swap ? 483 : 477, z: swap ? 433 : 425, y: L + 0.25, tier: t1, inside: true });
        lootSpots.push({ x: swap ? 477 : 483.5, z: swap ? 425 : 433.5, y: L + 0.25, tier: t2, inside: true });
        if (k === 15) lootSpots.push({ x: 480.5, z: 431.5, y: L + 0.25, tier: "mid", inside: true, guaranteed: true, forceId: "medkit" });
      }
      {
        const dy = G + 69.02;
        const slab2 = new THREE9.Mesh(new THREE9.CylinderGeometry(R - 0.5, R - 0.5, 0.35, SEG2), concreteM);
        slab2.position.set(CX, dy - 0.195, CZ2);
        slab2.castShadow = hi;
        slab2.receiveShadow = hi;
        staticRoot.add(slab2);
        colliders.push({ kind: "cylinder", cx: CX, cz: CZ2, y0: dy - 0.35, y1: dy, r: R - 0.5 });
        for (let s = 0; s < SEG2; s++) {
          if (s === 12) continue;
          const a = (s + 0.5) * SEGANG - Math.PI / 2;
          addWall(
            CX + Math.cos(a) * (R - 0.15),
            dy + 0.55,
            CZ2 + Math.sin(a) * (R - 0.15),
            SEG_LEN * 1.32,
            1.1,
            0.22,
            -a - Math.PI / 2,
            concreteDkM
          );
        }
        {
          const bx = CX + 3.5, bz = CZ2 - 2.5, bw = 3, bd = 2.4, bh = 2.3;
          addWall(bx, dy + bh / 2 + 0.05, bz - bd / 2, bw, bh, 0.3, 0, concreteDkM);
          addWall(bx - bw / 2, dy + bh / 2 + 0.05, bz, 0.3, bh, bd, 0, concreteDkM);
          addWall(bx, dy + bh / 2 + 0.05, bz + bd / 2, bw, bh, 0.3, 0, concreteDkM);
          addWall(bx + bw / 2, dy + bh + 0.5, bz, 0.3, 0.9, bd, 0, concreteDkM);
          const doorV = new THREE9.Mesh(boxGeo, darkM);
          doorV.scale.set(0.9, 1.9, 0.32);
          doorV.position.set(bx + bw / 2, dy + 1.05, bz);
          staticRoot.add(doorV);
          const cap = new THREE9.Mesh(boxGeo, steelM);
          cap.scale.set(bw + 0.4, 0.16, bd + 0.4);
          cap.position.set(bx, dy + bh + 0.12, bz);
          cap.castShadow = hi;
          staticRoot.add(cap);
        }
        for (const [vx, vz] of [[CX - 4.5, CZ2 + 2.5], [CX + 1.5, CZ2 + 4.3]]) {
          addWall(vx, dy + 0.45, vz, 0.9, 0.9, 0.7, 0, concreteM);
          const cap2 = new THREE9.Mesh(boxGeo, steelDkM);
          cap2.scale.set(1.1, 0.1, 0.9);
          cap2.position.set(vx, dy + 0.95, vz);
          staticRoot.add(cap2);
        }
        const rodM = new THREE9.Mesh(new THREE9.CylinderGeometry(0.04, 0.04, 4.6, 6), steelDkM);
        rodM.position.set(CX - 6.05, dy + 2.3, CZ2 - 6.05);
        rodM.castShadow = hi;
        staticRoot.add(rodM);
        {
          const z3 = ZIPLINES[2];
          const mastX = z3.ax - Math.sin(Math.atan2(z3.bx - z3.ax, z3.bz - z3.az)) * 1.1;
          const mastZ = z3.az - Math.cos(Math.atan2(z3.bx - z3.ax, z3.bz - z3.az)) * 1.1;
          const mast = new THREE9.Mesh(boxGeo, steelDkM);
          mast.scale.set(0.16, 2.25, 0.16);
          mast.position.set(mastX, dy + 2.25 / 2 - 0.05, mastZ);
          mast.castShadow = hi;
          staticRoot.add(mast);
          colliders.push({ kind: "box", cx: mastX, cz: mastZ, y0: dy, y1: dy + 2.2, hx: 0.09, hz: 0.09 });
          const bdx = z3.ax - mastX, bdz = z3.az - mastZ, bdy = z3.ay - (dy + 2.2);
          const blen = Math.hypot(bdx, bdy, bdz);
          const bar = new THREE9.Mesh(new THREE9.CylinderGeometry(0.055, 0.055, blen, 6), steelM);
          bar.position.set((mastX + z3.ax) / 2, (dy + 2.2 + z3.ay) / 2, (mastZ + z3.az) / 2);
          bar.quaternion.setFromUnitVectors(
            new THREE9.Vector3(0, 1, 0),
            new THREE9.Vector3(bdx / blen, bdy / blen, bdz / blen)
          );
          bar.castShadow = hi;
          staticRoot.add(bar);
          const tdx = z3.ax - mastX, tdy = z3.ay - (dy + 2.2), tdz = z3.az - mastZ;
          const tlen = Math.hypot(tdx, tdy, tdz);
          const tie = new THREE9.Mesh(new THREE9.CylinderGeometry(0.03, 0.03, tlen, 5), steelDkM);
          tie.position.set((mastX + z3.ax) / 2, (dy + 2.2 + z3.ay) / 2, (mastZ + z3.az) / 2);
          tie.quaternion.setFromUnitVectors(
            new THREE9.Vector3(0, 1, 0),
            new THREE9.Vector3(tdx / tlen, tdy / tlen, tdz / tlen)
          );
          staticRoot.add(tie);
          const aM = new THREE9.Mesh(boxGeo, steelM);
          aM.scale.set(0.26, 0.26, 0.26);
          aM.position.set(z3.ax, z3.ay, z3.az);
          aM.castShadow = hi;
          staticRoot.add(aM);
          const sg = new THREE9.Group();
          sg.position.set(mastX - 0.9, dy + 0.05, mastZ + 0.6);
          sg.rotation.y = Math.PI * 0.75;
          const sp = new THREE9.Mesh(boxGeo, steelDkM);
          sp.scale.set(0.07, 1.3, 0.07);
          sp.position.set(0, 0.65, 0);
          sg.add(sp);
          const panel = textPanel(1.6, 0.9, (gc, w, h) => {
            gc.fillStyle = "#5a3a20";
            gc.fillRect(0, 0, w, h);
            gc.strokeStyle = "#ffe066";
            gc.lineWidth = 5;
            gc.strokeRect(6, 6, w - 12, h - 12);
            gc.fillStyle = "#ffffff";
            gc.font = "bold 19px Arial";
            gc.textAlign = "center";
            gc.fillText("\u0422\u0420\u041E\u0421 \xAB\u041C\u0410\u0413\u0418\u0421\u0422\u0420\u0410\u041B\u042C\xBB", w / 2, 28);
            gc.font = "bold 15px Arial";
            gc.fillStyle = "#ffe066";
            gc.fillText("\u2192 \u042D\u041B\u0415\u0412\u0410\u0422\u041E\u0420 \xB7 393 \u041C", w / 2, 54);
            gc.font = "12px Arial";
            gc.fillStyle = "#e8dcc8";
            gc.fillText("[F] \u2014 \u041F\u041E\u0415\u0425\u0410\u041B\u0418 \xB7 F \u2014 \u041F\u0410\u0420\u0410\u0428\u042E\u0422", w / 2, h - 16);
          });
          panel.position.set(0, 1.5, 0.02);
          sg.add(panel);
          staticRoot.add(sg);
          colliders.push({ kind: "cylinder", cx: sg.position.x, cz: sg.position.z, y0: dy, y1: dy + 1.95, r: 0.09 });
        }
      }
      {
        const MZ = CZ2 + R + 2.2;
        for (const mx of [HX - 1.45, HX + 1.45]) {
          for (const dx of [-0.1, 0.1]) {
            const col = new THREE9.Mesh(boxGeo, steelDkM);
            col.scale.set(0.11, TOP - G + 4.2, 0.11);
            col.position.set(mx + dx, G + (TOP - G + 4.2) / 2, MZ + (dx > 0 ? 0.1 : -0.1));
            col.castShadow = hi;
            staticRoot.add(col);
          }
        }
        for (let y = G + 3; y < TOP + 4; y += 6) {
          const brace = new THREE9.Mesh(boxGeo, steelDkM);
          brace.scale.set(2.9, 0.15, 0.15);
          brace.position.set(HX, y, MZ);
          staticRoot.add(brace);
          for (const mx of [HX - 1.45, HX + 1.45]) {
            const tie = new THREE9.Mesh(boxGeo, steelDkM);
            tie.scale.set(0.14, 0.14, 0.55);
            tie.position.set(mx, y, MZ - 0.35);
            staticRoot.add(tie);
          }
        }
        const head = new THREE9.Mesh(boxGeo, steelDkM);
        head.scale.set(3.4, 0.34, 0.34);
        head.position.set(HX, TOP + 4.3, MZ);
        head.castShadow = hi;
        staticRoot.add(head);
        for (const hx2 of [HX - 1.45, HX + 1.45]) {
          const pulley = new THREE9.Mesh(new THREE9.CylinderGeometry(0.22, 0.22, 0.34, 10), rustM);
          pulley.rotation.z = Math.PI / 2;
          pulley.position.set(hx2, TOP + 3.95, MZ);
          staticRoot.add(pulley);
        }
        const cage = new THREE9.Group();
        cage.position.set(HX, G, HZ);
        const floor = new THREE9.Mesh(boxGeo, rustM);
        floor.scale.set(2.6, 0.26, 2);
        floor.position.set(0, -0.13, 0);
        floor.castShadow = hi;
        floor.receiveShadow = hi;
        cage.add(floor);
        const deckPlank = new THREE9.Mesh(boxGeo, plankM);
        deckPlank.scale.set(2.5, 0.05, 1.9);
        deckPlank.position.set(0, 0.025, 0);
        deckPlank.receiveShadow = hi;
        cage.add(deckPlank);
        const railN = new THREE9.Mesh(boxGeo, rustM);
        railN.scale.set(2.6, 0.07, 0.07);
        railN.position.set(0, 1.05, -0.97);
        cage.add(railN);
        const railN2 = new THREE9.Mesh(boxGeo, rustM);
        railN2.scale.set(2.6, 0.07, 0.07);
        railN2.position.set(0, 0.55, -0.97);
        cage.add(railN2);
        for (const px of [-1.25, 1.25]) {
          for (const pz of [-0.93, 0.9]) {
            const post = new THREE9.Mesh(boxGeo, rustM);
            post.scale.set(0.08, 1.16, 0.08);
            post.position.set(px, 0.58, pz);
            post.castShadow = hi;
            cage.add(post);
          }
        }
        for (const bx of [-1.26, 1.26]) {
          const curb = new THREE9.Mesh(boxGeo, rustM);
          curb.scale.set(0.07, 0.34, 2);
          curb.position.set(bx, 0.17, 0);
          cage.add(curb);
        }
        for (const cy of [0.86, 0.45]) {
          for (const px of [-0.75, 0, 0.75]) {
            const ch = new THREE9.Mesh(boxGeo, steelM);
            ch.scale.set(0.045, 0.06, 1.86);
            ch.position.set(px, cy, 0);
            cage.add(ch);
          }
        }
        scene2.add(cage);
        const floorCol = { kind: "box", cx: HX, cz: HZ, y0: G - 0.26, y1: G, hx: 1.3, hz: 1 };
        const railCol = { kind: "box", cx: HX, cz: HZ - 0.97, y0: G, y1: G + 1.08, hx: 1.3, hz: 0.035 };
        const curbColW = { kind: "box", cx: HX - 1.26, cz: HZ, y0: G, y1: G + 0.34, hx: 0.035, hz: 1 };
        const curbColE = { kind: "box", cx: HX + 1.26, cz: HZ, y0: G, y1: G + 0.34, hx: 0.035, hz: 1 };
        dynamicColliders.push(floorCol, railCol, curbColW, curbColE);
        HOISTS.push({
          x: HX,
          z: HZ,
          baseY: G,
          stops: [G, G + 24, G + 45, TOP],
          floors: [1, 8, 15, 22],
          stopIdx: 0,
          dir: 1,
          moving: false,
          targetY: G,
          speed: 3.2,
          cageY: G,
          cage,
          floorCol,
          railCol,
          curbColW,
          curbColE
        });
      }
      {
        const CRX = 462, CRZ = 415;
        const base = new THREE9.Mesh(boxGeo, concreteDkM);
        base.scale.set(4.2, 0.8, 4.2);
        base.position.set(CRX, G + 0.4, CRZ);
        base.castShadow = hi;
        staticRoot.add(base);
        colliders.push({ kind: "box", cx: CRX, cz: CRZ, y0: G, y1: G + 0.8, hx: 2.1, hz: 2.1 });
        for (const [ox, oz] of [[-0.75, -0.75], [0.75, -0.75], [-0.75, 0.75], [0.75, 0.75]]) {
          const leg = new THREE9.Mesh(boxGeo, steelM);
          leg.scale.set(0.16, 95, 0.16);
          leg.position.set(CRX + ox, G + 0.8 + 47.5, CRZ + oz);
          leg.castShadow = hi;
          staticRoot.add(leg);
        }
        for (let y = G + 3; y < G + 95; y += 6) {
          for (const s of [-0.75, 0.75]) {
            const bx1 = new THREE9.Mesh(boxGeo, steelDkM);
            bx1.scale.set(1.5, 0.1, 0.1);
            bx1.position.set(CRX, y, CRZ + s);
            staticRoot.add(bx1);
            const bz1 = new THREE9.Mesh(boxGeo, steelDkM);
            bz1.scale.set(0.1, 0.1, 1.5);
            bz1.position.set(CRX + s, y, CRZ);
            staticRoot.add(bz1);
          }
        }
        colliders.push({ kind: "cylinder", cx: CRX, cz: CRZ, y0: G, y1: G + 96, r: 1.15 });
        const jib = new THREE9.Mesh(boxGeo, steelDkM);
        jib.scale.set(17, 0.7, 0.7);
        jib.position.set(CRX + 8.5 + 0.75, G + 94.4, CRZ);
        jib.castShadow = hi;
        staticRoot.add(jib);
        const cjib = new THREE9.Mesh(boxGeo, steelDkM);
        cjib.scale.set(6, 0.6, 0.6);
        cjib.position.set(CRX - 3, G + 94.4, CRZ);
        cjib.castShadow = hi;
        staticRoot.add(cjib);
        for (const bx of [CRX - 4.6, CRX - 5.4]) {
          const ballast = new THREE9.Mesh(boxGeo, concreteM);
          ballast.scale.set(0.8, 1.1, 1.2);
          ballast.position.set(bx, G + 93.6, CRZ);
          ballast.castShadow = hi;
          staticRoot.add(ballast);
        }
        const cab = new THREE9.Mesh(boxGeo, rustM);
        cab.scale.set(1.3, 1.5, 1.2);
        cab.position.set(CRX + 1.5, G + 93.6, CRZ);
        cab.castShadow = hi;
        staticRoot.add(cab);
        const apex = new THREE9.Mesh(boxGeo, steelDkM);
        apex.scale.set(0.5, 2.2, 0.5);
        apex.position.set(CRX, G + 96.4, CRZ);
        apex.castShadow = hi;
        staticRoot.add(apex);
        const cable = new THREE9.Mesh(new THREE9.CylinderGeometry(0.05, 0.05, 92.5, 6), steelDkM);
        cable.position.set(CRX + 15.5, G + 48.3, CRZ);
        staticRoot.add(cable);
        const KX = 477.5, KZ = 415;
        const cage2 = new THREE9.Group();
        cage2.position.set(KX, G, KZ);
        const fl2 = new THREE9.Mesh(boxGeo, rustM);
        fl2.scale.set(1.6, 0.22, 1.6);
        fl2.position.set(0, -0.11, 0);
        fl2.castShadow = hi;
        fl2.receiveShadow = hi;
        cage2.add(fl2);
        const dp2 = new THREE9.Mesh(boxGeo, plankM);
        dp2.scale.set(1.5, 0.05, 1.5);
        dp2.position.set(0, 0.025, 0);
        dp2.receiveShadow = hi;
        cage2.add(dp2);
        const hanger = new THREE9.Mesh(boxGeo, steelDkM);
        hanger.scale.set(0.1, 1.15, 0.1);
        hanger.position.set(0, 0.62, 0);
        cage2.add(hanger);
        const arm2 = new THREE9.Mesh(new THREE9.CylinderGeometry(0.05, 0.05, 0.8, 8), rustM);
        arm2.position.set(0, 1.28, 0);
        cage2.add(arm2);
        for (const ry of [1.05, 0.55]) {
          const rail2 = new THREE9.Mesh(boxGeo, rustM);
          rail2.scale.set(1.6, 0.07, 0.07);
          rail2.position.set(0, ry, 0.75);
          cage2.add(rail2);
        }
        for (const px of [-0.74, 0.74]) {
          for (const pz of [-0.72, 0.72]) {
            const post2 = new THREE9.Mesh(boxGeo, rustM);
            post2.scale.set(0.08, 1.16, 0.08);
            post2.position.set(px, 0.58, pz);
            post2.castShadow = hi;
            cage2.add(post2);
          }
        }
        for (const bx of [-0.77, 0.77]) {
          const curb2 = new THREE9.Mesh(boxGeo, rustM);
          curb2.scale.set(0.07, 0.34, 1.6);
          curb2.position.set(bx, 0.17, 0);
          cage2.add(curb2);
        }
        for (const cy of [0.86, 0.45]) {
          for (const px of [-0.5, 0, 0.5]) {
            const ch2 = new THREE9.Mesh(boxGeo, steelM);
            ch2.scale.set(0.045, 0.06, 1.5);
            ch2.position.set(px, cy, -0.75);
            cage2.add(ch2);
          }
        }
        scene2.add(cage2);
        const floorCol2 = { kind: "box", cx: KX, cz: KZ, y0: G - 0.22, y1: G, hx: 0.8, hz: 0.8 };
        const railCol2 = { kind: "box", cx: KX, cz: KZ + 0.75, y0: G, y1: G + 1.08, hx: 0.8, hz: 0.035 };
        const curb2W = { kind: "box", cx: KX - 0.77, cz: KZ, y0: G, y1: G + 0.34, hx: 0.035, hz: 0.8 };
        const curb2E = { kind: "box", cx: KX + 0.77, cz: KZ, y0: G, y1: G + 0.34, hx: 0.035, hz: 0.8 };
        dynamicColliders.push(floorCol2, railCol2, curb2W, curb2E);
        HOISTS.push({
          x: KX,
          z: KZ,
          baseY: G,
          stops: [G, G + 89],
          floors: [0, 89],
          stopIdx: 0,
          dir: 1,
          moving: false,
          targetY: G,
          speed: 3.2,
          cageY: G,
          cage: cage2,
          floorCol: floorCol2,
          railCol: railCol2,
          curbColW: curb2W,
          curbColE: curb2E,
          crane: true
        });
      }
      const fenceLine = (x0, z0, x1, z1, gateLo, gateHi) => {
        const horiz = Math.abs(x1 - x0) > Math.abs(z1 - z0);
        const len = horiz ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
        const n = Math.max(1, Math.round(len / 2.4));
        const ux = (x1 - x0) / n, uz = (z1 - z0) / n;
        for (let i = 0; i < n; i++) {
          const cx = x0 + ux * (i + 0.5), cz = z0 + uz * (i + 0.5);
          const along = horiz ? cx : cz;
          if (along > gateLo && along < gateHi) continue;
          addWall(cx, G + 1.3, cz, horiz ? 2.4 : 0.15, 2.6, horiz ? 0.15 : 2.4, 0, concreteDkM);
        }
      };
      fenceLine(454, 410, 502, 410, 9999, -9999);
      fenceLine(502, 410, 502, 446, 9999, -9999);
      fenceLine(454, 446, 502, 446, 475, 479);
      fenceLine(454, 410, 454, 446, 426, 430);
      for (const [gx, gz, rot] of [[454.6, 426.9, 0.55], [454.6, 429.1, -0.55], [475.9, 446.4, 0.5], [478.1, 446.4, -0.5]]) {
        const leaf = new THREE9.Mesh(boxGeo, steelM);
        leaf.scale.set(1.95, 2.2, 0.1);
        leaf.position.set(gx, G + 1.15, gz);
        leaf.rotation.y = rot;
        leaf.castShadow = hi;
        staticRoot.add(leaf);
      }
      const board = textPanel(2.6, 1.5, (gc, w2, h2) => {
        gc.fillStyle = "#8a6a42";
        gc.fillRect(0, 0, w2, h2);
        gc.strokeStyle = "#3a2a18";
        gc.lineWidth = 6;
        gc.strokeRect(7, 7, w2 - 14, h2 - 14);
        gc.fillStyle = "#ffdc9e";
        gc.font = "bold 42px Arial";
        gc.textAlign = "center";
        gc.textBaseline = "middle";
        gc.fillText("\u0412\u042B\u0421\u041E\u0422\u041A\u0410", w2 / 2, 34);
        gc.font = "bold 24px Arial";
        gc.fillText("\u0411\u0410\u0428\u041D\u042F \xAB\u041A\u041E\u041B\u042C\u0426\u041E\xBB \xB7 22 \u042D\u0422\u0410\u0416\u0410", w2 / 2, 70);
        gc.fillStyle = "#e8d7b0";
        gc.font = "bold 20px Arial";
        gc.fillText("\u0441\u0434\u0430\u0447\u0430: IV \u043A\u0432. \u2014 \u043E\u0442\u043C\u0435\u043D\u0435\u043D\u0430", w2 / 2, 100);
        gc.fillText("22 \u044D\u0442\u0430\u0436\u0430 \xB7 \u043B\u0435\u0441\u0442\u043D\u0438\u0446\u0430 \u0421\u0417 \xB7 \u041A\u0420\u0410\u041D-\u041B\u042E\u041B\u042C\u041A\u0410 [F]", w2 / 2, 124);
      });
      board.position.set(452.9, G + 1.9, 428);
      board.rotation.y = -Math.PI / 2;
      staticRoot.add(board);
      {
        const bx = 494, bz = 413.6, bw = 6, bd = 2.6, bh = 2.5;
        addWall(bx, G + bh / 2, bz - bd / 2, bw, bh, 0.25, 0, steelM);
        addWall(bx, G + bh / 2, bz + bd / 2, bw, bh, 0.25, 0, steelM);
        addWall(bx - bw / 2, G + bh / 2, bz, 0.25, bh, bd, 0, steelM);
        addWall(bx + bw / 2, G + bh / 2, bz - 0.95, 0.25, bh, 0.7, 0, steelM);
        addWall(bx + bw / 2, G + bh / 2, bz + 0.95, 0.25, bh, 0.7, 0, steelM);
        addWall(bx + bw / 2, G + 1.9 + (bh - 1.9) / 2, bz, 0.25, bh - 1.9, 1.2, 0, steelM);
        const doorV2 = new THREE9.Mesh(boxGeo, darkM);
        doorV2.scale.set(0.3, 1.9, 1.2);
        doorV2.position.set(bx + bw / 2, G + 0.95, bz);
        staticRoot.add(doorV2);
        const roof2 = new THREE9.Mesh(boxGeo, steelDkM);
        roof2.scale.set(bw + 0.5, 0.12, bd + 0.5);
        roof2.position.set(bx, G + bh + 0.06, bz);
        roof2.castShadow = hi;
        staticRoot.add(roof2);
        const win2 = new THREE9.Mesh(boxGeo, darkM);
        win2.scale.set(0.06, 0.7, 1.1);
        win2.position.set(bx - bw / 2 - 0.05, G + 1.9, bz);
        staticRoot.add(win2);
        prop2(bx - 1.5, bz, 1.1, 0.5, 0.6, crateM, true);
        prop2(bx + 0.5, bz + 0.5, 0.9, 0.4, 0.6, sackM, false);
      }
      {
        const sand = new THREE9.Mesh(boxGeo, sackM);
        sand.scale.set(3.2, 1, 2.4);
        sand.position.set(462.5, G + 0.5, 434);
        sand.castShadow = hi;
        sand.receiveShadow = hi;
        staticRoot.add(sand);
        colliders.push({ kind: "box", cx: 462.5, cz: 434, y0: G, y1: G + 1, hx: 1.6, hz: 1.2 });
        prop2(457.5, 414.5, 1.2, 0.15, 1, plankM, true);
        prop2(458.3, 415.8, 1.1, 0.3, 0.8, plankM, true);
        prop2(497.5, 441.5, 1.2, 0.15, 1, plankM, true);
        for (const [kx, kz] of [[495.5, 413.5], [498.2, 414.2]]) {
          prop2(kx, kz, 0.9, 0.62, 0.9, crateM, true);
        }
      }
      {
        const WAG = (bx, bz, doorWest) => {
          const bw = 6, bd = 2.6, bh = 2.5;
          addWall(bx, G + bh / 2, bz - bd / 2, bw, bh, 0.25, 0, steelM);
          addWall(bx, G + bh / 2, bz + bd / 2, bw, bh, 0.25, 0, steelM);
          if (doorWest) {
            addWall(bx + bw / 2, G + bh / 2, bz, 0.25, bh, bd, 0, steelM);
            addWall(bx - bw / 2, G + bh / 2, bz - 0.95, 0.25, bh, 0.7, 0, steelM);
            addWall(bx - bw / 2, G + bh / 2, bz + 0.95, 0.25, bh, 0.7, 0, steelM);
            addWall(bx - bw / 2, G + 1.9 + (bh - 1.9) / 2, bz, 0.25, bh - 1.9, 1.2, 0, steelM);
          } else {
            addWall(bx - bw / 2, G + bh / 2, bz, 0.25, bh, bd, 0, steelM);
            addWall(bx + bw / 2, G + bh / 2, bz - 0.95, 0.25, bh, 0.7, 0, steelM);
            addWall(bx + bw / 2, G + bh / 2, bz + 0.95, 0.25, bh, 0.7, 0, steelM);
            addWall(bx + bw / 2, G + 1.9 + (bh - 1.9) / 2, bz, 0.25, bh - 1.9, 1.2, 0, steelM);
          }
          const roofW = new THREE9.Mesh(boxGeo, steelDkM);
          roofW.scale.set(bw + 0.5, 0.12, bd + 0.5);
          roofW.position.set(bx, G + bh + 0.06, bz);
          roofW.castShadow = hi;
          staticRoot.add(roofW);
          const winW = new THREE9.Mesh(boxGeo, darkM);
          winW.scale.set(0.06, 0.7, 1.1);
          winW.position.set(bx + (doorWest ? bw / 2 + 0.05 : -bw / 2 - 0.05), G + 1.9, bz);
          staticRoot.add(winW);
          const leafW = new THREE9.Mesh(boxGeo, rustM);
          leafW.scale.set(0.1, 1.84, 1.14);
          leafW.position.set(0, 0, 0.57);
          leafW.castShadow = hi;
          const hingeW = new THREE9.Group();
          hingeW.position.set(bx + (doorWest ? -bw / 2 - 0.15 : bw / 2 + 0.15), G + 0.99, bz - 0.55);
          hingeW.rotation.y = doorWest ? -0.9 : 0.9;
          hingeW.add(leafW);
          const handleW = new THREE9.Mesh(boxGeo, darkM);
          handleW.scale.set(0.05, 0.05, 0.22);
          handleW.position.set(doorWest ? 0.09 : -0.09, 0.03, 1);
          hingeW.add(handleW);
          staticRoot.add(hingeW);
        };
        WAG(487, 452.5, true);
        WAG(472, 452.5, false);
        prop2(488.2, 451.6, 1.1, 0.75, 0.6, crateM, true, G);
        prop2(485.2, 453.4, 0.9, 0.45, 0.5, sackM, false, G);
        for (const dx of [-1.4, 1.4]) {
          prop2(472 + dx, 451.9, 1.6, 0.75, 0.55, plankM, true, G);
          prop2(472 + dx, 453.1, 1.6, 0.45, 0.25, plankM, true, G + 0.75);
          prop2(472 + dx, 450.7, 1.6, 0.45, 0.25, plankM, true, G + 0.75);
        }
        {
          const dx0 = 462, dz0 = 451.2;
          for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            addWall(dx0 + ox, G + 1.2, dz0 + oz, 0.12, 2.4, 0.12, 0, steelM);
          }
          for (const s of [-1, 1]) {
            const brace2 = new THREE9.Mesh(boxGeo, steelM);
            brace2.scale.set(2.12, 0.09, 0.09);
            brace2.position.set(dx0, G + 2.3, dz0 + s);
            staticRoot.add(brace2);
          }
          const tank = new THREE9.Mesh(new THREE9.CylinderGeometry(0.55, 0.55, 1.1, 12), steelDkM);
          tank.position.set(dx0, G + 2.95, dz0);
          tank.castShadow = hi;
          staticRoot.add(tank);
          for (const s of [-1, 1]) {
            const curt = new THREE9.Mesh(boxGeo, lam(13227741));
            curt.scale.set(2, 1.9, 0.05);
            curt.position.set(dx0, G + 1.15, dz0 + s * 0.98);
            staticRoot.add(curt);
          }
        }
        {
          const sx0 = 495.5, sz0 = 451.5;
          for (const px of [sx0 - 1.2, sx0 + 1.2]) {
            addWall(px, G + 1.1, sz0, 0.1, 2.2, 0.1, 0, steelM);
          }
          for (const ry of [2.05, 1.45]) {
            const bar2 = new THREE9.Mesh(boxGeo, steelM);
            bar2.scale.set(2.4, 0.07, 0.07);
            bar2.position.set(sx0, G + ry, sz0);
            staticRoot.add(bar2);
          }
          const rags = [[-0.8, 0.62, 13227741], [-0.2, 0.55, 14272952], [0.45, 0.66, 12160874], [0.95, 0.5, 13227741]];
          for (const [rx, rw, col] of rags) {
            const rag = new THREE9.Mesh(boxGeo, lam(col));
            rag.scale.set(rw, 1.15, 0.04);
            rag.position.set(sx0 + rx, G + 1.45, sz0);
            staticRoot.add(rag);
          }
        }
        prop2(470.5, 448.6, 2.8, 0.5, 1.2, concreteDkM, true, G);
        prop2(470.5, 447.7, 2.6, 0.5, 1.1, concreteDkM, true, G + 0.5);
        prop2(473.5, 448.3, 1.2, 0.15, 1, plankM, true, G);
        {
          const kx0 = 497.5, kz0 = 418.2;
          addWall(kx0, G + 0.95, kz0, 1.8, 1.9, 1.6, 0, concreteDkM);
          for (let ly = 0.35; ly < 1.6; ly += 0.42) {
            const vent = new THREE9.Mesh(boxGeo, steelDkM);
            vent.scale.set(1.5, 0.1, 0.06);
            vent.position.set(kx0, G + ly, kz0 - 0.81);
            staticRoot.add(vent);
          }
          const doorK = new THREE9.Mesh(boxGeo, darkM);
          doorK.scale.set(0.7, 1.7, 0.08);
          doorK.position.set(kx0 + 0.55, G + 0.87, kz0 + 0.81);
          staticRoot.add(doorK);
          for (let i = 0; i < 4; i++) {
            const tray = new THREE9.Mesh(boxGeo, steelDkM);
            tray.scale.set(0.16, 0.1, 1.15);
            tray.position.set(497.15 - i * 0.9, G + 2.6, 417.2 - i * 1.2);
            staticRoot.add(tray);
          }
          const insul = new THREE9.Mesh(new THREE9.CylinderGeometry(0.07, 0.07, 0.5, 8), lam(12109001));
          insul.position.set(497.15, G + 2.85, 417.2);
          staticRoot.add(insul);
        }
        for (const [mx0, mz0] of [[455.5, 424.8], [477, 447.6]]) {
          const mast2 = new THREE9.Mesh(new THREE9.CylinderGeometry(0.09, 0.12, 5.5, 8), steelM);
          mast2.position.set(mx0, G + 2.75, mz0);
          mast2.castShadow = hi;
          staticRoot.add(mast2);
          colliders.push({ kind: "cylinder", cx: mx0, cz: mz0, y0: G, y1: G + 5.5, r: 0.16 });
          const head2 = new THREE9.Mesh(boxGeo, steelDkM);
          head2.scale.set(0.55, 0.3, 0.35);
          head2.position.set(mx0, G + 5.55, mz0);
          head2.castShadow = hi;
          staticRoot.add(head2);
          const glow2 = new THREE9.Mesh(boxGeo, lampM);
          glow2.scale.set(0.5, 0.22, 0.3);
          glow2.position.set(mx0, G + 5.42, mz0 - 0.03);
          staticRoot.add(glow2);
        }
      }
      lootSpots.push({ x: 471, z: 426.5, y: G + 0.45, tier: "common", inside: true });
      lootSpots.push({ x: 484, z: 429, y: G + 0.45, tier: "common", inside: true });
      lootSpots.push({ x: 476, z: 431.5, y: G + 0.45, tier: "common", inside: true });
      lootSpots.push({ x: 481, z: 425, y: G + 0.45, tier: "mid", inside: true });
      lootSpots.push({ x: 466.5, z: 430, y: G + 27.25, tier: "mid", inside: false });
      lootSpots.push({ x: 482, z: 434.2, y: G + 27.25, tier: "mid", inside: false });
      lootSpots.push({ x: 487, z: 429, y: G + 27.25, tier: "mid", inside: false });
      lootSpots.push({ x: 466.5, z: 432, y: G + 57.25, tier: "mid", inside: false });
      lootSpots.push({ x: 482, z: 434.2, y: G + 57.25, tier: "mid", inside: false });
      lootSpots.push({ x: 487, z: 429, y: G + 57.25, tier: "military", inside: false });
      lootSpots.push({ x: 470, z: 429, y: G + 90.55, tier: "military", inside: false, guaranteed: true });
      lootSpots.push({ x: 477, z: 433.5, y: G + 90.55, tier: "military", inside: false, guaranteed: true });
      lootSpots.push({ x: 486.5, z: 431.5, y: G + 90.55, tier: "mid", inside: false });
      lootSpots.push({ x: 486.6, z: 424.5, y: G + 90.55, tier: "mid", inside: false, guaranteed: true, forceId: "medkit" });
      lootSpots.push({ x: 492.5, z: 413.6, y: G + 0.45, tier: "common", inside: true });
      lootSpots.push({ x: 495.2, z: 414.5, y: G + 0.45, tier: "common", inside: true });
      lootSpots.push({ x: 485.2, z: 453.4, y: G + 0.45, tier: "mid", inside: true });
      lootSpots.push({ x: 488.6, z: 453.2, y: G + 0.45, tier: "common", inside: true });
      lootSpots.push({ x: 470.6, z: 453.3, y: G + 0.45, tier: "common", inside: true });
      lootSpots.push({ x: 473.4, z: 453.3, y: G + 0.45, tier: "common", inside: true });
      lootSpots.push({ x: 469.2, z: 447.7, y: G + 0.45, tier: "common", inside: false });
    }
  }
  {
    const cp = towns.find((t) => t.kind === "camp");
    if (cp) {
      const CX = -330, CZ2 = -180;
      const gy = 22;
      const P = (dx, dz) => [CX + dx, CZ2 + dz];
      const logM = lam(8017462);
      const log2M = lam(7031340);
      const roofM = lam(4876858);
      const roof2M = lam(5330255);
      const trimM = lam(14209732);
      const darkM = new THREE9.MeshBasicMaterial({ color: 2367258 });
      const redM = lam(11546664);
      const stoneM = lam(9079424);
      const pathM = lam(10129272);
      const steelM = lam(10133670);
      const mkCabin = (dx, dz, num, cabinTier) => {
        const [bx, bz] = P(dx, dz);
        const w = 7.2, d = 5, h = 2.5;
        const floor = new THREE9.Mesh(boxGeo, woodFloorMat);
        floor.scale.set(w - 0.3, 0.1, d - 0.3);
        floor.position.set(bx, gy + 0.05, bz);
        floor.receiveShadow = hi;
        staticRoot.add(floor);
        addWall(bx - w / 2, gy + h / 2, bz, 0.34, h, d, 0, logM);
        addWall(bx, gy + h / 2, bz - d / 2, w, h, 0.34, 0, logM);
        addWall(bx, gy + h / 2, bz + d / 2, w, h, 0.34, 0, logM);
        for (let r = 0; r < 5; r++) {
          const ry = gy + 0.32 + r * 0.48;
          for (const sz2 of [-d / 2 + 0.35, d / 2 - 0.35]) {
            const knot = new THREE9.Mesh(new THREE9.CylinderGeometry(0.06, 0.06, 0.1, 6), log2M);
            knot.rotation.z = Math.PI / 2;
            knot.position.set(bx - w / 2 - 0.06, ry, bz + sz2);
            staticRoot.add(knot);
          }
        }
        for (const s of [-1, 1]) {
          const slope = new THREE9.Mesh(boxGeo, roofM);
          slope.scale.set(w + 0.7, 0.14, d * 0.62);
          slope.position.set(bx, gy + h + 0.62, bz + s * d * 0.245);
          slope.rotation.x = s * 0.52;
          slope.castShadow = hi;
          staticRoot.add(slope);
        }
        const ridge = new THREE9.Mesh(new THREE9.CylinderGeometry(0.08, 0.08, w + 0.9, 6), log2M);
        ridge.rotation.z = Math.PI / 2;
        ridge.position.set(bx, gy + h + 1.12, bz);
        staticRoot.add(ridge);
        for (const fx of [-w / 2 + 0.2, w / 2 - 0.2]) {
          const gable = new THREE9.Mesh(boxGeo, logM);
          gable.scale.set(0.3, 1.3, d * 0.5);
          gable.position.set(bx + fx, gy + h + 0.55, bz);
          gable.rotation.x = 0;
          staticRoot.add(gable);
        }
        addWindow(bx - 1.9, gy + 1.55, bz - d / 2 - 0.05, true);
        addWindow(bx + 1.9, gy + 1.55, bz - d / 2 - 0.05, true);
        for (let s2 = 0; s2 < 2; s2++) {
          const step = new THREE9.Mesh(boxGeo, log2M);
          step.scale.set(2.2, 0.14, 0.42);
          step.position.set(bx + w / 2 + 0.25 + s2 * 0.4, gy + 0.1 - s2 * 0.12, bz);
          step.receiveShadow = hi;
          staticRoot.add(step);
        }
        const porchRoof = new THREE9.Mesh(boxGeo, roofM);
        porchRoof.scale.set(2, 0.1, 2.2);
        porchRoof.position.set(bx + w / 2 + 0.7, gy + 2.35, bz);
        porchRoof.rotation.z = -0.22;
        porchRoof.castShadow = hi;
        staticRoot.add(porchRoof);
        for (const pz2 of [-1, 1]) {
          const post = new THREE9.Mesh(new THREE9.CylinderGeometry(0.07, 0.09, 2.3, 6), trimM);
          post.position.set(bx + w / 2 + 1.45, gy + 1.15, bz + pz2);
          post.castShadow = hi;
          staticRoot.add(post);
        }
        const nb = textPanel(1.5, 0.55, (gc, w2, h2) => {
          gc.fillStyle = "#5a3d22";
          gc.fillRect(0, 0, w2, h2);
          gc.strokeStyle = "#ffd9a0";
          gc.lineWidth = 4;
          gc.strokeRect(4, 4, w2 - 8, h2 - 8);
          gc.fillStyle = "#ffd9a0";
          gc.font = "bold 34px Arial";
          gc.textAlign = "center";
          gc.textBaseline = "middle";
          gc.fillText(num, w2 / 2, h2 / 2);
        });
        nb.position.set(bx + w / 2 + 1.1, gy + 2.9, bz + 1.5);
        nb.rotation.y = Math.PI / 2;
        staticRoot.add(nb);
        lootSpots.push({ x: bx - 1.6, z: bz - 0.8, y: gy + 0.25, tier: cabinTier, inside: true });
        lootSpots.push({ x: bx + 1.2, z: bz + 0.8, y: gy + 0.25, tier: cabinTier, inside: true });
      };
      mkCabin(-30, -26, "1", "mid");
      mkCabin(-30, -8, "2", "common");
      mkCabin(-30, 10, "3", "common");
      {
        const [sx, sz] = P(4, -22);
        const w = 10, d = 6.5, h = 2.9;
        const floor = new THREE9.Mesh(boxGeo, woodFloorMat);
        floor.scale.set(w - 0.3, 0.1, d - 0.3);
        floor.position.set(sx, gy + 0.05, sz);
        floor.receiveShadow = hi;
        staticRoot.add(floor);
        addWall(sx - w / 2, gy + h / 2, sz, 0.34, h, d, 0, logM);
        addWall(sx, gy + h / 2, sz - d / 2, w, h, 0.34, 0, logM);
        addWall(sx, gy + h / 2, sz + d / 2, w, h, 0.34, 0, logM);
        for (const s of [-1, 1]) {
          const slope = new THREE9.Mesh(boxGeo, roof2M);
          slope.scale.set(w + 0.8, 0.16, d * 0.62);
          slope.position.set(sx, gy + h + 0.75, sz + s * d * 0.245);
          slope.rotation.x = s * 0.55;
          slope.castShadow = hi;
          staticRoot.add(slope);
        }
        const ridge = new THREE9.Mesh(new THREE9.CylinderGeometry(0.09, 0.09, w + 1, 6), log2M);
        ridge.rotation.z = Math.PI / 2;
        ridge.position.set(sx, gy + h + 1.38, sz);
        staticRoot.add(ridge);
        const chimney = new THREE9.Mesh(boxGeo, stoneM);
        chimney.scale.set(0.7, 1.6, 0.7);
        chimney.position.set(sx - 2.5, gy + h + 1.9, sz);
        chimney.castShadow = hi;
        staticRoot.add(chimney);
        addWindow(sx - 3.2, gy + 1.75, sz - d / 2 - 0.05, true);
        addWindow(sx + 0.6, gy + 1.75, sz - d / 2 - 0.05, true);
        addWindow(sx - 3.2, gy + 1.75, sz + d / 2 + 0.05, true);
        const vx = sx + w / 2 + 2;
        for (const pz of [-d / 2 + 0.4, 0, d / 2 - 0.4]) {
          const post = new THREE9.Mesh(new THREE9.CylinderGeometry(0.08, 0.1, 2.6, 6), trimM);
          post.position.set(vx, gy + 1.3, sz + pz);
          post.castShadow = hi;
          staticRoot.add(post);
        }
        const vroof = new THREE9.Mesh(boxGeo, roof2M);
        vroof.scale.set(4.4, 0.1, d + 1.4);
        vroof.position.set(vx, gy + 2.68, sz);
        vroof.rotation.z = -0.12;
        vroof.castShadow = hi;
        staticRoot.add(vroof);
        for (const tzz of [-2, 2]) {
          const table = new THREE9.Mesh(boxGeo, trimM);
          table.scale.set(1.6, 0.09, 0.8);
          table.position.set(vx + 0.4, gy + 0.82, sz + tzz);
          table.castShadow = hi;
          staticRoot.add(table);
          for (const lzz of [-0.5, 0.5]) {
            const leg = new THREE9.Mesh(boxGeo, log2M);
            leg.scale.set(0.09, 0.8, 0.09);
            leg.position.set(vx + 0.4 + (lzz > 0 ? 0.6 : -0.6), gy + 0.4, sz + tzz + lzz);
            staticRoot.add(leg);
            const bench = new THREE9.Mesh(boxGeo, logM);
            bench.scale.set(1.7, 0.08, 0.32);
            bench.position.set(vx + 0.4, gy + 0.46, sz + tzz + lzz * 1.4);
            bench.castShadow = hi;
            staticRoot.add(bench);
          }
        }
        const wtable = new THREE9.Mesh(boxGeo, trimM);
        wtable.scale.set(3.2, 0.1, 1.1);
        wtable.position.set(sx - 1.5, gy + 0.86, sz - 1.2);
        wtable.castShadow = hi;
        staticRoot.add(wtable);
        for (const lx of [-1.4, 0, 1.4]) {
          const leg = new THREE9.Mesh(boxGeo, log2M);
          leg.scale.set(0.1, 0.84, 0.1);
          leg.position.set(sx - 1.5 + lx, gy + 0.42, sz - 1.2);
          staticRoot.add(leg);
        }
        lootSpots.push({ x: sx - 1.5, z: sz - 1.2, y: gy + 0.98, tier: "mid", inside: true, guaranteed: true, forceId: "drone" });
        lootSpots.push({ x: sx - 1.5 + 0.6, z: sz - 1.2 + 0.25, y: gy + 0.98, tier: "mid", inside: true });
        lootSpots.push({ x: sx + 2, z: sz + 1, y: gy + 0.25, tier: "mid", inside: true });
        const sb = textPanel(2.6, 0.7, (gc, w2, h2) => {
          gc.fillStyle = "#5a3d22";
          gc.fillRect(0, 0, w2, h2);
          gc.strokeStyle = "#ffd9a0";
          gc.lineWidth = 5;
          gc.strokeRect(5, 5, w2 - 10, h2 - 10);
          gc.fillStyle = "#ffd9a0";
          gc.font = "bold 44px Arial";
          gc.textAlign = "center";
          gc.textBaseline = "middle";
          gc.fillText("\u0421\u0422\u041E\u041B\u041E\u0412\u0410\u042F", w2 / 2, h2 / 2);
        });
        sb.position.set(vx, gy + 2.95, sz);
        sb.rotation.y = Math.PI / 2;
        staticRoot.add(sb);
      }
      {
        const [fx, fz] = P(22, 6);
        const mast = new THREE9.Mesh(new THREE9.CylinderGeometry(0.07, 0.1, 8, 8), trimM);
        mast.position.set(fx, gy + 4, fz);
        mast.castShadow = hi;
        staticRoot.add(mast);
        const knob = new THREE9.Mesh(new THREE9.SphereGeometry(0.12, 8, 6), redM);
        knob.position.set(fx, gy + 8.05, fz);
        staticRoot.add(knob);
        colliders.push({ kind: "cylinder", cx: fx, cz: fz, y0: gy, y1: gy + 8, r: 0.25 });
        const flagGeo = new THREE9.PlaneGeometry(2.1, 1.3);
        const flagCv = document.createElement("canvas");
        flagCv.width = 256;
        flagCv.height = 160;
        const fc = flagCv.getContext("2d");
        fc.fillStyle = "#b03028";
        fc.fillRect(0, 0, 256, 160);
        fc.fillStyle = "#ffd9a0";
        fc.font = "bold 64px Arial";
        fc.textAlign = "center";
        fc.textBaseline = "middle";
        fc.fillText("\u0412\u0401\u0421\u041D\u0410", 128, 62);
        fc.font = "bold 30px Arial";
        fc.fillText("\u043F\u0438\u043E\u043D\u0435\u0440\u043B\u0430\u0433\u0435\u0440\u044C", 128, 118);
        const flagMat = new THREE9.MeshLambertMaterial({ map: new THREE9.CanvasTexture(flagCv), side: THREE9.DoubleSide });
        const flag = new THREE9.Mesh(flagGeo, flagMat);
        flag.position.set(fx - 1.15, gy + 7.1, fz);
        flag.rotation.y = 0;
        staticRoot.add(flag);
        const podium = new THREE9.Mesh(boxGeo, logM);
        podium.scale.set(2.6, 0.55, 1.4);
        podium.position.set(fx + 2.6, gy + 0.28, fz);
        podium.castShadow = hi;
        podium.receiveShadow = hi;
        staticRoot.add(podium);
        colliders.push({ kind: "box", cx: fx + 2.6, cz: fz, y0: gy, y1: gy + 0.55, hx: 1.3, hz: 0.7 });
        lootSpots.push({ x: fx - 1.5, z: fz + 2.5, y: gy + 0.25, tier: "common", inside: false });
      }
      {
        const [fx, fz] = P(4, 20);
        for (let i = 0; i < 9; i++) {
          const a = i / 9 * Math.PI * 2;
          const stone = new THREE9.Mesh(new THREE9.DodecahedronGeometry(0.24 + i % 2 * 0.08, 0), stoneM);
          stone.position.set(fx + Math.cos(a) * 1.05, gy + 0.14, fz + Math.sin(a) * 1.05);
          stone.rotation.set(i, i * 0.7, 0);
          stone.castShadow = hi;
          staticRoot.add(stone);
        }
        const ash = new THREE9.Mesh(new THREE9.CircleGeometry(0.85, 14), darkM);
        ash.rotation.x = -Math.PI / 2;
        ash.position.set(fx, gy + 0.03, fz);
        staticRoot.add(ash);
        for (const la of [0.5, 2.1, 3.7]) {
          const log = new THREE9.Mesh(new THREE9.CylinderGeometry(0.1, 0.1, 1.6, 6), log2M);
          log.position.set(fx + Math.cos(la) * 0.3, gy + 0.12, fz + Math.sin(la) * 0.3);
          log.rotation.set(Math.PI / 2 - 0.3, la, 0);
          staticRoot.add(log);
        }
        for (let i = 0; i < 6; i++) {
          const a = i / 6 * Math.PI * 2 + 0.35;
          const stump = new THREE9.Mesh(new THREE9.CylinderGeometry(0.32, 0.38, 0.5, 8), logM);
          stump.position.set(fx + Math.cos(a) * 2.6, gy + 0.25, fz + Math.sin(a) * 2.6);
          stump.castShadow = hi;
          stump.receiveShadow = hi;
          staticRoot.add(stump);
          colliders.push({ kind: "cylinder", cx: fx + Math.cos(a) * 2.6, cz: fz + Math.sin(a) * 2.6, y0: gy, y1: gy + 0.5, r: 0.38 });
        }
        for (let i = 0; i < 7; i++) {
          const wood = new THREE9.Mesh(new THREE9.CylinderGeometry(0.09, 0.09, 1.2, 6), logM);
          wood.rotation.z = Math.PI / 2;
          wood.position.set(fx + 3.4, gy + 0.12 + Math.floor(i / 4) * 0.19, fz - 2.6 + i % 4 * 0.21);
          wood.castShadow = hi;
          staticRoot.add(wood);
        }
      }
      {
        const [gx, gz] = P(38, 28);
        const mkGoal = (cx, cz, rot) => {
          for (const sx of [-1.8, 1.8]) {
            const post = new THREE9.Mesh(new THREE9.CylinderGeometry(0.07, 0.07, 2, 8), steelM);
            post.position.set(cx + Math.sin(rot) * sx, gy + 1, cz + Math.cos(rot) * sx);
            post.castShadow = hi;
            staticRoot.add(post);
            colliders.push({ kind: "cylinder", cx: cx + Math.sin(rot) * sx, cz: cz + Math.cos(rot) * sx, y0: gy, y1: gy + 2, r: 0.1 });
          }
          const bar = new THREE9.Mesh(new THREE9.CylinderGeometry(0.06, 0.06, 3.7, 8), steelM);
          bar.rotation.z = Math.PI / 2;
          bar.rotation.y = rot;
          bar.position.set(cx, gy + 1.98, cz);
          bar.castShadow = hi;
          staticRoot.add(bar);
        };
        mkGoal(gx - 11, gz, 0);
        mkGoal(gx + 11, gz, 0);
        for (const s of [-7, 7]) {
          const line = new THREE9.Mesh(boxGeo, trimM);
          line.scale.set(0.14, 0.04, 22);
          line.position.set(gx + s, gy + 0.03, gz);
          staticRoot.add(line);
        }
        lootSpots.push({ x: gx - 9, z: gz + 8, y: gy + 0.25, tier: "common", inside: false });
      }
      {
        const [kx, kz] = P(30, -14);
        for (const fx2 of [-1.6, 1.6]) {
          for (const fz2 of [-0.8, 0.8]) {
            const leg = new THREE9.Mesh(new THREE9.CylinderGeometry(0.06, 0.08, 2.4, 6), log2M);
            leg.position.set(kx + fx2, gy + 1.1, kz + fz2);
            leg.rotation.x = fz2 * 0.32;
            leg.rotation.z = -fx2 * 0.28;
            leg.castShadow = hi;
            staticRoot.add(leg);
          }
        }
        const beam = new THREE9.Mesh(new THREE9.CylinderGeometry(0.07, 0.07, 3.8, 8), logM);
        beam.rotation.z = Math.PI / 2;
        beam.position.set(kx, gy + 2.2, kz);
        beam.castShadow = hi;
        staticRoot.add(beam);
        colliders.push({ kind: "cylinder", cx: kx, cz: kz, y0: gy, y1: gy + 2.2, r: 0.4 });
        for (const sx of [-0.8, 0.8]) {
          const seat = new THREE9.Mesh(boxGeo, trimM);
          seat.scale.set(0.5, 0.07, 0.34);
          seat.position.set(kx + sx, gy + 0.62, kz);
          seat.castShadow = hi;
          staticRoot.add(seat);
          for (const cz2 of [-0.16, 0.16]) {
            const chain2 = new THREE9.Mesh(new THREE9.CylinderGeometry(0.015, 0.015, 1.5, 4), steelM);
            chain2.position.set(kx + sx, gy + 1.37, kz + cz2);
            staticRoot.add(chain2);
          }
        }
      }
      {
        const [ox, oz] = P(12, 6);
        const base = new THREE9.Mesh(boxGeo, stoneM);
        base.scale.set(1.3, 0.5, 1.3);
        base.position.set(ox, gy + 0.25, oz);
        base.castShadow = hi;
        base.receiveShadow = hi;
        staticRoot.add(base);
        const pillar = new THREE9.Mesh(new THREE9.CylinderGeometry(0.22, 0.34, 2.6, 4), stoneM);
        pillar.position.set(ox, gy + 1.8, oz);
        pillar.rotation.y = Math.PI / 4;
        pillar.castShadow = hi;
        staticRoot.add(pillar);
        const star = new THREE9.Mesh(new THREE9.OctahedronGeometry(0.3, 0), redM);
        star.position.set(ox, gy + 3.35, oz);
        star.rotation.y = Math.PI / 4;
        star.castShadow = hi;
        staticRoot.add(star);
        colliders.push({ kind: "box", cx: ox, cz: oz, y0: gy, y1: gy + 3.4, hx: 0.65, hz: 0.65 });
      }
      {
        const [ex, ez] = P(28, 38);
        for (const sx of [-0.5, 0.5]) {
          const post = new THREE9.Mesh(new THREE9.CylinderGeometry(0.055, 0.07, 2.4, 6), log2M);
          post.position.set(ex + sx, gy + 1.2, ez);
          post.castShadow = hi;
          staticRoot.add(post);
        }
        const board = textPanel(2.6, 1.3, (gc, w2, h2) => {
          gc.fillStyle = "#8a6a42";
          gc.fillRect(0, 0, w2, h2);
          gc.strokeStyle = "#3a2a18";
          gc.lineWidth = 6;
          gc.strokeRect(6, 6, w2 - 12, h2 - 12);
          gc.fillStyle = "#ffd9a0";
          gc.font = "bold 52px Arial";
          gc.textAlign = "center";
          gc.textBaseline = "middle";
          gc.fillText("\u041F\u0418\u041E\u041D\u0415\u0420\u041B\u0410\u0413\u0415\u0420\u042C \xAB\u0412\u0401\u0421\u041D\u0410\xBB", w2 / 2, 38);
          gc.font = "bold 26px Arial";
          gc.fillStyle = "#fff4dc";
          gc.fillText("\u043A\u0440\u0443\u0436\u043E\u043A \u044E\u043D\u044B\u0445 \u0442\u0435\u0445\u043D\u0438\u043A\u043E\u0432 \xB7 \u0434\u0440\u043E\u043D \xAB\u0424\u0418\u041B\u0418\u041D\xBB \u0432 \u0441\u0442\u043E\u043B\u043E\u0432\u043E\u0439", w2 / 2, 86);
          gc.font = "bold 22px Arial";
          gc.fillText("\u0420-22 \u2190 \u041B\u0423\u0413\u041E\u0412\u041E\u0415 \xB7 \u0431\u0435\u0440\u0435\u0433\u0438\u0442\u0435 \u043F\u0440\u0438\u0440\u043E\u0434\u0443", w2 / 2, 118);
        });
        board.position.set(ex, gy + 1.85, ez);
        board.rotation.y = -0.65;
        staticRoot.add(board);
        colliders.push({ kind: "box", cx: ex, cz: ez, y0: gy, y1: gy + 2.4, hx: 0.15, hz: 0.15 });
      }
      for (let i = 0; i < 7; i++) {
        const t = i / 6;
        const px = 28 - t * 12, pz = 38 - t * 30;
        const slab2 = new THREE9.Mesh(new THREE9.CylinderGeometry(0.55, 0.55, 0.06, 10), pathM);
        slab2.position.set(CX + px, gy + 0.04, CZ2 + pz);
        slab2.receiveShadow = hi;
        staticRoot.add(slab2);
      }
    }
  }
  {
    const mt = towns.find((t) => t.kind === "meteo");
    if (mt) {
      const gy = METEO.baseH;
      const P = (dx, dz) => [METEO.x + dx, METEO.z + dz];
      const steelMat = lam(10133670);
      const steel2Mat = lam(6383214);
      const whiteMat = lam(15263454);
      const woodMat = lam(7230006);
      const wood2Mat = lam(8214584);
      const roofMat = lam(5330255);
      const darkMat = new THREE9.MeshBasicMaterial({ color: 2367258 });
      const concMat = lam(9407364);
      const redMat = lam(11546664);
      const [mx, mz] = P(0, 0);
      {
        const base = new THREE9.Mesh(new THREE9.CylinderGeometry(0.55, 0.62, 0.3, 12), concMat);
        base.position.set(mx, gy + 0.15, mz);
        base.castShadow = hi;
        base.receiveShadow = hi;
        staticRoot.add(base);
        const segs = [
          [0.19, 4, gy + 2],
          [0.14, 4, gy + 6],
          [0.09, 4, gy + 10]
        ];
        for (const [r, h, y] of segs) {
          const seg = new THREE9.Mesh(new THREE9.CylinderGeometry(r, r + 0.015, h, 8), steelMat);
          seg.position.set(mx, y, mz);
          seg.castShadow = hi;
          staticRoot.add(seg);
        }
        for (const [r, y] of [[0.24, gy + 4], [0.19, gy + 8]]) {
          const muff = new THREE9.Mesh(new THREE9.CylinderGeometry(r, r, 0.34, 8), steel2Mat);
          muff.position.set(mx, y, mz);
          staticRoot.add(muff);
        }
        colliders.push({ kind: "cylinder", cx: mx, cz: mz, y0: gy, y1: gy + METEO.mastH, r: 0.3 });
        const topY = gy + METEO.mastH;
        for (const a of [Math.PI / 2, Math.PI / 2 + 2.094, Math.PI / 2 + 4.189]) {
          const ax = mx + Math.cos(a) * 4.6, az = mz + Math.sin(a) * 4.6;
          const dx = ax - mx, dy = gy - topY, dz = az - mz;
          const len = Math.hypot(dx, dy, dz);
          const wire = new THREE9.Mesh(new THREE9.CylinderGeometry(0.015, 0.015, len, 4), steel2Mat);
          wire.position.set((mx + ax) / 2, (topY + gy) / 2, (mz + az) / 2);
          wire.quaternion.setFromUnitVectors(
            new THREE9.Vector3(0, 1, 0),
            new THREE9.Vector3(dx / len, dy / len, dz / len)
          );
          staticRoot.add(wire);
          const anchor = new THREE9.Mesh(new THREE9.CylinderGeometry(0.09, 0.09, 0.5, 6), steel2Mat);
          anchor.position.set(ax, gy + 0.25, az);
          staticRoot.add(anchor);
        }
        const cap = new THREE9.Mesh(new THREE9.SphereGeometry(0.09, 8, 6), redMat);
        cap.position.set(mx, topY + 0.5, mz);
        staticRoot.add(cap);
        const rod = new THREE9.Mesh(new THREE9.CylinderGeometry(0.02, 0.02, 0.55, 4), steelMat);
        rod.position.set(mx, topY + 0.24, mz);
        staticRoot.add(rod);
      }
      {
        const g = new THREE9.Group();
        g.position.set(mx, gy + METEO.mastH + 0.62, mz);
        const axis = new THREE9.Mesh(new THREE9.CylinderGeometry(0.028, 0.028, 0.55, 6), steelMat);
        g.add(axis);
        for (let i = 0; i < 3; i++) {
          const a = i / 3 * Math.PI * 2;
          const spoke = new THREE9.Mesh(boxGeo, steelMat);
          spoke.scale.set(0.4, 0.022, 0.022);
          spoke.rotation.y = a;
          spoke.position.set(Math.cos(a) * 0.2, 0.1, -Math.sin(a) * 0.2);
          g.add(spoke);
          const cup = new THREE9.Mesh(new THREE9.SphereGeometry(0.085, 7, 5), redMat);
          cup.position.set(Math.cos(a) * 0.4, 0.1, -Math.sin(a) * 0.4);
          g.add(cup);
        }
        scene2.add(g);
        meteoAnim.anemometer = g;
      }
      {
        const g = new THREE9.Group();
        g.position.set(mx, gy + METEO.mastH - 1.15, mz);
        const hub = new THREE9.Mesh(new THREE9.CylinderGeometry(0.05, 0.05, 0.34, 6), steel2Mat);
        g.add(hub);
        const nose = new THREE9.Mesh(new THREE9.ConeGeometry(0.06, 0.26, 6), steelMat);
        nose.rotation.z = -Math.PI / 2;
        nose.position.set(0.32, 0, 0);
        g.add(nose);
        for (const s of [-1, 1]) {
          const fin = new THREE9.Mesh(boxGeo, redMat);
          fin.scale.set(0.42, 0.2, 0.025);
          fin.position.set(-0.34, 0, s * 0.09);
          fin.rotation.y = s * 0.28;
          g.add(fin);
        }
        scene2.add(g);
        meteoAnim.vane = g;
      }
      {
        const [hx, hz] = P(6.5, 4);
        const W2 = 4.2, D2 = 3.4, H2 = 2.5, T2 = 0.15;
        const dW = 0.95, dH = 2.05;
        const sides = [
          [0, -D2 / 2, W2, T2, false],
          // север
          [W2 / 2, 0, T2, D2, false],
          // восток
          [0, D2 / 2, W2, T2, true],
          // юг — дверь
          [-W2 / 2, 0, T2, D2, false]
          // запад
        ];
        for (const [dx, dz, sx, sz, door] of sides) {
          const wx = hx + dx, wz = hz + dz;
          if (door) {
            const segW = (W2 - dW) / 2;
            addWall(wx - (dW / 2 + segW / 2), gy + H2 / 2, wz, segW, H2, T2, 0, woodMat);
            addWall(wx + (dW / 2 + segW / 2), gy + H2 / 2, wz, segW, H2, T2, 0, woodMat);
            addWall(wx, gy + (dH + H2) / 2, wz, dW, H2 - dH, T2, 0, woodMat);
            addTrim(wx - (dW / 2 + 0.08), gy + dH / 2, wz, 0.16, dH, T2 + 0.12);
            addTrim(wx + (dW / 2 + 0.08), gy + dH / 2, wz, 0.16, dH, T2 + 0.12);
            addTrim(wx, gy + dH + 0.08, wz, dW + 0.32, 0.16, T2 + 0.12);
            const back = new THREE9.Mesh(boxGeo, darkMat);
            back.scale.set(dW - 0.04, dH - 0.04, 0.05);
            back.position.set(wx, gy + dH / 2, wz);
            staticRoot.add(back);
          } else {
            addWall(wx, gy + H2 / 2, wz, sx, H2, sz, 0, woodMat);
          }
        }
        {
          const wnd = new THREE9.Mesh(boxGeo, darkMat);
          wnd.scale.set(0.06, 0.75, 0.95);
          wnd.position.set(hx + W2 / 2 + 0.02, gy + 1.45, hz);
          staticRoot.add(wnd);
          const frame = new THREE9.Mesh(boxGeo, wood2Mat);
          frame.scale.set(0.05, 0.87, 1.07);
          frame.position.set(hx + W2 / 2 - 0.01, gy + 1.45, hz);
          staticRoot.add(frame);
        }
        const fl = new THREE9.Mesh(boxGeo, wood2Mat);
        fl.scale.set(W2 - 2 * T2 + 0.08, 0.08, D2 - 2 * T2 + 0.08);
        fl.position.set(hx, gy + 0.04, hz);
        fl.receiveShadow = hi;
        staticRoot.add(fl);
        for (const s of [-1, 1]) {
          const slope = new THREE9.Mesh(boxGeo, roofMat);
          slope.scale.set(W2 + 0.5, 0.1, 2.15);
          slope.position.set(hx, gy + H2 + 0.62, hz + s * 0.83);
          slope.rotation.x = s * 0.42;
          slope.castShadow = hi;
          staticRoot.add(slope);
        }
        const ridge = new THREE9.Mesh(boxGeo, wood2Mat);
        ridge.scale.set(W2 + 0.56, 0.14, 0.24);
        ridge.position.set(hx, gy + H2 + 1.05, hz);
        ridge.castShadow = hi;
        staticRoot.add(ridge);
        const chimney = new THREE9.Mesh(new THREE9.CylinderGeometry(0.1, 0.12, 0.75, 8), concMat);
        chimney.position.set(hx + 1.35, gy + H2 + 1, hz - 0.6);
        chimney.castShadow = hi;
        staticRoot.add(chimney);
        colliders.push({ kind: "box", cx: hx, cz: hz, y0: gy + H2, y1: gy + H2 + 0.14, hx: W2 / 2 + 0.25, hz: D2 / 2 + 0.25 });
        const step = new THREE9.Mesh(boxGeo, concMat);
        step.scale.set(dW + 0.5, 0.16, 0.7);
        step.position.set(hx, gy + 0.08, hz + D2 / 2 + 0.3);
        step.receiveShadow = hi;
        staticRoot.add(step);
        colliders.push({ kind: "box", cx: hx, cz: hz + D2 / 2 + 0.3, y0: gy, y1: gy + 0.16, hx: (dW + 0.5) / 2, hz: 0.35 });
        lootSpots.push({ x: hx - 1.2, z: hz - 0.7, y: gy + 0.3, tier: "mid", inside: true, guaranteed: true });
        lootSpots.push({ x: hx + 1.1, z: hz + 0.5, y: gy + 0.3, tier: "common", inside: true, guaranteed: true });
      }
      {
        const [bx, bz] = P(-5.5, 4.5);
        for (const [ox, oz] of [[-0.48, -0.48], [0.48, -0.48], [-0.48, 0.48], [0.48, 0.48]]) {
          const leg = new THREE9.Mesh(new THREE9.CylinderGeometry(0.045, 0.045, 1.25, 6), wood2Mat);
          leg.position.set(bx + ox, gy + 0.62, bz + oz);
          leg.castShadow = hi;
          staticRoot.add(leg);
        }
        const body = new THREE9.Mesh(boxGeo, whiteMat);
        body.scale.set(1.15, 0.95, 1.15);
        body.position.set(bx, gy + 1.72, bz);
        body.castShadow = hi;
        body.receiveShadow = hi;
        staticRoot.add(body);
        for (const [dx, dz, sx, sz] of [[0, -0.61, 1, 0.05], [0, 0.61, 1, 0.05], [-0.61, 0, 0.05, 1], [0.61, 0, 0.05, 1]]) {
          for (let i = 0; i < 4; i++) {
            const slat = new THREE9.Mesh(boxGeo, whiteMat);
            slat.scale.set(sx, 0.13, sz);
            slat.position.set(bx + dx, gy + 1.38 + i * 0.21, bz + dz);
            slat.rotation.x = dz !== 0 ? 0.35 : 0;
            slat.rotation.z = dx !== 0 ? 0.35 : 0;
            staticRoot.add(slat);
          }
        }
        const lid1 = new THREE9.Mesh(boxGeo, whiteMat);
        lid1.scale.set(1.35, 0.07, 1.35);
        lid1.position.set(bx, gy + 2.24, bz);
        lid1.castShadow = hi;
        staticRoot.add(lid1);
        const lid2 = new THREE9.Mesh(boxGeo, whiteMat);
        lid2.scale.set(1.5, 0.09, 1.5);
        lid2.position.set(bx, gy + 2.38, bz);
        lid2.castShadow = hi;
        staticRoot.add(lid2);
        colliders.push({ kind: "box", cx: bx, cz: bz, y0: gy, y1: gy + 2.4, hx: 0.75, hz: 0.75 });
      }
      {
        const [px2, pz2] = P(-3, -6.5);
        const post = new THREE9.Mesh(new THREE9.CylinderGeometry(0.07, 0.07, 0.95, 6), wood2Mat);
        post.position.set(px2, gy + 0.48, pz2);
        post.castShadow = hi;
        staticRoot.add(post);
        const bucket = new THREE9.Mesh(new THREE9.CylinderGeometry(0.17, 0.14, 0.4, 10), steelMat);
        bucket.position.set(px2, gy + 1.12, pz2);
        bucket.castShadow = hi;
        staticRoot.add(bucket);
        const funnel = new THREE9.Mesh(new THREE9.ConeGeometry(0.24, 0.16, 10, 1, true), steel2Mat);
        funnel.position.set(px2, gy + 1.38, pz2);
        staticRoot.add(funnel);
        colliders.push({ kind: "cylinder", cx: px2, cz: pz2, y0: gy, y1: gy + 1.2, r: 0.16 });
      }
      {
        const [cx2, cz2] = P(5, -5.5);
        const box = new THREE9.Mesh(boxGeo, steel2Mat);
        box.scale.set(0.95, 1.05, 0.6);
        box.position.set(cx2, gy + 0.55, cz2);
        box.castShadow = hi;
        box.receiveShadow = hi;
        staticRoot.add(box);
        const lid = new THREE9.Mesh(boxGeo, steelMat);
        lid.scale.set(1.02, 0.09, 0.68);
        lid.position.set(cx2, gy + 1.12, cz2);
        lid.castShadow = hi;
        staticRoot.add(lid);
        const mark = new THREE9.Mesh(boxGeo, redMat);
        mark.scale.set(0.22, 0.22, 0.05);
        mark.position.set(cx2, gy + 0.8, cz2 + 0.31);
        staticRoot.add(mark);
        colliders.push({ kind: "box", cx: cx2, cz: cz2, y0: gy, y1: gy + 1.15, hx: 0.51, hz: 0.34 });
        lootSpots.push({ x: cx2, z: cz2 + 0.9, y: gy + 0.3, tier: "mid", inside: false, guaranteed: true });
      }
      {
        const [sx, sz] = P(1.5, 13.5);
        const g = new THREE9.Group();
        g.position.set(sx, gy + 0.1, sz);
        g.rotation.y = 0.1;
        for (const px of [-0.95, 0.95]) {
          const pole = new THREE9.Mesh(signPoleGeo, signPoleMat);
          pole.position.set(px, 1.3, 0);
          pole.castShadow = hi;
          g.add(pole);
        }
        const panel = textPanel(2.1, 1.25, (gc, w, h) => {
          gc.fillStyle = "#0e4a3a";
          gc.fillRect(0, 0, w, h);
          gc.strokeStyle = "#ffe066";
          gc.lineWidth = 6;
          gc.strokeRect(8, 8, w - 16, h - 16);
          gc.fillStyle = "#ffffff";
          gc.font = "bold 22px Arial";
          gc.textAlign = "center";
          gc.fillText("\u041C\u0415\u0422\u0415\u041E\u0421\u0422\u0410\u041D\u0426\u0418\u042F \xAB\u0412\u0415\u0415\u0420\xBB", w / 2, 38);
          gc.font = "bold 16px Arial";
          gc.fillStyle = "#ffe066";
          gc.fillText("\u0412\u042B\u0421\u041E\u0422\u0410 27 \u041C \xB7 \u041E\u0421\u041D. 1949", w / 2, 66);
          gc.fillStyle = "#dfe8df";
          gc.font = "12px Arial";
          gc.fillText("\u041C\u0410\u0427\u0422\u0410 12 \u041C \xB7 \u0410\u041D\u0415\u041C\u041E\u041C\u0415\u0422\u0420", w / 2, h - 20);
        });
        panel.position.set(0, 1.95, 0.05);
        g.add(panel);
        staticRoot.add(g);
        colliders.push({ kind: "cylinder", cx: sx, cz: sz, y0: gy, y1: gy + 2.6, r: 0.13 });
      }
      {
        const [tx, tz] = P(11, 10.5);
        const DECK = 6;
        const R = 1.25;
        const N = 19, rise = 0.3;
        const DA = Math.PI * 2 / N;
        const a0 = -2.33;
        const au = Math.atan2(ZIPLINE.ax - tx, ZIPLINE.az - tz);
        const au2 = Math.atan2(ZIPLINES[1].ax - tx, ZIPLINES[1].az - tz);
        const trunk = new THREE9.Mesh(new THREE9.CylinderGeometry(0.3, 0.36, DECK + 1.2, 10), woodMat);
        trunk.position.set(tx, gy + (DECK + 1.2) / 2, tz);
        trunk.castShadow = hi;
        staticRoot.add(trunk);
        colliders.push({ kind: "cylinder", cx: tx, cz: tz, y0: gy, y1: gy + DECK + 1.2, r: 0.36 });
        const boot = new THREE9.Mesh(new THREE9.CylinderGeometry(0.5, 0.56, 0.3, 10), concMat);
        boot.position.set(tx, gy + 0.15, tz);
        boot.receiveShadow = hi;
        staticRoot.add(boot);
        for (let i = 0; i < N; i++) {
          const a = a0 + i * DA;
          const sx = tx + Math.cos(a) * R;
          const sz = tz + Math.sin(a) * R;
          const y1 = gy + rise * (i + 1);
          const step = new THREE9.Mesh(boxGeo, wood2Mat);
          step.scale.set(2.1, rise, 1.05);
          step.position.set(sx, y1 - rise / 2, sz);
          step.rotation.y = -a;
          step.castShadow = hi;
          step.receiveShadow = hi;
          staticRoot.add(step);
          const hx = Math.abs(Math.sin(a)) * 0.52 + Math.abs(Math.cos(a)) * 1.05;
          const hz = Math.abs(Math.cos(a)) * 0.52 + Math.abs(Math.sin(a)) * 1.05;
          colliders.push({ kind: "box", cx: sx, cz: sz, y0: y1 - rise, y1, hx, hz, stair: true });
          if (i % 3 === 0) {
            const bx = tx + Math.cos(a) * 1;
            const bz = tz + Math.sin(a) * 1;
            const br = new THREE9.Mesh(boxGeo, steel2Mat);
            br.scale.set(1.7, 0.5, 0.16);
            br.position.set(bx, y1 - rise - 0.25, bz);
            br.rotation.y = -a;
            staticRoot.add(br);
          }
        }
        const arrival = (a0 + (N - 1) * DA) % (Math.PI * 2);
        const auN = au % (Math.PI * 2);
        const au2N = au2 % (Math.PI * 2);
        const platY = gy + DECK;
        const PR = 1.5;
        const SEGN = 10;
        for (let i = 0; i < SEGN; i++) {
          const a = (i + 0.5) / SEGN * Math.PI * 2;
          let daA = Math.abs(a - arrival);
          if (daA > Math.PI) daA = Math.PI * 2 - daA;
          let daU = Math.abs(a - auN);
          if (daU > Math.PI) daU = Math.PI * 2 - daU;
          let daU2 = Math.abs(a - au2N);
          if (daU2 > Math.PI) daU2 = Math.PI * 2 - daU2;
          const railHere = daA > 0.42 && daU > 0.4 && daU2 > 0.4;
          const hatch = daA < 1.9;
          if (hatch) continue;
          const cxp = tx + Math.cos(a) * PR;
          const czp = tz + Math.sin(a) * PR;
          const segLen = 2 * Math.PI * PR / SEGN - 0.09;
          const seg = new THREE9.Mesh(boxGeo, woodMat);
          seg.scale.set(2.3, 0.18, segLen);
          seg.position.set(cxp, platY - 0.09, czp);
          seg.rotation.y = -a;
          seg.castShadow = hi;
          seg.receiveShadow = hi;
          staticRoot.add(seg);
          const hx = Math.abs(Math.sin(a)) * (segLen / 2) + Math.abs(Math.cos(a)) * 1.15;
          const hz = Math.abs(Math.cos(a)) * (segLen / 2) + Math.abs(Math.sin(a)) * 1.15;
          colliders.push({ kind: "box", cx: cxp, cz: czp, y0: platY - 0.18, y1: platY, hx, hz, stair: true });
          if (railHere) {
            const post = new THREE9.Mesh(boxGeo, steel2Mat);
            post.scale.set(0.09, 0.95, 0.09);
            post.position.set(tx + Math.cos(a) * (PR + 1), platY + 0.48, tz + Math.sin(a) * (PR + 1));
            staticRoot.add(post);
            const rail = new THREE9.Mesh(boxGeo, wood2Mat);
            rail.scale.set(0.09, 0.09, segLen);
            rail.position.set(tx + Math.cos(a) * (PR + 1), platY + 0.95, tz + Math.sin(a) * (PR + 1));
            rail.rotation.y = -a;
            staticRoot.add(rail);
            const rail2 = new THREE9.Mesh(boxGeo, wood2Mat);
            rail2.scale.set(0.07, 0.07, segLen);
            rail2.position.set(tx + Math.cos(a) * (PR + 1), platY + 0.55, tz + Math.sin(a) * (PR + 1));
            rail2.rotation.y = -a;
            staticRoot.add(rail2);
            colliders.push({ kind: "box", cx: tx + Math.cos(a) * (PR + 1), cz: tz + Math.sin(a) * (PR + 1), y0: platY, y1: platY + 1, hx: 0.1, hz: 0.1 });
          }
        }
        for (let i = 0; i < 5; i++) {
          const a = au + Math.PI * 0.35 + i * (Math.PI * 2 / 5);
          const topX = tx + Math.cos(a) * (PR + 0.5);
          const topZ = tz + Math.sin(a) * (PR + 0.5);
          const topY = platY - 0.16;
          const botY = gy + 3.7;
          const dx = topX - tx, dy = topY - botY, dz = topZ - tz;
          const len = Math.hypot(dx, dy, dz);
          const rod = new THREE9.Mesh(new THREE9.CylinderGeometry(0.075, 0.075, len, 5), steel2Mat);
          rod.position.set((tx + topX) / 2, (botY + topY) / 2, (tz + topZ) / 2);
          rod.quaternion.setFromUnitVectors(
            new THREE9.Vector3(0, 1, 0),
            new THREE9.Vector3(dx / len, dy / len, dz / len)
          );
          staticRoot.add(rod);
        }
        for (const si of [13, 16]) {
          const aa = a0 + si * DA;
          const sx = tx + Math.cos(aa) * 2;
          const sz = tz + Math.sin(aa) * 2;
          const sy = gy + rise * (si + 1);
          const botY = gy + 1.9;
          const dx = sx - tx, dy = sy - botY, dz = sz - tz;
          const len = Math.hypot(dx, dy, dz);
          const rod = new THREE9.Mesh(new THREE9.CylinderGeometry(0.075, 0.075, len, 5), steel2Mat);
          rod.position.set((tx + sx) / 2, (botY + sy) / 2, (tz + sz) / 2);
          rod.quaternion.setFromUnitVectors(
            new THREE9.Vector3(0, 1, 0),
            new THREE9.Vector3(dx / len, dy / len, dz / len)
          );
          staticRoot.add(rod);
        }
        const armY = gy + DECK + 0.75;
        const armLen = Math.hypot(ZIPLINE.ax - tx, ZIPLINE.az - tz);
        const arm = new THREE9.Mesh(new THREE9.CylinderGeometry(0.055, 0.055, armLen, 6), steelMat);
        arm.position.set((tx + ZIPLINE.ax) / 2, armY, (tz + ZIPLINE.az) / 2);
        arm.quaternion.setFromUnitVectors(
          new THREE9.Vector3(0, 1, 0),
          new THREE9.Vector3((ZIPLINE.ax - tx) / armLen, 0, (ZIPLINE.az - tz) / armLen)
        );
        arm.castShadow = hi;
        staticRoot.add(arm);
        {
          const dx = ZIPLINE.ax - tx, dy = armY - (gy + DECK + 1.2), dz = ZIPLINE.az - tz;
          const len = Math.hypot(dx, dy, dz);
          const tie = new THREE9.Mesh(new THREE9.CylinderGeometry(0.03, 0.03, len, 5), steel2Mat);
          tie.position.set((tx + ZIPLINE.ax) / 2, (gy + DECK + 1.2 + armY) / 2, (tz + ZIPLINE.az) / 2);
          tie.quaternion.setFromUnitVectors(
            new THREE9.Vector3(0, 1, 0),
            new THREE9.Vector3(dx / len, dy / len, dz / len)
          );
          staticRoot.add(tie);
        }
        const anchor = new THREE9.Mesh(boxGeo, steelMat);
        anchor.scale.set(0.26, 0.26, 0.26);
        anchor.position.set(ZIPLINE.ax, ZIPLINE.ay, ZIPLINE.az);
        anchor.castShadow = hi;
        staticRoot.add(anchor);
        {
          const z2 = ZIPLINES[1];
          const armLen2 = Math.hypot(z2.ax - tx, z2.az - tz);
          const arm2 = new THREE9.Mesh(new THREE9.CylinderGeometry(0.055, 0.055, armLen2, 6), steelMat);
          arm2.position.set((tx + z2.ax) / 2, armY, (tz + z2.az) / 2);
          arm2.quaternion.setFromUnitVectors(
            new THREE9.Vector3(0, 1, 0),
            new THREE9.Vector3((z2.ax - tx) / armLen2, 0, (z2.az - tz) / armLen2)
          );
          arm2.castShadow = hi;
          staticRoot.add(arm2);
          const dx = z2.ax - tx, dy = armY - (gy + DECK + 1.2), dz = z2.az - tz;
          const len = Math.hypot(dx, dy, dz);
          const tie = new THREE9.Mesh(new THREE9.CylinderGeometry(0.03, 0.03, len, 5), steel2Mat);
          tie.position.set((tx + z2.ax) / 2, (gy + DECK + 1.2 + armY) / 2, (tz + z2.az) / 2);
          tie.quaternion.setFromUnitVectors(
            new THREE9.Vector3(0, 1, 0),
            new THREE9.Vector3(dx / len, dy / len, dz / len)
          );
          staticRoot.add(tie);
          const anchor2 = new THREE9.Mesh(boxGeo, steelMat);
          anchor2.scale.set(0.26, 0.26, 0.26);
          anchor2.position.set(z2.ax, z2.ay, z2.az);
          anchor2.castShadow = hi;
          staticRoot.add(anchor2);
        }
        {
          const sg = new THREE9.Group();
          sg.position.set(tx + Math.cos(arrival) * 1.1, platY, tz + Math.sin(arrival) * 1.1);
          sg.rotation.y = Math.atan2(Math.cos(arrival), Math.sin(arrival));
          const sp = new THREE9.Mesh(boxGeo, steel2Mat);
          sp.scale.set(0.07, 1.15, 0.07);
          sp.position.set(0, 0.6, 0);
          sg.add(sp);
          const panel = textPanel(1.5, 0.9, (gc, w, h) => {
            gc.fillStyle = "#5a3a20";
            gc.fillRect(0, 0, w, h);
            gc.strokeStyle = "#ffe066";
            gc.lineWidth = 5;
            gc.strokeRect(6, 6, w - 12, h - 12);
            gc.fillStyle = "#ffffff";
            gc.font = "bold 20px Arial";
            gc.textAlign = "center";
            gc.fillText("\u0422\u0420\u041E\u0421 \xAB\u0421\u0422\u0420\u0415\u041B\u0410\xBB", w / 2, 26);
            gc.font = "bold 15px Arial";
            gc.fillStyle = "#ffe066";
            gc.fillText("\u2192 \u041B\u0423\u0413\u041E\u0412\u041E\u0415 \xB7 138 \u041C", w / 2, 50);
            gc.fillText("\u2190 \u041B\u0410\u0413\u0415\u0420\u042C \xAB\u0412\u0401\u0421\u041D\u0410\xBB \xB7 106 \u041C", w / 2, 68);
            gc.font = "12px Arial";
            gc.fillStyle = "#e8dcc8";
            gc.fillText("[F] \u0443 \u0430\u043D\u043A\u0435\u0440\u0430 \u2014 \u041F\u041E\u0415\u0425\u0410\u041B\u0418", w / 2, h - 16);
          });
          panel.position.set(0, 1.35, 0.02);
          sg.add(panel);
          staticRoot.add(sg);
          colliders.push({ kind: "cylinder", cx: sg.position.x, cz: sg.position.z, y0: platY, y1: platY + 1.8, r: 0.09 });
        }
        lootSpots.push({ x: tx + Math.cos(au) * 1, z: tz + Math.sin(au) * 1, y: platY + 0.25, tier: "mid", inside: false });
      }
    }
  }
  {
    const cableMat = lam(4869714);
    const flagMat = new THREE9.MeshLambertMaterial({ color: 12595240, side: THREE9.DoubleSide });
    const woodMat2 = lam(7230006);
    const wood2Mat2 = lam(8214584);
    const logMat = lam(9071172);
    const finishInfo = {
      "\u0421\u0422\u0420\u0415\u041B\u0410": ["\u041C\u0415\u0422\u0415\u041E \xAB\u0412\u0415\u0415\u0420\xBB", "\u041F\u041E\u0414\u042A\u0401\u041C \u2014 \u0412\u0418\u041D\u0422-\u041B\u0415\u0421\u0422\u041D\u0418\u0426\u0410 \u0411\u0410\u0428\u041D\u0418"],
      "\u0412\u0401\u0421\u041D\u0410": ["\u041C\u0415\u0422\u0415\u041E \xAB\u0412\u0415\u0415\u0420\xBB", "\u041F\u041E\u0414\u042A\u0401\u041C \u2014 \u0412\u0418\u041D\u0422-\u041B\u0415\u0421\u0422\u041D\u0418\u0426\u0410 \u0411\u0410\u0428\u041D\u0418"],
      "\u041C\u0410\u0413\u0418\u0421\u0422\u0420\u0410\u041B\u042C": ["\u0412\u042B\u0421\u041E\u0422\u041A\u0410 \xAB\u041A\u041E\u041B\u042C\u0426\u041E\xBB", "\u041F\u041E\u0414\u042A\u0401\u041C \u2014 \u041B\u0415\u0421\u0422\u041D\u0418\u0426\u0410 \u0421\u0417 / [F] \u041B\u042E\u041B\u042C\u041A\u0410"],
      "\u0424\u0410\u041A\u0415\u041B": ["\u0412\u042B\u0428\u041A\u0410 \xAB\u0424\u0410\u041A\u0415\u041B\xBB", "\u041F\u041E\u0414\u042A\u0401\u041C \u2014 2 \u041C\u0410\u0420\u0428\u0410 \xB7 \u0420\u0421\u041F \u041D\u0410\u0412\u0415\u0420\u0425\u0423"],
      // СЕВЕР': ['ВЕТРОПАРК «СЕВЕРНЫЙ» Т3', 'ПОДЪЁМ — ВИНТ-ЛЕСТНИЦА Т3'],
      "\u041F\u041E\u0411\u0415\u0413": ["\u0422\u042E\u0420\u042C\u041C\u0410 \xAB\u042E\u0416\u041D\u0410\u042F\xBB \xB7 \u042E\u0412 \u0412\u042B\u0428\u041A\u0410", "\u041F\u041E\u0414\u042A\u0401\u041C \u2014 \u041B\u0415\u0421\u0422\u041D\u0418\u0426\u0410 \u0412\u042B\u0428\u041A\u0418 / [F] \u0423 \u041F\u0410\u0420\u0410\u041F\u0415\u0422\u0410"]
    };
    for (const li of ZIPLINES) {
      const A = new THREE9.Vector3(li.ax, li.ay, li.az);
      const B = new THREE9.Vector3(li.bx, li.by, li.bz);
      const yaw = Math.atan2(B.x - A.x, B.z - A.z);
      const L = Math.hypot(B.x - A.x, B.z - A.z);
      const pt = (t) => new THREE9.Vector3(
        A.x + (B.x - A.x) * t,
        A.y + (B.y - A.y) * t - li.sag * Math.sin(Math.PI * t),
        A.z + (B.z - A.z) * t
      );
      const SEG2 = Math.max(26, Math.ceil(L / 5.4));
      for (let i = 0; i < SEG2; i++) {
        const p1 = pt(i / SEG2), p2 = pt((i + 1) / SEG2);
        const len = p1.distanceTo(p2);
        const seg = new THREE9.Mesh(new THREE9.CylinderGeometry(0.035, 0.035, len, 5), cableMat);
        seg.position.copy(p1).add(p2).multiplyScalar(0.5);
        seg.quaternion.setFromUnitVectors(
          new THREE9.Vector3(0, 1, 0),
          p2.clone().sub(p1).normalize()
        );
        staticRoot.add(seg);
      }
      for (let i = 2; i < SEG2; i += 4) {
        const p = pt(i / SEG2);
        const flag = new THREE9.Mesh(new THREE9.PlaneGeometry(0.7, 0.36), flagMat);
        flag.position.set(p.x, p.y - 0.24, p.z);
        flag.rotation.y = yaw + Math.PI / 2;
        staticRoot.add(flag);
        const twine = new THREE9.Mesh(new THREE9.CylinderGeometry(0.012, 0.012, 0.24, 4), cableMat);
        twine.position.set(p.x, p.y - 0.12, p.z);
        staticRoot.add(twine);
      }
      const gy = terrainHeight(li.bx, li.bz);
      for (const s of [-1, 1]) {
        const px = li.bx + Math.cos(yaw) * 1.15 * s;
        const pz = li.bz + Math.sin(yaw) * 1.15 * s;
        const post = new THREE9.Mesh(new THREE9.CylinderGeometry(0.09, 0.11, 2.3, 8), woodMat2);
        post.position.set(px, gy + 1.15, pz);
        post.castShadow = hi;
        staticRoot.add(post);
        colliders.push({ kind: "cylinder", cx: px, cz: pz, y0: gy, y1: gy + 2.3, r: 0.13 });
      }
      {
        const beam = new THREE9.Mesh(new THREE9.CylinderGeometry(0.08, 0.08, 2.3, 8), wood2Mat2);
        beam.rotation.z = Math.PI / 2;
        beam.rotation.y = yaw;
        beam.position.set(li.bx, li.by, li.bz);
        beam.castShadow = hi;
        staticRoot.add(beam);
        for (const off of [-0.7, 0, 0.7]) {
          const wedge = new THREE9.Mesh(new THREE9.ConeGeometry(0.09, 0.26, 6), lam(12595240));
          wedge.rotation.z = Math.PI / 2;
          wedge.rotation.y = yaw;
          wedge.position.set(
            li.bx + Math.sin(yaw) * off,
            li.by - 0.14,
            li.bz + Math.cos(yaw) * off
          );
          staticRoot.add(wedge);
        }
      }
      {
        const pad = new THREE9.Mesh(new THREE9.BoxGeometry(4.2, 0.07, 4.2), lam(10130570));
        pad.position.set(li.bx + Math.sin(yaw) * 1.6, gy + 0.035, li.bz + Math.cos(yaw) * 1.6);
        pad.rotation.y = yaw;
        pad.receiveShadow = hi;
        staticRoot.add(pad);
      }
      {
        const info = finishInfo[li.name] ?? [li.to, ""];
        const g = new THREE9.Group();
        g.position.set(li.bx + Math.cos(yaw) * 2.6, gy, li.bz + Math.sin(yaw) * 2.6);
        g.rotation.y = yaw + Math.PI;
        const sp = new THREE9.Mesh(new THREE9.CylinderGeometry(0.05, 0.06, 1.9, 6), lam(9080982));
        sp.position.set(0, 0.95, 0);
        g.add(sp);
        const panel = textPanel(1.5, 0.9, (gc, w, h) => {
          gc.fillStyle = "#5a3a20";
          gc.fillRect(0, 0, w, h);
          gc.strokeStyle = "#ffe066";
          gc.lineWidth = 5;
          gc.strokeRect(6, 6, w - 12, h - 12);
          gc.fillStyle = "#ffffff";
          gc.font = "bold 20px Arial";
          gc.textAlign = "center";
          gc.fillText(`\u0422\u0420\u041E\u0421 \xAB${li.name}\xBB`, w / 2, 30);
          gc.font = "bold 16px Arial";
          gc.fillStyle = "#ffe066";
          gc.fillText(`${info[0]} \xB7 ${Math.round(L)} \u041C \u2191`, w / 2, 58);
          gc.font = "12px Arial";
          gc.fillStyle = "#e8dcc8";
          gc.fillText(info[1], w / 2, h - 16);
        });
        panel.position.set(0, 1.45, 0.02);
        g.add(panel);
        staticRoot.add(g);
        colliders.push({ kind: "cylinder", cx: g.position.x, cz: g.position.z, y0: gy, y1: gy + 1.9, r: 0.1 });
      }
      {
        const bx = li.bx + Math.cos(yaw) * 2.2 - Math.sin(yaw) * 2.4;
        const bz = li.bz + Math.sin(yaw) * 2.2 - Math.cos(yaw) * 2.4;
        const benchMat = wood2Mat2;
        const seat = new THREE9.Mesh(new THREE9.BoxGeometry(1.7, 0.08, 0.45), benchMat);
        seat.position.set(bx, gy + 0.45, bz);
        seat.rotation.y = yaw;
        seat.castShadow = hi;
        staticRoot.add(seat);
        for (const lx of [-0.7, 0.7]) {
          const leg = new THREE9.Mesh(new THREE9.BoxGeometry(0.1, 0.45, 0.4), benchMat);
          leg.position.set(bx + Math.sin(yaw) * lx, gy + 0.22, bz + Math.cos(yaw) * lx);
          leg.rotation.y = yaw;
          staticRoot.add(leg);
        }
        const back = new THREE9.Mesh(new THREE9.BoxGeometry(1.7, 0.3, 0.06), benchMat);
        back.position.set(bx - Math.cos(yaw) * 0.24, gy + 0.72, bz - Math.sin(yaw) * 0.24);
        back.rotation.y = yaw;
        staticRoot.add(back);
        colliders.push({ kind: "box", cx: bx, cz: bz, y0: gy, y1: gy + 0.5, hx: 0.9, hz: 0.3 });
        const fx = li.bx + Math.cos(yaw) * 2.2 + Math.sin(yaw) * 2.6;
        const fz = li.bz + Math.sin(yaw) * 2.2 + Math.cos(yaw) * 2.6;
        const rows = [[-0.55, 0.55], [-0.18, 0.18]];
        for (let r = 0; r < 2; r++) for (const off of rows[r]) {
          const log = new THREE9.Mesh(new THREE9.CylinderGeometry(0.14, 0.14, 1.1, 7), logMat);
          log.rotation.z = Math.PI / 2;
          log.rotation.y = yaw;
          log.position.set(fx + Math.sin(yaw) * off, gy + 0.14 + r * 0.26, fz + Math.cos(yaw) * off);
          log.castShadow = hi;
          staticRoot.add(log);
        }
        const logTop = new THREE9.Mesh(new THREE9.CylinderGeometry(0.14, 0.14, 1.1, 7), logMat);
        logTop.rotation.z = Math.PI / 2;
        logTop.rotation.y = yaw;
        logTop.position.set(fx, gy + 0.54, fz);
        logTop.castShadow = hi;
        staticRoot.add(logTop);
        colliders.push({ kind: "box", cx: fx, cz: fz, y0: gy, y1: gy + 0.7, hx: 0.8, hz: 0.3 });
      }
      lootSpots.push({
        x: li.bx + Math.cos(yaw) * 2 + Math.sin(yaw) * 1,
        z: li.bz + Math.sin(yaw) * 2 + Math.cos(yaw) * 1,
        y: gy + 0.3,
        tier: li.name === "\u041C\u0410\u0413\u0418\u0421\u0422\u0420\u0410\u041B\u042C" || li.name === "\u0421\u0415\u0412\u0415\u0420" ? "mid" : "common",
        inside: false
      });
    }
  }
  const oilAnim = {
    jacks: [],
    flame: new THREE9.Group(),
    light: new THREE9.PointLight(16747059, 0, 0)
  };
  {
    const of_ = towns.find((t) => t.kind === "oilfield");
    if (of_) {
      const DX = OILFIELD.x, DZ = OILFIELD.z;
      const gy = OILFIELD.baseH;
      const P = (dx, dz) => [DX + dx, DZ + dz];
      const steelMat = lam(9080724);
      const steel2Mat = lam(5659488);
      const rustMat = lam(9064240);
      const rust2Mat = lam(7618344);
      const concMat = lam(9407364);
      const warnMat = lam(14262304);
      const darkMat = new THREE9.MeshBasicMaterial({ color: 1841686 });
      {
        const curve = new THREE9.CatmullRomCurve3(
          OILFIELD_PATH.map(([x, z]) => new THREE9.Vector3(x, 0, z)),
          false,
          "catmullrom",
          0.3
        );
        const NSEG = Math.max(8, Math.ceil(curve.getLength() / 3));
        const rpts = curve.getSpacedPoints(NSEG);
        const HW = 4.25;
        const L = [], R = [];
        for (let i = 0; i <= NSEG; i++) {
          const p0 = rpts[Math.max(0, i - 1)], p1 = rpts[Math.min(NSEG, i + 1)];
          let dx = p1.x - p0.x, dz = p1.z - p0.z;
          const dl = Math.hypot(dx, dz) || 1e-6;
          dx /= dl;
          dz /= dl;
          L.push([rpts[i].x - dz * HW, rpts[i].z + dx * HW]);
          R.push([rpts[i].x + dz * HW, rpts[i].z - dx * HW]);
        }
        const pos2 = [], nrm = [];
        const pushQuad = (a, b, c, d) => {
          const yA = terrainHeight(a[0], a[1]) + 0.22;
          const yB = terrainHeight(b[0], b[1]) + 0.22;
          const yC = terrainHeight(c[0], c[1]) + 0.22;
          const yD = terrainHeight(d[0], d[1]) + 0.22;
          pos2.push(
            a[0],
            yA,
            a[1],
            b[0],
            yB,
            b[1],
            c[0],
            yC,
            c[1],
            a[0],
            yA,
            a[1],
            c[0],
            yC,
            c[1],
            d[0],
            yD,
            d[1]
          );
          const u = new THREE9.Vector3(c[0] - a[0], (yC + yD - yA - yB) / 2, c[1] - a[1]);
          const v = new THREE9.Vector3(b[0] - a[0], yB - yA, b[1] - a[1]);
          const nn = new THREE9.Vector3().crossVectors(u, v).normalize();
          if (nn.y < 0) nn.multiplyScalar(-1);
          for (let k = 0; k < 6; k++) nrm.push(nn.x, nn.y, nn.z);
        };
        for (let i = 0; i < NSEG; i++) pushQuad(L[i], R[i], R[i + 1], L[i + 1]);
        const g = new THREE9.BufferGeometry();
        g.setAttribute("position", new THREE9.Float32BufferAttribute(pos2, 3));
        g.setAttribute("normal", new THREE9.Float32BufferAttribute(nrm, 3));
        const road = new THREE9.Mesh(g, lam(7233606));
        road.receiveShadow = hi;
        staticRoot.add(road);
        const trk = lam(6050368);
        for (let i = 0; i < NSEG; i += 2) {
          for (const s of [-1, 1]) {
            const mx = (rpts[i].x + rpts[i + 1].x) / 2 + (rpts[i + 1].z - rpts[i].z) / (Math.hypot(rpts[i + 1].x - rpts[i].x, rpts[i + 1].z - rpts[i].z) || 1) * 1.7 * s;
            const mz = (rpts[i].z + rpts[i + 1].z) / 2 - (rpts[i + 1].x - rpts[i].x) / (Math.hypot(rpts[i + 1].x - rpts[i].x, rpts[i + 1].z - rpts[i].z) || 1) * 1.7 * s;
            const rut = new THREE9.Mesh(boxGeo, trk);
            rut.scale.set(0.9, 0.06, 2.4);
            rut.position.set(mx, terrainHeight(mx, mz) + 0.27, mz);
            rut.rotation.y = Math.atan2(rpts[i + 1].x - rpts[i].x, rpts[i + 1].z - rpts[i].z);
            rut.receiveShadow = hi;
            staticRoot.add(rut);
          }
        }
      }
      {
        const TOP = OILFIELD.derrickTop;
        const pad = new THREE9.Mesh(boxGeo, concMat);
        pad.scale.set(9.4, 0.3, 9.4);
        pad.position.set(DX, gy + 0.15, DZ);
        pad.receiveShadow = hi;
        staticRoot.add(pad);
        colliders.push({ kind: "box", cx: DX, cz: DZ, y0: gy, y1: gy + 0.3, hx: 4.7, hz: 4.7, stair: true });
        const LEG_BASE = 3.4, LEG_TOP = 2.3;
        for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const bx = DX + sx * LEG_BASE, bz = DZ + sz * LEG_BASE;
          const tx2 = DX + sx * LEG_TOP, tz2 = DZ + sz * LEG_TOP;
          const dy = TOP;
          const len = Math.hypot(tx2 - bx, dy, tz2 - bz);
          const leg = new THREE9.Mesh(new THREE9.CylinderGeometry(0.11, 0.16, len, 7), steelMat);
          leg.position.set((bx + tx2) / 2, gy + dy / 2, (bz + tz2) / 2);
          leg.quaternion.setFromUnitVectors(
            new THREE9.Vector3(0, 1, 0),
            new THREE9.Vector3((tx2 - bx) / len, dy / len, (tz2 - bz) / len)
          );
          leg.castShadow = hi;
          staticRoot.add(leg);
          colliders.push({ kind: "cylinder", cx: bx, cz: bz, y0: gy, y1: gy + TOP / 2 + 1, r: 0.17 });
          colliders.push({ kind: "cylinder", cx: tx2, cz: tz2, y0: gy + TOP / 2, y1: gy + TOP, r: 0.13 });
        }
        const lvl = (k) => gy + TOP * k / 4;
        const half = (k) => 3.4 - 1.1 * k / 4;
        for (let k = 1; k <= 3; k++) {
          const h2 = half(k), y = lvl(k);
          for (const [x1, z1, x2, z2] of [[-h2, -h2, h2, -h2], [h2, -h2, h2, h2], [h2, h2, -h2, h2], [-h2, h2, -h2, -h2]]) {
            const [ax, az] = P(x1, z1), [bx, bz] = P(x2, z2);
            const len = Math.hypot(bx - ax, bz - az);
            const girt = new THREE9.Mesh(new THREE9.CylinderGeometry(0.06, 0.06, len, 5), steel2Mat);
            girt.position.set((ax + bx) / 2, y, (az + bz) / 2);
            girt.rotation.y = Math.PI / 2 - Math.atan2(bz - az, bx - ax);
            girt.rotation.z = Math.PI / 2;
            staticRoot.add(girt);
          }
          for (const [x1, z1, x2, z2] of [[-h2, -h2, h2, -h2], [h2, -h2, h2, h2], [h2, h2, -h2, h2], [-h2, h2, -h2, -h2]]) {
            const [ax, az] = P(x1, z1), [bx, bz] = P(x2, z2);
            const dy = TOP / 4;
            const len = Math.hypot(bx - ax, dy, bz - az);
            const br = new THREE9.Mesh(new THREE9.CylinderGeometry(0.045, 0.045, len, 5), steel2Mat);
            br.position.set((ax + bx) / 2, y - dy / 2, (az + bz) / 2);
            br.quaternion.setFromUnitVectors(
              new THREE9.Vector3(0, 1, 0),
              new THREE9.Vector3((bx - ax) / len, dy / len, (bz - az) / len)
            );
            staticRoot.add(br);
          }
        }
        const flight = (fx, fz, baseY, steps, dirN) => {
          for (let i = 0; i < steps; i++) {
            const y1 = baseY + 0.32 * (i + 1);
            const off = 0.25 + i * 0.5;
            const px = fx, pz = fz + (dirN ? -off : off);
            const st = new THREE9.Mesh(boxGeo, steel2Mat);
            st.scale.set(1.3, 0.07, 0.5);
            st.position.set(px, y1 - 0.035, pz);
            st.castShadow = hi;
            st.receiveShadow = hi;
            staticRoot.add(st);
            colliders.push({ kind: "box", cx: px, cz: pz, y0: y1 - 0.32, y1, hx: 0.65, hz: 0.25, stair: true });
          }
          const len = steps * 0.5 + 0.3;
          const slope = Math.atan2(0.32 * steps, steps * 0.5);
          const sy = baseY + 0.32 * steps / 2 + 0.1;
          const sz = fz + (dirN ? -1 : 1) * (steps * 0.5) / 2;
          const stringer = new THREE9.Mesh(boxGeo, rustMat);
          stringer.scale.set(0.16, 0.24, len / Math.cos(slope));
          stringer.position.set(fx - 0.72, sy - 0.14, sz);
          stringer.rotation.x = dirN ? -slope : slope;
          staticRoot.add(stringer);
          const stringer2 = stringer.clone();
          stringer2.position.x = fx + 0.72;
          staticRoot.add(stringer2);
          const rail = new THREE9.Mesh(boxGeo, warnMat);
          rail.scale.set(0.07, 0.07, len / Math.cos(slope));
          rail.position.set(fx + 0.78, sy + 0.95, sz);
          rail.rotation.x = dirN ? -slope : slope;
          staticRoot.add(rail);
          for (let i = 0; i <= steps; i += 3) {
            const post = new THREE9.Mesh(boxGeo, warnMat);
            post.scale.set(0.07, 1.05, 0.07);
            post.position.set(fx + 0.78, baseY + 0.32 * i + 0.5, fz + (dirN ? -1 : 1) * (0.25 + i * 0.5));
            staticRoot.add(post);
          }
        };
        const platform = (px, pz, py, w, d) => {
          const pl = new THREE9.Mesh(boxGeo, steel2Mat);
          pl.scale.set(w, 0.14, d);
          pl.position.set(px, py - 0.07, pz);
          pl.castShadow = hi;
          pl.receiveShadow = hi;
          staticRoot.add(pl);
          colliders.push({ kind: "box", cx: px, cz: pz, y0: py - 0.14, y1: py, hx: w / 2, hz: d / 2, stair: true });
        };
        const LANE_W = 59, LANE_E = 61.1;
        flight(LANE_W, DZ + 5.6, gy + 0.3, 11, true);
        platform(DX, DZ - 0.9, gy + 3.82, 2.6, 2.6);
        flight(LANE_E, DZ - 1.2, gy + 3.82, 11, false);
        platform(DX, DZ + 5.3, gy + 7.34, 2.6, 2.6);
        flight(LANE_W, DZ + 5.6, gy + 7.34, 11, true);
        platform(DX, DZ - 0.9, gy + 10.86, 2.6, 2.6);
        flight(LANE_E, DZ - 1.2, gy + 10.86, 11, false);
        platform(DX, DZ + 5.3, gy + 14.38, 2.6, 2.6);
        flight(LANE_W, DZ + 5.6, gy + 14.38, 11, true);
        platform(DX, DZ - 0.9, gy + 17.9, 2.6, 2.6);
        flight(LANE_E, DZ - 1.2, gy + 17.9, 11, false);
        const deckY = gy + TOP;
        platform(DX, DZ + 1.2, deckY, 4.6, 5.8);
        for (const [rx, rz, rw, rd] of [
          [DX, DZ - 1.7, 4.6, 0.1],
          [DX - 2.3, DZ + 1.2, 0.1, 5.8],
          [DX + 2.3, DZ + 1.2, 0.1, 5.8]
        ]) {
          colliders.push({ kind: "box", cx: rx, cz: rz, y0: deckY, y1: deckY + 1.05, hx: rw / 2, hz: rd / 2 });
          const segN = Math.max(2, Math.floor(Math.max(rw, rd) / 0.9));
          for (let i = 0; i <= segN; i++) {
            const t = i / segN;
            const post = new THREE9.Mesh(boxGeo, warnMat);
            post.scale.set(0.08, 1.1, 0.08);
            post.position.set(rx + (rw > rd ? (t - 0.5) * rw : 0), deckY + 0.55, rz + (rd > rw ? (t - 0.5) * rd : 0));
            staticRoot.add(post);
          }
          for (const ry of [deckY + 0.62, deckY + 1.08]) {
            const rail = new THREE9.Mesh(boxGeo, warnMat);
            rail.scale.set(rw > rd ? rw : 0.08, 0.08, rd > rw ? rd : 0.08);
            rail.position.set(rx, ry, rz);
            staticRoot.add(rail);
          }
        }
        const crown = new THREE9.Mesh(boxGeo, steel2Mat);
        crown.scale.set(1.6, 0.22, 1.2);
        crown.position.set(DX, deckY + 3.1, DZ);
        crown.castShadow = hi;
        staticRoot.add(crown);
        colliders.push({ kind: "box", cx: DX, cz: DZ, y0: deckY + 3, y1: deckY + 3.22, hx: 0.8, hz: 0.6 });
        const line = new THREE9.Mesh(new THREE9.CylinderGeometry(0.03, 0.03, 2.6, 5), steel2Mat);
        line.position.set(DX, deckY + 1.8, DZ);
        staticRoot.add(line);
        const tblock = new THREE9.Mesh(boxGeo, rustMat);
        tblock.scale.set(0.5, 0.6, 0.4);
        tblock.position.set(DX, deckY + 0.62, DZ);
        tblock.castShadow = hi;
        staticRoot.add(tblock);
        lootSpots.push({ x: DX - 1, z: DZ + 0.6, y: deckY + 0.3, tier: "military", inside: false, guaranteed: true });
        lootSpots.push({ x: DX + 1.3, z: DZ + 2, y: deckY + 0.3, tier: "mid", inside: false });
        lootSpots.push({ x: DX, z: DZ - 0.9, y: gy + 10.86 + 0.3, tier: "mid", inside: false });
      }
      {
        const [fx, fz] = P(0, -26);
        const stackH = OILFIELD.flareH;
        const stack = new THREE9.Mesh(new THREE9.CylinderGeometry(0.38, 0.5, stackH, 10), steel2Mat);
        stack.position.set(fx, gy + stackH / 2, fz);
        stack.castShadow = hi;
        staticRoot.add(stack);
        colliders.push({ kind: "cylinder", cx: fx, cz: fz, y0: gy, y1: gy + stackH, r: 0.5 });
        const skirt = new THREE9.Mesh(new THREE9.CylinderGeometry(0.9, 1, 0.5, 10), concMat);
        skirt.position.set(fx, gy + 0.25, fz);
        skirt.receiveShadow = hi;
        staticRoot.add(skirt);
        colliders.push({ kind: "cylinder", cx: fx, cz: fz, y0: gy, y1: gy + 0.5, r: 1 });
        for (let i = 0; i < 18; i++) {
          const rung = new THREE9.Mesh(boxGeo, steelMat);
          rung.scale.set(0.5, 0.05, 0.05);
          rung.position.set(fx, gy + 1.2 + i * 0.75, fz + 0.42);
          staticRoot.add(rung);
        }
        const tip = new THREE9.Mesh(new THREE9.CylinderGeometry(0.3, 0.38, 0.8, 8), rustMat);
        tip.position.set(fx, gy + stackH + 0.4, fz);
        staticRoot.add(tip);
        const flame = new THREE9.Group();
        flame.position.set(fx, gy + stackH + 1.35, fz);
        const flameIn = new THREE9.Mesh(
          new THREE9.ConeGeometry(0.72, 3.4, 8),
          new THREE9.MeshBasicMaterial({ color: 16757066, transparent: true, opacity: 0.98, fog: false })
        );
        flameIn.position.y = 1.5;
        flame.add(flameIn);
        const flameMid = new THREE9.Mesh(
          new THREE9.ConeGeometry(1.15, 4.6, 8),
          new THREE9.MeshBasicMaterial({ color: 16742942, transparent: true, opacity: 0.38, blending: THREE9.AdditiveBlending, depthWrite: false, fog: false })
        );
        flameMid.position.y = 1.9;
        flame.add(flameMid);
        const flameOut = new THREE9.Mesh(
          new THREE9.ConeGeometry(1.7, 6.4, 8),
          new THREE9.MeshBasicMaterial({ color: 16730640, transparent: true, opacity: 0.2, blending: THREE9.AdditiveBlending, depthWrite: false, fog: false })
        );
        flameOut.position.y = 2.4;
        flame.add(flameOut);
        scene2.add(flame);
        const light = new THREE9.PointLight(16747059, 3.2, 170, 1.7);
        light.position.set(fx, gy + stackH + 2, fz);
        scene2.add(light);
        {
          const gc = document.createElement("canvas");
          gc.width = 64;
          gc.height = 64;
          const gg = gc.getContext("2d");
          const grad = gg.createRadialGradient(32, 32, 2, 32, 32, 32);
          grad.addColorStop(0, "rgba(255,190,90,0.95)");
          grad.addColorStop(0.35, "rgba(255,120,40,0.55)");
          grad.addColorStop(1, "rgba(255,80,20,0)");
          gg.fillStyle = grad;
          gg.fillRect(0, 0, 64, 64);
          const glow = new THREE9.Sprite(new THREE9.SpriteMaterial({
            map: new THREE9.CanvasTexture(gc),
            blending: THREE9.AdditiveBlending,
            depthWrite: false,
            fog: false
          }));
          glow.scale.set(9, 11, 1);
          glow.position.set(0, 1.25, 0);
          flame.add(glow);
        }
        oilAnim.flame = flame;
        oilAnim.light = light;
        lootSpots.push({ x: fx + 2.2, z: fz + 1.2, y: gy + 0.3, tier: "common", inside: false });
      }
      const jackAt = (jx, jz, face) => {
        if (NEW_PROPS) {
          NEW_SPOTS.jacks.push({ x: jx, y: gy, z: jz, face });
          colliders.push({ kind: "box", cx: jx, cz: jz, y0: gy, y1: gy + 0.3, hx: 2.2, hz: 1.6, stair: true });
          colliders.push({ kind: "box", cx: jx, cz: jz, y0: gy + 0.3, y1: gy + 2.6, hx: 1, hz: 1.1 });
          colliders.push({ kind: "cylinder", cx: jx - 4.3, cz: jz, y0: gy, y1: gy + 1.2, r: 0.3 });
          lootSpots.push({ x: jx + 0.4, z: jz + 2.4, y: gy + 0.3, tier: "common", inside: false });
          return;
        }
        const base = new THREE9.Mesh(boxGeo, concMat);
        base.scale.set(4.4, 0.3, 3.2);
        base.position.set(jx, gy + 0.15, jz);
        base.receiveShadow = hi;
        staticRoot.add(base);
        colliders.push({ kind: "box", cx: jx, cz: jz, y0: gy, y1: gy + 0.3, hx: 2.2, hz: 1.6, stair: true });
        for (const s of [-1, 1]) {
          const legA = new THREE9.Mesh(boxGeo, steelMat);
          legA.scale.set(0.3, 3.4, 0.42);
          legA.position.set(jx + s * 0.78, gy + 1.75, jz - s * 0.4 * face);
          legA.rotation.x = s * 0.24 * face;
          legA.castShadow = hi;
          staticRoot.add(legA);
        }
        const pedestal = new THREE9.Mesh(boxGeo, concMat);
        pedestal.scale.set(1.1, 1.6, 0.9);
        pedestal.position.set(jx, gy + 0.8, jz);
        pedestal.castShadow = hi;
        staticRoot.add(pedestal);
        colliders.push({ kind: "box", cx: jx, cz: jz, y0: gy + 0.3, y1: gy + 1.6, hx: 0.55, hz: 0.45 });
        colliders.push({ kind: "cylinder", cx: jx, cz: jz, y0: gy, y1: gy + 3.3, r: 0.32 });
        const beam = new THREE9.Group();
        beam.position.set(jx, gy + 3.3, jz);
        const beamM = new THREE9.Mesh(boxGeo, steel2Mat);
        beamM.scale.set(5.6, 0.3, 0.34);
        beamM.castShadow = hi;
        beam.add(beamM);
        const head = new THREE9.Mesh(boxGeo, rustMat);
        head.scale.set(0.9, 1.1, 0.5);
        head.position.set(-2.9, -0.35, 0);
        head.rotation.z = 0.5;
        beam.add(head);
        const cw = new THREE9.Mesh(boxGeo, rust2Mat);
        cw.scale.set(1.4, 1.5, 0.6);
        cw.position.set(2.6, -0.2, 0);
        beam.add(cw);
        scene2.add(beam);
        const crank = new THREE9.Group();
        crank.position.set(jx + 2.6 * 0.99, gy + 1.1, jz + 0.35);
        const disc = new THREE9.Mesh(new THREE9.CylinderGeometry(0.85, 0.85, 0.16, 14), steel2Mat);
        disc.rotation.x = Math.PI / 2;
        disc.castShadow = hi;
        crank.add(disc);
        const pin = new THREE9.Mesh(boxGeo, warnMat);
        pin.scale.set(0.16, 0.5, 0.16);
        pin.position.set(0, 0.62, 0);
        crank.add(pin);
        scene2.add(crank);
        oilAnim.jacks.push({ beam, crank });
        const well = new THREE9.Mesh(new THREE9.CylinderGeometry(0.22, 0.22, 1.1, 8), rustMat);
        well.position.set(jx - 3.1, gy + 0.55, jz);
        staticRoot.add(well);
        colliders.push({ kind: "cylinder", cx: jx - 3.1, cz: jz, y0: gy, y1: gy + 1.1, r: 0.22 });
        lootSpots.push({ x: jx + 0.4, z: jz + 2.4, y: gy + 0.3, tier: "common", inside: false });
      };
      jackAt(...P(-26, 18), 1);
      jackAt(...P(26, 18), -1);
      {
        const tanks = NEW_PROPS ? [] : [P(-30, -15), P(-18, -26)];
        for (const [tx2, tz2] of tanks) {
          const tank = new THREE9.Mesh(new THREE9.CylinderGeometry(3.1, 3.1, 4.4, 18), rustMat);
          tank.position.set(tx2, gy + 2.2, tz2);
          tank.castShadow = hi;
          tank.receiveShadow = hi;
          staticRoot.add(tank);
          colliders.push({ kind: "cylinder", cx: tx2, cz: tz2, y0: gy, y1: gy + 4.4, r: 3.1 });
          const lid = new THREE9.Mesh(new THREE9.CylinderGeometry(3.1, 3.1, 0.3, 18), rust2Mat);
          lid.position.set(tx2, gy + 4.5, tz2);
          staticRoot.add(lid);
          const hatch = new THREE9.Mesh(boxGeo, steel2Mat);
          hatch.scale.set(0.8, 0.3, 0.8);
          hatch.position.set(tx2 + 1.1, gy + 4.7, tz2 + 0.6);
          staticRoot.add(hatch);
          for (let i = 0; i < 10; i++) {
            const rung = new THREE9.Mesh(boxGeo, steelMat);
            rung.scale.set(0.6, 0.05, 0.05);
            rung.position.set(tx2 + 3, gy + 0.5 + i * 0.42, tz2);
            staticRoot.add(rung);
          }
        }
        const pipeSeg = (x1, z1, x2, z2) => {
          const len = Math.hypot(x2 - x1, z2 - z1);
          const pipe = new THREE9.Mesh(new THREE9.CylinderGeometry(0.11, 0.11, len, 7), steelMat);
          pipe.position.set((x1 + x2) / 2, gy + 0.52, (z1 + z2) / 2);
          pipe.rotation.y = Math.PI / 2 - Math.atan2(z2 - z1, x2 - x1);
          pipe.rotation.z = Math.PI / 2;
          pipe.castShadow = hi;
          staticRoot.add(pipe);
          colliders.push({ kind: "box", cx: (x1 + x2) / 2, cz: (z1 + z2) / 2, y0: gy + 0.4, y1: gy + 0.62, hx: Math.abs(x2 - x1) / 2 + 0.12, hz: Math.abs(z2 - z1) / 2 + 0.12, stair: true });
          for (let t = 0.15; t < 0.9; t += 0.28) {
            const st = new THREE9.Mesh(boxGeo, steel2Mat);
            st.scale.set(0.16, 0.5, 0.16);
            st.position.set(x1 + (x2 - x1) * t, gy + 0.25, z1 + (z2 - z1) * t);
            staticRoot.add(st);
          }
        };
        const [f1x, f1z] = P(0, -26);
        const tp0 = tanks.length ? tanks[0] : P(-40, -40);
        const tp1 = tanks.length ? tanks[1] : P(-40, -40);
        pipeSeg(DX - 4.2, DZ - 4.2, tp0[0] + 3, tp0[1]);
        pipeSeg(tp0[0] - 2.2, tp0[1] - 2.2, tp1[0] + 2.9, tp1[1] + 0.8);
        pipeSeg(tp1[0] + 2.9, tp1[1] - 0.9, f1x - 0.8, f1z + 0.8);
        {
          const [tkx, tkz] = P(-40, -40);
          NEW_SPOTS.tanks.push({ x: tkx, y: gy, z: tkz, yaw: 0.4 });
        }
        barrelSpots.push({ x: tp0[0] + 4.6, z: tp0[1] - 2.6 });
        barrelSpots.push({ x: tp0[0] + 5.6, z: tp0[1] - 1.4 });
        barrelSpots.push({ x: tp1[0] - 4.4, z: tp1[1] + 1.8 });
        barrelSpots.push({ x: tp1[0] - 3.6, z: tp1[1] + 3 });
        barrelSpots.push({ x: DX + 6.4, z: DZ + 3.2 });
        lootSpots.push({ x: (tp0[0] + tp1[0]) / 2 + 1.4, z: (tp0[1] + tp1[1]) / 2 + 1.6, y: gy + 0.3, tier: "common", inside: false });
      }
      {
        const [hx, hz] = P(26, -12);
        const W3 = 6, D3 = 2.9, H3 = 2.5, T3 = 0.12;
        const contMat = lam(8227434);
        const doorW = 0.95, doorH = 2.05;
        const sides = [
          [0, -D3 / 2, W3, T3, false],
          // север
          [0, D3 / 2, W3, T3, false],
          // юг (окно режем визуально)
          [W3 / 2, 0, T3, D3, false],
          // восток
          [-W3 / 2, 0, T3, D3, true]
          // запад — дверь
        ];
        for (const [dx, dz, sx, sz, door] of sides) {
          const wx = hx + dx, wz = hz + dz;
          if (door) {
            const segW = (D3 - doorW) / 2;
            addWall(wx, gy + H3 / 2, wz - (doorW / 2 + segW / 2), T3, H3, segW, 0, contMat);
            addWall(wx, gy + H3 / 2, wz + (doorW / 2 + segW / 2), T3, H3, segW, 0, contMat);
            addWall(wx, gy + (doorH + H3) / 2, wz, T3, H3 - doorH, doorW, 0, contMat);
          } else {
            addWall(wx, gy + H3 / 2, wz, sx, H3, sz, 0, contMat);
          }
        }
        {
          const wnd = new THREE9.Mesh(boxGeo, darkMat);
          wnd.scale.set(1.5, 0.8, 0.06);
          wnd.position.set(hx + 0.8, gy + 1.5, hz + D3 / 2 + 0.02);
          staticRoot.add(wnd);
          const frame = new THREE9.Mesh(boxGeo, steel2Mat);
          frame.scale.set(1.62, 0.92, 0.05);
          frame.position.set(hx + 0.8, gy + 1.5, hz + D3 / 2 - 0.01);
          staticRoot.add(frame);
        }
        const fl = new THREE9.Mesh(boxGeo, steel2Mat);
        fl.scale.set(W3 - 0.2, 0.1, D3 - 0.2);
        fl.position.set(hx, gy + 0.06, hz);
        fl.receiveShadow = hi;
        staticRoot.add(fl);
        const roof = new THREE9.Mesh(boxGeo, rust2Mat);
        roof.scale.set(W3 + 0.3, 0.16, D3 + 0.3);
        roof.position.set(hx, gy + H3 + 0.08, hz);
        roof.castShadow = hi;
        staticRoot.add(roof);
        colliders.push({ kind: "box", cx: hx, cz: hz, y0: gy + H3, y1: gy + H3 + 0.16, hx: W3 / 2 + 0.15, hz: D3 / 2 + 0.15 });
        const step = new THREE9.Mesh(boxGeo, concMat);
        step.scale.set(0.8, 0.18, doorW + 0.4);
        step.position.set(hx - W3 / 2 - 0.35, gy + 0.09, hz);
        step.receiveShadow = hi;
        staticRoot.add(step);
        colliders.push({ kind: "box", cx: hx - W3 / 2 - 0.35, cz: hz, y0: gy, y1: gy + 0.18, hx: 0.4, hz: (doorW + 0.4) / 2 });
        lootSpots.push({ x: hx - 1.6, z: hz - 0.6, y: gy + 0.3, tier: "common", inside: true });
        lootSpots.push({ x: hx + 1.8, z: hz + 0.5, y: gy + 0.3, tier: "common", inside: true });
        lootSpots.push({ x: hx + 0.2, z: hz + 0.8, y: gy + 0.3, tier: "mid", inside: true, guaranteed: true });
      }
      {
        const [sx, sz] = P(-26, 6);
        const W4 = 3.4, D4 = 2.6, H4 = 2.2, T4 = 0.12;
        const shedMat = lam(10133670);
        const doorW = 0.9, doorH = 1.9;
        const sides = [
          [0, -D4 / 2, W4, T4, false],
          [0, D4 / 2, W4, T4, false],
          [W4 / 2, 0, T4, D4, true],
          // восток — дверь
          [-W4 / 2, 0, T4, D4, false]
        ];
        for (const [dx, dz, sxw, szw, door] of sides) {
          const wx = sx + dx, wz = sz + dz;
          if (door) {
            const segW = (D4 - doorW) / 2;
            addWall(wx, gy + H4 / 2, wz - (doorW / 2 + segW / 2), T4, H4, segW, 0, shedMat);
            addWall(wx, gy + H4 / 2, wz + (doorW / 2 + segW / 2), T4, H4, segW, 0, shedMat);
            addWall(wx, gy + (doorH + H4) / 2, wz, T4, H4 - doorH, doorW, 0, shedMat);
          } else {
            addWall(wx, gy + H4 / 2, wz, sxw, H4, szw, 0, shedMat);
          }
        }
        const roof = new THREE9.Mesh(boxGeo, rust2Mat);
        roof.scale.set(W4 + 0.25, 0.14, D4 + 0.25);
        roof.position.set(sx, gy + H4 + 0.07, sz);
        roof.castShadow = hi;
        staticRoot.add(roof);
        colliders.push({ kind: "box", cx: sx, cz: sz, y0: gy + H4, y1: gy + H4 + 0.14, hx: W4 / 2 + 0.12, hz: D4 / 2 + 0.12 });
        const cab = new THREE9.Mesh(boxGeo, steel2Mat);
        cab.scale.set(1.1, 1.5, 0.5);
        cab.position.set(sx - 0.8, gy + 0.75, sz - 0.5);
        cab.castShadow = hi;
        staticRoot.add(cab);
        lootSpots.push({ x: sx - 0.4, z: sz - 0.4, y: gy + 0.3, tier: "military", inside: true, guaranteed: true });
        lootSpots.push({ x: sx + 0.8, z: sz + 0.6, y: gy + 0.3, tier: "mid", inside: true });
      }
      addTownSign(DX - 10, DZ + 6.5, Math.atan2(-0.78, -0.63), "\u0412\u042B\u041C\u041F\u0415\u041B", "oilfield");
      for (let i = 0; i < 5; i++) {
        const [bx, bz] = [46 - i * 8.5, 372 - i * 5.2];
        const post = new THREE9.Mesh(boxGeo, warnMat);
        post.scale.set(0.12, 1, 0.12);
        post.position.set(bx - 4.6, gy + 0.5, bz + 2.6);
        post.castShadow = hi;
        staticRoot.add(post);
      }
    }
  }
  const gesAnim = { sheets: [], foam: [], emit: [] };
  {
    const G = GES;
    const CXD = (G.x0 + G.x1) / 2;
    const hx0 = G.hallCx, hz0 = G.hallCz;
    const conc = lam(10131343);
    applyWorldTexture(conc, loadPhotoTexture("concrete_diff.webp", makeConcreteTexture), 0.3, 0.42, "triplanar");
    const concDark = lam(8552570);
    applyWorldTexture(concDark, loadPhotoTexture("concrete_diff.webp", makeConcreteTexture), 0.34, 0.5, "triplanar");
    const steel = lam(9080724);
    const steelDark = lam(5659488);
    const rust = lam(9064240);
    const wood = lam(7230006);
    const woodDark = lam(5915177);
    const dark = new THREE9.MeshBasicMaterial({ color: 1841686 });
    const CREST = G.crest + 0.4;
    const addBox = (mat, x, y, z, sx, sy, sz, ry = 0) => {
      const m = new THREE9.Mesh(boxGeo, mat);
      m.scale.set(sx, sy, sz);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.castShadow = hi;
      m.receiveShadow = hi;
      staticRoot.add(m);
      return m;
    };
    const addCol = (mat, x, y, z, sx, sy, sz, stair = false) => {
      colliders.push({ kind: "box", cx: x, cz: z, y0: y - sy / 2, y1: y + sy / 2, hx: sx / 2, hz: sz / 2, stair });
    };
    addBox(conc, CXD, (G.base + CREST) / 2, G.axisZ, G.x1 - G.x0, CREST - G.base, 6);
    addCol(conc, CXD, (G.base + CREST) / 2, G.axisZ, G.x1 - G.x0, CREST - G.base, 6);
    for (const [x0, x1] of [[G.x0 - 1, G.spillX0 - 1], [G.spillX1 + 1, G.x1 + 1]]) {
      const w = x1 - x0, cx = (x0 + x1) / 2;
      const steps = [[7.6, 2.2], [4.6, 3], [1.4, 3.8]];
      for (const [sy, sz] of steps) {
        const zc = G.axisZ + 3 + sz / 2;
        addBox(concDark, cx, sy / 2 + 0.2, zc, w, sy, sz);
        addCol(concDark, cx, sy / 2 + 0.2, zc, w, sy, sz);
      }
    }
    for (const [tx0, tx1] of [[G.x0 - 0.6, G.spillX0 + 0.5], [G.spillX1 - 0.5, G.x1 + 0.6]]) {
      const tw = tx1 - tx0;
      addBox(concDark, (tx0 + tx1) / 2, (G.base + 7.2) / 2, G.axisZ - 3.1, tw, 9.2, 0.5);
      addCol(concDark, (tx0 + tx1) / 2, (G.base + 7.2) / 2, G.axisZ - 3.1, tw, 9.2, 0.5);
    }
    addBox(concDark, CXD, CREST - 0.2, G.axisZ, G.x1 - G.x0, 0.42, 4.6);
    for (const ez of [G.axisZ - 2.3, G.axisZ + 2.3]) {
      addWall((G.x0 + 3.5 + G.spillX1) / 2, CREST + 0.5, ez, G.spillX1 - G.x0 - 3.5, 1, 0.24, 0, concDark);
      addWall((G.spillX1 + G.x1 - 4.5) / 2, CREST + 0.5, ez, G.x1 - 4.5 - G.spillX1, 1, 0.24, 0, concDark);
    }
    {
      const gates = [[-134, -128], [-122, -116]];
      for (const [gx0, gx1] of gates) {
        const gxc = (gx0 + gx1) / 2;
        const face = new THREE9.Mesh(new THREE9.PlaneGeometry(6.6, 10.4), lam(7039331));
        face.position.set(gxc, 3.8, G.axisZ + 3.45);
        face.rotation.x = -0.32;
        face.receiveShadow = hi;
        staticRoot.add(face);
        addBox(dark, gxc, 7.1, G.axisZ - 3.52, 5.6, 3, 0.2);
        addBox(steel, gxc, 8.75, G.axisZ - 3.48, 5.6, 0.5, 0.34);
        const frozenFall = isWinter() ? new THREE9.MeshPhongMaterial({ map: makeIcicleTexture(), shininess: 80, specular: 15398655 }) : null;
        const sheet = new THREE9.Mesh(
          new THREE9.PlaneGeometry(5.9, 10.8),
          frozenFall ?? new THREE9.MeshBasicMaterial({
            map: makeWaterfallTexture(),
            transparent: true,
            opacity: 0.92,
            depthWrite: false,
            side: THREE9.DoubleSide
          })
        );
        sheet.position.set(gxc, 3.4, G.axisZ + 4);
        sheet.rotation.x = -0.3;
        staticRoot.add(sheet);
        if (frozenFall) {
          for (let k = 0; k < 9; k++) {
            const len = 0.9 + k * 37 % 5 * 0.55;
            const ic = new THREE9.Mesh(new THREE9.ConeGeometry(0.2 + k % 3 * 0.06, len, 6), frozenFall);
            ic.rotation.x = Math.PI;
            ic.position.set(gxc - 2.6 + k * 0.65, 7.75 - len / 2, G.axisZ + 3.5 + k % 2 * 0.25);
            staticRoot.add(ic);
          }
        }
        if (!frozenFall) gesAnim.sheets.push(sheet);
        const foam = frozenFall ? null : new THREE9.Mesh(
          new THREE9.CircleGeometry(4.8, 14),
          new THREE9.MeshBasicMaterial({ color: 15660793, transparent: true, opacity: 0.8, depthWrite: false })
        );
        if (foam) {
          foam.rotation.x = -Math.PI / 2;
          foam.position.set(gxc, 0.14, G.axisZ + 8.6);
          staticRoot.add(foam);
          gesAnim.foam.push(foam);
        }
        const foam2 = frozenFall ? null : new THREE9.Mesh(
          new THREE9.CircleGeometry(2.4, 10),
          new THREE9.MeshBasicMaterial({ color: 16186365, transparent: true, opacity: 0.9, depthWrite: false })
        );
        if (foam2) {
          foam2.rotation.x = -Math.PI / 2;
          foam2.position.set(gxc, 0.16, G.axisZ + 6.9);
          staticRoot.add(foam2);
          gesAnim.foam.push(foam2);
        }
        gesAnim.emit.push(new THREE9.Vector3(gxc, 7.9, G.axisZ - 3.2));
        gesAnim.emit.push(new THREE9.Vector3(gxc, 0.6, G.axisZ + 8.2));
      }
      const PX0 = G.spillX0 - 1.5, PX1 = G.spillX1 + 1.5;
      for (const px of [PX0 + 0.6, PX1 - 0.6]) for (const pz of [G.axisZ - 2, G.axisZ + 2]) {
        addBox(steel, px, CREST + 2, pz, 0.5, 4, 0.5);
        addCol(steel, px, CREST + 2, pz, 0.5, 4, 0.5);
      }
      addBox(steelDark, (PX0 + PX1) / 2, CREST + 4.2, G.axisZ, PX1 - PX0 + 1.6, 0.34, 6.6);
      addCol(steelDark, (PX0 + PX1) / 2, CREST + 4.2, G.axisZ, PX1 - PX0 + 1.6, 0.34, 6.6);
      for (const gxc of [-131, -119]) {
        addBox(rust, gxc, CREST + 4.75, G.axisZ, 2.4, 1, 1.6);
        const cable = new THREE9.Mesh(new THREE9.CylinderGeometry(0.03, 0.03, 3.4, 4), steelDark);
        cable.position.set(gxc, CREST + 2.6, G.axisZ - 2.4);
        staticRoot.add(cable);
      }
    }
    {
      const bx = G.x0 - 13.5, bz = G.axisZ - 4.4;
      const baseY = terrainHeight(bx, bz);
      const n = 19, rise = (CREST - baseY) / n;
      for (let i = 0; i < n; i++) {
        const sx = bx + (i + 0.5) * (13.2 / n);
        const sz = bz + (i + 0.5) * (2.6 / n);
        const sy = baseY + (i + 1) * rise;
        addBox(concDark, sx, sy - 0.09, sz, 0.95, 0.24, 2);
        addCol(concDark, sx, sy - 0.09, sz, 0.95, 0.24, 2, true);
      }
      for (const off of [-1.05, 1.05]) {
        const str = addBox(steelDark, bx + 6.6, (baseY + CREST) / 2, bz + 1.3 + off, 14.4, 0.2, 0.2, Math.atan2(2.6, 13.2));
        str.position.y = (baseY + CREST) / 2 + 0.55;
      }
      addBox(conc, G.x0 - 0.6, CREST - 0.2, G.axisZ - 3.3, 2.8, 0.42, 3.4);
      addCol(conc, G.x0 - 0.6, CREST - 0.2, G.axisZ - 3.3, 2.8, 0.42, 3.4, true);
    }
    {
      const hx = hx0, hz = hz0, W = G.hallW, D = G.hallD;
      const fy = G.hallFloor, top = fy + G.hallH;
      const wallMat = conc;
      addWall(hx, fy + G.hallH / 2, hz - D / 2, W, G.hallH, 0.3, 0, wallMat);
      const doorW = 8, doorH = 4.6;
      const segW = (W - doorW) / 2;
      addWall(hx - doorW / 2 - segW / 2, fy + G.hallH / 2, hz + D / 2, segW, G.hallH, 0.3, 0, wallMat);
      addWall(hx + doorW / 2 + segW / 2, fy + G.hallH / 2, hz + D / 2, segW, G.hallH, 0.3, 0, wallMat);
      addWall(hx, fy + (doorH + G.hallH) / 2, hz + D / 2, doorW, G.hallH - doorH, 0.3, 0, wallMat);
      for (const s of [-1, 1]) {
        const gate = addBox(rust, hx + s * (doorW / 2 + 0.9), fy + 2.3, hz + D / 2 + 1.1, 0.18, 4.6, 1.8);
        gate.rotation.y = s * 0.5;
      }
      addWall(hx - W / 2, fy + G.hallH / 2, hz, 0.3, G.hallH, D, 0, wallMat);
      const sdW = 1.1, sdH = 2.2;
      const eSeg = (D - sdW) / 2;
      addWall(hx + W / 2, fy + G.hallH / 2, hz - sdW / 2 - eSeg / 2, 0.3, G.hallH, eSeg, 0, wallMat);
      addWall(hx + W / 2, fy + G.hallH / 2, hz + sdW / 2 + eSeg / 2, 0.3, G.hallH, eSeg, 0, wallMat);
      addWall(hx + W / 2, fy + (sdH + G.hallH) / 2, hz, 0.3, G.hallH - sdH, sdW, 0, wallMat);
      for (const [wx, wz, ww] of [[hx - 8.7, hz + D / 2 + 0.02, 3.4], [hx + 8.7, hz + D / 2 + 0.02, 3.4], [hx - W / 2 - 0.02, hz - 3, 3.4], [hx - W / 2 - 0.02, hz + 3, 3.4]]) {
        const wnd = new THREE9.Mesh(boxGeo, dark);
        wnd.scale.set(ww, 1.5, 0.1);
        wnd.position.set(wx, fy + 5, wz);
        staticRoot.add(wnd);
      }
      addBox(concDark, hx, fy + 0.08, hz, W - 0.4, 0.2, D - 0.4);
      addBox(steelDark, hx, top + 0.2, hz, W + 0.5, 0.4, D + 0.5);
      addCol(steelDark, hx, top + 0.2, hz, W + 0.5, 0.4, D + 0.5);
      for (const pz of [hz - D / 2 - 0.25, hz + D / 2 + 0.25]) addWall(hx, top + 0.65, pz, W + 0.5, 0.5, 0.2, 0, concDark);
      for (const pxx of [hx - W / 2 - 0.25, hx + W / 2 + 0.25]) addWall(pxx, top + 0.65, hz, 0.2, 0.5, D + 0.5, 0, concDark);
      for (const px of [hx - 6, hx + 6]) {
        const pipe = new THREE9.Mesh(new THREE9.CylinderGeometry(0.52, 0.52, 10.5, 10), steel);
        pipe.rotation.x = Math.PI / 2 - 0.12;
        pipe.position.set(px, fy + 3.6, hz - D / 2 - 4.6);
        pipe.castShadow = hi;
        staticRoot.add(pipe);
      }
      for (const ax of [hx - 6, hx + 6]) {
        addBox(concDark, ax, fy + 0.45, hz, 3, 0.9, 4.6);
        addCol(concDark, ax, fy + 0.45, hz, 3, 0.9, 4.6);
        const gen = new THREE9.Mesh(new THREE9.CylinderGeometry(1.05, 1.15, 1.9, 14), steel);
        gen.position.set(ax, fy + 1.85, hz - 0.6);
        gen.castShadow = hi;
        staticRoot.add(gen);
        colliders.push({ kind: "cylinder", cx: ax, cz: hz - 0.6, y0: fy + 0.9, y1: fy + 2.8, r: 1.2 });
        addBox(steelDark, ax, fy + 1.3, hz + 1.8, 1.1, 0.8, 1.4);
        const shaft = new THREE9.Mesh(new THREE9.CylinderGeometry(0.55, 0.55, 0.1, 10), dark);
        shaft.position.set(ax, fy + 0.2, hz - 2);
        staticRoot.add(shaft);
      }
      for (let i = 0; i < 4; i++) {
        addBox(steelDark, hx - W / 2 + 0.8, fy + 1, hz - 4 + i * 2.6, 0.7, 1.9, 1.9);
        addCol(steelDark, hx - W / 2 + 0.8, fy + 1, hz - 4 + i * 2.6, 0.7, 1.9, 1.9);
      }
      for (const rz of [hz - 4.6, hz + 4.6]) {
        addBox(rust, hx, fy + 5.6, rz, W - 1.5, 0.3, 0.3);
        const col = new THREE9.Mesh(new THREE9.CylinderGeometry(0.12, 0.12, 0.9, 6), steelDark);
        col.position.set(hx + 2, fy + 5.1, rz);
        staticRoot.add(col);
      }
      lootSpots.push({ x: hx - 6, z: hz + 0.4, y: fy + 1.4, tier: "mid", inside: true, guaranteed: true });
      lootSpots.push({ x: hx + 6, z: hz + 0.4, y: fy + 1.4, tier: "mid", inside: true });
      lootSpots.push({ x: hx - W / 2 + 1.6, z: hz - 4, y: fy + 0.35, tier: "mid", inside: true });
      lootSpots.push({ x: hx, z: hz + 2.5, y: top + 0.55, tier: "common", inside: false });
    }
    {
      const dx = hx0 + 9.5, dz = hz0 - 3.6;
      const crW = 6.4, crD = 3.6, crH = 2.6;
      const fyC = G.hallFloor;
      const glassMat = lam(10467010, { transparent: true, opacity: 0.45 });
      for (const [wx, wz, sw, sd] of [
        [dx, dz - crD / 2, crW, 0],
        [dx - crW / 2, dz, crD, Math.PI / 2],
        [dx + crW / 2, dz, crD, Math.PI / 2]
      ]) {
        const swap = Math.abs(Math.sin(sd)) > 0.5;
        const glass = new THREE9.Mesh(boxGeo, glassMat);
        glass.scale.set(swap ? 0.08 : sw, crH - 0.1, swap ? sw : 0.08);
        glass.position.set(wx, fyC + crH / 2 + 0.1, wz);
        staticRoot.add(glass);
        const mull = new THREE9.Mesh(boxGeo, steelDark);
        mull.scale.set(swap ? 0.12 : sw + 0.06, crH, swap ? sw + 0.06 : 0.12);
        mull.position.set(wx, fyC + crH / 2 + 0.1, wz);
        staticRoot.add(mull);
      }
      addBox(steelDark, dx - 1.6, fyC + 0.55, dz - 1.2, 2.4, 1.1, 0.8);
      addCol(steelDark, dx - 1.6, fyC + 0.55, dz - 1.2, 2.4, 1.1, 0.8);
      addBox(rust, dx + 2.2, fyC + 1, dz + 0.4, 0.7, 2, 1.6);
      addCol(rust, dx + 2.2, fyC + 1, dz + 0.4, 0.7, 2, 1.6);
      const lamp = new THREE9.Mesh(new THREE9.CylinderGeometry(0.3, 0.42, 0.22, 10), lam(15919826, { emissive: 6706466 }));
      lamp.position.set(dx, fyC + G.hallH - 0.35, dz);
      staticRoot.add(lamp);
      lootSpots.push({ x: dx + 0.6, z: dz + 0.9, y: fyC + 0.35, tier: "mid", inside: true });
      const mx = hx0 + G.hallW / 2 - 1.2, mz = hz0 + 2;
      const topY = G.hallFloor + G.hallH + 0.4;
      const mast = new THREE9.Mesh(new THREE9.CylinderGeometry(0.06, 0.09, 6.2, 6), steelDark);
      mast.position.set(mx, topY + 3.1, mz);
      mast.castShadow = hi;
      staticRoot.add(mast);
      colliders.push({ kind: "cylinder", cx: mx, cz: mz, y0: topY, y1: topY + 6.2, r: 0.22 });
      addTownSign(hx0 + 2, hz0 + G.hallD / 2 + 7.5, Math.atan2(0.08, 1), "\u041F\u0420\u0418\u041B\u0418\u0412", "ges");
    }
    {
      const px = G.pierX, pz = G.pierZ;
      const deckY = RESERVOIR.water + 0.75;
      const deck = addBox(wood, px, deckY, pz + 1.5, 2.2, 0.14, 11);
      deck.receiveShadow = hi;
      colliders.push({ kind: "box", cx: px, cz: pz + 1.5, y0: deckY - 0.07, y1: deckY + 0.07, hx: 1.1, hz: 5.5, stair: true });
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
        const post = new THREE9.Mesh(new THREE9.CylinderGeometry(0.09, 0.11, 5.4, 6), woodDark);
        const pzx = px + s * 0.95, pzz = pz - 3.5 + i * 3.4;
        post.position.set(pzx, deckY - 2.6, pzz);
        post.castShadow = hi;
        staticRoot.add(post);
      }
      for (const s of [-1, 1]) {
        const bollard = new THREE9.Mesh(new THREE9.CylinderGeometry(0.12, 0.16, 0.32, 8), woodDark);
        bollard.position.set(px + s * 0.85, deckY + 0.2, pz + 6.6);
        staticRoot.add(bollard);
      }
      {
        const bx = px + 2.6, bz = pz + 4.9, by = RESERVOIR.water + 0.12;
        const hull = addBox(wood, bx, by, bz, 1.15, 0.5, 3.3);
        hull.scale.set(1.15, 0.5, 3.3);
        const bow = new THREE9.Mesh(new THREE9.CylinderGeometry(0.56, 0.56, 0.5, 3), wood);
        bow.rotation.z = Math.PI / 2;
        bow.rotation.y = Math.PI / 6;
        bow.scale.set(1, 1, 1);
        bow.position.set(bx, by + 0.06, bz - 1.95);
        staticRoot.add(bow);
        addBox(woodDark, bx, by + 0.34, bz, 0.85, 0.1, 2.6);
        for (const bz2 of [bz - 0.8, bz + 0.7]) addBox(wood, bx, by + 0.32, bz2, 1.05, 0.07, 0.3);
        for (const s of [-1, 1]) addBox(woodDark, bx + s * 0.58, by + 0.3, bz, 0.08, 0.12, 3);
        for (const s of [-1, 1]) {
          const oar = addBox(wood, bx + s * 0.75, by + 0.35, bz - 0.3, 0.07, 0.07, 2.6, s * 0.3);
          oar.rotation.z = 0.16;
        }
        const rope = new THREE9.Mesh(new THREE9.CylinderGeometry(0.025, 0.025, 2.2, 4), woodDark);
        rope.rotation.z = Math.PI / 2 - 0.35;
        rope.position.set(bx - 1.15, by + 0.18, pz + 5.6);
        staticRoot.add(rope);
        colliders.push({ kind: "box", cx: bx, cz: bz, y0: by - 0.3, y1: by + 0.42, hx: 0.65, hz: 1.9, stair: true });
        lootSpots.push({ x: bx, z: bz, y: by + 0.5, tier: "common", inside: false, guaranteed: true });
      }
      lootSpots.push({ x: px, z: pz - 3.2, y: terrainHeight(px, pz - 3.2) + 0.25, tier: "common", inside: false });
      FISHING_SPOTS.push({ name: "\u041F\u0418\u0420\u0421 \xAB\u0422\u0418\u0425\u041E\u0413\u041E\xBB", x: px - 0.5, z: pz + 4.2, y: deckY, yaw: 0.12 });
      addTownSign(px + 3.2, pz - 6, Math.atan2(-0.2, 0.98), "\u041F\u0420\u0418\u041B\u0418\u0412", "ges");
    }
  }
  {
    const it = towns.find((t) => t.kind === "island");
    if (it) {
      const wood = lam(8019004);
      const woodDark = lam(5521450);
      const birch = lam(14210248);
      const leaf = lam(10137700);
      const charMat = lam(2630686);
      const netMat = new THREE9.MeshBasicMaterial({ color: 9079418, transparent: true, opacity: 0.42, side: THREE9.DoubleSide });
      const IX = ISLAND_K.cx, IZ = ISLAND_K.cz;
      const addIsle = (mat, x, y, z, sx, sy, sz, ry = 0) => {
        const m = new THREE9.Mesh(boxGeo, mat);
        m.scale.set(sx, sy, sz);
        m.position.set(x, y, z);
        m.rotation.y = ry;
        m.castShadow = hi;
        m.receiveShadow = hi;
        staticRoot.add(m);
        return m;
      };
      {
        const hx = IX - 0.8, hz = IZ + 0.4;
        const fy = terrainHeight(hx, hz);
        const W = 3.6, D = 2.8, H = 2.15;
        addIsle(woodDark, hx, fy + 0.12, hz, W, 0.24, D);
        colliders.push({ kind: "box", cx: hx, cz: hz, y0: fy, y1: fy + 0.24, hx: W / 2, hz: D / 2, stair: true });
        const wall = (x, z, w, d) => {
          addIsle(wood, x, fy + 0.24 + H / 2, z, w, H, d);
          colliders.push({ kind: "box", cx: x, cz: z, y0: fy + 0.24, y1: fy + 0.24 + H, hx: w / 2, hz: d / 2 });
        };
        wall(hx, hz - D / 2 + 0.09, W, 0.18);
        wall(hx - W / 2 + 0.09, hz, 0.18, D);
        wall(hx + W / 2 - 0.09, hz, 0.18, D);
        wall(hx - 1.05, hz + D / 2 - 0.09, 1.5, 0.18);
        wall(hx + 1.35, hz + D / 2 - 0.09, 0.9, 0.18);
        const roofW = W / 2 + 0.55;
        const r1 = addIsle(woodDark, hx, fy + 0.24 + H + 0.42, hz - D / 4 - 0.05, roofW, 0.12, D / 2 + 0.75);
        r1.rotation.x = -0.34;
        const r2 = addIsle(woodDark, hx, fy + 0.24 + H + 0.3, hz + D / 4 + 0.05, roofW, 0.12, D / 2 + 0.75);
        r2.rotation.x = 0.42;
        addIsle(woodDark, hx + roofW * 0.8, fy + 0.24 + H / 2 - 0.15, hz + D / 2 - 0.35, 0.14, H + 0.3, 0.14);
        addIsle(wood, hx - 1, fy + 0.62, hz - 0.5, 1.4, 0.14, 1.8);
        addIsle(woodDark, hx + 0.7, fy + 0.66, hz + 0.3, 0.8, 0.08, 0.8);
        addIsle(woodDark, hx + 0.7 - 0.3, fy + 0.5, hz + 0.3, 0.1, 0.72, 0.1);
        addIsle(woodDark, hx + 0.7 + 0.3, fy + 0.5, hz + 0.3, 0.1, 0.72, 0.1);
        lootSpots.push({ x: hx - 0.9, z: hz - 0.45, y: fy + 0.75, tier: "mid", inside: true, guaranteed: true });
        lootSpots.push({ x: hx + 0.6, z: hz + 0.75, y: fy + 0.55, tier: "common", inside: false });
      }
      for (const off of [2.6, 4.4]) {
        const rx = IX + off - 1, rz = IZ - 1.2;
        const ry = terrainHeight(rx, rz);
        for (const s of [-1, 1]) {
          addIsle(woodDark, rx + s * 1, ry + 0.85, rz, 0.12, 1.7, 0.12);
          colliders.push({ kind: "box", cx: rx + s * 1, cz: rz, y0: ry, y1: ry + 1.7, hx: 0.06, hz: 0.06 });
        }
        addIsle(woodDark, rx, ry + 1.66, rz, 2.15, 0.09, 0.09);
        const net = new THREE9.Mesh(new THREE9.PlaneGeometry(1.9, 1.25, 6, 4), netMat);
        net.position.set(rx, ry + 0.95, rz);
        net.rotation.y = Math.PI / 2;
        staticRoot.add(net);
        {
          const p = net.geometry.attributes.position;
          for (let i = 0; i < 35; i++) {
            const col = i % 7;
            const sag = col === 3 ? 0.26 : col === 2 || col === 4 ? 0.15 : 0;
            if (sag) p.setY(i, p.getY(i) - sag);
          }
          net.geometry.attributes.position.needsUpdate = true;
          net.geometry.computeVertexNormals();
        }
      }
      lootSpots.push({ x: IX + 2.4, z: IZ - 1.2, y: terrainHeight(IX + 2.4, IZ - 1.2) + 0.25, tier: "common", inside: false });
      {
        const fx = IX + 0.3, fz = IZ + 3.2;
        const fy = terrainHeight(fx, fz);
        for (let i = 0; i < 7; i++) {
          const a = i / 7 * Math.PI * 2;
          const st = new THREE9.Mesh(new THREE9.DodecahedronGeometry(0.16 + i % 2 * 0.05, 0), charMat);
          st.position.set(fx + Math.cos(a) * 0.75, fy + 0.1, fz + Math.sin(a) * 0.75);
          st.castShadow = hi;
          staticRoot.add(st);
        }
        addIsle(charMat, fx, fy + 0.12, fz, 0.9, 0.16, 0.16, 0.4);
        addIsle(charMat, fx + 0.1, fy + 0.12, fz + 0.25, 0.8, 0.14, 0.14, -0.5);
        const spit = new THREE9.Mesh(new THREE9.CylinderGeometry(0.035, 0.035, 1.6, 5), woodDark);
        spit.rotation.z = Math.PI / 2 - 0.25;
        spit.position.set(fx + 0.1, fy + 0.55, fz + 0.1);
        spit.castShadow = hi;
        staticRoot.add(spit);
      }
      for (const [bx, bz] of [[IX - 1.6, IZ - 3], [IX - 2.2, IZ - 2.2]]) {
        const by = terrainHeight(bx, bz);
        const tr = new THREE9.Mesh(new THREE9.CylinderGeometry(0.11, 0.16, 4.4, 6), birch);
        tr.position.set(bx, by + 2.2, bz);
        tr.castShadow = hi;
        staticRoot.add(tr);
        colliders.push({ kind: "cylinder", cx: bx, cz: bz, y0: by, y1: by + 4.4, r: 0.2 });
        for (const [ox, oy, oz, r] of [[0, 3.6, 0, 1.5], [0.7, 2.8, 0.4, 1], [-0.6, 3.1, -0.3, 0.9]]) {
          const cr = new THREE9.Mesh(new THREE9.SphereGeometry(r, 7, 6), leaf);
          cr.position.set(bx + ox, by + oy, bz + oz);
          cr.castShadow = hi;
          staticRoot.add(cr);
        }
      }
      FISHING_SPOTS.push({
        name: "\u041E\u0421\u0422\u0420\u041E\u0412 \xAB\u041A\u0410\u0420\u0410\u0421\u042C\xBB",
        x: ISLAND_K.cx - ISLAND_K.r - 1.4,
        z: IZ,
        y: terrainHeight(ISLAND_K.cx - ISLAND_K.r - 1.4, IZ),
        yaw: -Math.PI / 2
      });
    }
  }
  {
    const curve = new THREE9.CatmullRomCurve3(
      GES_PATH.map(([x, z]) => new THREE9.Vector3(x, 0, z)),
      false,
      "catmullrom",
      0.3
    );
    const NSEG = Math.max(8, Math.ceil(curve.getLength() / 3));
    const rpts = curve.getSpacedPoints(NSEG);
    const HW = 4.25;
    const L = [], R = [];
    for (let i = 0; i <= NSEG; i++) {
      const p0 = rpts[Math.max(0, i - 1)], p1 = rpts[Math.min(NSEG, i + 1)];
      let dx = p1.x - p0.x, dz = p1.z - p0.z;
      const dl = Math.hypot(dx, dz) || 1e-6;
      dx /= dl;
      dz /= dl;
      L.push([rpts[i].x - dz * HW, rpts[i].z + dx * HW]);
      R.push([rpts[i].x + dz * HW, rpts[i].z - dx * HW]);
    }
    const pos2 = [], nrm = [];
    const pushQuad = (a, b, c, d) => {
      const yA = terrainHeight(a[0], a[1]) + 0.22;
      const yB = terrainHeight(b[0], b[1]) + 0.22;
      const yC = terrainHeight(c[0], c[1]) + 0.22;
      const yD = terrainHeight(d[0], d[1]) + 0.22;
      pos2.push(
        a[0],
        yA,
        a[1],
        b[0],
        yB,
        b[1],
        c[0],
        yC,
        c[1],
        a[0],
        yA,
        a[1],
        c[0],
        yC,
        c[1],
        d[0],
        yD,
        d[1]
      );
      const u = new THREE9.Vector3(c[0] - a[0], (yC + yD - yA - yB) / 2, c[1] - a[1]);
      const v = new THREE9.Vector3(b[0] - a[0], yB - yA, b[1] - a[1]);
      const nn = new THREE9.Vector3().crossVectors(u, v).normalize();
      if (nn.y < 0) nn.multiplyScalar(-1);
      for (let k = 0; k < 6; k++) nrm.push(nn.x, nn.y, nn.z);
    };
    for (let i = 0; i < NSEG; i++) pushQuad(L[i], R[i], R[i + 1], L[i + 1]);
    const g = new THREE9.BufferGeometry();
    g.setAttribute("position", new THREE9.Float32BufferAttribute(pos2, 3));
    g.setAttribute("normal", new THREE9.Float32BufferAttribute(nrm, 3));
    const road = new THREE9.Mesh(g, lam(7233606));
    road.receiveShadow = hi;
    staticRoot.add(road);
    const trk = lam(6050368);
    for (let i = 0; i < NSEG; i += 2) {
      for (const s of [-1, 1]) {
        const mx = (rpts[i].x + rpts[i + 1].x) / 2 + (rpts[i + 1].z - rpts[i].z) / (Math.hypot(rpts[i + 1].x - rpts[i].x, rpts[i + 1].z - rpts[i].z) || 1) * 1.7 * s;
        const mz = (rpts[i].z + rpts[i + 1].z) / 2 - (rpts[i + 1].x - rpts[i].x) / (Math.hypot(rpts[i + 1].x - rpts[i].x, rpts[i + 1].z - rpts[i].z) || 1) * 1.7 * s;
        const rut = new THREE9.Mesh(boxGeo, trk);
        rut.scale.set(0.9, 0.06, 2.4);
        rut.position.set(mx, terrainHeight(mx, mz) + 0.27, mz);
        rut.rotation.y = Math.atan2(rpts[i + 1].x - rpts[i].x, rpts[i + 1].z - rpts[i].z);
        rut.receiveShadow = hi;
        staticRoot.add(rut);
      }
    }
    addTownSign(-118.5, 100, Math.atan2(-0.94, 0.34), "\u041F\u0420\u0418\u041B\u0418\u0412", "ges");
  }
  {
    const rustMat = lam(7230008);
    const rustDark = lam(5586988);
    const scrapMat = lam(8221800);
    const scrap2 = lam(9077624);
    const concMat = lam(9407878);
    const tireMat = lam(1710877);
    const whiteMat = lam(12104876);
    const greenMat = lam(5139018);
    const jbox = (w, h, d, mat, x, y, z, ry = 0) => {
      const m = new THREE9.Mesh(boxGeo, mat);
      m.scale.set(w, h, d);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.castShadow = hi;
      m.receiveShadow = hi;
      staticRoot.add(m);
      return m;
    };
    const jy = (x, z) => terrainHeight(x, z);
    const slabFence = (x0, z0, x1, z1, skip) => {
      const dx = x1 - x0, dz = z1 - z0;
      const len = Math.hypot(dx, dz);
      const n = Math.floor(len / 2.75);
      const ry = Math.atan2(dx, dz) + Math.PI / 2;
      const chx = Math.abs(Math.cos(ry)) * 1.28 + Math.abs(Math.sin(ry)) * 0.14;
      const chz = Math.abs(Math.sin(ry)) * 1.28 + Math.abs(Math.cos(ry)) * 0.14;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const px = x0 + dx * t, pz = z0 + dz * t;
        if (skip && skip(pz)) continue;
        const py = jy(px, pz);
        jbox(2.55, 1.85, 0.22, concMat, px, py + 0.92, pz, ry);
        colliders.push({ kind: "box", cx: px, cz: pz, y0: py, y1: py + 1.85, hx: chx, hz: chz });
      }
    };
    slabFence(-642, 70, -578, 70);
    slabFence(-642, 122, -578, 122);
    slabFence(-642, 70, -642, 122);
    slabFence(-578, 70, -578, 122, (z) => z > 85 && z < 105);
    jbox(0.12, 2.2, 4.4, rustMat, -577.5, jy(-577.5, 87.2) + 1.1, 87.2, 0.8);
    jbox(0.12, 2.2, 4.4, rustMat, -577.5, jy(-577.5, 102.8) + 1.1, 102.8, -0.8);
    addTownSign(-576.5, 106, Math.PI / 2, "\u041E\u0422\u0412\u0410\u041B", "junkyard");
    {
      const legs = [[-612, 86], [-598, 86], [-612, 104], [-598, 104]];
      for (const [lx, lz] of legs) {
        const ly = jy(lx, lz);
        jbox(0.55, 7.2, 0.55, rustMat, lx, ly + 3.6, lz);
        colliders.push({ kind: "box", cx: lx, cz: lz, y0: ly, y1: ly + 7.2, hx: 0.28, hz: 0.28 });
      }
      jbox(15.4, 1.15, 1, rustDark, -605, jy(-605, 95) + 7.75, 95);
      jbox(15.4, 0.14, 1.6, rustMat, -605, jy(-605, 95) + 8.45, 95);
      jbox(1.7, 1.1, 1.4, rustDark, -601, jy(-601, 95) + 6.6, 95);
      const chain2 = new THREE9.Mesh(new THREE9.CylinderGeometry(0.035, 0.035, 3.2, 6), scrapMat);
      chain2.position.set(-601, jy(-601, 95) + 4.4, 95);
      staticRoot.add(chain2);
      const magnet = new THREE9.Mesh(new THREE9.CylinderGeometry(0.75, 0.75, 0.35, 12), rustDark);
      magnet.position.set(-601, jy(-601, 95) + 2.6, 95);
      magnet.castShadow = hi;
      staticRoot.add(magnet);
      colliders.push({ kind: "cylinder", cx: -601, cz: 95, y0: jy(-601, 95) + 2.4, y1: jy(-601, 95) + 2.95, r: 0.75 });
      jbox(1.5, 0.55, 1.5, scrapMat, -601, jy(-601, 95) + 0.3, 95, 0.3);
    }
    {
      const px = -626, pz = 108;
      const py = jy(px, pz);
      const W = 6.2, D = 5.2, H = 3.6;
      jbox(0.4, H, D, concMat, px - W / 2 + 0.2, py + H / 2, pz);
      colliders.push({ kind: "box", cx: px - W / 2 + 0.2, cz: pz, y0: py, y1: py + H, hx: 0.2, hz: D / 2 });
      jbox(W, H, 0.4, concMat, px, py + H / 2, pz - D / 2 + 0.2);
      colliders.push({ kind: "box", cx: px, cz: pz - D / 2 + 0.2, y0: py, y1: py + H, hx: W / 2, hz: 0.2 });
      jbox(W, H, 0.4, concMat, px, py + H / 2, pz + D / 2 - 0.2);
      colliders.push({ kind: "box", cx: px, cz: pz + D / 2 - 0.2, y0: py, y1: py + H, hx: W / 2, hz: 0.2 });
      jbox(W, 0.45, D, concMat, px, py + H + 0.22, pz);
      colliders.push({ kind: "box", cx: px, cz: pz, y0: py + H, y1: py + H + 0.45, hx: W / 2, hz: D / 2 });
      jbox(1.6, 1.6, 1.6, scrapMat, px, py + 0.8, pz - 0.9, 0.25);
      jbox(1.1, 1.4, 1.1, rustDark, px, py + 2.6, pz - 0.9);
      lootSpots.push({ x: px - 1.2, z: pz + 0.8, y: py + 0.5, tier: "military", inside: true, guaranteed: true });
    }
    const mound = (mx, mz, r, hgt, ry) => {
      const my = jy(mx, mz);
      const cone = new THREE9.Mesh(new THREE9.ConeGeometry(r, hgt, 9), scrapMat);
      cone.position.set(mx, my + hgt / 2 - 0.25, mz);
      cone.rotation.y = ry;
      cone.castShadow = hi;
      cone.receiveShadow = hi;
      staticRoot.add(cone);
      colliders.push({ kind: "cylinder", cx: mx, cz: mz, y0: my, y1: my + hgt * 0.62, r: r * 0.72 });
      jbox(1.7, 0.1, 1.1, scrap2, mx + r * 0.5, my + hgt * 0.55, mz + r * 0.3, ry + 0.7);
      jbox(1.2, 0.1, 0.8, scrap2, mx - r * 0.42, my + hgt * 0.4, mz - r * 0.36, ry - 0.5);
      const pipe = new THREE9.Mesh(new THREE9.CylinderGeometry(0.11, 0.11, 2.1, 8), rustMat);
      pipe.position.set(mx + r * 0.24, my + hgt * 0.75, mz - r * 0.3);
      pipe.rotation.z = 0.5;
      pipe.rotation.y = ry;
      pipe.castShadow = hi;
      staticRoot.add(pipe);
      const wheel = new THREE9.Mesh(new THREE9.CylinderGeometry(0.34, 0.34, 0.24, 12), tireMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.rotation.y = ry + 0.4;
      wheel.position.set(mx - r * 0.3, my + hgt * 0.5, mz + r * 0.42);
      wheel.castShadow = hi;
      staticRoot.add(wheel);
    };
    mound(-632, 82, 4.2, 3.4, 0.4);
    mound(-634, 110, 4.6, 3.8, 1.9);
    mound(-596, 112, 3.8, 3, 2.8);
    mound(-596, 78, 3.2, 2.4, 4.6);
    lootSpots.push({ x: -632, z: 86, y: jy(-632, 86) + 0.3, tier: "common", inside: false });
    lootSpots.push({ x: -634, z: 105.5, y: jy(-634, 105.5) + 0.3, tier: "common", inside: false });
    lootSpots.push({ x: -599, z: 115, y: jy(-599, 115) + 0.3, tier: "common", inside: false });
    lootSpots.push({ x: -594, z: 75, y: jy(-594, 75) + 0.3, tier: "mid", inside: false, guaranteed: true });
    const wreck = (wx, wz, ry, col) => {
      const wy = jy(wx, wz);
      jbox(4.3, 1.05, 1.85, col, wx, wy + 0.55, wz, ry);
      jbox(2, 0.85, 1.7, col, wx - 0.25, wy + 1.45, wz, ry);
      jbox(1.6, 0.5, 1.72, tireMat, wx - 0.25, wy + 1.5, wz, ry);
      jbox(1.7, 0.5, 0.12, tireMat, wx + 1.9, wy + 0.95, wz, ry);
      for (const [ox, oz] of [[-1.5, 0.85], [1.5, 0.85], [-1.5, -0.85], [1.5, -0.85]]) {
        const c = Math.cos(ry), s = Math.sin(ry);
        const wheel = new THREE9.Mesh(new THREE9.CylinderGeometry(0.34, 0.34, 0.22, 10), tireMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.rotation.y = ry;
        wheel.position.set(wx + ox * c - oz * s, wy + 0.34, wz + ox * s + oz * c);
        staticRoot.add(wheel);
      }
      const whx = Math.abs(Math.sin(ry)) * 2.15 + Math.abs(Math.cos(ry)) * 0.95;
      const whz = Math.abs(Math.cos(ry)) * 2.15 + Math.abs(Math.sin(ry)) * 0.95;
      colliders.push({ kind: "box", cx: wx, cz: wz, y0: wy, y1: wy + 1.9, hx: whx, hz: whz });
    };
    wreck(-588, 114, 0.6, rustMat);
    wreck(-622, 92, -0.9, scrap2);
    wreck(-604, 70.5, 2.4, rustDark);
    const tires = (tx, tz, n) => {
      const ty = jy(tx, tz);
      for (let i = 0; i < n; i++) {
        const t = new THREE9.Mesh(new THREE9.CylinderGeometry(0.44, 0.44, 0.26, 12), tireMat);
        t.position.set(tx + (i % 2 ? 0.08 : -0.06), ty + 0.14 + i * 0.26, tz);
        t.rotation.y = i * 0.4;
        t.castShadow = hi;
        staticRoot.add(t);
      }
      colliders.push({ kind: "cylinder", cx: tx, cz: tz, y0: ty, y1: ty + n * 0.26 + 0.1, r: 0.5 });
    };
    tires(-585, 100, 4);
    tires(-636, 96, 3);
    tires(-607, 117, 4);
    {
      const bx = -618, bz = 118;
      const by = jy(bx, bz);
      jbox(2.6, 1.35, 1.5, greenMat, bx, by + 0.7, bz, 0.35);
      jbox(2.5, 0.12, 1.4, rustDark, bx, by + 1.42, bz, 0.35);
      colliders.push({ kind: "box", cx: bx, cz: bz, y0: by, y1: by + 1.45, hx: 1.25, hz: 0.8 });
      lootSpots.push({ x: bx + 1.6, z: bz + 0.6, y: by + 0.25, tier: "common", inside: false });
    }
    jbox(0.75, 1.7, 0.7, whiteMat, -594, jy(-594, 88) + 0.85, 88, 0.3);
    jbox(0.65, 0.85, 0.65, whiteMat, -595.5, jy(-595.5, 90) + 0.43, 90, -0.4);
    jbox(0.75, 1.7, 0.7, whiteMat, -630, jy(-630, 118) + 0.85, 118, 1.2);
    {
      const rx = -607, rz = 80;
      const ry = jy(rx, rz);
      for (const off of [-1.1, 1.1]) {
        const rail = new THREE9.Mesh(new THREE9.CylinderGeometry(0.05, 0.05, 3.4, 8), scrapMat);
        rail.rotation.z = Math.PI / 2;
        rail.position.set(rx, ry + 0.55, rz + off);
        staticRoot.add(rail);
      }
      jbox(3.6, 0.08, 0.08, scrapMat, rx, ry + 0.55, rz);
      const panel = textPanel(1.9, 1, (gc, w, h) => {
        gc.fillStyle = "#3f6a30";
        gc.fillRect(0, 0, w, h);
        gc.strokeStyle = "#ffd84d";
        gc.lineWidth = 4;
        gc.strokeRect(4, 4, w - 8, h - 8);
        gc.fillStyle = "#ffffff";
        gc.font = "bold 15px Arial";
        gc.textAlign = "center";
        gc.textBaseline = "middle";
        gc.fillText("\u0412\u0415\u041B\u041E\u041F\u0420\u041E\u041A\u0410\u0422", w / 2, h / 2 - 9);
        gc.fillStyle = "#ffd84d";
        gc.fillText("\xAB\u0421\u0422\u0420\u0415\u041B\u0410\xBB", w / 2, h / 2 + 11);
      });
      panel.position.set(rx, ry + 1.75, rz);
      staticRoot.add(panel);
      const back = new THREE9.Mesh(new THREE9.PlaneGeometry(1.9, 1), lam(3361068));
      back.position.set(rx, ry + 1.75, rz - 0.05);
      back.rotation.y = Math.PI;
      staticRoot.add(back);
      jbox(0.08, 1.2, 0.08, scrapMat, rx, ry + 0.6, rz - 0.55);
    }
    lootSpots.push({ x: -611, z: 75.5, y: jy(-611, 75.5) + 0.25, tier: "mid", inside: false });
  }
  const onGesSite = (x, z) => x > -175 && x < -46 && z > 184 && z < 238 || x > -114 && x < -78 && z > 118 && z < 148;
  const onJunkSite = (x, z) => x > -648 && x < -572 && z > 64 && z < 128;
  const onGroveSite = (x, z) => Math.hypot(x + 180, z + 250) < 28;
  const coniferCount = ultra ? 1150 : hi ? 950 : 520;
  const decidCount = ultra ? 560 : hi ? 460 : 240;
  const m4 = new THREE9.Matrix4();
  function onRoadOrTown(x, z, pad) {
    for (const t of towns) {
      if (Math.hypot(x - t.x, z - t.z) < t.radius + pad) return true;
    }
    if (Math.hypot(x - QUARRY.x, z - QUARRY.z) < QUARRY.rimR + pad + 4) return true;
    if (x > 176 && x < 226 && z > 176 && z < 214) return true;
    if (onCableRoute(x, z, 9 + pad * 0.5)) return true;
    for (const zs of ZIPLINES) {
      const zbx = zs.bx - zs.ax, zbz = zs.bz - zs.az;
      const zt = Math.max(0, Math.min(1, ((x - zs.ax) * zbx + (z - zs.az) * zbz) / (zbx * zbx + zbz * zbz)));
      if (Math.hypot(x - (zs.ax + zbx * zt), z - (zs.az + zbz * zt)) < 5) return true;
    }
    for (const [ai, bi] of ROAD_LINKS) {
      const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi];
      const abx = b.x - a.x, abz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz)));
      if (Math.hypot(x - (a.x + abx * t), z - (a.z + abz * t)) < 7) return true;
    }
    if (onRunwayPad(x, z)) return true;
    for (let s = 0; s < ARTESIAN_PATH.length - 1; s++) {
      const [ax, az] = ARTESIAN_PATH[s], [bx2, bz2] = ARTESIAN_PATH[s + 1];
      const abx = bx2 - ax, abz = bz2 - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz)));
      if (Math.hypot(x - (ax + abx * t), z - (az + abz * t)) < 5) return true;
    }
    for (let s = 0; s < DIRT_ROAD_PTS.length - 1; s++) {
      const [ax, az] = DIRT_ROAD_PTS[s], [bx2, bz2] = DIRT_ROAD_PTS[s + 1];
      const abx = bx2 - ax, abz = bz2 - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz)));
      if (Math.hypot(x - (ax + abx * t), z - (az + abz * t)) < 7) return true;
    }
    for (let s = 0; s < GES_PATH.length - 1; s++) {
      const [ax, az] = GES_PATH[s], [bx2, bz2] = GES_PATH[s + 1];
      const abx = bx2 - ax, abz = bz2 - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz)));
      if (Math.hypot(x - (ax + abx * t), z - (az + abz * t)) < 7) return true;
    }
    return false;
  }
  function onRoadOrTownNoTowns(x, z) {
    if (Math.hypot(x - QUARRY.x, z - QUARRY.z) < QUARRY.rimR + 6) return true;
    if (x > 176 && x < 226 && z > 176 && z < 214) return true;
    if (onCableRoute(x, z, 9)) return true;
    for (const zs of ZIPLINES) {
      const zbx = zs.bx - zs.ax, zbz = zs.bz - zs.az;
      const zt = Math.max(0, Math.min(1, ((x - zs.ax) * zbx + (z - zs.az) * zbz) / (zbx * zbx + zbz * zbz)));
      if (Math.hypot(x - (zs.ax + zbx * zt), z - (zs.az + zbz * zt)) < 5) return true;
    }
    for (const [ai, bi] of ROAD_LINKS) {
      const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi];
      const abx = b.x - a.x, abz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz)));
      if (Math.hypot(x - (a.x + abx * t), z - (a.z + abz * t)) < 5) return true;
    }
    if (onRunwayPad(x, z)) return true;
    for (let s = 0; s < ARTESIAN_PATH.length - 1; s++) {
      const [ax, az] = ARTESIAN_PATH[s], [bx2, bz2] = ARTESIAN_PATH[s + 1];
      const abx = bx2 - ax, abz = bz2 - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz)));
      if (Math.hypot(x - (ax + abx * t), z - (az + abz * t)) < 4) return true;
    }
    for (let s = 0; s < DIRT_ROAD_PTS.length - 1; s++) {
      const [ax, az] = DIRT_ROAD_PTS[s], [bx2, bz2] = DIRT_ROAD_PTS[s + 1];
      const abx = bx2 - ax, abz = bz2 - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz)));
      if (Math.hypot(x - (ax + abx * t), z - (az + abz * t)) < 5.5) return true;
    }
    for (let s = 0; s < GES_PATH.length - 1; s++) {
      const [ax, az] = GES_PATH[s], [bx2, bz2] = GES_PATH[s + 1];
      const abx = bx2 - ax, abz = bz2 - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz)));
      if (Math.hypot(x - (ax + abx * t), z - (az + abz * t)) < 5.5) return true;
    }
    return false;
  }
  function onCableRoute(x, z, margin) {
    const rx = x - CABLECAR.ax, rz = z - CABLECAR.az;
    const s = rx * CABLE_UX + rz * CABLE_UZ;
    if (s > -10 && s < CABLE_LEN + 10) {
      const p = Math.abs(-rx * CABLE_UZ + rz * CABLE_UX);
      if (p < margin) return true;
    }
    if (Math.hypot(rx, rz) < CABLECAR.aPadR + 14) return true;
    if (Math.hypot(x - CABLECAR.bx, z - CABLECAR.bz) < CABLECAR.bPadR + 14) return true;
    return false;
  }
  const treePts = [];
  NATURE_SPOTS.length = 0;
  BUSH_SPOTS.length = 0;
  WELL_SPOTS.length = 0;
  GRASS_SPOTS.length = 0;
  let placeTreesConifer = true;
  let placed186 = 0;
  const dbg186 = {
    h: 0,
    water: 0,
    site: 0,
    road: 0,
    hamlet: 0,
    density: 0,
    // v188-диагностика: чем именно режется лес
    townMil: 0,
    townRes: 0,
    roadCor: 0,
    hamlet2: 0
  };
  const forestNoise = createNoise2D(() => 4242);
  const fDensity = (x, z) => {
    const n1 = forestNoise(x * 8e-3 + 50, z * 8e-3 + 50);
    const n2 = forestNoise(x * 0.028 + 900, z * 0.028 + 900);
    return Math.max(0, Math.min(1, 0.85 + n1 * 0.4 + n2 * 0.14));
  };
  const forestNearRoad = (x, z, _h, _s2) => {
    void _h;
    void _s2;
    return onRoadOrTown(x, z, 6);
  };
  function placeTrees(count) {
    if (!placeTreesConifer) return;
    const GRID = 6;
    const JITTER = 2.5;
    const coniferNoise = createNoise2D(() => 777);
    let node = 0;
    const half = MAP_SIZE * 0.46;
    for (let gx = -half; gx <= half; gx += GRID) {
      for (let gz = -half; gz <= half; gz += GRID) {
        node++;
        const x = gx + (Math.random() - 0.5) * 2 * JITTER;
        const z = gz + (Math.random() - 0.5) * 2 * JITTER;
        const h = terrainHeight(x, z);
        if (h < 3 || h > 34) {
          dbg186.h++;
          continue;
        }
        if (isWater(x, z)) {
          dbg186.water++;
          continue;
        }
        if (onGesSite(x, z) || onJunkSite(x, z) || onGroveSite(x, z)) {
          dbg186.site++;
          continue;
        }
        let roadCut = false;
        for (const t of towns) {
          const d = Math.hypot(x - t.x, z - t.z);
          if (d < t.radius + 6) {
            const residential = t.kind === "village" || t.kind === "town" || t.kind === "farm" || t.kind === "sanatorium";
            if (t.tier === "military") {
              roadCut = true;
              dbg186.townMil++;
              break;
            }
            if (overlapsBuilding(x, z, 5) || Math.random() > (residential ? 0.3 : 0.5)) {
              roadCut = true;
              dbg186.townRes++;
              break;
            }
          }
        }
        if (roadCut) {
          dbg186.road++;
          continue;
        }
        if (onRoadOrTownNoTowns(x, z)) {
          dbg186.road++;
          dbg186.roadCor++;
          continue;
        }
        let onHamletPad = false;
        for (const p of HAMLET_PADS) {
          if (Math.abs(x - p.x) < p.hw + 2 && Math.abs(z - p.z) < p.hd + 2) {
            onHamletPad = true;
            break;
          }
        }
        if (onHamletPad) {
          dbg186.hamlet++;
          continue;
        }
        if (Math.random() > fDensity(x, z)) {
          dbg186.density++;
          continue;
        }
        const s = 0.8 + Math.random() * 0.6;
        const road = forestNearRoad(x, z, h, s);
        const conifer = coniferNoise(x * 66e-4 + 33, z * 66e-4 + 33) > -0.15;
        NATURE_SPOTS.push({ x, z, h, s, conifer, road });
        if (node % 60 === 0) treePts.push(x, z, h);
        placed186++;
      }
    }
  }
  placeTreesConifer = true;
  placeTrees(coniferCount);
  placeTreesConifer = false;
  placeTrees(decidCount);
  console.log(
    "[forest] v217 \u0442\u043E\u0447\u0435\u043A \u0440\u0435\u043B\u044C\u0435\u0444\u0430:",
    NATURE_SPOTS.length,
    "(\u0434\u0435\u0440\u0435\u0432\u044C\u0435\u0432 \u041D\u0415\u0422 \u2014",
    "\u0432\u0441\u0435 \u0441\u043D\u044F\u0442\u044B; \u0442\u043E\u0447\u043A\u0438 \u043A\u043E\u0440\u043C\u044F\u0442 \u043A\u0443\u0441\u0442\u044B/\u0433\u0440\u0438\u0431\u044B; \u0432\u043E\u0440\u043E\u043D\u043A\u0430 \u0444\u0438\u043B\u044C\u0442\u0440\u0430: \u0432\u044B\u0441\u043E\u0442\u0430 \u2212",
    dbg186.h,
    "\u0432\u043E\u0434\u0430 \u2212",
    dbg186.water,
    "\u043F\u043B\u043E\u0449\u0430\u0434\u043A\u0438 \u2212",
    dbg186.site,
    "\u0434\u043E\u0440\u043E\u0433\u0438 \u2212",
    dbg186.road,
    "\u0432\u043E\u0435\u043D/\u043F\u0440\u043E\u043C \u2212",
    dbg186.townMil,
    "\u0436\u0438\u043B\u044B\u0435 \u2212",
    dbg186.townRes,
    "\u043A\u043E\u0440\u0438\u0434\u043E\u0440\u044B \u2212",
    dbg186.roadCor,
    "\u0445\u0443\u0442\u043E\u0440\u044B \u2212",
    dbg186.hamlet,
    "\u0448\u0443\u043C \u2212",
    dbg186.density,
    ")"
  );
  const onParkProps = (x, z) => {
    if (Math.hypot(x - PARK.x, z - PARK.plazaZ) < PARK.plazaR + 1.2) return true;
    const strips = [
      [PARK.x, 506, PARK.wheelX, PARK.wheelZ - 5.5],
      [112, PARK.plazaZ - 4, PARK.carouselX + 6.5, PARK.carouselZ],
      [128, PARK.plazaZ + 2, PARK.swingX - 5, PARK.swingZ - 3]
    ];
    for (const [ax, az, bx, bz] of strips) {
      const dx = bx - ax, dz = bz - az;
      const L2 = dx * dx + dz * dz;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) < 2.5) return true;
    }
    if (Math.hypot(x - TIR.x, z - TIR.z) < 5) return true;
    for (const d of TIR.ducks) {
      if (Math.hypot(x - d.x, z - d.z) < 3) return true;
    }
    for (const [bx, bz] of [[135, 504], [109, 496], [124, 504], [97, 515], [146, 486], [85, 478]]) {
      if (Math.hypot(x - bx, z - bz) < 2.5) return true;
    }
    if (x > 124 && x < 148 && z > 459 && z < 492) return true;
    return false;
  };
  const bushCount = ultra ? 5600 : hi ? 3e3 : 900;
  const bushes = { count: 0 };
  let placedBush = 0;
  let guard = 0;
  outer_bush:
    while (placedBush < bushCount && guard < bushCount * 8) {
      guard++;
      const x = (Math.random() - 0.5) * MAP_SIZE * 0.9;
      const z = (Math.random() - 0.5) * MAP_SIZE * 0.9;
      const h = terrainHeight(x, z);
      if (h < 2.5) continue;
      if (isWater(x, z)) continue;
      if (onGesSite(x, z) || onJunkSite(x, z) || onGroveSite(x, z)) continue;
      if (overlapsBuilding(x, z, 2.5)) continue;
      if (onRunwayPad(x, z)) continue;
      if (Math.hypot(x - QUARRY.x, z - QUARRY.z) < QUARRY.rimR + 12) continue;
      if (onCableRoute(x, z, 6)) continue;
      if (onAnyRoad(x, z, 8.5)) continue;
      if (Math.hypot(x - WINDFARM.x, z - WINDFARM.z) < 95) continue;
      if (Math.hypot(x - WATERTOWER.x, z - WATERTOWER.z) < 12) continue;
      for (let s2 = 0; s2 < ARTESIAN_PATH.length - 1; s2++) {
        const [ax, az] = ARTESIAN_PATH[s2], [bx2, bz2] = ARTESIAN_PATH[s2 + 1];
        const abx = bx2 - ax, abz = bz2 - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz)));
        if (Math.hypot(x - (ax + abx * t), z - (az + abz * t)) < 4) continue outer_bush;
      }
      if (onParkProps(x, z)) continue;
      const s = 0.7 + Math.random() * 0.9;
      BUSH_SPOTS.push({ x, z, h, s });
      placedBush++;
    }
  bushes.count = placedBush;
  if (hi) {
    const grassCount = ultra ? 2400 : 1400;
    void grassCount;
    const GGRID = ultra ? 9 : 11;
    const GJIT = 3;
    let placedGrass = 0;
    const ghalf = MAP_SIZE * 0.45;
    for (let gx = -ghalf; gx <= ghalf; gx += GGRID) {
      for (let gz = -ghalf; gz <= ghalf; gz += GGRID) {
        const x = gx + (Math.random() - 0.5) * 2 * GJIT;
        const z = gz + (Math.random() - 0.5) * 2 * GJIT;
        const h = terrainHeight(x, z);
        if (h < 2.5 || h > 28) continue;
        if (isWater(x, z)) continue;
        if (onGesSite(x, z) || onJunkSite(x, z) || onGroveSite(x, z)) continue;
        if (overlapsBuilding(x, z, 1.8)) continue;
        if (onRunwayPad(x, z)) continue;
        if (onAnyRoad(x, z, 8.5)) continue;
        if (Math.hypot(x - QUARRY.x, z - QUARRY.z) < QUARRY.rimR + 12) continue;
        if (x > WINDFARM.shedX - 6.5 && x < WINDFARM.shedX + 6.5 && z > WINDFARM.shedZ - 4.5 && z < WINDFARM.shedZ + 4.5) continue;
        if (Math.hypot(x - WINDFARM.subX, z - WINDFARM.subZ) < 6.5) continue;
        if (Math.abs(x - PRISON.x) < PRISON.halfX + 3 && Math.abs(z - PRISON.z) < PRISON.halfZ + 3) continue;
        if (onParkProps(x, z)) continue;
        GRASS_SPOTS.push({ x, z, h });
        placedGrass++;
      }
    }
    console.log("[grass] v186 \u0441\u0435\u0442\u043A\u0430", GGRID + "\u043C:", placedGrass, "\u043F\u0443\u0447\u043A\u043E\u0432 \u0442\u0440\u0430\u0432\u044B");
  }
  const rockCount = hi ? 150 : 85;
  const rockGeo = new THREE9.DodecahedronGeometry(1.4, 0);
  const rockMat = new THREE9.MeshLambertMaterial({ color: 8224125 });
  const rocks = new THREE9.InstancedMesh(rockGeo, rockMat, rockCount);
  let placedRocks = 0;
  guard = 0;
  while (placedRocks < rockCount && guard < rockCount * 8) {
    guard++;
    const x = (Math.random() - 0.5) * MAP_SIZE * 0.95;
    const z = (Math.random() - 0.5) * MAP_SIZE * 0.95;
    const h = terrainHeight(x, z);
    if (h < 2.5) continue;
    if (isWater(x, z)) continue;
    if (onGesSite(x, z) || onJunkSite(x, z) || onGroveSite(x, z)) continue;
    let inTown = false;
    for (const t of towns) {
      if (Math.hypot(x - t.x, z - t.z) < t.radius) {
        inTown = true;
        break;
      }
    }
    if (inTown) continue;
    if (onRunwayPad(x, z)) continue;
    if (onRoadOrTown(x, z, 4)) continue;
    const s = 0.7 + Math.random() * 1.8;
    m4.makeScale(s, s * 0.7, s).setPosition(x, h + 0.4 * s, z);
    rocks.setMatrixAt(placedRocks, m4);
    if (s > 1.6) colliders.push({ kind: "cylinder", cx: x, cz: z, y0: h, y1: h + s, r: s * 0.9 });
    placedRocks++;
  }
  rocks.count = placedRocks;
  rocks.castShadow = hi;
  scene2.add(rocks);
  {
    const rand5 = mulberry32(5050);
    let gx = 0, gz = 0, gh = 0, gladeFound = false;
    for (let tries = 0; tries < 600 && !gladeFound; tries++) {
      const x = (rand5() - 0.5) * MAP_SIZE * 0.62;
      const z = (rand5() - 0.5) * MAP_SIZE * 0.62;
      const h = terrainHeight(x, z);
      if (h < 5 || h > 24) continue;
      if (Math.abs(terrainHeight(x + 4, z) - h) > 1.2) continue;
      if (Math.abs(terrainHeight(x, z + 4) - h) > 1.2) continue;
      let bad = false;
      for (const t of towns) {
        if (Math.hypot(x - t.x, z - t.z) < t.radius + 35) {
          bad = true;
          break;
        }
      }
      if (bad) continue;
      if (onAnyRoad(x, z, 26)) continue;
      if (Math.hypot(x - QUARRY.x, z - QUARRY.z) < QUARRY.rimR + 45) continue;
      if (Math.hypot(x - PARK.x, z - PARK.z) < 95) continue;
      if (Math.hypot(x - METEO.x, z - METEO.z) < 40) continue;
      if (Math.hypot(x - WINDFARM.x, z - WINDFARM.z) < 95) continue;
      if (onCableRoute(x, z, 25)) continue;
      if (onRunwayPad(x, z)) continue;
      for (const f of FIELDS) {
        if (Math.hypot(x - f.cx, z - f.cz) < Math.max(f.w, f.d) / 2 + 16) {
          bad = true;
          break;
        }
      }
      if (bad) continue;
      for (const p of HAMLET_PADS) {
        if (Math.abs(x - p.x) < p.hw + 26 && Math.abs(z - p.z) < p.hd + 26) {
          bad = true;
          break;
        }
      }
      if (bad) continue;
      gx = x;
      gz = z;
      gh = h;
      gladeFound = true;
    }
    MUSHROOM_GLADE.x = gx;
    MUSHROOM_GLADE.z = gz;
    MUSHROOM_GLADE.found = gladeFound;
    if (gladeFound) {
      const g = new THREE9.Group();
      g.position.set(gx, gh, gz);
      const stump = new THREE9.Mesh(new THREE9.CylinderGeometry(0.55, 0.63, 0.7, 10), lam(7031343));
      stump.position.set(0, 0.35, 0);
      stump.castShadow = hi;
      g.add(stump);
      const rings = new THREE9.Mesh(new THREE9.CylinderGeometry(0.52, 0.52, 0.045, 10), lam(13215863));
      rings.position.set(0, 0.72, 0);
      g.add(rings);
      const basket = new THREE9.Mesh(new THREE9.CylinderGeometry(0.34, 0.26, 0.42, 9), lam(11569754));
      basket.position.set(1.35, 0.21, 0.55);
      basket.rotation.y = 0.6;
      basket.castShadow = hi;
      g.add(basket);
      const brim = new THREE9.Mesh(new THREE9.TorusGeometry(0.34, 0.035, 6, 12), lam(10122824));
      brim.rotation.x = Math.PI / 2;
      brim.position.set(1.35, 0.43, 0.55);
      g.add(brim);
      for (let b = 0; b < 3; b++) {
        const capB = new THREE9.Mesh(new THREE9.SphereGeometry(0.07, 7, 5), lam(b === 1 ? 9071170 : 15853778));
        capB.scale.y = 0.6;
        capB.position.set(1.29 + b * 0.07, 0.47 + b % 2 * 0.03, 0.55 - b * 0.06);
        g.add(capB);
      }
      const log = new THREE9.Mesh(new THREE9.CylinderGeometry(0.21, 0.21, 1.8, 8), lam(8017462));
      log.rotation.z = Math.PI / 2;
      log.position.set(-1.5, 0.21, 0.45);
      log.castShadow = hi;
      g.add(log);
      const sign = new THREE9.Group();
      for (const sx of [-0.55, 0.55]) {
        const post = new THREE9.Mesh(new THREE9.CylinderGeometry(0.055, 0.07, 1.2, 6), lam(9071170));
        post.position.set(sx, 0.6, 0);
        post.castShadow = hi;
        sign.add(post);
      }
      const board = new THREE9.Mesh(new THREE9.BoxGeometry(1.55, 0.55, 0.07), lam(11043930));
      board.position.set(0, 1.02, 0);
      board.castShadow = hi;
      sign.add(board);
      {
        const cv = document.createElement("canvas");
        cv.width = 512;
        cv.height = 192;
        const cc = cv.getContext("2d");
        cc.fillStyle = "#a8845a";
        cc.fillRect(0, 0, 512, 192);
        cc.strokeStyle = "#7a5a38";
        cc.lineWidth = 8;
        cc.strokeRect(6, 6, 500, 180);
        cc.fillStyle = "#3a2a18";
        cc.textAlign = "center";
        cc.font = "bold 64px Arial";
        cc.fillText("\u0413\u0420\u0418\u0411\u041D\u041E\u0415 \u041C\u0415\u0421\u0422\u041E", 256, 86);
        cc.font = "bold 38px Arial";
        cc.fillStyle = "#5a4028";
        cc.fillText("\u0442\u0438\u0445\u0430\u044F \u043E\u0445\u043E\u0442\u0430 \xB7 [F] \u0441\u0431\u043E\u0440 \xB7 [Y] \u0443\u0436\u0438\u043D", 256, 148);
        const face = new THREE9.Mesh(
          new THREE9.PlaneGeometry(1.44, 0.5),
          new THREE9.MeshLambertMaterial({ map: new THREE9.CanvasTexture(cv) })
        );
        face.position.set(0, 1.02, 0.045);
        sign.add(face);
      }
      sign.position.set(0, 0, -2.4);
      g.add(sign);
      staticRoot.add(g);
      colliders.push({ kind: "cylinder", cx: gx, cz: gz, y0: gh, y1: gh + 0.75, r: 0.68 });
      colliders.push({ kind: "cylinder", cx: gx + 1.35, cz: gz + 0.55, y0: gh, y1: gh + 0.5, r: 0.4 });
      colliders.push({ kind: "cylinder", cx: gx - 1.5, cz: gz + 0.45, y0: gh, y1: gh + 0.45, r: 0.25 });
      for (let m = 0; m < 12; m++) {
        const ang = rand5() * Math.PI * 2, rr = 2.4 + rand5() * 8;
        const x = gx + Math.cos(ang) * rr, z = gz + Math.sin(ang) * rr;
        const h = terrainHeight(x, z);
        if (h < 2.5) continue;
        lootSpots.push({ x, z, y: h, tier: "common", inside: false, guaranteed: true, forceId: "mushroom" });
        MUSHROOMS.push({ x, z });
      }
    }
    const wantForest = hi ? 78 : 52;
    let placedSh = 0, sguard = 0;
    const treeN = treePts.length / 3;
    while (placedSh < wantForest && sguard < wantForest * 12 && treeN > 0) {
      sguard++;
      const ti = Math.floor(rand5() * treeN) * 3;
      const ang = rand5() * Math.PI * 2, off = 1.6 + rand5() * 2.4;
      const x = treePts[ti] + Math.cos(ang) * off;
      const z = treePts[ti + 1] + Math.sin(ang) * off;
      const h = terrainHeight(x, z);
      if (h < 2.5) continue;
      if (onAnyRoad(x, z, 6.5)) continue;
      if (overlapsBuilding(x, z, 1.6)) continue;
      if (Math.hypot(x - QUARRY.x, z - QUARRY.z) < QUARRY.rimR + 12) continue;
      if (onParkProps(x, z)) continue;
      let close = false;
      for (const m of MUSHROOMS) {
        if (Math.hypot(x - m.x, z - m.z) < 6) {
          close = true;
          break;
        }
      }
      if (close) continue;
      lootSpots.push({ x, z, y: h, tier: "common", inside: false, guaranteed: true, forceId: "mushroom" });
      MUSHROOMS.push({ x, z });
      placedSh++;
    }
    {
      const speck = document.createElement("canvas");
      speck.width = 64;
      speck.height = 64;
      const sc = speck.getContext("2d");
      sc.fillStyle = "#c23b22";
      sc.fillRect(0, 0, 64, 64);
      sc.fillStyle = "#f4ece0";
      for (let d = 0; d < 26; d++) {
        const r = 2 + Math.random() * 3;
        sc.beginPath();
        sc.arc(Math.random() * 64, Math.random() * 64, r, 0, Math.PI * 2);
        sc.fill();
      }
      const flyCapMat = new THREE9.MeshLambertMaterial({ map: new THREE9.CanvasTexture(speck) });
      const flyStemMat = new THREE9.MeshLambertMaterial({ color: 15853778 });
      const flyCapGeo = new THREE9.ConeGeometry(0.15, 0.13, 8);
      const flyStemGeo = new THREE9.CylinderGeometry(0.04, 0.055, 0.13, 6);
      const flyN = hi ? 64 : 36;
      const caps = new THREE9.InstancedMesh(flyCapGeo, flyCapMat, flyN);
      const stems = new THREE9.InstancedMesh(flyStemGeo, flyStemMat, flyN);
      let placedF = 0, fguard = 0;
      while (placedF < flyN && fguard < flyN * 10 && treeN > 0) {
        fguard++;
        let x, z;
        if (gladeFound && placedF < 12) {
          const ang = rand5() * Math.PI * 2, rr = 1.8 + rand5() * 9;
          x = gx + Math.cos(ang) * rr;
          z = gz + Math.sin(ang) * rr;
        } else {
          const ti = Math.floor(rand5() * treeN) * 3;
          const ang = rand5() * Math.PI * 2, off = 1.4 + rand5() * 2.2;
          x = treePts[ti] + Math.cos(ang) * off;
          z = treePts[ti + 1] + Math.sin(ang) * off;
        }
        const h = terrainHeight(x, z);
        if (h < 2.5) continue;
        if (onAnyRoad(x, z, 6.5)) continue;
        const s = 0.8 + rand5() * 0.5;
        m4.makeScale(s, s, s).setPosition(x, h + 0.07 * s, z);
        stems.setMatrixAt(placedF, m4);
        m4.makeScale(s, s, s).setPosition(x, h + 0.16 * s, z);
        caps.setMatrixAt(placedF, m4);
        placedF++;
      }
      caps.count = placedF;
      stems.count = placedF;
      caps.castShadow = hi;
      scene2.add(caps);
      scene2.add(stems);
    }
  }
  const extraSpots = 150;
  let placedExtra = 0;
  guard = 0;
  while (placedExtra < extraSpots && guard < extraSpots * 10) {
    guard++;
    const x = (Math.random() - 0.5) * MAP_SIZE * 0.9;
    const z = (Math.random() - 0.5) * MAP_SIZE * 0.9;
    const h = terrainHeight(x, z);
    if (h < 2.5) continue;
    let inTown = false;
    for (const t of towns) {
      if (Math.hypot(x - t.x, z - t.z) < t.radius + 10) {
        inTown = true;
        break;
      }
    }
    if (inTown) continue;
    lootSpots.push({ x, z, y: h + 0.25, tier: "common", inside: false });
    placedExtra++;
  }
  buildColliderGrid(colliders);
  colliders.length = 0;
  const noMergeMats = new Set(lampGlowMats);
  noMergeMats.add(lampPoolMat);
  for (const bm of beaconMats) noMergeMats.add(bm);
  const staticMeshes = bakeStaticRoot(staticRoot, scene2, noMergeMats);
  const staticGroupCull = [];
  {
    const noCull = /* @__PURE__ */ new Set();
    const keep = (o) => {
      if (o) noCull.add(o);
    };
    keep(skyMesh);
    keep(sunGroup);
    keep(moonGroup);
    keep(stars);
    keep(milky);
    keep(clouds);
    keep(aurora);
    for (const mv of meteorPool) keep(mv.mesh);
    for (const f of fireflies) keep(f.pts);
    keep(terrainMesh);
    keep(waterMesh);
    for (const b of beacons) keep(b);
    for (const t of turbines) keep(t);
    for (const s of searchlights) keep(s.group);
    keep(parkAnim.wheel);
    keep(parkAnim.carousel);
    keep(parkAnim.jet);
    keep(parkAnim.balloons);
    keep(parkAnim.towerSock);
    keep(meteoAnim.anemometer);
    keep(meteoAnim.vane);
    keep(meteoAnim.windsock);
    for (const j of oilAnim.jacks) {
      keep(j.beam);
      keep(j.crank);
    }
    keep(oilAnim.flame);
    for (const s of gesAnim.sheets) keep(s);
    for (const f of gesAnim.foam) keep(f);
    scene2.updateMatrixWorld(true);
    const box = new THREE9.Box3();
    for (const c of scene2.children) {
      if (c.isMesh || noCull.has(c)) continue;
      let hasMesh = false;
      c.traverse((o) => {
        if (o.isMesh) hasMesh = true;
      });
      if (!hasMesh) continue;
      box.setFromObject(c);
      if (box.isEmpty()) continue;
      const cx = (box.min.x + box.max.x) / 2;
      const cz = (box.min.z + box.max.z) / 2;
      const rr = Math.max(10, Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z) / 2) + 30;
      staticGroupCull.push({ obj: c, cx, cz, rr });
    }
  }
  const minimapImage = renderMinimap(512, isWinter());
  const barrelSpotsFinal = barrelSpots.filter((s) => {
    if (onAnyRoad(s.x, s.z, 4.3)) return false;
    if (Math.hypot(s.x - TIR.x, s.z - TIR.z) < 4.5) return false;
    for (const d of TIR.ducks) {
      if (Math.hypot(s.x - d.x, s.z - d.z) < 4.5) return false;
    }
    return true;
  });
  const fi = buildFearIsland(scene2, (x, z) => groundHeight(x, z, 999));
  colliders.push(...fi.colliders);
  lootSpots.push(...fi.lootSpots);
  setTerrainMeshSampler(meshHeight);
  return { colliders, lootSpots, meshHeight, towns, barrelSpots: barrelSpotsFinal, minimapImage, terrainMesh, waterMesh, waterUniforms, skyMesh, sunGroup, skyUniforms, roads, roadMats: [roadMat, roadMat2], clouds, cloudMat, birds, staticGroupCull, beacons, turbines, windProc, searchlights, turrets: turretVisuals, stars, starsMat, milky, milkyMat, aurora, auroraMats, auroraTexs, meteorPool, fireflies, moonGroup, moonMats, lampGlowMats, beaconMats, lampSpots, lampPoolMat, staticMeshes, parkAnim, meteoAnim, oilAnim, gesAnim, newSpots: NEW_SPOTS };
}
function renderMinimap(size, winter = false) {
  const cv = document.createElement("canvas");
  cv.width = size;
  cv.height = size;
  const g = cv.getContext("2d");
  const img = g.createImageData(size, size);
  const scale = MAP_SIZE / size;
  const towns = generateTowns();
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (px - size / 2) * scale;
      const z = (py - size / 2) * scale;
      const h = terrainHeight(x, z);
      let r, gg, b;
      if (winter) {
        if (h <= 0.15) {
          const deep = Math.min(1, Math.hypot(x, z) / ISLAND_RADIUS - 0.95);
          const n = noise2D(x * 0.02, z * 0.02);
          const ice = 196 + n * 14;
          r = ice - deep * 26;
          gg = ice - deep * 22;
          b = ice + 6 - deep * 14;
        } else if (h < 2.4) {
          const n = noise2D(x * 0.015 + 50, z * 0.015 + 50);
          r = 222 + n * 8;
          gg = 224 + n * 8;
          b = 232 + n * 6;
        } else if (h > 30) {
          const t = Math.min(1, (h - 30) / 25);
          r = 158 + t * 26;
          gg = 162 + t * 26;
          b = 172 + t * 24;
        } else {
          const t = h / 30;
          const n = noise2D(x * 0.01, z * 0.01);
          const n2 = noise2D(x * 0.035 + 300, z * 0.035 + 300);
          r = 208 + t * 26 + n * 6 - (n2 > 0.3 ? 8 : 0);
          gg = 210 + t * 26 + n * 6 - (n2 > 0.3 ? 6 : 0);
          b = 220 + t * 24 + n * 5 - (n2 > 0.3 ? 2 : 0);
        }
      } else if (h <= 0.15) {
        const deep = Math.min(1, Math.hypot(x, z) / ISLAND_RADIUS - 0.95);
        r = 46 + deep * 10;
        gg = 94 - deep * 20;
        b = 128 - deep * 30;
      } else if (h < 2.4) {
        r = 186;
        gg = 168;
        b = 122;
      } else if (h > 30) {
        r = 132;
        gg = 132;
        b = 132;
      } else {
        const t = h / 30;
        r = 88 + t * 40;
        gg = 118 - t * 20;
        b = 66;
        const n = noise2D(x * 0.01, z * 0.01);
        if (n < -0.45) {
          r = 138;
          gg = 115;
          b = 85;
        }
        const n2 = noise2D(x * 0.035 + 300, z * 0.035 + 300);
        if (n2 > 0.3) {
          r -= 10;
          gg -= 6;
          b -= 4;
        }
      }
      if (h > -1.1) {
        const qt = quarryTint(x, z);
        if (qt) {
          r = qt[0];
          gg = qt[1];
          b = qt[2];
        }
      }
      const idx = (py * size + px) * 4;
      img.data[idx] = r;
      img.data[idx + 1] = gg;
      img.data[idx + 2] = b;
      img.data[idx + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const toPx = (v) => v / MAP_SIZE * size + size / 2;
  g.fillStyle = winter ? "rgba(148,138,118,0.4)" : "rgba(194,164,78,0.55)";
  const fieldRects = FIELDS.length ? FIELDS.map((f) => [f.cx, f.cz, f.w, f.d]) : [[70, 226, 34, 26], [6, 200, 24, 18], [-259, -117, 28, 20]];
  for (const [fx, fz, fw, fd] of fieldRects) {
    g.fillRect(toPx(fx - fw / 2), toPx(fz - fd / 2), fw / MAP_SIZE * size, fd / MAP_SIZE * size);
  }
  g.strokeStyle = winter ? "rgba(150,148,146,0.7)" : "rgba(200,190,170,0.6)";
  g.lineWidth = Math.max(1.5, size / 256);
  for (const [ai, bi] of ROAD_LINKS) {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi];
    g.beginPath();
    g.moveTo(toPx(a.x), toPx(a.z));
    g.lineTo(toPx(b.x), toPx(b.z));
    g.stroke();
  }
  if (BRIDGES.length === 0) detectBridges();
  g.strokeStyle = "rgba(228,224,212,0.95)";
  g.lineWidth = Math.max(2.5, size / 170);
  g.lineCap = "round";
  for (const b of BRIDGES) {
    g.beginPath();
    g.moveTo(toPx(b.x0), toPx(b.z0));
    g.lineTo(toPx(b.x1), toPx(b.z1));
    g.stroke();
  }
  g.lineCap = "butt";
  {
    const st = towns.find((t) => t.kind === "railway");
    if (st) {
      const ex = 92, ez = 283;
      g.strokeStyle = "rgba(60,52,40,0.85)";
      g.lineWidth = Math.max(1.6, size / 300);
      g.setLineDash([Math.max(3, size / 90), Math.max(2, size / 160)]);
      g.beginPath();
      g.moveTo(toPx(st.x), toPx(st.z));
      g.lineTo(toPx(ex), toPx(ez));
      g.stroke();
      g.setLineDash([]);
    }
  }
  {
    const cx = toPx(QUARRY.x), cy = toPx(QUARRY.z);
    g.strokeStyle = "rgba(70,60,48,0.55)";
    g.lineWidth = Math.max(1.2, size / 340);
    for (const rr of [QUARRY.rimR, QUARRY.b1R, QUARRY.b2R]) {
      g.beginPath();
      g.arc(cx, cy, rr / MAP_SIZE * size, 0, Math.PI * 2);
      g.stroke();
    }
    g.fillStyle = "rgba(38,68,94,0.75)";
    g.beginPath();
    g.arc(cx, cy, QUARRY.poolR / MAP_SIZE * size, 0, Math.PI * 2);
    g.fill();
  }
  {
    g.strokeStyle = "rgba(148,124,92,0.8)";
    g.lineWidth = Math.max(1.8, size / 220);
    g.setLineDash([Math.max(4, size / 70), Math.max(3, size / 140)]);
    g.beginPath();
    g.moveTo(toPx(DIRT_ROAD_PTS[0][0]), toPx(DIRT_ROAD_PTS[0][1]));
    for (let i = 1; i < DIRT_ROAD_PTS.length; i++) g.lineTo(toPx(DIRT_ROAD_PTS[i][0]), toPx(DIRT_ROAD_PTS[i][1]));
    g.stroke();
    g.setLineDash([]);
  }
  {
    const ax = toPx(CABLECAR.ax), az = toPx(CABLECAR.az);
    const bx = toPx(CABLECAR.bx), bz = toPx(CABLECAR.bz);
    g.lineWidth = Math.max(1.6, size / 300);
    const dash = Math.max(3, size / 110), gap = Math.max(2, size / 150);
    for (const [col, off] of [["rgba(230,225,215,0.85)", 0], ["rgba(120,110,95,0.8)", dash]]) {
      g.strokeStyle = col;
      g.setLineDash([dash, gap * 2]);
      g.lineDashOffset = off;
      g.beginPath();
      g.moveTo(ax, az);
      g.lineTo(bx, bz);
      g.stroke();
    }
    g.setLineDash([]);
    g.lineDashOffset = 0;
    for (const [sx, sz] of [[CABLECAR.ax, CABLECAR.az], [CABLECAR.bx, CABLECAR.bz]]) {
      const px = toPx(sx), py = toPx(sz);
      g.save();
      g.translate(px, py);
      g.rotate(Math.PI / 4);
      g.fillStyle = "#c03028";
      g.fillRect(-2.8, -2.8, 5.6, 5.6);
      g.strokeStyle = "rgba(255,255,255,0.9)";
      g.lineWidth = 1;
      g.strokeRect(-2.8, -2.8, 5.6, 5.6);
      g.restore();
    }
    const mx = toPx((CABLECAR.ax + CABLECAR.bx) / 2), mz = toPx((CABLECAR.az + CABLECAR.bz) / 2);
    g.font = `bold ${Math.max(8, size / 64)}px Arial`;
    g.fillStyle = "rgba(255,238,180,0.95)";
    g.textAlign = "center";
    g.fillText("\u041A\u0410\u041D\u0410\u0422\u041A\u0410 \xAB\u0417\u0410\u0420\u042F\xBB", mx, mz - 6);
  }
  {
    g.strokeStyle = "rgba(245,245,240,0.95)";
    g.lineWidth = Math.max(1.6, size / 320);
    g.lineCap = "round";
    for (const t of WINDFARM.turbines) {
      const tx = toPx(t.x), ty = toPx(t.z);
      for (let b = 0; b < 3; b++) {
        const a = b * Math.PI * 2 / 3 + 0.5;
        g.beginPath();
        g.moveTo(tx, ty);
        g.lineTo(tx + Math.cos(a) * 6.5, ty + Math.sin(a) * 6.5);
        g.stroke();
      }
      g.fillStyle = "rgba(245,245,240,0.95)";
      g.beginPath();
      g.arc(tx, ty, 1.7, 0, Math.PI * 2);
      g.fill();
    }
    g.lineCap = "butt";
    const lx = toPx(WINDFARM.x), lz = toPx(WINDFARM.z + 16);
    g.font = `bold ${Math.max(8, size / 64)}px Arial`;
    g.fillStyle = "rgba(255,238,180,0.95)";
    g.textAlign = "center";
    g.fillText("\u0412\u0415\u0422\u0420\u041E\u041F\u0410\u0420\u041A", lx, lz + 4);
  }
  {
    const ox = toPx(OILFIELD.x), oz = toPx(OILFIELD.z);
    g.strokeStyle = "rgba(140,80,50,0.95)";
    g.lineWidth = Math.max(1.4, size / 340);
    for (const [dx, dz] of [[-30, -15], [-18, -26]]) {
      const tx = toPx(OILFIELD.x + dx), tz = toPx(OILFIELD.z + dz);
      g.fillStyle = "rgba(120,66,40,0.85)";
      g.beginPath();
      g.arc(tx, tz, Math.max(3.5, size / 128), 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    g.strokeStyle = "rgba(245,245,240,0.95)";
    g.lineWidth = Math.max(1.6, size / 260);
    const bw = Math.max(7, size / 58);
    g.beginPath();
    g.moveTo(ox - bw, oz + bw * 0.7);
    g.lineTo(ox, oz - bw * 1.1);
    g.lineTo(ox + bw, oz + bw * 0.7);
    g.closePath();
    g.stroke();
    g.beginPath();
    g.moveTo(ox - bw * 0.55, oz + bw * 0.1);
    g.lineTo(ox + bw * 0.55, oz + bw * 0.1);
    g.stroke();
    g.beginPath();
    g.moveTo(ox - bw * 0.28, oz - bw * 0.5);
    g.lineTo(ox + bw * 0.28, oz - bw * 0.5);
    g.stroke();
    const flx = toPx(OILFIELD.x), flz = toPx(OILFIELD.z - 26);
    g.fillStyle = "rgba(255,140,50,0.30)";
    g.beginPath();
    g.arc(flx, flz, Math.max(3.4, size / 120), 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#ff8a33";
    g.beginPath();
    g.arc(flx, flz, Math.max(1.6, size / 260), 0, Math.PI * 2);
    g.fill();
    g.font = `bold ${Math.max(8, size / 64)}px Arial`;
    g.fillStyle = "rgba(255,214,150,0.95)";
    g.textAlign = "left";
    g.fillText("\u0412\u042B\u041C\u041F\u0415\u041B", ox + bw * 1.25, oz + bw * 0.9);
  }
  {
    const lx = toPx(RESERVOIR.cx), lz = toPx(RESERVOIR.cz);
    g.fillStyle = "rgba(46,94,128,0.9)";
    g.beginPath();
    g.ellipse(lx, lz, RESERVOIR.rx * 0.88 / MAP_SIZE * size, RESERVOIR.rz * 0.88 / MAP_SIZE * size, 0, 0, Math.PI * 2);
    g.fill();
    const kx = toPx(ISLAND_K.cx), kz = toPx(ISLAND_K.cz);
    g.fillStyle = "rgba(214,198,158,0.98)";
    g.beginPath();
    g.ellipse(kx, kz, 12 / MAP_SIZE * size, 12 / MAP_SIZE * size, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(112,138,84,0.98)";
    g.beginPath();
    g.ellipse(kx, kz, 7.5 / MAP_SIZE * size, 7.5 / MAP_SIZE * size, 0, 0, Math.PI * 2);
    g.fill();
    g.fillRect(toPx(GES.chX0), toPx(GES.chZ0), (GES.chX1 - GES.chX0) / MAP_SIZE * size, (GES.chZ1 - GES.chZ0 + 2) / MAP_SIZE * size);
    g.strokeStyle = "rgba(228,224,212,0.95)";
    g.lineWidth = Math.max(2.6, size / 150);
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(toPx(GES.x0), toPx(GES.axisZ));
    g.lineTo(toPx(GES.x1), toPx(GES.axisZ));
    g.stroke();
    g.lineCap = "butt";
    g.fillStyle = "rgba(150,148,142,0.95)";
    g.fillRect(toPx(GES.hallCx - GES.hallW / 2 - 4), toPx(GES.hallCz - GES.hallD / 2 - 3), (GES.hallW + 8) / MAP_SIZE * size, (GES.hallD + 6) / MAP_SIZE * size);
    g.fillStyle = "rgba(120,190,235,0.95)";
    for (const gx of [(GES.spillX0 + GES.spillX1) / 2 - 6, (GES.spillX0 + GES.spillX1) / 2 + 6]) {
      g.beginPath();
      g.arc(toPx(gx), toPx(GES.axisZ), Math.max(1.6, size / 240), 0, Math.PI * 2);
      g.fill();
    }
    g.font = `bold ${Math.max(7, size / 72)}px Arial`;
    g.textAlign = "center";
    g.lineWidth = 2;
    g.strokeStyle = "rgba(30,26,22,0.85)";
    const ty = lz - RESERVOIR.rz * 0.88 / MAP_SIZE * size - 6;
    g.strokeText("\u0422\u0418\u0425\u041E\u0415", lx, ty);
    g.fillStyle = "rgba(220,238,250,0.95)";
    g.fillText("\u0422\u0418\u0425\u041E\u0415", lx, ty);
    g.font = `bold ${Math.max(8, size / 64)}px Arial`;
    const gy = toPx(GES.hallCz + 54);
    g.strokeText("\u0413\u042D\u0421 \xAB\u041F\u0420\u0418\u041B\u0418\u0412\xBB", toPx(GES.hallCx - 16), gy);
    g.fillStyle = "rgba(255,238,180,0.95)";
    g.fillText("\u0413\u042D\u0421 \xAB\u041F\u0420\u0418\u041B\u0418\u0412\xBB", toPx(GES.hallCx - 16), gy);
  }
  {
    const px0 = toPx(PRISON.x - PRISON.halfX), pz0 = toPx(PRISON.z - PRISON.halfZ);
    const pw = PRISON.halfX * 2 / MAP_SIZE * size, ph = PRISON.halfZ * 2 / MAP_SIZE * size;
    g.fillStyle = "rgba(96,94,90,0.92)";
    g.fillRect(px0, pz0, pw, ph);
    g.strokeStyle = "rgba(235,235,228,0.95)";
    g.lineWidth = Math.max(1.4, size / 300);
    g.strokeRect(px0, pz0, pw, ph);
    g.fillStyle = "rgba(235,235,228,0.95)";
    for (const tw of PRISON.towers) {
      const tx = toPx(PRISON.x + tw.x), tz = toPx(PRISON.z + tw.z);
      g.beginPath();
      g.arc(tx, tz, 1.9, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = "rgba(150,148,142,0.95)";
    g.fillRect(toPx(PRISON.x - 21), toPx(PRISON.z - 13), 22 / MAP_SIZE * size, 16 / MAP_SIZE * size);
    const lx2 = toPx(PRISON.x), lz2 = toPx(PRISON.z + PRISON.halfZ + 4);
    g.font = `bold ${Math.max(8, size / 64)}px Arial`;
    g.fillStyle = "rgba(255,238,180,0.95)";
    g.textAlign = "center";
    g.fillText("\u0422\u042E\u0420\u042C\u041C\u0410", lx2, lz2 + 4);
  }
  {
    const fx = toPx(560), fz = toPx(620);
    const fr = Math.max(5, 34 / MAP_SIZE * size);
    g.beginPath();
    g.arc(fx, fz, fr, 0, Math.PI * 2);
    g.fillStyle = "rgba(106,61,158,0.75)";
    g.fill();
    g.lineWidth = Math.max(1.5, size / 200);
    g.strokeStyle = "rgba(230,210,255,0.95)";
    g.stroke();
    g.beginPath();
    g.arc(fx - fr * 0.55, fz, fr * 0.32, 0, Math.PI * 2);
    g.fillStyle = "rgba(38,20,60,0.95)";
    g.fill();
    g.font = `bold ${Math.max(8, size / 64)}px Arial`;
    g.textAlign = "center";
    g.fillStyle = "rgba(255,220,255,0.98)";
    g.fillText("\u041E\u0421\u0422\u0420\u041E\u0412 \u0421\u0422\u0420\u0410\u0425\u0410", fx, fz + fr + 12);
  }
  {
    const dr = Math.max(3.4, size / 85);
    g.lineWidth = Math.max(1.6, size / 180);
    g.strokeStyle = "rgba(38,24,18,0.95)";
    g.fillStyle = "rgba(255,252,246,0.97)";
    for (const ts of TURRET_SPOTS) {
      const mx = toPx(ts.x), mz = toPx(ts.z);
      g.beginPath();
      g.moveTo(mx, mz - dr);
      g.lineTo(mx + dr, mz);
      g.lineTo(mx, mz + dr);
      g.lineTo(mx - dr, mz);
      g.closePath();
      g.fill();
      g.stroke();
    }
  }
  {
    const cx0 = toPx(WATERTOWER.x), cz0 = toPx(WATERTOWER.z);
    g.fillStyle = "rgba(138,95,71,0.95)";
    g.fillRect(toPx(WATERTOWER.x - WATERTOWER.sW / 2), toPx(WATERTOWER.z - WATERTOWER.sD / 2), WATERTOWER.sW / MAP_SIZE * size, WATERTOWER.sD / MAP_SIZE * size);
    g.fillStyle = "rgba(154,160,166,0.95)";
    g.beginPath();
    g.arc(cx0, cz0, WATERTOWER.tankR / MAP_SIZE * size, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "rgba(81,85,79,0.95)";
    g.lineWidth = Math.max(1.2, size / 380);
    g.beginPath();
    g.arc(cx0, cz0, WATERTOWER.tankR / MAP_SIZE * size + 1, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = "rgba(190,175,150,0.85)";
    g.lineWidth = Math.max(1, size / 420);
    g.beginPath();
    g.moveTo(cx0, cz0);
    for (const [px, pz] of ARTESIAN_PATH) g.lineTo(toPx(px), toPx(pz));
    g.lineTo(toPx(-180), toPx(-160));
    g.stroke();
    const lx3 = toPx(WATERTOWER.x), lz3 = toPx(WATERTOWER.z + 10);
    g.font = `bold ${Math.max(8, size / 64)}px Arial`;
    g.fillStyle = "rgba(255,238,180,0.95)";
    g.textAlign = "center";
    g.fillText("\u0411\u0410\u0428\u041D\u042F", lx3, lz3 + 4);
  }
  {
    const px = toPx(PARK.wheelX), pz = toPx(PARK.wheelZ);
    const rr = Math.max(5, size / 82);
    g.strokeStyle = "rgba(255,238,180,0.95)";
    g.lineWidth = Math.max(1.4, size / 300);
    g.beginPath();
    g.arc(px, pz, rr, 0, Math.PI * 2);
    g.stroke();
    for (let b = 0; b < 4; b++) {
      const a = b * Math.PI / 2 + 0.4;
      g.beginPath();
      g.moveTo(px, pz);
      g.lineTo(px + Math.cos(a) * rr, pz + Math.sin(a) * rr);
      g.stroke();
    }
    g.fillStyle = "rgba(255,238,180,0.95)";
    for (let b = 0; b < 4; b++) {
      const a = b * Math.PI / 2 + 0.4;
      g.beginPath();
      g.arc(px + Math.cos(a) * rr, pz + Math.sin(a) * rr, 1.4, 0, Math.PI * 2);
      g.fill();
    }
    g.font = `bold ${Math.max(8, size / 64)}px Arial`;
    g.fillStyle = "rgba(255,238,180,0.95)";
    g.textAlign = "center";
    g.fillText("\u041F\u0410\u0420\u041A", toPx(PARK.x), toPx(PARK.z + 14) + 4);
  }
  {
    const px = toPx(PARK.jumpTowerX), pz = toPx(PARK.jumpTowerZ);
    const hIc = Math.max(7, size / 55);
    g.strokeStyle = "rgba(120,200,255,0.95)";
    g.lineWidth = Math.max(1.6, size / 280);
    g.beginPath();
    g.moveTo(px - hIc * 0.42, pz + hIc * 0.5);
    g.lineTo(px - hIc * 0.2, pz - hIc * 0.5);
    g.lineTo(px + hIc * 0.2, pz - hIc * 0.5);
    g.lineTo(px + hIc * 0.42, pz + hIc * 0.5);
    g.closePath();
    g.stroke();
    g.beginPath();
    g.moveTo(px - hIc * 0.34, pz - hIc * 0.5);
    g.lineTo(px + hIc * 0.34, pz - hIc * 0.5);
    g.stroke();
    g.fillStyle = "rgba(230,200,140,0.95)";
    g.beginPath();
    g.arc(px, pz + hIc * 0.75, Math.max(1.6, size / 240), 0, Math.PI * 2);
    g.fill();
    g.font = `bold ${Math.max(8, size / 64)}px Arial`;
    g.fillStyle = "rgba(190,230,255,0.95)";
    g.textAlign = "center";
    g.fillText("\u0412\u042B\u0428\u041A\u0410", px, pz + hIc * 0.5 + 12);
  }
  {
    const px = toPx(-610), pz = toPx(95);
    const hIc = Math.max(6, size / 60);
    g.strokeStyle = "rgba(150,120,90,0.95)";
    g.lineWidth = Math.max(1.4, size / 300);
    g.beginPath();
    g.moveTo(px - hIc * 0.45, pz + hIc * 0.5);
    g.lineTo(px - hIc * 0.45, pz - hIc * 0.5);
    g.lineTo(px + hIc * 0.45, pz - hIc * 0.5);
    g.lineTo(px + hIc * 0.45, pz + hIc * 0.5);
    g.stroke();
    g.beginPath();
    g.moveTo(px, pz - hIc * 0.5);
    g.lineTo(px, pz - hIc * 0.1);
    g.stroke();
    g.fillStyle = "rgba(150,120,90,0.95)";
    g.beginPath();
    g.arc(px, pz, Math.max(1.5, size / 260), 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(px + hIc * 0.75, pz + hIc * 0.45);
    g.lineTo(px + hIc * 1.15, pz - hIc * 0.35);
    g.lineTo(px + hIc * 1.55, pz + hIc * 0.45);
    g.closePath();
    g.fillStyle = "rgba(125,116,104,0.95)";
    g.fill();
  }
  for (const t of towns) {
    for (const b of t.buildings) {
      g.fillStyle = t.kind === "military" || t.kind === "airstrip" ? "rgba(210,140,50,0.9)" : t.kind === "port" ? "rgba(160,160,175,0.9)" : t.kind === "ruins" ? "rgba(150,150,145,0.7)" : "rgba(235,225,210,0.85)";
      g.fillRect(toPx(b.cx - b.w / 2), toPx(b.cz - b.d / 2), b.w / MAP_SIZE * size, b.d / MAP_SIZE * size);
    }
  }
  {
    const RW = 26, RLEN = 170;
    g.fillStyle = "rgba(120,118,112,0.95)";
    g.fillRect(toPx(655 - RW / 2), toPx(-80 - RLEN / 2), RW / MAP_SIZE * size, RLEN / MAP_SIZE * size);
    g.fillStyle = "rgba(150,148,140,0.9)";
    g.fillRect(toPx(612 - 12), toPx(-32 - 15), 24 / MAP_SIZE * size, 30 / MAP_SIZE * size);
    g.fillRect(toPx(616), toPx(-32 - 4), 24 / MAP_SIZE * size, 8 / MAP_SIZE * size);
  }
  for (const spot of [[-150, -325], [200, 75], [0, 500]]) {
    const px = toPx(spot[0]), py = toPx(spot[1]);
    g.save();
    g.translate(px, py);
    g.rotate(Math.PI / 4);
    g.fillStyle = "rgba(120,72,42,0.95)";
    g.fillRect(-2.6, -2.6, 5.2, 5.2);
    g.restore();
  }
  {
    const px = toPx(465), py = toPx(172);
    g.fillStyle = "rgba(200,50,40,0.95)";
    g.beginPath();
    g.arc(px, py, 3.6, 0, Math.PI * 2);
    g.fill();
    g.font = "bold 8px Arial";
    g.textAlign = "center";
    g.textBaseline = "top";
    g.lineWidth = 2.2;
    g.strokeStyle = "rgba(30,26,22,0.85)";
    g.strokeText("\u0410\u0417\u0421", px, py + 4.5);
    g.fillStyle = "rgba(255,255,255,0.95)";
    g.fillText("\u0410\u0417\u0421", px, py + 4.5);
  }
  {
    const px = toPx(-768), py = toPx(-135);
    g.strokeStyle = "rgba(230,225,215,0.9)";
    g.lineWidth = 1;
    for (const da of [0, 90, 180, 270]) {
      const a = da * Math.PI / 180;
      g.beginPath();
      g.moveTo(px + Math.cos(a) * 3, py + Math.sin(a) * 3);
      g.lineTo(px + Math.cos(a) * 6.5, py + Math.sin(a) * 6.5);
      g.stroke();
    }
    g.fillStyle = "#c03028";
    g.beginPath();
    g.arc(px, py, 3.2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#e8e4da";
    g.beginPath();
    g.arc(px, py, 1.5, 0, Math.PI * 2);
    g.fill();
  }
  {
    const px = toPx(SIGNAL.x), py = toPx(SIGNAL.z);
    g.strokeStyle = "rgba(210,180,140,0.95)";
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(px - 3.4, py + 3.2);
    g.lineTo(px - 1.4, py - 1.2);
    g.moveTo(px + 3.4, py + 3.2);
    g.lineTo(px + 1.4, py - 1.2);
    g.stroke();
    g.fillStyle = "rgba(160,120,80,0.95)";
    g.fillRect(px - 2.2, py - 3.4, 4.4, 2.2);
    g.beginPath();
    g.moveTo(px - 2.8, py - 3.4);
    g.lineTo(px, py - 5.6);
    g.lineTo(px + 2.8, py - 3.4);
    g.closePath();
    g.fillStyle = "rgba(120,90,60,0.95)";
    g.fill();
    g.fillStyle = "#ff5a30";
    g.beginPath();
    g.arc(px, py - 5.9, 1.3, 0, Math.PI * 2);
    g.fill();
    g.font = "bold 8px Arial";
    g.textAlign = "center";
    g.textBaseline = "top";
    g.lineWidth = 2.2;
    g.strokeStyle = "rgba(30,26,22,0.85)";
    g.strokeText("\u0424\u0410\u041A\u0415\u041B", px, py + 5);
    g.fillStyle = "rgba(255,205,160,0.95)";
    g.fillText("\u0424\u0410\u041A\u0415\u041B", px, py + 5);
  }
  {
    const px = toPx(ELEVATOR.x), py = toPx(ELEVATOR.z);
    g.fillStyle = "rgba(214,178,138,0.95)";
    g.fillRect(px - 1.4, py - 8.4, 2.8, 6.2);
    g.strokeStyle = "rgba(60,44,30,0.9)";
    g.lineWidth = 1;
    g.strokeRect(px - 1.4, py - 8.4, 2.8, 6.2);
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(px - 1.4, py - 7.1 + i * 1.9);
      g.lineTo(px + 1.4, py - 7.1 + i * 1.9);
      g.stroke();
    }
    g.strokeStyle = "rgba(214,178,138,0.95)";
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(px, py - 10.2);
    g.lineTo(px, py - 8.4);
    g.stroke();
    g.fillStyle = "rgba(200,200,196,0.95)";
    g.strokeStyle = "rgba(60,44,30,0.9)";
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.arc(px - 4.6 - i * 2.6, py + 0.4, 1.15, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    g.beginPath();
    g.moveTo(px - 1.4, py - 4.6);
    g.lineTo(px - 3.4, py - 0.4);
    g.stroke();
    g.font = "bold 8px Arial";
    g.textAlign = "center";
    g.textBaseline = "top";
    g.lineWidth = 2.2;
    g.strokeStyle = "rgba(30,26,22,0.85)";
    g.strokeText("\u041A\u041E\u041B\u041E\u0421", px, py + 6);
    g.fillStyle = "rgba(255,216,150,0.95)";
    g.fillText("\u041A\u041E\u041B\u041E\u0421", px, py + 6);
  }
  {
    const px = toPx(-330), py = toPx(-180);
    g.strokeStyle = "rgba(210,180,140,0.95)";
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(px - 3.2, py + 3.6);
    g.lineTo(px + 3.2, py + 2.2);
    g.moveTo(px - 3.2, py + 2.2);
    g.lineTo(px + 3.2, py + 3.6);
    g.stroke();
    g.fillStyle = "rgba(255,120,60,0.95)";
    g.beginPath();
    g.moveTo(px, py - 5.6);
    g.lineTo(px + 2.4, py + 1.2);
    g.lineTo(px - 2.4, py + 1.2);
    g.closePath();
    g.fill();
    g.strokeStyle = "rgba(255,220,180,0.9)";
    g.lineWidth = 1;
    g.stroke();
    g.font = "bold 8px Arial";
    g.textAlign = "center";
    g.textBaseline = "top";
    g.lineWidth = 2.2;
    g.strokeStyle = "rgba(30,26,22,0.85)";
    g.strokeText("\u0412\u0401\u0421\u041D\u0410", px, py + 5);
    g.fillStyle = "rgba(255,205,160,0.95)";
    g.fillText("\u0412\u0401\u0421\u041D\u0410", px, py + 5);
  }
  {
    const px = toPx(478), py = toPx(428);
    g.fillStyle = "rgba(200,204,210,0.95)";
    g.fillRect(px - 2.1, py - 8.5, 4.2, 11);
    g.strokeStyle = "rgba(40,44,50,0.9)";
    g.lineWidth = 0.7;
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.moveTo(px - 1.4, py - 7.4 + i * 1.75);
      g.lineTo(px + 1.4, py - 7.4 + i * 1.75);
      g.stroke();
    }
    g.strokeStyle = "rgba(255,150,60,0.95)";
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(px - 6.5, py - 8.5);
    g.lineTo(px - 6.5, py - 11.5);
    g.moveTo(px - 6.5, py - 11);
    g.lineTo(px + 3.5, py - 11);
    g.moveTo(px + 2.6, py - 11);
    g.lineTo(px + 2.6, py - 9.6);
    g.stroke();
    g.font = "bold 8px Arial";
    g.textAlign = "center";
    g.textBaseline = "top";
    g.lineWidth = 2.2;
    g.strokeStyle = "rgba(30,26,22,0.85)";
    g.strokeText("\u0412\u042B\u0421\u041E\u0422\u041A\u0410", px, py + 6);
    g.fillStyle = "rgba(255,220,170,0.95)";
    g.fillText("\u0412\u042B\u0421\u041E\u0422\u041A\u0410", px, py + 6);
  }
  {
    const px = toPx(-614), py = toPx(-110);
    const hIc = Math.max(6, size / 60);
    g.strokeStyle = "rgba(185,172,148,0.95)";
    g.lineWidth = Math.max(1.4, size / 300);
    for (const sgn of [-1, 1]) {
      const cy = py + sgn * hIc * 0.42;
      const baseY = cy - sgn * hIc * 0.14;
      g.beginPath();
      g.moveTo(px - hIc * 0.85, baseY);
      g.lineTo(px - hIc * 0.85, cy + sgn * hIc * 0.3);
      g.moveTo(px + hIc * 0.85, baseY);
      g.lineTo(px + hIc * 0.85, cy + sgn * hIc * 0.3);
      g.stroke();
      g.beginPath();
      g.arc(px, baseY, hIc * 0.85, Math.PI, 0, false);
      g.stroke();
    }
    g.strokeStyle = "rgba(150,140,125,0.9)";
    for (let i = -1; i <= 1; i++) {
      g.beginPath();
      g.moveTo(px + i * hIc * 0.55, py - hIc * 0.1);
      g.lineTo(px + i * hIc * 0.55, py + hIc * 0.1);
      g.stroke();
    }
    g.font = "bold 8px Arial";
    g.textAlign = "center";
    g.textBaseline = "top";
    g.lineWidth = 2.2;
    g.strokeStyle = "rgba(30,26,22,0.85)";
    g.strokeText("\u0413\u0421\u041A", px, py + hIc * 0.95);
    g.fillStyle = "rgba(255,220,170,0.95)";
    g.fillText("\u0413\u0421\u041A", px, py + hIc * 0.95);
  }
  const SKIP_NAMES = /* @__PURE__ */ new Set(["windfarm", "prison", "watertower", "park", "oilfield", "ges", "island", "signal", "camp", "elevator", "highrise", "garages"]);
  for (const t of TOWNS_LAYOUT) {
    const px = toPx(t.x);
    const py = toPx(t.z);
    g.fillStyle = t.tier === "military" ? "#e0b040" : "rgba(255,255,255,0.85)";
    g.beginPath();
    g.arc(px, py, t.tier === "military" ? 5 : 3.5, 0, Math.PI * 2);
    g.fill();
    if (SKIP_NAMES.has(t.kind)) continue;
    g.font = `${t.tier === "military" ? "bold " : ""}${Math.max(8, size / 56)}px Arial`;
    g.fillStyle = "rgba(255,255,255,0.95)";
    g.textAlign = "center";
    g.fillText(t.name, px, py - 7);
  }
  {
    const short = ["\u0428\u0425\u0415\u0420\u042B", "\u041A\u0410\u041C\u0415\u041D\u042C", "\u0421\u041A\u0410\u041B\u0410", "\u0428\u0425\u0415\u0420\u042B", "\u0428\u0425\u0415\u0420\u042B", "\u041A\u0410\u041C\u0415\u041D\u042C", "\u0428\u0425\u0415\u0420\u042B"];
    for (let i = 0; i < ISLETS.length; i++) {
      const px = toPx(ISLETS[i].x), py = toPx(ISLETS[i].z);
      g.fillStyle = "rgba(230,222,204,0.95)";
      g.beginPath();
      g.arc(px, py, 2.6, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "rgba(60,60,55,0.9)";
      g.lineWidth = 1;
      g.stroke();
      g.font = `bold ${Math.max(7, size / 64)}px Arial`;
      g.textAlign = "center";
      g.lineWidth = 2;
      g.strokeStyle = "rgba(30,26,22,0.85)";
      g.strokeText(short[i], px, py + 6);
      g.fillStyle = "rgba(255,255,255,0.92)";
      g.fillText(short[i], px, py + 6);
    }
  }
  {
    for (const zs of ZIPLINES) {
      const ax = toPx(zs.ax), az = toPx(zs.az);
      const bx = toPx(zs.bx), bz = toPx(zs.bz);
      g.strokeStyle = "rgba(236,120,64,0.98)";
      g.lineWidth = Math.max(2.2, size / 210);
      g.setLineDash([Math.max(4, size / 90), Math.max(3, size / 130)]);
      g.beginPath();
      g.moveTo(ax, az);
      g.lineTo(bx, bz);
      g.stroke();
      g.setLineDash([]);
      for (const [px, py] of [[ax, az], [bx, bz]]) {
        g.fillStyle = "#e88c5a";
        g.beginPath();
        g.arc(px, py, 2.6, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = "rgba(255,255,255,0.9)";
        g.lineWidth = 1;
        g.stroke();
      }
      const plen = Math.hypot(bx - ax, bz - az);
      const nx = (bz - az) / (plen || 1), nz2 = -(bx - ax) / (plen || 1);
      const labOff = plen < size / 10.5 ? 9 : 0;
      const mx = (ax + bx) / 2 + nx * labOff, mz = (az + bz) / 2 + nz2 * labOff;
      g.font = `bold ${Math.max(8, size / 78)}px Arial`;
      g.fillStyle = "rgba(255,220,190,0.95)";
      g.textAlign = "center";
      g.lineWidth = 2;
      g.strokeStyle = "rgba(30,26,22,0.85)";
      g.strokeText(zs.name, mx, mz - 5);
      g.fillText(zs.name, mx, mz - 5);
    }
  }
  return cv;
}
var staticRoot, DOORS, SAFES, ELEVATOR_ANIM, HOISTS, NATURE_SPOTS, GRASS_SPOTS, BUSH_SPOTS, CHIMNEY_SPOTS, ICICLE_HOMES, noise2D, ROAD_CELL, ROAD_PTS, ROAD_GRID, METEO, OILFIELD, GAS_STATION, WASH_ZONE, OILFIELD_PATH, SIGNAL, ELEVATOR, CHAPEL, ZIPLINES, ZIPLINE, RESERVOIR, GES, ISLAND_K, GES_PATH, ROWBOAT_SPOT, BICYCLE_SPOTS, GARAGES, GARAGE_SPOTS, BUS_STOPS, TOWNS_LAYOUT, QUARRY, ISLETS, DIRT_ROAD_PTS, TRUCK_SPOTS, SLED_SPOTS, PICKUP_SPOTS, OBSERVATORY, SANATORIUM, WINDFARM, PARK, TIR, PRISON_WIRE, PRISON_TOWER_SPOTS, PRISON, TURRET_SPOTS, TUNNEL, WATERTOWER, ARTESIAN_PATH, CABLECAR, CABLE_LEN, RAIL_ST, RAILWAY, RAIL_LEN, RAIL_UX, RAIL_UZ, FISHING_SPOTS, WELL_SPOTS, BUMP_SPOTS, V46_DEBUG, CABLE_TOWERS, CABLE_UX, CABLE_UZ, CABLE_PX, CABLE_PZ, ROPE_SUPPORTS, SPIRAL, ss01, ROAD_LINKS, ROAD_AXES, FIELDS, HAYSTACKS, MUSHROOMS, MUSHROOM_GLADE, POWER_WIRE_PTS, HAMLET_PADS, carvePolyline, SUN_DIR, NEW_PROPS, NEW_SPOTS, _lamCache, WRECK_SPOTS;
var init_world = __esm({
  "src/lib/game/world.ts"() {
    "use strict";
    init_simplex_noise();
    init_wrecks3d();
    init_constants();
    init_textures();
    init_winter();
    init_bridges();
    init_physics();
    init_physics();
    init_fearisland();
    init_bridges();
    staticRoot = new THREE9.Group();
    DOORS = [];
    SAFES = [];
    ELEVATOR_ANIM = { beltTex: null, grains: [], runT: 0 };
    HOISTS = [];
    NATURE_SPOTS = [];
    GRASS_SPOTS = [];
    BUSH_SPOTS = [];
    CHIMNEY_SPOTS = [];
    ICICLE_HOMES = [];
    noise2D = createNoise2D(() => 999);
    ROAD_CELL = 40;
    ROAD_PTS = null;
    ROAD_GRID = /* @__PURE__ */ new Map();
    METEO = {
      x: -265,
      z: -296,
      baseH: 26.5,
      mastH: 12
    };
    OILFIELD = {
      x: 60,
      z: 360,
      baseH: 8.3,
      derrickTop: 21.5,
      // высота верхней площадки над землёй
      flareH: 15
      // труба факела
    };
    GAS_STATION = { x: 465, z: 172 };
    WASH_ZONE = { x: 465, z: 172, r: 2.6 };
    OILFIELD_PATH = [
      [-44, 412],
      [-20, 405],
      [0, 398],
      [16, 390],
      [32, 380],
      [46, 372],
      [56, 365]
    ];
    SIGNAL = {
      x: 505,
      z: -235,
      baseH: 6.5,
      // мыс у кромки воды бухты (скан v62_scan)
      cabY: 18.56,
      // пол кабины над землёй (2×29 ступеней × 0.32)
      poleR: 2.6
      // разбег ног понизу
    };
    ELEVATOR = {
      x: 370,
      z: 30,
      baseH: 11.5,
      galleryY: 22.08,
      // верх плиты галереи башни
      siloY: 19.44,
      // пол надсилосной галереи (верх плиты)
      lureR: 120,
      // радиус приманки ботов грохотом нории
      leverDx: -9.5,
      leverDz: 11.2,
      // рычаг НОРИИ — в весовой (северная стена изнутри)
      grainY0: 15.4,
      // АБСОЛЮТНЫЙ y старта зерна из жёлоба (= gy+3.9)
      grainDrop: 2.6
      // высота падения струи (до вершины горки gy+1.3)
    };
    CHAPEL = ELEVATOR;
    ZIPLINES = [
      {
        name: "\u0421\u0422\u0420\u0415\u041B\u0410",
        ax: -252.1,
        ay: 33.25,
        az: -283.7,
        bx: -152,
        by: 17.7,
        bz: -188,
        sag: 1.4,
        to: "\u041B\u0423\u0413\u041E\u0412\u041E\u0415",
        backD: 0,
        backDy: 0.02
      },
      {
        // анкер: 2-я консоль башни МЕТЕО, СЗ сторона (курс на лагерь);
        // брус 24.1 (2.1 над флаттеном — саг 1.4 не поджимает клиренс)
        name: "\u0412\u0401\u0421\u041D\u0410",
        ax: -255.2,
        ay: 33.25,
        az: -283.2,
        bx: -306,
        by: 24.1,
        bz: -190,
        sag: 1.4,
        to: "\u041B\u0410\u0413\u0415\u0420\u042C \xAB\u0412\u0401\u0421\u041D\u0410\xBB",
        backD: 0,
        backDy: 0.02
      },
      {
        // анкер: мачта на СВ углу крыши ВЫСОТКИ (кран в 9 м западнее
        // не задет; трасса над восточным заливом t 0.55..0.89)
        name: "\u041C\u0410\u0413\u0418\u0421\u0422\u0420\u0410\u041B\u042C",
        ax: 488.3,
        ay: 77.9,
        az: 421.4,
        bx: 384,
        by: 13.2,
        bz: 42,
        sag: 3.5,
        to: "\u042D\u041B\u0415\u0412\u0410\u0422\u041E\u0420 \xAB\u041A\u041E\u041B\u041E\u0421\xBB",
        backD: 0,
        backDy: 0.02
      },
      {
        // анкер: кронштейн восточного парапета кабины ФАКЕЛА (под
        // свесом шатровой кровли); финиш — юг АЭРОДРОМА, сарай в 22 м
        name: "\u0424\u0410\u041A\u0415\u041B",
        ax: 498.4,
        ay: 26.7,
        az: -235.2,
        bx: 555,
        by: 13.7,
        bz: -130,
        sag: 1.6,
        to: "\u0410\u042D\u0420\u041E\u0414\u0420\u041E\u041C \xAB\u0411\u0415\u0420\u0401\u0417\u0410\xBB",
        backD: 1.3,
        backDy: -1.2
      },
      {
        // анкер: консоль от ствола Т3 ЗА западным краем сервисного
        // кольца (ротор в 4.5 м севернее плоскости — не задет);
        // финиш — южная кромка РУИН (здания ≥31 м, Р-19 в 16 м)
        name: "\u0421\u0415\u0412\u0415\u0420",
        ax: 36.7,
        ay: 41.2,
        az: -548,
        bx: -185,
        by: 13.7,
        bz: -575,
        sag: 2.2,
        to: "\u0420\u0423\u0418\u041D\u042B \xAB\u0421\u0422\u0410\u0420\u042B\u0419 \u0424\u041E\u0420\u0422\xBB",
        backD: 2.8,
        backDy: -1.2
      },
      {
        // v69 «ПОБЕГ»: 6-я линия — петля побега из ТЮРЬМЫ: анкер —
        // кронштейн ЮЗ УГЛА кабины ЮВ вышки ИТК-9 (под свесом
        // шатровой кровли, над егозой), 50 м 13%-го спуска через
        // периметр в поле за южной стеной; финиш — в 6 м восточнее
        // КОЛОДЦА ПОДКОПА (v34): съехал — и сразу в тайный ход ПОД
        // двор с военным лутом (обход ворот/КПП). УГОЛ, а не середина
        // парапета: зона станкового «УТЁСА» (r 1.75 от центра кабины)
        // глотает [F] у середины — у угла турель далеко, трос ближе
        // (обе зоны читаемы: центр/север кабины — пулемёт, ЮЗ угол —
        // трос). Стена/егоза под трассой: клиренс ≥2.4 м; финиш на
        // плоском поле 9.0 (флаттен тюрьмы), деревьев на трассе нет
        name: "\u041F\u041E\u0411\u0415\u0413",
        ax: -33.8,
        ay: 18,
        az: 643.5,
        bx: -57.5,
        by: 11.4,
        bz: 688,
        sag: 1.5,
        to: "\u041F\u041E\u041B\u0415 \u0423 \u0422\u042E\u0420\u042C\u041C\u042B \xB7 \u041F\u041E\u0414\u041A\u041E\u041F",
        backD: 1.4,
        backDy: -1.14
      }
    ];
    ZIPLINE = ZIPLINES[0];
    RESERVOIR = {
      cx: -104,
      cz: 164,
      // центр чашки (восточнее трассы Р-1: клиренс ≥ 20 м)
      rx: 35,
      rz: 39,
      // полуоси (м)
      water: 6.5,
      // уровень зеркала
      bed: 2.5,
      // ложе в центре
      rim: 7.6
      // профиль у кромки (вода врезается в склон)
    };
    GES = {
      axisZ: 203,
      // ось плотины
      x0: -158,
      x1: -58,
      // от западного устоя до фермского холма (восточный конец врезан в гору ~10.4)
      crest: 10,
      // отметка гребня (дорожка 4.5 м + перила)
      base: -2,
      // подошва тела (врезано в перемёт)
      spillX0: -139,
      spillX1: -111,
      // два водосливных пролёта
      spillCrest: 6.5,
      // порог водослива = уровень воды
      // подходный канал: подводит воду кромки к граням пролётов
      chX0: -139,
      chX1: -111,
      chZ0: 186,
      chZ1: 202,
      chBed: 4.9,
      // машинный зал (у подошвы, восточнее водослива)
      hallCx: -84,
      hallCz: 218,
      hallW: 26,
      hallD: 13,
      hallH: 6.6,
      hallFloor: 1.2,
      // пирс на северном берегу озера (к востоку от трассы Р-1;
      // водолиния у x -96 — z 133.5: настил с 129 до 140 — над водой)
      pierX: -96,
      pierZ: 133
    };
    ISLAND_K = {
      cx: -104,
      cz: 164,
      h: 9.2,
      r: 7,
      blend: 11.5
    };
    GES_PATH = [
      [-117, 103],
      [-112, 108],
      [-107, 113],
      [-103, 118],
      [-99, 124],
      [-97, 129]
    ];
    ROWBOAT_SPOT = { x: -98.7, z: 137.6, yaw: 0 };
    BICYCLE_SPOTS = [
      { x: 140, z: 473 },
      // Парк «ЛУЧ» — прокат у аллеи (стойка рядом)
      { x: 146, z: 478 },
      // Парк «ЛУЧ» — второй у стойки
      { x: -540, z: 462 },
      // Каменка — у дороги
      { x: 160, z: 205 },
      // Санаторий — променад
      { x: -60, z: 442 },
      // Разъезд «ПОЛДЕНЬ» — у вокзала
      { x: -265, z: -290 },
      // Метеостанция «ВЕЕР» — у домика
      { x: -90, z: 200 },
      // ГЭС «ПРИЛИВ» — двор машинного зала
      { x: -607, z: 80 }
      // Свалка «ОТВАЛ» — у веломастерской
    ];
    GARAGES = {
      x: -614,
      z: -110,
      baseH: 6.2,
      rowAz: -118.8,
      rowBz: -101.2,
      // центры рядов ракушек
      openA: [1, 5],
      openB: [3],
      // боксы с поднятыми воротами
      rampX: -601.5,
      rampZ: -110,
      // смотровая эстакада (восток улицы)
      hutX: -635.5,
      hutZ: -121.5,
      // караулка-контора (дверь на восток)
      shedX: -635.5,
      shedZ: -98.2
      // кладовая запчастей
    };
    GARAGE_SPOTS = [
      { kind: "moto", x: -620.2, z: -109.5, yaw: 0.15 },
      // у открытого бокса A1
      { kind: "buggy", x: -608, z: -110.5, yaw: Math.PI + 0.4 }
    ];
    BUS_STOPS = [];
    TOWNS_LAYOUT = [
      { name: "\u041A\u0410\u041C\u0415\u041D\u041A\u0410", x: -520, z: 480, flat: 130, baseH: 8, tier: "common", buildingCount: 8, radius: 85, kind: "village" },
      { name: "\u041F\u0420\u0418\u041C\u041E\u0420\u0421\u041A", x: -430, z: -380, flat: 150, baseH: 10, tier: "mid", buildingCount: 12, radius: 105, kind: "town" },
      { name: "\u0414\u0423\u0411\u041A\u0418", x: 430, z: -430, flat: 130, baseH: 14, tier: "common", buildingCount: 9, radius: 90, kind: "village" },
      { name: "\u0416\u0415\u041B\u0415\u0417\u041D\u041E\u0413\u041E\u0420\u0421\u041A", x: 350, z: 380, flat: 160, baseH: 12, tier: "mid", buildingCount: 13, radius: 110, kind: "town" },
      { name: "\u0426\u0415\u041D\u0422\u0420\u0410\u041B\u042C\u041D\u042B\u0419", x: 0, z: 0, flat: 170, baseH: 22, tier: "mid", buildingCount: 11, radius: 115, kind: "town" },
      { name: "\u0424\u0415\u0420\u041C\u0410 \u0417\u0410\u0420\u0415\u0427\u042C\u0415", x: 40, z: 180, flat: 100, baseH: 18, tier: "common", buildingCount: 6, radius: 70, kind: "farm" },
      { name: "\u0412\u041E\u0415\u041D\u041D\u0410\u042F \u0411\u0410\u0417\u0410 \xAB\u0429\u0418\u0422\xBB", x: 60, z: -140, flat: 190, baseH: 26, tier: "military", buildingCount: 8, radius: 120, kind: "military" },
      { name: "\u041B\u0423\u0413\u041E\u0412\u041E\u0415", x: -180, z: -160, flat: 120, baseH: 16, tier: "common", buildingCount: 7, radius: 80, kind: "village" },
      { name: "\u041F\u0418\u041B\u041E\u0420\u0410\u041C\u0410 \xAB\u041B\u0415\u0421\u041D\u0410\u042F\xBB", x: -380, z: 120, flat: 120, baseH: 14, tier: "mid", buildingCount: 6, radius: 85, kind: "sawmill" },
      { name: "\u041F\u041E\u0420\u0422 \xAB\u0417\u0410\u0422\u041E\u041D\xBB", x: 540, z: 100, flat: 140, baseH: 6, tier: "mid", buildingCount: 8, radius: 100, kind: "port" },
      { name: "\u0420\u0423\u0418\u041D\u042B \xAB\u0421\u0422\u0410\u0420\u042B\u0419 \u0424\u041E\u0420\u0422\xBB", x: -250, z: -560, flat: 110, baseH: 12, tier: "common", buildingCount: 5, radius: 75, kind: "ruins" },
      // v13 «ГОРИЗОНТ»: режимный объект связи на восточном холме (h≈20.5)
      { name: "\u0420\u0410\u0414\u0418\u041E\u0421\u0422\u0410\u041D\u0426\u0418\u042F \xAB\u0413\u041E\u0420\u0418\u0417\u041E\u041D\u0422\xBB", x: 225, z: 50, flat: 85, baseH: 20.5, tier: "military", buildingCount: 4, radius: 55, kind: "radio" },
      // v17 «БЕРЁЗА»: военный аэродром на северо-востоке — ВПП, ангары,
      // разбитый Ан-2, диспетчерская вышка (дорога Р-14 в Порт).
      // radius 135: ВПП длиной 170 м (концы на 127 м от центра) должна
      // целиком лежать в «полностью плоском» круге (он равен radius)
      { name: "\u0410\u042D\u0420\u041E\u0414\u0420\u041E\u041C \xAB\u0411\u0415\u0420\u0401\u0417\u0410\xBB", x: 560, z: -80, flat: 150, baseH: 12, tier: "military", buildingCount: 5, radius: 135, kind: "airstrip" },
      // v21 «РУМБ»: маяк на западном мысу — полосатая башня с галереей,
      // вращающийся луч, домик смотрителя, причал с катером.
      // Плато 7.7 м у кромки воды; док уходит на запад в глубину
      { name: "\u041C\u0410\u042F\u041A \xAB\u0420\u0423\u041C\u0411\xBB", x: -768, z: -135, flat: 55, baseH: 7.7, tier: "mid", buildingCount: 0, radius: 40, kind: "lighthouse" },
      // v22 «ПОЛДЕНЬ»: лесовозный разъезд на севере — узкоколейка
      // со шпалами/рельсами уходит на юго-восток к лесопогрузке у Фермы,
      // сцеп вагонеток с брёвнами (залезть — прыжок), водокачка с
      // лестницей (снайперское гнездо + военный лут), семафор, дрезина.
      // Трасса Р-16 к Центральному через новый мост над северной бухтой
      { name: "\u0420\u0410\u0417\u042A\u0415\u0417\u0414 \xAB\u041F\u041E\u041B\u0414\u0415\u041D\u042C\xBB", x: -60, z: 430, flat: 95, baseH: 6.5, tier: "mid", buildingCount: 3, radius: 60, kind: "railway" },
      // v24 «ГЛУБИНА»: затопленный карьер на западе — трёхступенчатый
      // котлован с озером на дне, спиральным съездом-серпантином и
      // земснарядом-баржей в центре. Дороги НЕ привязана (грунтовка
      // от Пилорамы строится вручную — асфальт в котлован не заворачиваем)
      { name: "\u041A\u0410\u0420\u042C\u0415\u0420 \xAB\u0413\u041B\u0423\u0411\u0418\u041D\u042B\u0419\xBB", x: -455, z: -75, flat: 150, baseH: 13.5, tier: "mid", buildingCount: 0, radius: 55, kind: "quarry" },
      // v25 «ЗЕНИТ»: горная обсерватория на северо-западе — белый купол
      // на основании с ВНЕШНЕЙ лестницей на галерею-кольцо (круговой
      // обзор 360°, «фирменный» бинокль наверху), лабораторный корпус,
      // астрограф, смотровая площадка над северной бухтой.
      // Трасса Р-17 спускается к Руинам «Старый Форт»
      { name: "\u041E\u0411\u0421\u0415\u0420\u0412\u0410\u0422\u041E\u0420\u0418\u042F \xAB\u0417\u0415\u041D\u0418\u0422\xBB", x: -150, z: -420, flat: 85, baseH: 16.5, tier: "mid", buildingCount: 0, radius: 46, kind: "observatory" },
      // v26 «СОСНА»: санаторий на берегу бухты (юго-восток) — главный
      // корпус с колоннадой и крышей-террасой, дачи, пирс с лодкой.
      // baseH 5.5 ≈ уровень въезда ЖЕЛЕЗНОГО моста (Р-4) — без «ямы».
      // v27: центр (145,178) — Р-18 приходит С СЕВЕРА, зазор до
      // корпуса/лестниц ≈ 6 м (при z=192 дорога шла СКВОЗЬ корпус!)
      { name: "\u0421\u0410\u041D\u0410\u0422\u041E\u0420\u0418\u0419 \xAB\u0421\u041E\u0421\u041D\u041E\u0412\u042B\u0419\xBB", x: 145, z: 178, flat: 56, baseH: 5.5, tier: "mid", buildingCount: 0, radius: 44, kind: "sanatorium", navX: 160, navZ: 195, navR: 62 },
      // v30 «ВЕТЕР»: ветропарк на северном полуострове — 5 турбин
      // вдоль гребня (12→13 м плато), ЛЭП к обсерватории, мастерская,
      // подстанция. Флагманская турбина — винтовая лестница на СКЛАДНУЮ
      // площадку 26.4 м (высшая точка острова для снайпера)
      { name: "\u0412\u0415\u0422\u0420\u041E\u041F\u0410\u0420\u041A \xAB\u0421\u0415\u0412\u0415\u0420\u041D\u042B\u0419\xBB", x: 40, z: -555, flat: 105, baseH: 13, tier: "mid", buildingCount: 0, radius: 100, kind: "windfarm" },
      // v31 «ЗАСОВ»: 20-я локация — режимный объект на южном мысе:
      // бетонный периметр с егозой, 4 вышки с прожекторами и лестницами,
      // корпус камер с решётками, столовая, арсенал (фирменный АРБАЛЕТ
      // «ЕГЕРЬ» + болты). Плато 9 м — въезд Р-20 с севера через КПП
      { name: "\u0422\u042E\u0420\u042C\u041C\u0410 \xAB\u042E\u0416\u041D\u0410\u042F\xBB", x: -60, z: 620, flat: 92, baseH: 9, tier: "military", buildingCount: 0, radius: 80, kind: "prison" },
      // v39 «ПРЯМОТА»: 21-я локация — водонапорная БАШНЯ «АРТЕЗИАН»
      // на холме над восточной бухтой (бывшее место церкви «Никольской» —
      // снесена по репорту игрока): кирпичный ствол с аркой, бак-шатёр,
      // галерея-снайперская с военным схроном, наружная лестница,
      // грунтовая тропа к Луговому. flat 45: диски Щита (190) и Зенита
      // (85) не пересекаются (238/134 ≥ 235/130)
      { name: "\u0411\u0410\u0428\u041D\u042F \xAB\u0410\u0420\u0422\u0415\u0417\u0418\u0410\u041D\xBB", x: -30, z: -360, flat: 45, baseH: 12, tier: "mid", buildingCount: 0, radius: 28, kind: "watertower" },
      // v44 «ЛУЧ»: 22-я локация — заброшенный парк культуры и отдыха
      // на южном обрыве (плато 9.2 м, вода в ~110 м к югу — колесо
      // обозрения висит над морем). flat-круг ПОЛНОСТЬЮ изолирован:
      // до Железногорска (flat 160) 259−160=99 м, до Разъезда (95)
      // 92 м, до Тюрьмы (92) 125 м — швов с чужими флаттенами нет.
      // Трасса Р-21 от Железногорска (259 м по суше, без воды — мост
      // не нужен). Весь реквизит вручную (колесо/карусель/будки)
      { name: "\u041F\u0410\u0420\u041A \xAB\u041B\u0423\u0427\xBB", x: 120, z: 490, flat: 62, baseH: 9.2, tier: "mid", buildingCount: 0, radius: 55, kind: "park" },
      // v49 «ВЕЕР»: 23-я локация — метеостанция на высшей точке острова
      // (холм 29 м). Анемометр/флюгер ЖИВЫЕ (анимация в game.ts по
      // meteoAnim): чашки крутятся быстрее в дождь, флюгер держит ветер.
      // Лут: домик наблюдателя (mid/common) + щит АКБ (mid)
      { name: "\u041C\u0415\u0422\u0415\u041E\u0421\u0422\u0410\u041D\u0426\u0418\u042F \xAB\u0412\u0415\u0415\u0420\xBB", x: METEO.x, z: METEO.z, flat: 30, baseH: METEO.baseH, tier: "mid", buildingCount: 0, radius: 16, kind: "meteo" },
      // v54 «ВЫМПЕЛ»: 24-я локация — нефтегазовый промысел на
      // полуострове над южной бухтой. flat 55: флаттен-запас до
      // Разъезда (95) = 44 м, до Парка (62) = 81, до Фермы (100) =
      // 126, до Тюрьмы (92) = 194. Вода в 40 м к востоку — факел
      // отражается в бухте; грунтовка OILFIELD_PATH от Разъезда
      { name: "\u041D\u0415\u0424\u0422\u0415\u041F\u0420\u041E\u041C\u042B\u0421\u0415\u041B \xAB\u0412\u042B\u041C\u041F\u0415\u041B\xBB", x: OILFIELD.x, z: OILFIELD.z, flat: 55, baseH: OILFIELD.baseH, tier: "mid", buildingCount: 0, radius: 40, kind: "oilfield" },
      // v55 «ПРИЛИВ»: 25-я локация — ГЭС на реке в юго-западной долине:
      // водохранилище «ТИХОЕ» (вода 6.5), плотина с гребнем-променадом,
      // водослив-водопад в эстуарий, машинный зал у подошвы, пирс.
      // flat 12 на оси (крошечный — вся геометрия вручную, чаша уже
      // сделала берега). Изоляция флаттена: до Фермы (100) 112 м, до
      // Лугового (120) 290, до Разъезда (95) 232 — чисто.
      // v56: navR 46→82 — пирс (73 м от nav-центра) показывал
      // «ГЭС «ПРИЛИВ» · 73 М» ВНУТРИ своей же локации (класс v54-фикса
      // санатория: nav-центр разошёлся с реальной геометрией)
      { name: "\u0413\u042D\u0421 \xAB\u041F\u0420\u0418\u041B\u0418\u0412\xBB", x: -115, z: 205, flat: 12, baseH: 4.9, tier: "mid", buildingCount: 0, radius: 30, kind: "ges", navX: -110, navZ: 205, navR: 82 },
      // v56 «КЛЁВ»: 26-я локация — рыбацкий остров в центре «ТИХОГО»:
      // хижина рыбака с сетями, лут mid/common, спот рыбалки на
      // западном пляже. Доступ — вплавь/на вёсельной лодке от пирса
      // (flat 0 — рельеф острова уже в чаше, вся геометрия вручную;
      // radius 12 гоняет деревья/кусты от кромки — остров «лысый»,
      // берёзы ставим вручную)
      { name: "\u041E\u0421\u0422\u0420\u041E\u0412 \xAB\u041A\u0410\u0420\u0410\u0421\u042C\xBB", x: -104, z: 164, flat: 0, baseH: 9.2, tier: "mid", buildingCount: 0, radius: 12, kind: "island", navX: -104, navZ: 164, navR: 18 },
      // v59 «ОТВАЛ»: 27-я локация — муниципальная свалка на западном
      // берегу, в последнем пустом сухом кармане острова (зазоры от
      // чужих флаттенов: Карьер 38 м, Маяк 180+; дорог нет — свалку
      // вынесли «за город», добираться по бездорожью/велосипедом).
      // Террасы лома, козловой кран с магнитом, пресс-кузовов,
      // сторожка с лутом, веломастерская (там же стоят «СТРЕЛЫ»).
      // flat 42: весь диск на сухом склоне 4–8 м, берег не трогаем
      { name: "\u0421\u0412\u0410\u041B\u041A\u0410 \xAB\u041E\u0422\u0412\u0410\u041B\xBB", x: -610, z: 95, flat: 42, baseH: 5.5, tier: "mid", buildingCount: 0, radius: 30, kind: "junkyard", navX: -610, navZ: 95, navR: 34 },
      // v62 «ФАКЕЛ»: 28-я локация — СИГНАЛЬНАЯ ВЫШКА «ФАКЕЛ» на мысу
      // восточной бухты: пожарно-дозорная вышка лесника (дерево, 18,5 м,
      // кабина-гнездо с круговым обзором, два наружных марша — паттерн
      // v58 «ПРЫЖОК»). Фирменный лут наверху — СИГНАЛЬНЫЕ 26,5 мм к РСП
      // «ЗАРНИЦА» (сигнальная тема: днём флаг, ночью огонь). flat 38
      // поднимает кромку бухты на 6,5 — песчаный мыс; изоляция от
      // чужих флаттенов: Аэродром (150) 164−38 ≥ 150 — только бленд-
      // пояса, Дубки (130) 209 ≥ 168, дорог нет (безшосейная глушь)
      { name: "\u0412\u042B\u0428\u041A\u0410 \xAB\u0424\u0410\u041A\u0415\u041B\xBB", x: SIGNAL.x, z: SIGNAL.z, flat: 38, baseH: SIGNAL.baseH, tier: "mid", buildingCount: 0, radius: 26, kind: "signal" },
      // v63 «ФИЛИН»: ПИОНЕРЛАГЕРЬ «ВЁСНА» — 29-я локация, лесная поляна
      // (Метео 133 м, Луговое 151, Карьер 163 — флаттен-изоляция чиста;
      // флаттен 95 вырезает террасу 22 м на юго-западном склоне холма).
      // Корпуса/столовая/линейка/кострище/спортплощадка — весь реквизит
      // вручную (блок ниже); ГАРАНТИРОВАННЫЙ дрон «ФИЛИН» у вожатского
      // стола (кружок юных техников). Дорога Р-22 от ЛУГОВОГО
      { name: "\u041F\u0418\u041E\u041D\u0415\u0420\u041B\u0410\u0413\u0415\u0420\u042C \xAB\u0412\u0401\u0421\u041D\u0410\xBB", x: -330, z: -180, flat: 95, baseH: 22, tier: "mid", buildingCount: 0, radius: 58, kind: "camp" },
      // v64 «ФАСАД»: ЧАСОВНЯ «НИКОЛА» — 30-я локация, холм у Радиостанции
      // (146 м) между Железногорском/Портом/Аэродромом (флаттен-изоляция:
      // Радио 100≥85, Аэродром 173≥150, Порт 138≈140 — только бленд-пояса
      // при k≈0.03, невидимо). v68 «КОЛОС»: по репорту игрока часовня
      // «НИКОЛА» (воссозданная в v64 на месте снесённой в v39) СНОВА
      // снесена — на её месте ЗЕРНОВОЙ ЭЛЕВАТОР «КОЛОС» (32-я тема
      // агро-промышленности острова: ФЕРМА→ЛУГОВОЕ→КОЛОС): кирпичная
      // башня 22 м с 4-маршевой лестницей-обходом на галерею, ряд
      // силосов с надсилосной галереей, весовая с РЫЧАГОМ НОРИИ
      // ([F] — грохот/зерно-струя: приманка ботов 120 м), зерно-горка.
      // Дорог нет (заметность — миникарта + пиктограмма-силосы)
      { name: "\u042D\u041B\u0415\u0412\u0410\u0422\u041E\u0420 \xAB\u041A\u041E\u041B\u041E\u0421\xBB", x: 370, z: 30, flat: 46, baseH: 11.5, tier: "mid", buildingCount: 0, radius: 46, kind: "elevator" },
      // v65 «ВЫСОТКА»: 31-я локация — панельный ДОЛГОСТРОЙ на восточной
      // окраине ЖЕЛЕЗНОГОРСКА (130 м от центра; здания города не выходят
      // за ~106 м — генератор держит след в полностью плоском круге
      // radius). Стоит на городской равнине 10.5 м: 30 этажей × 3 м =
      // 90 м + башенный кран 95 м — высшая точка острова, виден со всего
      // региона. Изоляция: вода восток/юг ≥ 28 м (зонд v65_probe2),
      // флаттен-пояса Ж-ска касается только блендом при равных высотах.
      // Грузовой подъёмник [F]: остановки 1/10/20/КРЫША; консольные
      // ПАЛУБЫ 10/20 этажей (открытые перекрытия с лутом), на крыше —
      // военный лут + ГАРАНТИРОВАННАЯ аптечка у будки ВШЭ. Прыжок с
      // ярусов = свободное падение (v58) + парашют. Дороги нет —
      // подъезд пешком от Ж-ска (130 м равнины); деревья чистит
      // onRoadOrTown radius 34 + 12
      { name: "\u0412\u042B\u0421\u041E\u0422\u041A\u0410 \xAB\u041A\u041E\u041B\u042C\u0426\u041E\xBB", x: 478, z: 428, flat: 46, baseH: 10.5, tier: "mid", buildingCount: 0, radius: 34, kind: "highrise" },
      // v71 «КОНТУР»: 32-я локация — ГАРАЖНО-СТРОИТЕЛЬНЫЙ КООПЕРАТИВ
      // «КОНТУР» в последнем пустом кармане запада (зонд v71_probe_map:
      // (-602,-106), 42 клетки×20 м ровной суши, до Карьера 150 м).
      // 2 ряда «ракушек» с проулком-«улицей», 3 бокса с поднятыми
      // воротами (лут внутри, военный схрон в южной), смотровая
      // эстакада, караулка/кладовая (двери [F]), ГАРАНТИРОВАННЫЕ
      // мотоцикл «ВЕПРЬ» + багги «ШИЛО» в проулке. Дорог нет
      // (как свалка v59 — «за город»); деревья чистит radius 34
      { name: "\u0413\u0421\u041A \xAB\u041A\u041E\u041D\u0422\u0423\u0420\xBB", x: -614, z: -110, flat: 46, baseH: 6.2, tier: "mid", buildingCount: 2, radius: 34, kind: "garages", navX: -614, navZ: -110, navR: 40 }
    ];
    QUARRY = {
      x: -455,
      z: -75,
      rimR: 118,
      rimH: 13.5,
      // верхняя берма (кромка котлована)
      b1R: 96,
      b1H: 8.2,
      // первый уступ
      b2R: 74,
      b2H: 3.4,
      // второй уступ — берег затопленного котлована
      poolR: 50,
      floorH: -9
      // кромка воды и дно озера
    };
    ISLETS = [
      // «Шхера Беляк» — самая большая: песчаная вершинка, пара сосен,
      // перевёрнутая вельбот-развалюха, 2 точки лута (mid/common).
      // x=−740: внутри меша рельефа (±800) И канваса миникарты
      // (cx = −740·0.4+320 = 24 — точка и подпись видны целиком)
      { name: "\u0428\u0425\u0415\u0420\u0410 \xAB\u0411\u0415\u041B\u042F\u041A\xBB", x: -740, z: 570, r: 22, h: 5.2, tier: "mid" },
      // «Камень Губастый» — голый риф на полпути к маяку (только common)
      { name: "\u041A\u0410\u041C\u0415\u041D\u042C \xAB\u0413\u0423\u0411\u0410\u0421\u0422\u042B\u0419\xBB", x: -740, z: 168, r: 13, h: 3.9, tier: "common" },
      // «Румбовская скала» — военный «схрон» (military). 128 м от маяка:
      // плато маяка тянется до 55 м + наш бленд 30 м + 40 м воды —
      // настоящая протока, а не сухая коса (проверено v48_probe)
      { name: "\u0420\u0423\u041C\u0411\u041E\u0412\u0421\u041A\u0410\u042F \u0421\u041A\u0410\u041B\u0410", x: -740, z: -260, r: 17, h: 4.4, tier: "military" },
      // v230 «СЕВЕРНЫЕ ШХЕРЫ» (выбор юзера: «вариант 3 + 5 мне нравится»):
      // +4 малых островка вдоль северного берега, дуга от Румбовской
      // к Карьеру — цепочка «гротов» для заплывов/снайперских гнёзд.
      // Все в пределах меша (±800) и канваса миникарты; изоляция ≥60 м
      // между собой и ≥55 м от плато Маяка (проверено ниже v230_probe)
      { name: "\u0428\u0425\u0415\u0420\u0410 \xAB\u041A\u041E\u0420\u0428\u0423\u041D\xBB", x: -742, z: -430, r: 12, h: 3.6, tier: "common" },
      { name: "\u0428\u0425\u0415\u0420\u0410 \xAB\u0421\u0415\u041B\u042C\u0414\u042C\xBB", x: -690, z: -560, r: 10, h: 3.2, tier: "common" },
      { name: "\u041A\u0410\u041C\u0415\u041D\u042C \xAB\u041F\u0420\u0418\u0411\u041E\u0419\xBB", x: -590, z: -650, r: 14, h: 4.1, tier: "mid" },
      { name: "\u0428\u0425\u0415\u0420\u0410 \xAB\u0414\u0412\u0423\u0425\u0413\u041E\u0420\u0411\u0410\u042F\xBB", x: -460, z: -690, r: 16, h: 4.6, tier: "mid" }
    ];
    DIRT_ROAD_PTS = [
      [-355, 85],
      [-353, 45],
      [-351, 5],
      [-340, -30],
      [-338, -52],
      [-344, -66],
      [-350, -70]
    ];
    TRUCK_SPOTS = [
      { x: -350, z: -70, yaw: -1.618 },
      // носом к спуску в карьер
      { x: -326, z: 44, yaw: 2.55 }
      // носом по грунтовке к карьеру
    ];
    SLED_SPOTS = [
      // Метеостанция «ВЕЕР» (холм 29 м — высшая точка): склон на юг
      // к Р-3, длинный разбег ~200 м до дороги
      { x: -272, z: -288, yaw: 0.25 },
      // Обсерватория «ЗЕНИТ» (плато 16.5): склон на юго-восток к заливу
      { x: -146, z: -412, yaw: 0.79 },
      // Элеватор «КОЛОС» (холм 11.5 над бухтой): склон на юг к воде
      { x: 372, z: 26, yaw: 0.1 },
      // Плотина ГЭС «ПРИЛИВ» (гребень 10): скат по гребню к западному
      // устою — короткий спуск, зато видно водослив
      { x: -150, z: 203, yaw: -Math.PI / 2 }
    ];
    PICKUP_SPOTS = [
      { x: -54, z: 606, yaw: Math.PI },
      // двор ИТК-9: восточнее ворот (не в проёме 7.4 м)
      { x: 52, z: -128, yaw: 0.4 },
      // двор военной базы «ЩИТ»
      { x: 606, z: -26, yaw: -1.35 }
      // стоянка ангаров аэродрома «БЕРЁЗА»
    ];
    OBSERVATORY = {
      x: -150,
      z: -420,
      baseH: 16.5,
      // плато вершины (плоский круг = radius города)
      domeR: 7,
      // радиус купола/основания
      domeH: 5.2,
      // высота цилиндрического основания = уровень галереи
      galleryR: 7.7
      // радиус кольца-галереи (центр сегментов)
    };
    SANATORIUM = {
      x: 145,
      z: 192,
      baseH: 5.5,
      // площадка корпуса (≈ уровень берега у моста)
      // главный корпус: центр, габариты (вдоль X — фасад на восток)
      corpsX: 138,
      corpsZ: 195,
      corpsW: 26,
      corpsD: 14,
      floorH: 3.2,
      // высота этажа (3 этажа + крыша-терраса)
      colN: 8,
      // колонн в портике (фасад +X)
      // променад-полка у пляжа (эллипс террейна) + лестница по склону
      shelfX: 202,
      shelfZ: 195,
      shelfRX: 8,
      shelfRZ: 8,
      shelfH: 3.2,
      // парадная лестница: с площадки 5.5 на полку 3.2 (ступени
      // «по рельефу» — верх каждой на 0.14 над землёй)
      stairX0: 188,
      stairZ0: 195,
      stairN: 7,
      stairTread: 1.15,
      // пирс: основание на пляже (сухой подход!) → Т-конец в бухте.
      // ДЕК НА 2.0 м: гребни волн ходят до +1.4 — дек 1.15 «утопал»
      pierX: 214,
      pierZ: 195,
      pierLen: 34,
      pierY: 2,
      // беседка (южная лужайка) и лодочный дом (у пирса)
      gazeboX: 160,
      gazeboZ: 218,
      boatX: 250,
      boatZ: 202
    };
    WINDFARM = {
      x: 40,
      z: -555,
      baseH: 13,
      towerH: 30,
      // высота башни от фундамента
      towerR0: 1.35,
      towerR1: 0.95,
      // конус башни (низ/верх)
      bladeLen: 12.5,
      // лопасть от ступицы
      hubH: 2.1,
      // вынос ступицы от оси (в сторону моря)
      rotorOff: 4.9,
      // v30 БАГФИКС: плоскость ротора за краем площадки (4.0)
      // турбины (запад → восток). Т3 — флагман (лестница+площадка)
      turbines: [
        { x: -45, z: -575, yaw: 0, spin: 0.46, flagship: false },
        { x: -3, z: -562, yaw: 0, spin: 0.52, flagship: false },
        { x: 42, z: -550, yaw: 0, spin: 0.4, flagship: true },
        { x: 87, z: -538, yaw: 0, spin: 0.49, flagship: false },
        { x: 125, z: -527, yaw: 0, spin: 0.44, flagship: false }
      ],
      // флагман: винтовая лестница вокруг башни + площадка
      // (ступени — КОНСОЛЬНЫЕ: шириной 2.7 от r=1.3 (ствол) до r=4.0,
      // + кронштейны каждые 7 ступеней — без «висящих в воздухе»
      // колец; v30 дефектовка VLM)
      stairSteps: 44,
      // 44 × 0.6 = 26.4 м
      stairRise: 0.6,
      stairR: 2.65,
      // центр кольца лестницы = площадки
      stairA0: Math.PI / 2 + 0.35,
      // старт — юго-восток (подход от мастерской)
      stairDA: Math.PI * 2 * 1.5 / 44,
      // 1.5 оборота винта
      platR: 2.65,
      // сервисная площадка-кольцо
      // мастерская (роль-ворота на север, к турбинам)
      shedX: 5,
      shedZ: -528,
      shedW: 10,
      shedD: 7,
      shedH: 3.4,
      shedYaw: 0,
      // повышающая подстанция (юго-запад, у отвода ЛЭП)
      subX: -30,
      subZ: -532
    };
    PARK = {
      x: 120,
      z: 490,
      baseH: 9.2,
      // колесо обозрения (южнее центра — над обрывом)
      wheelX: 120,
      wheelZ: 512,
      wheelR: 8.6,
      hubH: 11.5,
      gondolas: 8,
      gondolaColors: [11546664, 2779802, 4160058, 11569706],
      wheelSpin: 0.1,
      // рад/с — оборот ~63 с
      // карусель (запад)
      carouselX: 88,
      carouselZ: 490,
      carouselR: 5.6,
      horses: 6,
      carouselSpin: 0.45,
      // рад/с
      // качели (юго-восток), будка (у въезда), ларьки, балкон
      swingX: 152,
      swingZ: 505,
      boothX: 165,
      boothZ: 480,
      kiosk1X: 103,
      kiosk1Z: 498,
      kiosk2X: 103,
      kiosk2Z: 517,
      balconyY: 5.76,
      // служебный балкон южной опоры
      plazaZ: 498,
      plazaR: 8.5,
      // плаза-диск (центр дороги)
      hedgeR: 46,
      // v45: фонтан в центре плазы (струя пульсирует — parkAnim.jet)
      fountainR: 2.9,
      // v58 «ДЕСАНТ»: ВЫШКА ДЕСАНТА «ПРЫЖОК» на юго-восточном газоне:
      // марш 1 (юг, на восток) → учебная площадка 12.2 м → марш 2
      // (север, на запад) → боевая 24.3 м с прыжковым проёмом на юг.
      // Прыжок — честное свободное падение v58 (автораскрытие 110 м
      // срабатывает сразу → купол → фларе). Мишень — на газоне к югу
      jumpTowerX: 148,
      jumpTowerZ: 522
    };
    TIR = {
      x: 100,
      z: 469.5,
      // прилавок (навес + табличка)
      duckY: 1.15,
      // высота уток над землёй
      ducks: [
        { x: 93, z: 481.5 },
        { x: 96.5, z: 486.5 },
        { x: 100, z: 483 },
        { x: 103.5, z: 487.5 },
        { x: 107, z: 482 }
      ],
      upT: 4,
      downT: 2.6,
      // цикл утки, с
      knockRest: 3,
      // сбитая лежит, с
      prizeEvery: 3
      // приз каждое N-е попадание
    };
    PRISON_WIRE = [];
    PRISON_TOWER_SPOTS = [];
    PRISON = {
      x: -60,
      z: 620,
      baseH: 9,
      // периметр
      halfX: 32,
      halfZ: 26,
      wallH: 5,
      wallT: 0.55,
      gateW: 7.4,
      // проём ворот в северной стене (x=0):
      // Р-20 приходит с разъезда строго с севера
      // (та же долгота x=-60) — асфальт входит в ворота
      // вышки: 4 угла, ВНУТРИ периметра (кабина 3.2×3.2 на h 7.7).
      // stairA — направление ОТ центра вышки К основанию лестницы
      // (верх лестницы ложится на ближнюю к основанию грань платформы)
      towers: [
        { x: -28, z: -22, stairA: 0 },
        // СЗ: основание восточнее, подъём на запад
        { x: 28, z: -22, stairA: Math.PI / 2 },
        // СВ: основание южнее, подъём на север
        { x: -28, z: 22, stairA: -Math.PI / 2 },
        // ЮЗ: основание севернее, подъём на юг
        { x: 28, z: 22, stairA: Math.PI }
        // ЮВ: основание западнее, подъём на восток
      ],
      towerH: 7.7,
      // до пола кабины (14 ступеней × 0.55)
      cabW: 3.2,
      cabH: 2.5,
      stairSteps: 14,
      stairRise: 0.55,
      stairRun: 0.46,
      // 14×0.55=7.7 — до пола кабины
      // корпус камер (южная половина, длинная ось X)
      blkX: 0,
      blkZ: 14,
      blkW: 26,
      blkD: 9,
      blkH: 3.7,
      cellsN: 5,
      // по 5 камер с каждой стороны коридора
      // столовая (запад)
      cantX: -20,
      cantZ: 5,
      cantW: 9.5,
      cantD: 7,
      cantH: 3.3,
      // арсенал (восток) — железная дверь, фирменный лут
      armX: 21,
      armZ: 5,
      armW: 7.5,
      armD: 5.5,
      armH: 3,
      // КПП у ворот (внутри, к востоку от проёма)
      kppX: 7.5,
      kppZ: -21.5,
      kppW: 6,
      kppD: 4.5,
      kppH: 3.1
    };
    TURRET_SPOTS = [
      // 4 вышки: наведение «наружу от центра двора»
      ...PRISON.towers.map((tw) => {
        const out = Math.hypot(tw.x, tw.z);
        return {
          x: PRISON.x + tw.x,
          z: PRISON.z + tw.z,
          y: PRISON.baseH + PRISON.towerH + 0.16,
          baseYaw: Math.atan2(-tw.x / out, -tw.z / out),
          onTower: true
        };
      }),
      // база «ЩИТ» (60,-140): гнёзда за существующими мешками
      // стена A (30,-160) вдоль X — стрелок на 0.6 южнее (внутрь),
      // смотрит наружу (от центра базы, ~ССЗ)
      { x: 30, z: -159.4, y: 26, baseYaw: Math.atan2(0.83, 0.55), onTower: false },
      // стена B (85,-125) вдоль Z — стрелок на 0.6 западнее, смотрит на восток
      { x: 84.4, z: -125, y: 26, baseYaw: -Math.PI / 2, onTower: false }
    ];
    TUNNEL = {
      x: -64,
      // ось хода (глобальный X)
      inZ: 641.5,
      // центр входной шахты (двор, локальный z 21.5)
      outZ: 688,
      // центр выходного колодца (локальный z 68 — 42 м за стеной)
      floorY: 3,
      // отметка пола хода («дно»)
      clearW: 1.9,
      // ширина хода в чистоте
      ceilClear: 2.3,
      // высота хода в чистоте (потолок на 5.3)
      shaftHalfZ: 2.2,
      // полуширина шахты по Z (4.4 м)
      tubeZ0: 643.7,
      // устье хода от входной шахты
      tubeZ1: 685.8,
      // устье хода к выходному колодцу
      rungs: 11,
      rise: 0.6,
      run: 0.4,
      // v69 «ВХОД»: трап 56°, 11×0.4 = 4.4 — ТОЧНОЕ
      // перекрытие проёма в проекции сверху
      // (мембрана рельефа не просвечивает);
      // НИЖНЯЯ ступень — НА ПОЛУ хода 3.0 (v34
      // давала 3.5: голова игрока 1.8+3.5 = 5.3
      // чиркала потолок/перемычку устья — вход
      // был замурован с ОБЕИХ сторон, репорт v69)
      ceilY: 5.5,
      // верх потолочного меша (недоступен снаружи: рельеф 9)
      hatchCeil: 9.35
      // «пустота» шахт до крышки-настила
    };
    WATERTOWER = {
      x: -30,
      z: -360,
      baseH: 12,
      // СТВОЛ (кирпичный, полый: вход-арка с юга, внутри стояк)
      sW: 5,
      sD: 5,
      sH: 11,
      wallT: 0.4,
      doorW: 1.7,
      doorH: 2.6,
      // БАК + ШАТЁР + ШПИЛЬ (на перекрытии ствола)
      tankR: 2.35,
      tankH: 3.2,
      roofR: 2.75,
      roofH: 1.9,
      spireH: 1.3,
      // ГАЛЕРЕЯ-обход (квадратная, свес вокруг ствола) на верху ствола
      gHalf: 4.3,
      gH: 0.22,
      // наружная лестница (восточная стена, подъём с юга)
      stairSteps: 34,
      stairRise: 0.3235
      // 34 × 0.3235 ≈ 11.0 м
    };
    ARTESIAN_PATH = [
      [-51, -360],
      [-84, -352],
      [-118, -328],
      [-148, -282],
      [-162, -226],
      [-172, -180]
    ];
    CABLECAR = {
      ax: 105,
      az: 245,
      aPadH: 9.2,
      aPadR: 20,
      // нижняя станция
      bx: -105,
      bz: -385,
      bPadH: 16.5,
      bPadR: 20,
      // верхняя станция
      ropeH: 4.2,
      // анкер каната над площадкой станции
      ropeOff: 1.75,
      // полуразнос канатов (перпендикуляр трассе); v39: 1.5 → 1.75 — встречные кабины (ширина 1.9) разъезжаются с зазором 1.6 м
      cabDrop: 3.05,
      // низ кабины ниже каната (подвес 1.15 + корпус 1.9)
      deckH: 1.05,
      // палуба посадочной платформы над площадкой
      speed: 6.2,
      // крейсерская скорость кабины, м/с
      speedStation: 3,
      stationZone: 10,
      // зона замедления от центра станции, м (v250: 16→10,
      // speedStation 1.4→3.0 — кабинка «висела» у станции
      // 23 с; теперь проходит за 6-7 с, у пилона не стоит)
      boardR: 3.4,
      // радиус посадки в кабину, м
      cabinN: 6
      // всего кабин (по 3 на канат, встречные)
    };
    CABLE_LEN = Math.hypot(CABLECAR.bx - CABLECAR.ax, CABLECAR.bz - CABLECAR.az);
    RAIL_ST = TOWNS_LAYOUT.find((t) => t.kind === "railway");
    RAILWAY = { sx: RAIL_ST.x, sz: RAIL_ST.z, ex: 92, ez: 283 };
    RAIL_LEN = Math.hypot(RAILWAY.ex - RAILWAY.sx, RAILWAY.ez - RAILWAY.sz);
    RAIL_UX = (RAILWAY.ex - RAILWAY.sx) / RAIL_LEN;
    RAIL_UZ = (RAILWAY.ez - RAILWAY.sz) / RAIL_LEN;
    FISHING_SPOTS = [];
    WELL_SPOTS = [];
    BUMP_SPOTS = [];
    V46_DEBUG = {
      boothY: 0,
      towerWx: 0,
      towerWz: 0,
      pierDeckY: 0
    };
    CABLE_TOWERS = [
      { x: 90.8, z: 202.3, topY: 33.5, d: 0 },
      { x: 59.1, z: 107.4, topY: 34.4, d: 0 },
      { x: 30.8, z: 22.3, topY: 39.1, d: 0 },
      // v39: была (34.5,20.8) — 4 м ВОСТОЧНЕЕ оси: канаты шли мимо седла
      { x: -0.9, z: -72.8, topY: 41.5, d: 0 },
      { x: -32.6, z: -167.7, topY: 41.5, d: 0 },
      { x: -51.5, z: -224.6, topY: 33.9, d: 0 },
      { x: -83.2, z: -319.5, topY: 24.3, d: 0 }
    ];
    CABLE_UX = (CABLECAR.bx - CABLECAR.ax) / CABLE_LEN;
    CABLE_UZ = (CABLECAR.bz - CABLECAR.az) / CABLE_LEN;
    CABLE_PX = -CABLE_UZ;
    CABLE_PZ = CABLE_UX;
    for (const t of CABLE_TOWERS) t.d = (t.x - CABLECAR.ax) * CABLE_UX + (t.z - CABLECAR.az) * CABLE_UZ;
    ROPE_SUPPORTS = [
      { d: 0, y: CABLECAR.aPadH + CABLECAR.ropeH },
      ...CABLE_TOWERS.map((t) => ({ d: t.d, y: t.topY })),
      { d: CABLE_LEN, y: CABLECAR.bPadH + CABLECAR.ropeH }
    ];
    ROPE_SUPPORTS.sort((a, b) => a.d - b.d);
    SPIRAL = (() => {
      const pts = [];
      const PHI0 = 0, PHI1 = 2.8, R0 = 108, R1 = 68, H0 = 13.4, H1 = 3.4;
      const N = 220;
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const phi = PHI0 + (PHI1 - PHI0) * t;
        const r = R0 + (R1 - R0) * t;
        const h = H0 + (H1 - H0) * t;
        pts.push(QUARRY.x + Math.cos(phi) * r, QUARRY.z + Math.sin(phi) * r, h);
      }
      return new Float32Array(pts);
    })();
    ss01 = (t) => {
      t = Math.min(1, Math.max(0, t));
      return t * t * (3 - 2 * t);
    };
    ROAD_LINKS = [
      [0, 4],
      [1, 4],
      [2, 4],
      [3, 4],
      [5, 4],
      [6, 4],
      [7, 4],
      [8, 1],
      [9, 2],
      [9, 3],
      [10, 1],
      [7, 8],
      [11, 4],
      [12, 9],
      // v17: Р-14 Аэродром «Берёза» — Порт «Затон»
      [13, 7],
      // v21: Р-15 Луговое — Маяк «Румб» (сухая трасса через холмы)
      [14, 4],
      // v22: Р-16 Разъезд «Полдень» — Центральный (мост над бухтой)
      [16, 10],
      // v25: Р-17 Обсерватория «ЗЕНИТ» — Руины «Старый Форт»
      [17, 5],
      // v26: Р-18 Санаторий «СОСНОВЫЙ» — Ферма «Заречье» (спуск с холма к бухте)
      [18, 10],
      // v30: Р-19 Ветропарк «СЕВЕРНЫЙ» — Руины «Старый Форт» (вдоль северного берега)
      [19, 14],
      // v31: Р-20 Тюрьма «ЮЖНАЯ» — Разъезд «ПОЛДЕНЬ» (гребень южного мыса, по суше)
      [21, 3],
      // v44: Р-21 Парк «ЛУЧ» — Железногорск (городской парк на обрыве)
      [28, 7]
      // v63: Р-22 Пионерлагерь «ВЁСНА» — Луговое (лесная дорога к поляне лагеря)
    ];
    ROAD_AXES = [
      ...ROAD_LINKS.map(([ai, bi]) => ({
        ax: TOWNS_LAYOUT[ai].x,
        az: TOWNS_LAYOUT[ai].z,
        bx: TOWNS_LAYOUT[bi].x,
        bz: TOWNS_LAYOUT[bi].z,
        hw: 3.5
      })),
      ...DIRT_ROAD_PTS.slice(0, -1).map((p, i) => ({
        ax: p[0],
        az: p[1],
        bx: DIRT_ROAD_PTS[i + 1][0],
        bz: DIRT_ROAD_PTS[i + 1][1],
        hw: 4.25
      })),
      // v54 «ВЫМПЕЛ»: грунтовка промысла — как карьерная (лента 8.5 м)
      ...OILFIELD_PATH.slice(0, -1).map((p, i) => ({
        ax: p[0],
        az: p[1],
        bx: OILFIELD_PATH[i + 1][0],
        bz: OILFIELD_PATH[i + 1][1],
        hw: 4.25
      })),
      // v56 «КЛЁВ»: подъезд к пирсу ГЭС — как карьерная (лента 8.5 м)
      ...GES_PATH.slice(0, -1).map((p, i) => ({
        ax: p[0],
        az: p[1],
        bx: GES_PATH[i + 1][0],
        bz: GES_PATH[i + 1][1],
        hw: 4.25
      })),
      ...ARTESIAN_PATH.slice(0, -1).map((p, i) => ({
        ax: p[0],
        az: p[1],
        bx: ARTESIAN_PATH[i + 1][0],
        bz: ARTESIAN_PATH[i + 1][1],
        hw: 1.6
      }))
    ];
    FIELDS = [];
    HAYSTACKS = [];
    MUSHROOMS = [];
    MUSHROOM_GLADE = { x: 0, z: 0, found: false };
    POWER_WIRE_PTS = [];
    HAMLET_PADS = [];
    {
      let carvePolyline2 = function(ax, az, fixedCap) {
        const n = ax.length - 1;
        if (n < 1) return;
        const raw = [];
        const dry = [];
        for (let i = 0; i <= n; i++) {
          const h = terrainHeight(ax[i], az[i]);
          raw.push(h);
          dry.push(h > 0.5);
        }
        const capped = raw.slice();
        const capAt = (i, j) => fixedCap ? MAXG : MAXG * (Math.hypot(ax[j] - ax[i], az[j] - az[i]) / STEP);
        for (let iter = 0; iter < 60; iter++) {
          let changed = false;
          for (let i = 1; i <= n; i++) {
            if (!dry[i] || !dry[i - 1]) continue;
            if (capped[i] - capped[i - 1] > capAt(i - 1, i)) {
              capped[i] = capped[i - 1] + capAt(i - 1, i);
              changed = true;
            }
          }
          for (let i = n - 1; i >= 0; i--) {
            if (!dry[i] || !dry[i + 1]) continue;
            if (capped[i] - capped[i + 1] > capAt(i, i + 1)) {
              capped[i] = capped[i + 1] + capAt(i, i + 1);
              changed = true;
            }
          }
          if (!changed) break;
        }
        for (let i = 0; i < n; i++) {
          for (let s = 0; s < 4; s++) {
            const j = i + s / 4;
            const hr = raw[i] + (raw[i + 1] - raw[i]) * (s / 4);
            if (hr <= 0.5) continue;
            const hc = Math.max(0.55, capped[i] + (capped[i + 1] - capped[i]) * (s / 4));
            pts.push(ax[i] + (ax[i + 1] - ax[i]) * (s / 4), az[i] + (az[i + 1] - az[i]) * (s / 4), hc);
          }
        }
        if (raw[n] > 0.5) pts.push(ax[n], az[n], Math.max(0.55, capped[n]));
      };
      carvePolyline = carvePolyline2;
      const STEP = 3.5;
      const MAXG = 0.28 * STEP;
      const pts = [];
      for (const [ai, bi] of ROAD_LINKS) {
        const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi];
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        const n = Math.max(2, Math.ceil(len / STEP));
        const ux = (b.x - a.x) / n, uz = (b.z - a.z) / n;
        const ax = [], az = [];
        for (let i = 0; i <= n; i++) {
          ax.push(a.x + ux * i);
          az.push(a.z + uz * i);
        }
        carvePolyline2(ax, az, true);
      }
      {
        const curve = new THREE9.CatmullRomCurve3(
          DIRT_ROAD_PTS.map(([x, z]) => new THREE9.Vector3(x, 0, z)),
          false,
          "catmullrom",
          0.3
        );
        const n = Math.max(8, Math.ceil(curve.getLength() / STEP));
        const sp = curve.getSpacedPoints(n).filter((p) => spiralNearest(p.x, p.z).d2 > 100);
        carvePolyline2(sp.map((p) => p.x), sp.map((p) => p.z), false);
      }
      {
        const curve = new THREE9.CatmullRomCurve3(
          OILFIELD_PATH.map(([x, z]) => new THREE9.Vector3(x, 0, z)),
          false,
          "catmullrom",
          0.3
        );
        const n = Math.max(8, Math.ceil(curve.getLength() / STEP));
        const sp = curve.getSpacedPoints(n);
        carvePolyline2(sp.map((p) => p.x), sp.map((p) => p.z), false);
      }
      {
        const curve = new THREE9.CatmullRomCurve3(
          GES_PATH.map(([x, z]) => new THREE9.Vector3(x, 0, z)),
          false,
          "catmullrom",
          0.3
        );
        const n = Math.max(8, Math.ceil(curve.getLength() / STEP));
        const sp = curve.getSpacedPoints(n);
        carvePolyline2(sp.map((p) => p.x), sp.map((p) => p.z), false);
      }
      ROAD_PTS = new Float32Array(pts);
      for (let k = 0; k < ROAD_PTS.length; k += 3) {
        const cx = Math.floor(ROAD_PTS[k] / ROAD_CELL) + 20;
        const cz = Math.floor(ROAD_PTS[k + 1] / ROAD_CELL) + 20;
        const key = cx * 41 + cz;
        let cell = ROAD_GRID.get(key);
        if (!cell) {
          cell = [];
          ROAD_GRID.set(key, cell);
        }
        cell.push(k / 3);
      }
    }
    SUN_DIR = new THREE9.Vector3(300, 500, 200).normalize();
    for (const hm of hamletSpots()) {
      HAMLET_PADS.push({
        x: hm.x,
        z: hm.z,
        hw: Math.max(hm.w / 2 + 2.5, hm.shed ? 11.5 : 0),
        hd: Math.max(hm.d / 2 + 2.5, hm.shed ? 9.2 : 0),
        h: terrainHeight(hm.x, hm.z)
      });
    }
    NEW_PROPS = true;
    NEW_SPOTS = { benches: [], jacks: [], fences: [], lamps: [], powerpoles: [], hays: [], tanks: [] };
    _lamCache = /* @__PURE__ */ new Map();
    WRECK_SPOTS = [];
  }
});

// scripts/v284_grass_stats.mjs
var stubCanvas = () => {
  const ctx2d = {
    fillRect: () => {
    },
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    beginPath: () => {
    },
    moveTo: () => {
    },
    lineTo: () => {
    },
    stroke: () => {
    },
    fill: () => {
    },
    arc: () => {
    },
    ellipse: () => {
    },
    closePath: () => {
    },
    fillText: () => {
    },
    strokeText: () => {
    },
    font: "",
    textAlign: "",
    textBaseline: "",
    measureText: () => ({ width: 10 }),
    drawImage: () => {
    },
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    createLinearGradient: () => ({ addColorStop: () => {
    } }),
    createRadialGradient: () => ({ addColorStop: () => {
    } }),
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    putImageData: () => {
    },
    save: () => {
    },
    restore: () => {
    },
    translate: () => {
    },
    rotate: () => {
    },
    scale: () => {
    },
    quadraticCurveTo: () => {
    },
    bezierCurveTo: () => {
    },
    rect: () => {
    },
    clip: () => {
    },
    clearRect: () => {
    },
    strokeRect: () => {
    },
    setLineDash: () => {
    },
    createPattern: () => ({}),
    shadowColor: "",
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    lineCap: "",
    lineJoin: "",
    miterLimit: 1,
    globalAlpha: 1,
    globalCompositeOperation: "source-over",
    imageSmoothingEnabled: true
  };
  return {
    width: 64,
    height: 64,
    style: {},
    getContext: () => ctx2d,
    addEventListener: () => {
    },
    removeEventListener: () => {
    }
  };
};
globalThis.document = {
  createElement: (tag) => tag === "canvas" ? stubCanvas() : { style: {}, appendChild: () => {
  } },
  createElementNS: (_ns, tag) => stubCanvas(),
  body: { appendChild: () => {
  }, style: {} },
  head: { appendChild: () => {
  } },
  addEventListener: () => {
  },
  documentElement: { style: { setProperty: () => {
  } } }
};
globalThis.window = { addEventListener: () => {
}, devicePixelRatio: 1 };
var { buildWorld: buildWorld2, GRASS_SPOTS: GRASS_SPOTS2, isWater: isWater2 } = await Promise.resolve().then(() => (init_world(), world_exports));
var THREE10 = await import("three");
var scene = new THREE10.Scene();
buildWorld2(scene, "ultra");
console.log("GRASS_SPOTS:", GRASS_SPOTS2.length);
function mulberry322(a) {
  return function() {
    a |= 0;
    a = a + 1831565813 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
var wd = buildWorld2(new THREE10.Scene(), "ultra");
var meshY = wd.meshHeight;
var rand = mulberry322(1234);
var total = 0;
var singles = 0;
var clusters = 0;
var dryClusters = 0;
var filtered = 0;
var clusterBlades = 0;
for (const sp of GRASS_SPOTS2) {
  const y = meshY(sp.x, sp.z);
  if (!isFinite(y)) {
    filtered++;
    continue;
  }
  if (isWater2(sp.x, sp.z)) {
    filtered++;
    continue;
  }
  let inTown = false;
  for (const t of wd.towns) {
    if (Math.hypot(sp.x - t.x, sp.z - t.z) < t.radius + 12) {
      inTown = true;
      break;
    }
  }
  if (inTown) {
    filtered++;
    continue;
  }
  singles++;
  total++;
  const lush = y >= 2.5 && y <= 20;
  const dry = y > 14;
  const pCluster = dry ? 0.15 : lush ? 0.35 : 0;
  if (lush && rand() < pCluster) {
    clusters++;
    if (dry) dryClusters++;
    const n = 6 + Math.floor(rand() * 9);
    const cr = 2.5 + rand() * 2.5;
    for (let k = 0; k < n; k++) {
      const a = rand() * Math.PI * 2;
      const rr = Math.sqrt(rand()) * cr;
      const gx = sp.x + Math.cos(a) * rr, gz = sp.z + Math.sin(a) * rr;
      const gy = meshY(gx, gz);
      if (!isFinite(gy)) continue;
      if (isWater2(gx, gz)) continue;
      clusterBlades++;
      total++;
    }
  }
}
console.log("--- v284 \u043B\u043E\u0433\u0438\u043A\u0430 game.ts (1-\u0432-1) ---");
console.log("\u0442\u043E\u0447\u0435\u043A GRASS_SPOTS:", GRASS_SPOTS2.length, "| \u043E\u0442\u0444\u0438\u043B\u044C\u0442\u0440\u043E\u0432\u0430\u043D\u043E (\u0432\u044B\u0441\u043E\u0442\u0430/\u0432\u043E\u0434\u0430/\u0433\u043E\u0440\u043E\u0434):", filtered);
console.log("\u043E\u0434\u0438\u043D\u043E\u0447\u043D\u044B\u0445 \u043F\u0443\u0447\u043A\u043E\u0432:", singles, "| \u043A\u043B\u0430\u0441\u0442\u0435\u0440\u043E\u0432:", clusters, "(\u0441\u0443\u0445\u0438\u0445:", dryClusters + ")");
console.log("\u043F\u0443\u0447\u043A\u043E\u0432 \u0432 \u043A\u043B\u0430\u0441\u0442\u0435\u0440\u0430\u0445:", clusterBlades);
console.log("\u0418\u0422\u041E\u0413\u041E \u0438\u043D\u0441\u0442\u0430\u043D\u0441\u043E\u0432 v284:", total, "| v283 \u0431\u044B\u043B\u043E ~", GRASS_SPOTS2.length, "| \u043B\u0438\u043C\u0438\u0442 26000:", total <= 26e3 ? "OK" : "\u041F\u0420\u0415\u0412\u042B\u0428\u0415\u041D", "| 2x v283:", total <= GRASS_SPOTS2.length * 2 ? "OK" : "\u041F\u0420\u0415\u0412\u042B\u0428\u0415\u041D");
