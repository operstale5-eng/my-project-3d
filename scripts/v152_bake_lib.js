'use strict';
// v152_bake_lib.js — библиотека запечки (восстановлена 3-й раз; фикс GLB-сборки:
// JSON-чанк паддится пробелами ВНУТРИ chunkLength — THREE.GLTFLoader ходит чанками
// 8+len подряд, внешний паддинг ломал BIN-чанк → body=null → 'null.slice').
const fs = require('fs');
const path = require('path');
const THREE = require('three');

function parseGLB(buf) {
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('не GLB');
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
  let off = 20 + jsonLen;
  if (off % 4) off += 4 - (off % 4);
  let bin = Buffer.alloc(0);
  if (off + 8 <= buf.length) {
    const binLen = buf.readUInt32LE(off);
    bin = buf.slice(off + 8, off + 8 + binLen);
  }
  return { json, bin };
}
function buildGLB(json, bin) {
  let jbuf = Buffer.from(JSON.stringify(json), 'utf8');
  const jpad = (4 - (jbuf.length % 4)) % 4;
  if (jpad) jbuf = Buffer.concat([jbuf, Buffer.alloc(jpad, 0x20)]);
  const binPad = (4 - (bin.length % 4)) % 4;
  const total = 12 + 8 + jbuf.length + 8 + bin.length + binPad;
  const out = Buffer.alloc(total);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(total, 8);
  out.writeUInt32LE(jbuf.length, 12); out.writeUInt32LE(0x4e4f534a, 16);
  jbuf.copy(out, 20);
  let off = 20 + jbuf.length;
  out.writeUInt32LE(bin.length + binPad, off); out.writeUInt32LE(0x004e4942, off + 4);
  bin.copy(out, off + 8);
  if (binPad) out.fill(0, off + 8 + bin.length, off + 8 + bin.length + binPad);
  return out;
}

