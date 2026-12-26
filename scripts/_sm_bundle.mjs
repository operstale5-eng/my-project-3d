// src/lib/game/staticmerge.ts
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
var CH = 320;
function matSignature(mat) {
  const any = mat;
  const parts = [mat.type];
  if (any.color) parts.push("c" + any.color.getHexString());
  if (any.map) parts.push("map" + any.map.uuid);
  if (any.transparent) parts.push("tr");
  if (any.opacity !== void 0 && any.opacity !== 1) parts.push("o" + any.opacity);
  if (any.side !== THREE.FrontSide) parts.push("s" + any.side);
  if (any.alphaTest) parts.push("at" + any.alphaTest);
  if (any.fog === false) parts.push("nf");
  if (any.emissive && any.emissive.getHex() !== 0) parts.push("em");
  if (any.depthWrite === false) parts.push("dw0");
  if (any.blending !== THREE.NormalBlending) parts.push("bl");
  return parts.join("|");
}
function canVertexColor(mat) {
  const any = mat;
  if (mat.type !== "MeshLambertMaterial" && mat.type !== "MeshBasicMaterial") return false;
  if (any.map || any.alphaMap) return false;
  if (mat.transparent || mat.opacity !== void 0 && mat.opacity !== 1) return false;
  if (mat.vertexColors) return false;
  if (mat.blending !== THREE.NormalBlending || !mat.depthWrite) return false;
  if (mat.side !== THREE.FrontSide) return false;
  if (mat.alphaTest) return false;
  if (any.polygonOffset) return false;
  if (any.fog === false) return false;
  if (any.emissive && any.emissive.getHex() !== 0) return false;
  if (!(any.color instanceof THREE.Color)) return false;
  return true;
}
function mergeStaticGroup(root) {
  root.updateMatrixWorld(true);
  const buckets = /* @__PURE__ */ new Map();
  const vcLambert = new THREE.MeshLambertMaterial({ vertexColors: true });
  const vcBasic = new THREE.MeshBasicMaterial({ vertexColors: true });
  const remove = [];
  const inst = new THREE.Matrix4();
  const world = new THREE.Matrix4();
  const add = (src, geo) => {
    const n = geo.attributes.position.count;
    if (!geo.index) geo.setIndex(Array.from({ length: n }, (_, i) => i));
    if (!geo.attributes.uv) geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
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
      geo.setAttribute("color", new THREE.BufferAttribute(arr, 3));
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
        const mesh2 = new THREE.Mesh(g, b.mat);
        mesh2.castShadow = b.cast;
        mesh2.receiveShadow = b.recv;
        mesh2.matrixAutoUpdate = false;
        out.push(mesh2);
      }
      continue;
    }
    const mesh = new THREE.Mesh(merged, b.mat);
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
export {
  mergeStaticGroup
};
