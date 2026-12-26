'use strict';
// v152_bake.js — запечка 8 видов (восстановлена; фиксы: shift=center*s, PPM-кадры).
// Запуск: node scripts/v152_bake.js [kind]   (без аргумента — все)
// Источники: cache/v145raw (пятёрка) + cache/v150raw (лодки/велосипед)
// Манифесты: cache/v147work/<пятёрка>_manifest.json, cache/v150work/<тройка>_manifest.json
// Выход: public/models/vehicles/<kind>.glb + кадры download/v152/baked/*.ppm
const fs = require('fs');
const path = require('path');
const B = require('./v152_bake_lib');
const THREE = B.THREE;

const ROOT = '/home/z/my-project';
const OUT = path.join(ROOT, 'public/models/vehicles');
const SHOTS = path.join(ROOT, 'download/v152/baked');
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(SHOTS, { recursive: true });

const KINDS = {
  jeep:    { raw: 'cache/v145raw/jeep.glb',    mf: 'cache/v147work/jeep_manifest.json' },
  buggy:   { raw: 'cache/v145raw/buggy.glb',   mf: 'cache/v147work/buggy_manifest.json' },
  pickup:  { raw: 'cache/v145raw/pickup.glb',  mf: 'cache/v147work/pickup_manifest.json' },
  truck:   { raw: 'cache/v145raw/truck.glb',   mf: 'cache/v147work/truck_manifest.json' },
  moto:    { raw: 'cache/v145raw/moto.glb',    mf: 'cache/v147work/moto_manifest.json' },
  boat:    { raw: 'cache/v150raw/boat_dec.glb', mf: 'cache/v150work/boat_manifest.json' },
  rowboat: { raw: 'cache/v150raw/rowboat.glb', mf: 'cache/v150work/rowboat_manifest.json' },
  bike:    { raw: 'cache/v150raw/bike.glb',    mf: 'cache/v150work/bike_manifest.json' },
};

/* софт-растер контрольного кадра (side: нос вправо; top: нос вверх) */
function renderView(json, bin, view, file, W = 480, H = 320) {
  const tris = [];
  for (const e of B.meshNodesList(json)) {
    for (const prim of json.meshes[e.meshIdx].primitives) {
      const pos = B.readAccF(json, bin, prim.attributes.POSITION, 3);
      let idx = null;
      if (prim.indices !== undefined) idx = B.readIdx(json, bin, prim);
      const push = (a, b, c) => { tris.push([pos[a*3],pos[a*3+1],pos[a*3+2],pos[b*3],pos[b*3+1],pos[b*3+2],pos[c*3],pos[c*3+1],pos[c*3+2]]); };
      if (idx) { for (let i = 0; i + 2 < idx.length; i += 3) push(idx[i], idx[i+1], idx[i+2]); }
      else { for (let i = 0; i + 2 < pos.length / 3; i += 3) push(i, i+1, i+2); }
    }
  }
  let mn = [Infinity,Infinity,Infinity], mx = [-Infinity,-Infinity,-Infinity];
  for (const t of tris) for (let v = 0; v < 3; v++) for (let d = 0; d < 3; d++) {
    const val = t[v*3+d]; if (val < mn[d]) mn[d] = val; if (val > mx[d]) mx[d] = val;
  }
  const size = [mx[0]-mn[0], mx[1]-mn[1], mx[2]-mn[2]];
  const ax = view === 'top' ? [size[0], size[2]] : [size[2], size[1]];
  const scale = 0.9 * Math.min(W / (ax[0] || 1), H / (ax[1] || 1));
  const c0 = [(mn[0]+mx[0])/2, (mn[1]+mx[1])/2, (mn[2]+mx[2])/2];
  const buf = new Float32Array(W * H); buf.fill(1e9);
  const img = Buffer.alloc(W * H * 3, 24);
  const project = (x, y) => [Math.round(W/2 + x * scale), Math.round(H/2 - y * scale)];
  for (const t of tris) {
    const p = [];
    for (let v = 0; v < 3; v++) {
      let X, Y;
      if (view === 'side') { X = t[v*3+2] - c0[2]; Y = t[v*3+1] - c0[1]; }
      else { X = t[v*3] - c0[0]; Y = t[v*3+2] - c0[2]; }
      p.push(project(X, Y));
    }
    const minX = Math.max(0, Math.min(p[0][0],p[1][0],p[2][0])), maxX = Math.min(W-1, Math.max(p[0][0],p[1][0],p[2][0]));
    const minY = Math.max(0, Math.min(p[0][1],p[1][1],p[2][1])), maxY = Math.min(H-1, Math.max(p[0][1],p[1][1],p[2][1]));
    const area = (p[1][0]-p[0][0])*(p[2][1]-p[0][1]) - (p[2][0]-p[0][0])*(p[1][1]-p[0][1]);
    if (Math.abs(area) < 1e-9) continue;
    for (let py = minY; py <= maxY; py++) for (let px = minX; px <= maxX; px++) {
      const w0 = ((p[1][0]-px)*(p[2][1]-py) - (p[2][0]-px)*(p[1][1]-py)) / area;
      const w1 = ((p[2][0]-px)*(p[0][1]-py) - (p[0][0]-px)*(p[2][1]-py)) / area;
      const w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const d = view === 'side' ? (w0*t[0]+w1*t[3]+w2*t[6]) : (w0*t[1]+w1*t[4]+w2*t[7]);
      const i = py * W + px;
      if (d < buf[i]) {
        buf[i] = d;
        const rel = (d - (view==='side'?mn[0]:mn[1])) / ((view==='side'?size[0]:size[1]) || 1);
        const g = Math.round(90 + 130 * (1 - rel));
        img[i*3] = g; img[i*3+1] = g; img[i*3+2] = g;
      }
    }
  }
  fs.writeFileSync(file.replace(/\.png$/i, '.ppm'), encodePPM(img, W, H));
}
function encodePPM(rgb, W, H) {
  const head = Buffer.from(`P6\n${W} ${H}\n255\n`, 'ascii');
  return Buffer.concat([head, rgb]);
}

