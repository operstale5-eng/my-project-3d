'use strict';
// v159_gunq.js — ИСХОДНОЕ КАЧЕСТВО ОРУЖИЯ: пережать GLB-стволы из
// исходников upload/ (PNG 1024, 480 МБ) в public/models/weapons/anim
// с JPEG q92 (v93 жал q82 — JPEG-артефакты на металле/дереве).
// Геометрия/анимации не трогаются — только текстуры. Прежние q82 —
// в бэкап cache/vault/glbq82/.
const fs = require('fs');
const path = require('path');
const sharp = require('/home/z/my-project/node_modules/sharp');

const SRC = '/home/z/my-project/upload';
const DST = '/home/z/my-project/public/models/weapons/anim';
const BACKUP = '/home/z/my-project/cache/vault/glbq82';
const THRESHOLD = 100 * 1024; // всё PNG > 100 КБ → JPEG q92 (с альфой — PNG)
const Q = 92;

// публичное имя ← кандидаты-исходники в upload/
const MAP = {
  'akm_fps.glb': ['akm_fps_animation.glb'],
  'uzi_fps.glb': ['uzi__first_person_animations_2026_remake.glb'],
  'romero.glb': ['romero_shotgun.glb'],
  'hk416fps.glb': ['hk_416_a7_fps_animation.glb'],
  'awp_cs2.glb': ['rifle__awp_weapon_model_cs2.glb'],
  'mark23.glb': ['mark_23__animated_free.glb'],
  'pistol_blend.glb': ['pistol_animations_blender.glb'],
  'remington.glb': ['remington_870_shotgun_-_animated.glb'],
  'm16a2.glb': ['m16_a2_assault_rifle_-_animated.glb'],
  'colt.glb': ['019__weapons__colt_1873_revolver__animated.glb'],
  'aug.glb': ['steyr_aug_a1_assault_rifle_-_animated.glb'],
  'g17.glb': ['g17_pistol_-_animated.glb'],
  'p250.glb': ['sig_sauer_p250_anim.glb'],
  'l1a1.glb': ['l1a1_slr_-_animated.glb'],
  'scarh.glb': ['scar-h_first-person_fps_animated.glb'],
};

function findSrc(name) {
  const cands = MAP[name] || [name];
  for (const c of cands) if (fs.existsSync(path.join(SRC, c))) return path.join(SRC, c);
  // нечёткий: без суффиксов
  const base = name.replace('.glb', '').replace('_fps', '');
  for (const f of fs.readdirSync(SRC)) {
    if (!f.endsWith('.glb')) continue;
    const fb = f.replace('.glb', '');
    if (fb === base || fb.startsWith(base) || base.startsWith(fb)) return path.join(SRC, f);
  }
  return null;
}

function rebuildGlb(json, bin) {
  // пересобрать GLB: JSON-чанк + BIN-чанк, паддинг по 4 байта
  const jsonBuf = Buffer.from(JSON.stringify(json), 'utf8');
  const jsonPad = (4 - (jsonBuf.length % 4)) % 4;
  const binPad = (4 - (bin.length % 4)) % 4;
  const total = 12 + 8 + jsonBuf.length + jsonPad + 8 + bin.length + binPad;
  const out = Buffer.alloc(total);
  out.writeUInt32LE(0x46546C67, 0); // magic
  out.writeUInt32LE(2, 4);          // version
  out.writeUInt32LE(total, 8);      // length
  out.writeUInt32LE(jsonBuf.length + jsonPad, 12);
  out.writeUInt32LE(0x4E4F534A, 16); // 'JSON'
  jsonBuf.copy(out, 20);
  for (let i = 0; i < jsonPad; i++) out[20 + jsonBuf.length + i] = 0x20;
  const binOff = 20 + jsonBuf.length + jsonPad;
  out.writeUInt32LE(bin.length + binPad, binOff);
  out.writeUInt32LE(0x004E4942, binOff + 4); // 'BIN'
  bin.copy(out, binOff + 8);
  return out;
}

async function recompress(srcPath, dstPath) {
  const buf = fs.readFileSync(srcPath);
  const jlen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.slice(20, 20 + jlen).toString('utf8'));
  let off = 20 + jlen; if (off % 4) off += 4 - (off % 4);
  const binLen = buf.readUInt32LE(off);
  const bin = Buffer.from(buf.slice(off + 8, off + 8 + binLen));
  const views = json.bufferViews || [];
  let nJpg = 0;
  const replace = new Map(); // viewIndex → новый буфер+mime
  for (const im of json.images || []) {
    if (im.bufferView === undefined) continue;
    const bv = views[im.bufferView];
    const raw = bin.slice(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
    if (raw.length <= THRESHOLD) continue;
    const meta = await sharp(raw).metadata().catch(() => null);
    if (!meta) continue;
    const hasAlpha = meta.channels === 4 || meta.hasAlpha;
    if (hasAlpha) continue; // прозрачность — оставляем PNG
    const out = await sharp(raw).jpeg({ quality: Q }).toBuffer();
    if (out.length >= raw.length) continue;
    replace.set(im.bufferView, out);
    nJpg++;
  }
  if (!nJpg) return { ok: false, why: 'нет подходящих текстур' };
  // пересборка bin: все view по порядку, заменённые — новыми данными
  const parts = [];
  let cursor = 0;
  for (let i = 0; i < views.length; i++) {
    const bv = views[i];
    const old = replace.has(i) ? replace.get(i) : bin.slice(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
    if (replace.has(i)) bv.byteLength = old.length;
    bv.byteOffset = cursor;
    const pad = (4 - (old.length % 4)) % 4;
    parts.push(old, Buffer.alloc(pad));
    cursor += old.length + pad;
  }
  const newBin = Buffer.concat(parts);
  // mimeType у заменённых картинок → jpeg
  for (const im of json.images || []) {
    if (im.bufferView !== undefined && replace.has(im.bufferView)) im.mimeType = 'image/jpeg';
  }
  const out = rebuildGlb(json, newBin);
  fs.writeFileSync(dstPath, out);
  return { ok: true, nJpg, oldSize: fs.statSync(srcPath).size, newSize: out.length };
}

async function main() {
  fs.mkdirSync(BACKUP, { recursive: true });
  const files = fs.readdirSync(DST).filter(f => f.endsWith('.glb'));
  let totalOld = 0, totalNew = 0, done = 0, skipped = [];
  for (const f of files) {
    const dst = path.join(DST, f);
    const src = findSrc(f);
    if (!src) { skipped.push(f + ' (нет исходника)'); continue }
    const backup = path.join(BACKUP, f);
    if (!fs.existsSync(backup)) fs.copyFileSync(dst, backup);
    const t0 = Date.now();
    try {
      const r = await recompress(src, dst);
      if (r.ok) {
        done++; totalOld += r.oldSize; totalNew += r.newSize;
        console.log(`${f}: ${Math.round(r.oldSize / 1e6)}МБ → ${Math.round(r.newSize / 1e6)}МБ (q${Q}, ${r.nJpg} тек., ${((Date.now() - t0) / 1000).toFixed(1)}с)`);
      } else skipped.push(`${f} (${r.why})`);
    } catch (e) { skipped.push(`${f} (ОШИБКА: ${String(e).slice(0, 80)})`) }
  }
  console.log(`\nИТОГО: ${done} стволов перекачано, ${Math.round(totalOld / 1e6)}МБ → ${Math.round(totalNew / 1e6)}МБ`);
  if (skipped.length) console.log('ПРОПУЩЕНЫ:\n  ' + skipped.join('\n  '));
}
main().catch(e => { console.error('FAIL', e); process.exit(1) });