function accView(json, accIdx) {
  const acc = json.accessors[accIdx], bv = json.bufferViews[acc.bufferView];
  return { acc, bv };
}
function readAccF(json, bin, accIdx, n) {
  const { acc, bv } = accView(json, accIdx);
  const off = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const cnt = acc.count * n;
  const ct = acc.componentType;
  let arr;
  if (ct === 5126) arr = new Float32Array(bin.buffer, bin.byteOffset + off, cnt);
  else if (ct === 5123) { const u = new Uint16Array(bin.buffer, bin.byteOffset + off, cnt); arr = Float32Array.from(u); }
  else if (ct === 5125) { const u = new Uint32Array(bin.buffer, bin.byteOffset + off, cnt); arr = Float32Array.from(u); }
  else if (ct === 5121) { const u = new Uint8Array(bin.buffer, bin.byteOffset + off, cnt); arr = Float32Array.from(u); }
  else if (ct === 5122) { const u = new Int16Array(bin.buffer, bin.byteOffset + off, cnt); arr = Float32Array.from(u); }
  else throw new Error('componentType ' + ct);
  return new Float32Array(arr);
}
function readIdx(json, bin, prim) {
  const { acc, bv } = accView(json, bin ? prim.indices : prim.indices);
  const off = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  if (acc.componentType === 5123) return new Uint32Array(new Uint16Array(bin.buffer, bin.byteOffset + off, acc.count));
  if (acc.componentType === 5125) return new Uint32Array(bin.buffer, bin.byteOffset + off, acc.count);
  throw new Error('idx type ' + acc.componentType);
}
function meshNodesList(json) {
  const out = [];
  const scene = json.scenes[json.scene || 0];
  const walk = (ni) => {
    const nd = json.nodes[ni];
    out.push({ nodeIdx: ni, name: nd.name || `node${ni}`, meshIdx: nd.mesh });
    if (nd.children) for (const c of nd.children) walk(c);
  };
  for (const r of scene.nodes) walk(r);
  return out.filter(e => e.meshIdx !== undefined && e.meshIdx !== null);
}
function nodeWorldMatrix(json, nodeIdx) {
  const parents = new Map();
  const walk = (ni) => { const nd = json.nodes[ni]; if (nd.children) for (const c of nd.children) { parents.set(c, ni); walk(c); } };
  const scene = json.scenes[json.scene || 0];
  for (const r of scene.nodes) { parents.set(r, -1); walk(r); }
  const chain = [];
  let cur = nodeIdx;
  while (cur !== undefined && cur !== -1) { chain.unshift(cur); cur = parents.get(cur); }
  let M = new THREE.Matrix4();
  for (const ni of chain) {
    const nd = json.nodes[ni];
    const local = new THREE.Matrix4();
    if (nd.matrix) local.fromArray(nd.matrix);
    else {
      const t = new THREE.Vector3(...(nd.translation || [0, 0, 0]));
      const q = new THREE.Quaternion(...(nd.rotation || [0, 0, 0, 1]));
      const s = new THREE.Vector3(...(nd.scale || [1, 1, 1]));
      local.compose(t, q, s);
    }
    M = M.clone().multiply(local);
  }
  return M;
}
function bakeNodeTransforms(json, bin) {
  for (const e of meshNodesList(json)) {
    const M = nodeWorldMatrix(json, e.nodeIdx);
    const isIdentity = M.elements.every((v, i) => Math.abs(v - [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1][i]) < 1e-9);
    if (isIdentity) continue;
    for (const prim of json.meshes[e.meshIdx].primitives) {
      const pos = readAccF(json, bin, prim.attributes.POSITION, 3);
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.length; i += 3) { v.set(pos[i], pos[i+1], pos[i+2]).applyMatrix4(M); pos[i]=v.x; pos[i+1]=v.y; pos[i+2]=v.z; }
      patchAcc(json, bin, prim.attributes.POSITION, pos);
      if (prim.attributes.NORMAL !== undefined) {
        const nrm = readAccF(json, bin, prim.attributes.NORMAL, 3);
        const nm = new THREE.Matrix3().getNormalMatrix(M);
        const n = new THREE.Vector3();
        for (let i = 0; i < nrm.length; i += 3) { n.set(nrm[i],nrm[i+1],nrm[i+2]).applyMatrix3(nm).normalize(); nrm[i]=n.x; nrm[i+1]=n.y; nrm[i+2]=n.z; }
        patchAcc(json, bin, prim.attributes.NORMAL, nrm);
      }
    }
    const nd = json.nodes[e.nodeIdx];
    delete nd.matrix; delete nd.translation; delete nd.rotation; delete nd.scale;
  }
  return { json, bin };
}
function patchAcc(json, bin, accIdx, f32) {
  const { acc, bv } = accView(json, accIdx);
  const off = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  new Float32Array(bin.buffer, bin.byteOffset + off, f32.length).set(f32);
}
function applyOrient(json, bin, M) {
  const m4 = new THREE.Matrix4().fromArray(M);
  const nm = new THREE.Matrix3().getNormalMatrix(m4);
  for (const e of meshNodesList(json)) {
    for (const prim of json.meshes[e.meshIdx].primitives) {
      const pos = readAccF(json, bin, prim.attributes.POSITION, 3);
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.length; i += 3) { v.set(pos[i],pos[i+1],pos[i+2]).applyMatrix4(m4); pos[i]=v.x; pos[i+1]=v.y; pos[i+2]=v.z; }
      patchAcc(json, bin, prim.attributes.POSITION, pos);
      if (prim.attributes.NORMAL !== undefined) {
        const nrm = readAccF(json, bin, prim.attributes.NORMAL, 3);
        const n = new THREE.Vector3();
        for (let i = 0; i < nrm.length; i += 3) { n.set(nrm[i],nrm[i+1],nrm[i+2]).applyMatrix3(nm).normalize(); nrm[i]=n.x; nrm[i+1]=n.y; nrm[i+2]=n.z; }
        patchAcc(json, bin, prim.attributes.NORMAL, nrm);
      }
    }
  }
  return { json, bin };
}
function scanBBox(json, bin) {
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const e of meshNodesList(json)) {
    for (const prim of json.meshes[e.meshIdx].primitives) {
      const arr = readAccF(json, bin, prim.attributes.POSITION, 3);
      for (let i = 0; i < arr.length; i += 3) for (let d = 0; d < 3; d++) {
        if (arr[i + d] < mn[d]) mn[d] = arr[i + d];
        if (arr[i + d] > mx[d]) mx[d] = arr[i + d];
      }
    }
  }
  return { min: mn, max: mx };
}
// нормировка: v → (v-center)*s, где center=[cx,minY,cz]: центр XZ=0, minY→0
function applyScaleShift(json, bin, s, shift) {
  for (const e of meshNodesList(json)) {
    for (const prim of json.meshes[e.meshIdx].primitives) {
      const pos = readAccF(json, bin, prim.attributes.POSITION, 3);
      for (let i = 0; i < pos.length; i += 3) {
        pos[i] = pos[i] * s - shift[0];
        pos[i+1] = pos[i+1] * s - shift[1];
        pos[i+2] = pos[i+2] * s - shift[2];
      }
      patchAcc(json, bin, prim.attributes.POSITION, pos);
    }
  }
  return { json, bin };
}

module.exports = { parseGLB, buildGLB, readAccF, readIdx, meshNodesList, nodeWorldMatrix, bakeNodeTransforms, applyOrient, scanBBox, applyScaleShift, patchAcc, THREE };