async function main() {
  const only = process.argv[2] || null;
  const report = [];
  const problems = [];
  for (const [kind, cfg] of Object.entries(KINDS)) {
    if (only && kind !== only) continue;
    const t0 = Date.now();
    try {
      console.log(`=================== ${kind.toUpperCase()} ==================`);
      const raw = fs.readFileSync(path.join(ROOT, cfg.raw));
      let { json, bin } = B.parseGLB(raw);
      const mf = JSON.parse(fs.readFileSync(path.join(ROOT, cfg.mf), 'utf8'));
      const target = mf.targetL;
      let Mm = mf.orientation.M;
      if ((mf.orientation.side || 'M') === 'MT') { const m = new THREE.Matrix4().fromArray(mf.orientation.M); Mm = m.transpose().toArray(); }
      ({ json, bin } = B.bakeNodeTransforms(json, bin));
      ({ json, bin } = B.applyOrient(json, bin, Mm));
      let bb = B.scanBBox(json, bin);
      if (!bb.min.every(Number.isFinite)) throw new Error('ориентация дала NaN');
      const s = target / (bb.max[2] - bb.min[2]);
      if (!Number.isFinite(s) || s <= 0) throw new Error('масштаб NaN/0');
      const shift = [(bb.min[0] + bb.max[0]) / 2, bb.min[1], (bb.min[2] + bb.max[2]) / 2].map(c => c * s); // (v-center)*s
      ({ json, bin } = B.applyScaleShift(json, bin, s, shift));
      bb = B.scanBBox(json, bin);
      if (!bb.min.every(Number.isFinite)) throw new Error('после нормировки NaN');
      const size = [bb.max[0]-bb.min[0], bb.max[1]-bb.min[1], bb.max[2]-bb.min[2]];
      const out = B.buildGLB(json, bin);
      const outPath = path.join(OUT, kind + '.glb');
      fs.writeFileSync(outPath, out);
      let tris = 0;
      for (const e of B.meshNodesList(json)) for (const prim of json.meshes[e.meshIdx].primitives) {
        if (prim.indices !== undefined) tris += json.accessors[prim.indices].count / 3;
        else tris += json.accessors[prim.attributes.POSITION].count / 3;
      }
      try {
        const { json: j2, bin: b2 } = B.parseGLB(fs.readFileSync(outPath));
        renderView(j2, b2, 'side', path.join(SHOTS, `${kind}_side.png`));
        renderView(j2, b2, 'top', path.join(SHOTS, `${kind}_top.png`));
      } catch (e) { console.log('рендер-контроль пропущен:', e.message); }
      const checks = {
        sizeZ: Math.abs(size[2] - target) < 0.15,
        minY: Math.abs(bb.min[1]) < 0.02,
      };
      const ok = Object.values(checks).every(Boolean);
      if (!ok) problems.push(kind);
      console.log(`нормировка s=${s.toFixed(4)}: ${size.map(v=>v.toFixed(2)).join('x')} м, minY=${bb.min[1].toFixed(3)}`);
      console.log(`GLB ${(out.length/1048576).toFixed(2)} МБ → ${outPath} | трис ${Math.round(tris)} | ${ok ? 'OK' : 'ПРОБЛЕМА: ' + JSON.stringify(checks)}`);
      report.push({ kind, letter: mf.orientation.letter, MB: +(out.length/1048576).toFixed(2), tris: Math.round(tris), sizeM: size.map(v=>+v.toFixed(2)), minY: +bb.min[1].toFixed(3), ok, sec: +((Date.now()-t0)/1000).toFixed(1) });
    } catch (e) {
      console.log(`ОШИБКА ${kind}: ${e.message}`);
      problems.push(kind);
      report.push({ kind, error: e.message });
    }
  }
  fs.writeFileSync(path.join(ROOT, 'download/v152/bake_report.json'), JSON.stringify(report, null, 1));
  console.log(`\nотчёт: download/v152/bake_report.json`);
  console.log(problems.length ? `ПРОБЛЕМЫ: ${problems.join(', ')}` : 'ВСЕ ВИДЫ OK');
}
main().catch(e => { console.error('FATAL', e); process.exit(1) });
