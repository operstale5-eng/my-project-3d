'use strict';
// v152_texq.js — пережим PNG-текстур (>250КБ, без альфы) до JPEG q82 + уплотнение bin.
// Фиксы: byteOffset пишется ДО дописывания src; JSON-паддинг внутри chunkLength.
const fs = require('fs');
const path = require('path');
const sharp = require('/home/z/my-project/node_modules/sharp');

const DIR = '/home/z/my-project/public/models/vehicles';
const THRESHOLD = 250 * 1024;

async function main() {
  for (const f of fs.readdirSync(DIR).filter(f => f.endsWith('.glb'))) {
    const p = path.join(DIR, f);
    const buf = fs.readFileSync(p);
    const jlen = buf.readUInt32LE(12);
    const json = JSON.parse(buf.slice(20, 20 + jlen).toString('utf8'));
    let off = 20 + jlen; if (off % 4) off += 4 - (off % 4);
    const binLen = buf.readUInt32LE(off);
    let bin = Buffer.from(buf.slice(off + 8, off + 8 + binLen));
    const views = json.bufferViews || [];
    let changed = 0, saved = 0;

    for (let i = 0; i < (json.images || []).length; i++) {
      const im = json.images[i];
      if (im.mimeType !== 'image/png' || im.bufferView === undefined) continue;
      const bv = views[im.bufferView];
      const raw = bin.slice(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
      if (raw.length < THRESHOLD) continue;
      const meta = await sharp(raw).metadata();
      const hasAlpha = meta.channels === 4 || meta.hasAlpha;
      let outBuf, mime;
      if (hasAlpha) {
        outBuf = await sharp(raw).png({ compressionLevel: 9, palette: meta.channels >= 3 && meta.depth === 8 }).toBuffer();
        mime = 'image/png';
      } else {
        outBuf = await sharp(raw).jpeg({ quality: 82 }).toBuffer();
        mime = 'image/jpeg';
      }
      if (outBuf.length >= raw.length) continue;
      saved += raw.length - outBuf.length;
      const pad = (4 - (bin.length % 4)) % 4;
      bin = Buffer.concat([bin, Buffer.alloc(pad), outBuf]);
      bv.byteOffset = bin.length - outBuf.length; // записать ПОСЛЕ дописывания
      bv.byteLength = outBuf.length;
      im.mimeType = mime;
      changed++;
    }
    if (!changed) { console.log(`${f}: без изменений`); continue; }
    // УПЛОТНЕНИЕ bin: пересобрать все bufferViews подряд
    let newBin = Buffer.alloc(0);
    for (const bv of views) {
      const src = bin.slice(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
      const pad = (4 - (newBin.length % 4)) % 4;
      if (pad) newBin = Buffer.concat([newBin, Buffer.alloc(pad)]);
      bv.byteOffset = newBin.length; // ЗАПИСАТЬ ДО дописывания src
      newBin = Buffer.concat([newBin, src]);
    }
    // пересборка GLB (JSON-чанк паддится пробелами ВНУТРИ chunkLength)
    let jbuf = Buffer.from(JSON.stringify(json), 'utf8');
    const jpadIn = (4 - (jbuf.length % 4)) % 4;
    if (jpadIn) jbuf = Buffer.concat([jbuf, Buffer.alloc(jpadIn, 0x20)]);
    const binPad = (4 - (newBin.length % 4)) % 4;
    const total = 12 + 8 + jbuf.length + 8 + newBin.length + binPad;
    const out = Buffer.alloc(total);
    out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(total, 8);
    out.writeUInt32LE(jbuf.length, 12); out.writeUInt32LE(0x4e4f534a, 16);
    jbuf.copy(out, 20);
    let o = 20 + jbuf.length;
    out.writeUInt32LE(newBin.length + binPad, o); out.writeUInt32LE(0x004e4942, o + 4);
    newBin.copy(out, o + 8);
    fs.writeFileSync(p, out);
    console.log(`${f}: пережато ${changed} текстур, −${(saved/1048576).toFixed(2)} МБ сырых, bin уплотнён → ${(out.length/1048576).toFixed(2)} МБ`);
  }
}
main().catch(e => { console.error('FATAL', e); process.exit(1) });
