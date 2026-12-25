// src/lib/game/weapons3d.ts
import * as THREE3 from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// src/lib/game/gltfLoaders.ts
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
var GLTFSpecGlossExtension = class {
  constructor(parser) {
    this.parser = parser;
    this.name = "KHR_materials_pbrSpecularGlossiness";
  }
  /** spec-gloss ложится на стандартный PBR-материал (глянец в
   *  glossinessFactor ниже; MeshPhysicalMaterial не нужен) */
  getMaterialType() {
    return THREE.MeshStandardMaterial;
  }
  extendMaterialParams(materialIndex, params) {
    const parser = this.parser;
    const materialDef = parser.json.materials[materialIndex];
    if (!materialDef.extensions || !materialDef.extensions[this.name]) return Promise.resolve([]);
    const pending = [];
    const extensionDef = materialDef.extensions[this.name];
    if (extensionDef.diffuseFactor) {
      const f = extensionDef.diffuseFactor;
      const color = params.color;
      if (color && Array.isArray(f)) {
        color.r = f[0];
        color.g = f[1];
        color.b = f[2];
        params.opacity = f[3];
      }
    }
    if (extensionDef.diffuseTexture) {
      pending.push(
        parser.assignTexture(params, "map", extensionDef.diffuseTexture, THREE.SRGBColorSpace)
      );
    }
    if (extensionDef.specularGlossinessTexture) {
      pending.push(
        parser.assignTexture(params, "glossinessMap", extensionDef.specularGlossinessTexture)
      );
    }
    if (extensionDef.glossinessFactor !== void 0) {
      params.roughness = 1 - extensionDef.glossinessFactor;
    }
    params.metalness = 0;
    return Promise.all(pending);
  }
};
var dracoLoader = null;
var sharedLoader = null;
var DRACO_PATH = "/models/draco/gltf/";
function getGLTFLoader() {
  if (!sharedLoader) {
    ;
    globalThis.__getGLTFLoader = getGLTFLoader;
    sharedLoader = new GLTFLoader();
    try {
      dracoLoader = new DRACOLoader();
      dracoLoader.setDecoderPath(DRACO_PATH);
      sharedLoader.setDRACOLoader(dracoLoader);
    } catch {
    }
    try {
      sharedLoader.setMeshoptDecoder(MeshoptDecoder);
    } catch {
    }
    sharedLoader.register((parser) => new GLTFSpecGlossExtension(parser));
  }
  return sharedLoader;
}

// src/lib/game/weapons3d.ts
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

// src/lib/game/textures.ts
import * as THREE2 from "three";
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
  const t = new THREE2.CanvasTexture(cv);
  t.wrapS = THREE2.RepeatWrapping;
  t.wrapT = THREE2.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}
var gunWoodTexLight = null;
var gunWoodTexDark = null;
function makeGunWoodTexture(dark) {
  const cached = dark ? gunWoodTexDark : gunWoodTexLight;
  if (cached) return cached;
  const [cv, g] = makeCanvas(256);
  const base = dark ? 176 : 214;
  g.fillStyle = `rgb(${base},${Math.round(base * 0.96)},${Math.round(base * 0.9)})`;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 7; i++) {
    const y = rnd(0, 256);
    const h = rnd(18, 60);
    const d = Math.round(rnd(-26, 22));
    const v = Math.max(90, base + d);
    g.fillStyle = `rgba(${v},${Math.round(v * 0.94)},${Math.round(v * 0.85)},${rnd(0.25, 0.5).toFixed(2)})`;
    g.fillRect(0, y, 256, h);
  }
  for (let i = 0; i < 46; i++) {
    const y = rnd(0, 256);
    const lw = rnd(0.6, 1.8);
    const a = rnd(0.08, 0.26);
    const light = Math.random() < 0.4;
    g.strokeStyle = light ? `rgba(255,235,205,${a.toFixed(2)})` : `rgba(60,32,12,${(a * 1.35).toFixed(2)})`;
    g.lineWidth = lw;
    const bend = rnd(-9, 9);
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(64, y + bend * 0.5, 176, y - bend * 0.6, 256, y + bend * 0.3);
    g.stroke();
  }
  const knots = Math.random() < 0.75 ? Math.random() < 0.3 ? 2 : 1 : 0;
  for (let k = 0; k < knots; k++) {
    const kx = rnd(40, 216), ky = rnd(40, 216);
    g.lineWidth = 1;
    for (let r = 5; r >= 1; r--) {
      g.strokeStyle = `rgba(70,40,16,${(0.1 + (5 - r) * 0.055).toFixed(2)})`;
      g.beginPath();
      g.ellipse(kx, ky, r * 2.4, r * 1.5, 0, 0, Math.PI * 2);
      g.stroke();
    }
    g.fillStyle = "rgba(52,26,10,0.55)";
    g.beginPath();
    g.ellipse(kx, ky, 2.6, 1.9, rnd(0, 3), 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(50,28,12,${rnd(0.1, 0.26).toFixed(2)})`;
    g.fillRect(rnd(0, 248), rnd(0, 254), rnd(2, 7), rnd(0.6, 1.4));
  }
  const vg = g.createLinearGradient(0, 0, 0, 256);
  vg.addColorStop(0, "rgba(0,0,0,0.10)");
  vg.addColorStop(0.5, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,0.10)");
  g.fillStyle = vg;
  g.fillRect(0, 0, 256, 256);
  const t = toTexture(cv, 8);
  if (dark) gunWoodTexDark = t;
  else gunWoodTexLight = t;
  return t;
}
var texLoader = new THREE2.TextureLoader();

// src/lib/game/weapons3d.ts
var matCache = /* @__PURE__ */ new Map();
function M(color, metalness = 0.15, roughness = 0.72) {
  const key = color * 1e3 + Math.round(metalness * 100) + Math.round(roughness * 100) * 1e5;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE3.MeshStandardMaterial({ color, metalness, roughness });
    matCache.set(key, m);
  }
  return m;
}
function mkWoodMat(dark) {
  if (typeof document === "undefined") {
    return new THREE3.MeshStandardMaterial({ color: dark ? 6044190 : 8014374, metalness: 0.03, roughness: 0.58 });
  }
  return new THREE3.MeshStandardMaterial({
    color: dark ? 6044190 : 8014374,
    map: makeGunWoodTexture(dark),
    metalness: 0.03,
    roughness: dark ? 0.6 : 0.55
  });
}
var _woodM = null;
var _woodDarkM = null;
var MAT = {
  gunmetal: M(2763822, 0.55, 0.42),
  // воронёная сталь
  steel: M(4408906, 0.6, 0.38),
  // светлый металл
  polymer: M(3158838, 0.06, 0.82),
  // полимер чёрный
  polymerTan: M(9075292, 0.06, 0.8),
  // полимер песочный
  get wood() {
    return _woodM ??= mkWoodMat(false);
  },
  get woodDark() {
    return _woodDarkM ??= mkWoodMat(true);
  },
  brass: M(10124346, 0.7, 0.35),
  // латунь/патроны
  glass: M(1718876, 0.5, 0.18),
  // оптика
  rubber: M(1842204, 0, 0.9),
  // резина
  olive: M(4870720, 0.12, 0.7),
  // оливковый полимер
  oliveDark: M(3751983, 0.12, 0.72)
  // тёмный олива
};
function box(parent, mat, w, h, d, x, y, z, rot) {
  const m = new THREE3.Mesh(new THREE3.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  if (rot) {
    m.rotation.set(rot[0] ?? 0, rot[1] ?? 0, rot[2] ?? 0);
  }
  parent.add(m);
  return m;
}
function cyl(parent, mat, r, len, x, y, z, axis = "z", seg = 8) {
  const m = new THREE3.Mesh(new THREE3.CylinderGeometry(r, r, len, seg), mat);
  if (axis === "z") m.rotation.x = Math.PI / 2;
  else if (axis === "x") m.rotation.z = Math.PI / 2;
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
function addFlash(g, z) {
  const fm = new THREE3.MeshBasicMaterial({ color: 16763989, transparent: true, opacity: 0, depthWrite: false });
  const flash = new THREE3.Mesh(new THREE3.SphereGeometry(0.05, 6, 4), fm);
  flash.position.set(0, 0, z);
  flash.name = "flash";
  g.add(flash);
  return flash;
}
function buildM416() {
  const g = new THREE3.Group();
  box(g, MAT.gunmetal, 0.058, 0.062, 0.3, 0, 0.02, 0.02);
  box(g, MAT.polymer, 0.054, 0.045, 0.17, 0, -0.032, 0.05);
  for (let i = 0; i < 7; i++) box(g, MAT.steel, 0.03, 0.012, 0.02, 0, 0.058, -0.1 + i * 0.045);
  box(g, MAT.polymer, 0.05, 0.056, 0.3, 0, 0.02, -0.26);
  for (let i = 0; i < 6; i++) box(g, MAT.polymer, 0.052, 0.01, 0.02, 0, 0.05, -0.36 + i * 0.05);
  cyl(g, MAT.steel, 0.011, 0.26, 0, 0.02, -0.52);
  cyl(g, MAT.gunmetal, 0.016, 0.07, 0, 0.02, -0.66);
  box(g, MAT.gunmetal, 0.012, 0.045, 0.012, 0, 0.055, -0.6);
  box(g, MAT.gunmetal, 0.03, 0.01, 0.012, 0, 0.075, -0.6);
  box(g, MAT.polymer, 0.042, 0.11, 0.055, 0, -0.085, 0.115, [0.28, 0, 0]);
  box(g, MAT.polymerTan, 0.038, 0.1, 0.062, 0, -0.09, -0.02, [0.08, 0, 0]);
  box(g, MAT.polymerTan, 0.038, 0.08, 0.055, 0, -0.155, -5e-3, [0.25, 0, 0]);
  box(g, MAT.polymer, 0.03, 8e-3, 0.07, 0, -0.055, 0.03);
  box(g, MAT.polymer, 8e-3, 0.04, 8e-3, 0, -0.038, 0.06);
  cyl(g, MAT.polymer, 0.021, 0.16, 0, 5e-3, 0.22, "z");
  box(g, MAT.polymer, 0.05, 0.09, 0.06, 0, -0.01, 0.31);
  box(g, MAT.rubber, 0.052, 0.095, 0.015, 0, -0.01, 0.345);
  box(g, MAT.steel, 0.02, 0.015, 0.04, 0.035, 0.045, 0.15);
  cyl(g, MAT.gunmetal, 0.02, 0.05, 0, 0.085, -0.02, "z");
  box(g, MAT.gunmetal, 0.012, 0.03, 0.012, 0, 0.065, -0.02);
  addFlash(g, -0.7);
  return g;
}
function buildAKM() {
  const g = new THREE3.Group();
  box(g, MAT.gunmetal, 0.055, 0.06, 0.26, 0, 0.02, 0.03);
  box(g, MAT.steel, 0.05, 0.02, 0.26, 0, 0.055, 0.03);
  box(g, MAT.wood, 0.05, 0.055, 0.16, 0, 0.015, -0.17);
  cyl(g, MAT.steel, 0.012, 0.16, 0, 0.05, -0.17);
  cyl(g, MAT.steel, 0.011, 0.22, 0, 0.02, -0.38);
  cyl(g, MAT.gunmetal, 0.015, 0.05, 0, 0.02, -0.5);
  box(g, MAT.gunmetal, 0.032, 0.032, 0.02, 0, 0.02, -0.5);
  box(g, MAT.gunmetal, 0.012, 0.04, 0.012, 0, 0.05, -0.44);
  box(g, MAT.gunmetal, 0.034, 0.012, 0.012, 0, 0.07, -0.44);
  box(g, MAT.steel, 0.036, 0.07, 0.055, 0, -0.075, -0.03, [0.12, 0, 0]);
  box(g, MAT.steel, 0.036, 0.065, 0.05, 0, -0.125, -0.012, [0.34, 0, 0]);
  box(g, MAT.steel, 0.036, 0.05, 0.045, 0, -0.16, 0.015, [0.55, 0, 0]);
  box(g, MAT.woodDark, 0.04, 0.1, 0.05, 0, -0.075, 0.09, [0.3, 0, 0]);
  box(g, MAT.gunmetal, 0.028, 8e-3, 0.07, 0, -0.05, 0.02);
  box(g, MAT.gunmetal, 8e-3, 0.038, 8e-3, 0, -0.032, 0.05);
  box(g, MAT.wood, 0.045, 0.085, 0.24, 0, -0.03, 0.26, [0.14, 0, 0]);
  box(g, MAT.rubber, 0.05, 0.09, 0.02, 0, -0.045, 0.375);
  addFlash(g, -0.54);
  return g;
}
function buildKar98() {
  const g = new THREE3.Group();
  box(g, MAT.wood, 0.05, 0.075, 0.55, 0, -0.01, 0.16);
  box(g, MAT.wood, 0.048, 0.11, 0.16, 0, -0.045, 0.46, [0.1, 0, 0]);
  box(g, MAT.rubber, 0.05, 0.115, 0.018, 0, -0.05, 0.545);
  cyl(g, MAT.gunmetal, 0.012, 0.62, 0, 0.015, -0.3);
  cyl(g, MAT.gunmetal, 0.014, 0.03, 0, 0.015, -0.6);
  cyl(g, MAT.steel, 0.016, 0.09, 0.035, 0.02, 0.14, "z");
  const bolt = new THREE3.Mesh(new THREE3.CylinderGeometry(7e-3, 7e-3, 0.06, 6), MAT.steel);
  bolt.rotation.z = Math.PI / 2.6;
  bolt.position.set(0.055, 0.01, 0.12);
  g.add(bolt);
  box(g, MAT.gunmetal, 0.035, 0.05, 0.07, 0, -0.055, 0.03);
  cyl(g, MAT.gunmetal, 0.021, 0.22, 0, 0.085, 0.1, "z");
  cyl(g, MAT.gunmetal, 0.026, 0.03, 0, 0.085, 5e-3, "z");
  cyl(g, MAT.gunmetal, 0.026, 0.03, 0, 0.085, 0.19, "z");
  cyl(g, MAT.glass, 0.019, 8e-3, 0, 0.085, -8e-3, "z");
  cyl(g, MAT.glass, 0.024, 8e-3, 0, 0.085, 0.205, "z");
  box(g, MAT.gunmetal, 0.012, 0.03, 0.012, 0, 0.055, 0.06);
  box(g, MAT.gunmetal, 0.012, 0.03, 0.012, 0, 0.055, 0.15);
  box(g, MAT.gunmetal, 0.012, 0.035, 0.012, 0, 0.05, -0.545);
  addFlash(g, -0.63);
  return g;
}
function buildSKS() {
  const g = new THREE3.Group();
  box(g, MAT.wood, 0.05, 0.07, 0.5, 0, -5e-3, 0.14);
  box(g, MAT.wood, 0.048, 0.11, 0.15, 0, -0.04, 0.43, [0.1, 0, 0]);
  box(g, MAT.gunmetal, 0.05, 0.05, 0.12, 0, 0.02, -0.05);
  cyl(g, MAT.steel, 0.011, 0.5, 0, 0.012, -0.32);
  box(g, MAT.steel, 0.012, 0.02, 0.22, 0, -0.015, -0.42, [0, 0, 0]);
  cyl(g, MAT.steel, 0.011, 0.14, 0, 0.045, -0.16);
  box(g, MAT.gunmetal, 0.035, 0.055, 0.06, 0, -0.06, 0.02);
  box(g, MAT.woodDark, 0.04, 0.09, 0.05, 0, -0.07, 0.24, [0.25, 0, 0]);
  addFlash(g, -0.58);
  return g;
}
function buildUMP() {
  const g = new THREE3.Group();
  box(g, MAT.polymer, 0.055, 0.075, 0.34, 0, 0.01, -0.02);
  box(g, MAT.polymer, 0.05, 0.02, 0.3, 0, 0.052, -0.03);
  cyl(g, MAT.gunmetal, 0.012, 0.1, 0, 0.01, -0.24);
  cyl(g, MAT.steel, 8e-3, 0.18, -0.028, 0.03, 0.2, "z");
  cyl(g, MAT.steel, 8e-3, 0.18, 0.028, 0.03, 0.2, "z");
  box(g, MAT.polymer, 0.07, 0.075, 0.03, 0, 5e-3, 0.3);
  box(g, MAT.polymer, 0.032, 0.12, 0.05, 0, -0.075, -0.03);
  box(g, MAT.polymer, 0.04, 0.1, 0.05, 0, -0.08, 0.1, [0.25, 0, 0]);
  box(g, MAT.gunmetal, 0.01, 0.04, 0.01, 0, 0.06, -0.18);
  box(g, MAT.gunmetal, 0.03, 0.01, 0.01, 0, 0.075, -0.18);
  addFlash(g, -0.3);
  return g;
}
function buildUzi() {
  const g = new THREE3.Group();
  box(g, MAT.steel, 0.05, 0.08, 0.26, 0, 0.01, 0.02);
  cyl(g, MAT.gunmetal, 0.013, 0.07, 0, 0.015, -0.16);
  box(g, MAT.steel, 0.03, 0.16, 0.045, 0, -0.12, 0.05);
  box(g, MAT.polymer, 0.042, 0.09, 0.05, 0, -0.07, 0.05, [0.1, 0, 0]);
  box(g, MAT.steel, 0.02, 0.02, 0.09, 0, 0.058, -0.02);
  cyl(g, MAT.steel, 7e-3, 0.16, -0.02, 0.04, 0.19, "z");
  cyl(g, MAT.steel, 7e-3, 0.16, 0.02, 0.04, 0.19, "z");
  box(g, MAT.steel, 0.06, 0.05, 0.015, 0, 0.02, 0.27);
  addFlash(g, -0.21);
  return g;
}
function buildS686() {
  const g = new THREE3.Group();
  cyl(g, MAT.gunmetal, 0.013, 0.5, -0.014, 0.03, -0.2);
  cyl(g, MAT.gunmetal, 0.013, 0.5, 0.014, 0.03, -0.2);
  box(g, MAT.steel, 6e-3, 8e-3, 0.4, 0, 0.017, -0.2);
  box(g, MAT.steel, 0.05, 0.055, 0.1, 0, 5e-3, 0.08);
  box(g, MAT.wood, 0.045, 0.035, 0.22, 0, -0.012, -0.18);
  box(g, MAT.wood, 0.046, 0.075, 0.3, 0, -0.02, 0.28, [0.12, 0, 0]);
  box(g, MAT.rubber, 0.05, 0.09, 0.018, 0, -0.04, 0.43);
  box(g, MAT.steel, 0.03, 8e-3, 0.05, 0, -0.032, 0.1);
  addFlash(g, -0.46);
  return g;
}
function buildP92() {
  const g = new THREE3.Group();
  box(g, MAT.steel, 0.04, 0.045, 0.2, 0, 0.03, -0.03);
  box(g, MAT.gunmetal, 0.042, 0.02, 0.045, 0.021, 0.035, -0.02);
  box(g, MAT.polymer, 0.037, 0.035, 0.15, 0, 0, -0.01);
  cyl(g, MAT.gunmetal, 9e-3, 0.02, 0, 0.035, -0.135);
  box(g, MAT.polymer, 0.036, 0.1, 0.05, 0, -0.06, 0.06, [0.22, 0, 0]);
  box(g, MAT.polymer, 0.026, 6e-3, 0.045, 0, -0.028, 5e-3);
  box(g, MAT.polymer, 6e-3, 0.028, 6e-3, 0, -0.015, 0.028);
  box(g, MAT.steel, 0.012, 0.02, 0.012, 0, 0.045, 0.075, [0.5, 0, 0]);
  box(g, MAT.steel, 8e-3, 0.012, 8e-3, 0, 0.058, -0.115);
  box(g, MAT.steel, 0.02, 0.01, 8e-3, 0, 0.056, 0.055);
  addFlash(g, -0.15);
  return g;
}
function buildS1897() {
  const g = new THREE3.Group();
  cyl(g, MAT.gunmetal, 0.014, 0.56, 0, 0.035, -0.22);
  cyl(g, MAT.gunmetal, 0.011, 0.44, 0, 0.035 - 0.03, -0.18);
  cyl(g, MAT.steel, 0.013, 0.06, 0, 3e-3, -0.02);
  box(g, MAT.gunmetal, 0.05, 0.06, 0.14, 0, 0.02, 0.05);
  box(g, MAT.steel, 0.052, 0.03, 0.13, 0, 0.055, 0.05);
  box(g, MAT.wood, 0.052, 0.04, 0.16, 0, 5e-3, -0.2);
  for (let i = 0; i < 4; i++) box(g, MAT.woodDark, 0.055, 0.012, 0.02, 0, 5e-3, -0.27 + i * 0.045);
  box(g, MAT.wood, 0.045, 0.055, 0.16, 0, 0.01, 0.16);
  box(g, MAT.wood, 0.046, 0.08, 0.26, 0, -0.015, 0.32, [0.1, 0, 0]);
  box(g, MAT.rubber, 0.05, 0.095, 0.018, 0, -0.035, 0.46);
  box(g, MAT.steel, 0.03, 7e-3, 0.055, 0, -0.025, 0.07);
  box(g, MAT.steel, 0.03, 0.012, 0.012, 0, 0.05, 0.11, [0.5, 0, 0]);
  box(g, MAT.steel, 6e-3, 0.01, 0.5, 0, 0.052, -0.2);
  box(g, MAT.steel, 8e-3, 0.014, 8e-3, 0, 0.058, -0.48);
  addFlash(g, -0.52);
  return g;
}
function buildVoron() {
  const g = new THREE3.Group();
  box(g, MAT.gunmetal, 0.046, 0.052, 0.24, 0, 0.035, -0.04);
  box(g, MAT.steel, 0.048, 0.02, 0.05, 0.024, 0.038, -0.03);
  for (let i = 0; i < 5; i++) box(g, MAT.steel, 0.05, 6e-3, 0.012, 0, 0.062, 0.02 + i * 0.035);
  box(g, MAT.polymer, 0.042, 0.038, 0.17, 0, 0, -0.02);
  cyl(g, MAT.gunmetal, 0.011, 0.03, 0, 0.038, -0.165);
  box(g, MAT.gunmetal, 0.03, 0.012, 0.03, 0, 0.05, -0.16);
  box(g, MAT.gunmetal, 0.03, 0.012, 0.03, 0, 0.05, -0.125);
  box(g, MAT.polymer, 0.04, 0.115, 0.056, 0, -0.065, 0.07, [0.24, 0, 0]);
  box(g, MAT.polymerTan, 0.043, 0.09, 0.03, 0.022, -0.065, 0.075, [0.24, 0, 0]);
  box(g, MAT.polymerTan, 0.043, 0.09, 0.03, -0.022, -0.065, 0.075, [0.24, 0, 0]);
  box(g, MAT.steel, 0.036, 0.02, 0.04, 0, -0.125, 0.085);
  box(g, MAT.polymer, 0.03, 6e-3, 0.05, 0, -0.028, 0);
  box(g, MAT.polymer, 6e-3, 0.03, 6e-3, 0, -0.014, 0.025);
  box(g, MAT.steel, 9e-3, 0.014, 0.01, 0, 0.066, -0.15);
  box(g, MAT.steel, 3e-3, 0.01, 0.01, 0.011, 0.065, -0.15);
  box(g, MAT.steel, 3e-3, 0.01, 0.01, -0.011, 0.065, -0.15);
  box(g, MAT.steel, 0.022, 0.012, 8e-3, 0, 0.064, 0.065);
  addFlash(g, -0.19);
  return g;
}
function buildAWM() {
  const g = new THREE3.Group();
  box(g, MAT.oliveDark, 0.06, 0.075, 0.34, 0, 0.02, 0.06);
  cyl(g, MAT.gunmetal, 0.013, 0.72, 0, 0.02, -0.44);
  cyl(g, MAT.gunmetal, 0.022, 0.09, 0, 0.02, -0.83);
  box(g, MAT.gunmetal, 0.05, 0.03, 0.05, 0, 0.02, -0.85);
  cyl(g, MAT.olive, 0.026, 0.5, 0, 0.02, -0.28);
  for (let i = 0; i < 5; i++) box(g, MAT.oliveDark, 0.056, 8e-3, 0.05, 0, 0.02, -0.14 - i * 0.09);
  box(g, MAT.olive, 0.042, 0.115, 0.055, 0, -0.09, 0.16, [0.26, 0, 0]);
  box(g, MAT.oliveDark, 0.04, 0.11, 0.07, 0, -0.085, 0.03);
  box(g, MAT.gunmetal, 0.03, 8e-3, 0.07, 0, -0.062, 0.08);
  box(g, MAT.olive, 0.05, 0.095, 0.3, 0, -0.015, 0.4, [0.06, 0, 0]);
  box(g, MAT.oliveDark, 0.046, 0.045, 0.16, 0, 0.045, 0.36);
  box(g, MAT.rubber, 0.054, 0.115, 0.02, 0, -0.02, 0.56);
  const bolt = new THREE3.Mesh(new THREE3.CylinderGeometry(8e-3, 8e-3, 0.07, 6), MAT.steel);
  bolt.rotation.z = Math.PI / 2.4;
  bolt.position.set(0.055, 0.03, 0.14);
  g.add(bolt);
  cyl(g, MAT.gunmetal, 0.026, 0.3, 0, 0.1, 0.05, "z");
  cyl(g, MAT.gunmetal, 0.032, 0.045, 0, 0.1, -0.11, "z");
  cyl(g, MAT.gunmetal, 0.027, 0.04, 0, 0.1, 0.21, "z");
  cyl(g, MAT.glass, 0.028, 8e-3, 0, 0.1, -0.135, "z");
  cyl(g, MAT.glass, 0.023, 8e-3, 0, 0.1, 0.232, "z");
  box(g, MAT.gunmetal, 0.014, 0.045, 0.014, 0, 0.065, -0.02);
  box(g, MAT.gunmetal, 0.014, 0.045, 0.014, 0, 0.065, 0.12);
  cyl(g, MAT.gunmetal, 0.014, 0.02, 0.026, 0.1, 0.05, "x");
  box(g, MAT.gunmetal, 0.012, 0.02, 0.24, -0.022, -0.028, -0.3, [0, 0.35, 0.12]);
  box(g, MAT.gunmetal, 0.012, 0.02, 0.24, 0.022, -0.028, -0.3, [0, -0.35, -0.12]);
  addFlash(g, -0.89);
  return g;
}
function buildRPK() {
  const g = new THREE3.Group();
  box(g, MAT.gunmetal, 0.055, 0.06, 0.3, 0, 0.02, 0.06);
  box(g, MAT.steel, 0.05, 0.02, 0.3, 0, 0.055, 0.06);
  for (let i = 0; i < 5; i++) box(g, MAT.steel, 0.03, 0.012, 0.02, 0, 0.068, -0.04 + i * 0.045);
  cyl(g, MAT.steel, 0.013, 0.55, 0, 0.02, -0.45);
  cyl(g, MAT.steel, 0.016, 0.28, 0, 0.05, -0.25);
  cyl(g, MAT.gunmetal, 0.017, 0.09, 0, 0.02, -0.75);
  const drum = new THREE3.Mesh(new THREE3.CylinderGeometry(0.075, 0.075, 0.075, 14), MAT.polymerTan);
  drum.rotation.x = Math.PI / 2;
  drum.position.set(0, -0.105, -0.02);
  g.add(drum);
  box(g, MAT.gunmetal, 0.04, 0.04, 0.05, 0, -0.075, -0.02);
  box(g, MAT.polymer, 0.04, 0.1, 0.05, 0, -0.075, 0.12, [0.3, 0, 0]);
  box(g, MAT.gunmetal, 0.012, 0.018, 0.26, -0.022, -0.012, -0.42);
  box(g, MAT.gunmetal, 0.012, 0.018, 0.26, 0.022, -0.012, -0.42);
  box(g, MAT.polymer, 0.045, 0.08, 0.26, 0, -0.02, 0.33, [0.08, 0, 0]);
  box(g, MAT.rubber, 0.05, 0.09, 0.02, 0, -0.03, 0.47);
  box(g, MAT.gunmetal, 0.012, 0.04, 0.012, 0, 0.05, -0.68);
  box(g, MAT.gunmetal, 0.034, 0.012, 0.012, 0, 0.065, -0.68);
  addFlash(g, -0.8);
  return g;
}
function buildVSS() {
  const g = new THREE3.Group();
  box(g, MAT.gunmetal, 0.05, 0.06, 0.3, 0, 0.02, 0);
  box(g, MAT.wood, 0.05, 0.05, 0.16, 0, 0.012, -0.15);
  cyl(g, MAT.gunmetal, 0.024, 0.3, 0, 0.02, -0.38);
  for (let i = 0; i < 4; i++) box(g, MAT.steel, 0.052, 8e-3, 0.03, 0, 0.02, -0.28 - i * 0.06);
  box(g, MAT.polymer, 0.034, 0.1, 0.06, 0, -0.08, -0.01);
  box(g, MAT.woodDark, 0.04, 0.09, 0.05, 0, -0.07, 0.1, [0.3, 0, 0]);
  box(g, MAT.wood, 0.04, 0.07, 0.24, 0, -0.01, 0.3);
  box(g, MAT.wood, 0.04, 0.05, 0.06, 0, -0.06, 0.36);
  box(g, MAT.rubber, 0.045, 0.08, 0.018, 0, -0.02, 0.42);
  cyl(g, MAT.gunmetal, 0.018, 0.16, 0, 0.075, 0.05, "z");
  cyl(g, MAT.gunmetal, 0.022, 0.03, 0, 0.075, -0.045, "z");
  cyl(g, MAT.glass, 0.016, 8e-3, 0, 0.075, -0.062, "z");
  cyl(g, MAT.glass, 0.014, 8e-3, 0, 0.075, 0.132, "z");
  box(g, MAT.gunmetal, 0.012, 0.028, 0.012, 0, 0.052, 0.02);
  box(g, MAT.gunmetal, 0.012, 0.028, 0.012, 0, 0.052, 0.09);
  addFlash(g, -0.55);
  return g;
}
function buildBizon() {
  const g = new THREE3.Group();
  box(g, MAT.gunmetal, 0.05, 0.07, 0.3, 0, 0.02, 0.04);
  box(g, MAT.olive, 0.048, 0.056, 0.24, 0, 0.018, -0.18);
  cyl(g, MAT.steel, 0.011, 0.14, 0, 0.02, -0.35);
  cyl(g, MAT.gunmetal, 0.016, 0.05, 0, 0.02, -0.43);
  const drum = new THREE3.Mesh(new THREE3.CylinderGeometry(0.052, 0.052, 0.17, 14), MAT.oliveDark);
  drum.rotation.z = Math.PI / 2;
  drum.position.set(0, -0.055, -0.16);
  drum.castShadow = true;
  g.add(drum);
  box(g, MAT.oliveDark, 0.05, 0.05, 0.06, 0, -0.02, -0.07);
  box(g, MAT.gunmetal, 0.012, 0.04, 0.012, 0, 0.06, -0.3);
  for (let i = 0; i < 5; i++) box(g, MAT.steel, 0.028, 0.01, 0.018, 0, 0.062, -0.05 + i * 0.04);
  box(g, MAT.olive, 0.04, 0.1, 0.05, 0, -0.075, 0.11, [0.28, 0, 0]);
  box(g, MAT.gunmetal, 0.028, 8e-3, 0.07, 0, -0.05, 0.03);
  box(g, MAT.gunmetal, 8e-3, 0.038, 8e-3, 0, -0.032, 0.05);
  box(g, MAT.steel, 0.055, 0.05, 0.015, 0.033, 0.045, 0.25);
  box(g, MAT.olive, 0.05, 0.09, 0.05, 0.03, -5e-3, 0.29);
  box(g, MAT.rubber, 0.05, 0.08, 0.015, 0.03, -5e-3, 0.32);
  box(g, MAT.steel, 0.018, 0.014, 0.035, 0.032, 0.055, 0.1);
  addFlash(g, -0.47);
  return g;
}
function buildNagant() {
  const g = new THREE3.Group();
  box(g, MAT.steel, 0.03, 0.05, 0.13, 0, 0.03, 0.02);
  cyl(g, MAT.steel, 0.013, 0.16, 0, 0.035, -0.1);
  cyl(g, MAT.steel, 0.016, 0.035, 0, 0.035, -0.175);
  box(g, MAT.steel, 8e-3, 0.01, 0.15, 0, 0.058, -0.09);
  for (let i = 0; i < 4; i++) box(g, MAT.steel, 0.014, 8e-3, 0.012, 0, 0.062, -0.16 + i * 0.036);
  const drum = new THREE3.Mesh(new THREE3.CylinderGeometry(0.026, 0.026, 0.055, 12), MAT.gunmetal);
  drum.rotation.z = Math.PI / 2;
  drum.position.set(0, 0.03, -0.02);
  drum.castShadow = true;
  g.add(drum);
  for (const zz of [-0.043, 3e-3]) {
    const ring = new THREE3.Mesh(new THREE3.CylinderGeometry(0.0275, 0.0275, 8e-3, 12), MAT.steel);
    ring.rotation.z = Math.PI / 2;
    ring.position.set(0, 0.03, zz);
    g.add(ring);
  }
  box(g, MAT.gunmetal, 0.012, 0.025, 0.02, 0, 0.055, 0.055, [0.5, 0, 0]);
  box(g, MAT.gunmetal, 8e-3, 0.018, 0.01, 0, 0.052, -0.185);
  box(g, MAT.wood, 0.034, 0.095, 0.05, 0, -0.05, 0.065, [0.38, 0, 0]);
  box(g, MAT.woodDark, 0.036, 0.02, 0.052, 0, -0.09, 0.05, [0.38, 0, 0]);
  box(g, MAT.steel, 0.024, 6e-3, 0.05, 0, -0.012, 0.02);
  box(g, MAT.steel, 6e-3, 0.028, 6e-3, 0, -0.025, 0.045);
  addFlash(g, -0.2);
  return g;
}
function buildSaiga12() {
  const g = new THREE3.Group();
  box(g, MAT.gunmetal, 0.06, 0.065, 0.28, 0, 0.02, 0.05);
  box(g, MAT.steel, 0.055, 0.02, 0.28, 0, 0.058, 0.05);
  for (let i = 0; i < 3; i++) box(g, MAT.gunmetal, 0.058, 5e-3, 0.02, 0, 0.069, -0.02 + i * 0.09);
  cyl(g, MAT.steel, 0.014, 0.34, 0, 0.025, -0.36);
  cyl(g, MAT.gunmetal, 0.019, 0.07, 0, 0.025, -0.52);
  box(g, MAT.gunmetal, 0.038, 0.038, 0.022, 0, 0.025, -0.545);
  cyl(g, MAT.steel, 0.013, 0.2, 0, 0.055, -0.24);
  box(g, MAT.gunmetal, 0.03, 0.03, 0.06, 0, 0.055, -0.13);
  box(g, MAT.polymer, 0.055, 0.05, 0.19, 0, 0.012, -0.22);
  for (let i = 0; i < 4; i++) box(g, MAT.polymerTan, 0.058, 0.01, 0.016, 0, 0.012, -0.3 + i * 0.05);
  box(g, MAT.gunmetal, 0.013, 0.04, 0.013, 0, 0.062, -0.47);
  box(g, MAT.gunmetal, 0.036, 0.012, 0.012, 0, 0.082, -0.47);
  box(g, MAT.steel, 8e-3, 0.012, 0.42, 0, 0.062, -0.25);
  box(g, MAT.steel, 0.042, 0.085, 0.075, 0, -0.075, -0.025, [0.1, 0, 0]);
  box(g, MAT.steel, 0.042, 0.07, 0.07, 0, -0.135, -5e-3, [0.28, 0, 0]);
  box(g, MAT.gunmetal, 0.045, 0.018, 0.075, 0, -0.175, 0.012, [0.28, 0, 0]);
  box(g, MAT.brass, 0.02, 0.02, 0.05, 0.03, 0.03, -0.03);
  box(g, MAT.polymer, 0.042, 0.105, 0.055, 0, -0.075, 0.11, [0.28, 0, 0]);
  box(g, MAT.polymerTan, 0.045, 0.085, 0.03, 0.023, -0.075, 0.115, [0.28, 0, 0]);
  box(g, MAT.polymerTan, 0.045, 0.085, 0.03, -0.023, -0.075, 0.115, [0.28, 0, 0]);
  box(g, MAT.gunmetal, 0.03, 8e-3, 0.085, 0, -0.055, 0.02);
  box(g, MAT.gunmetal, 8e-3, 0.042, 8e-3, 0, -0.035, 0.055);
  box(g, MAT.polymer, 0.048, 0.09, 0.1, 0, 5e-3, 0.2, [0.1, 0, 0]);
  box(g, MAT.polymer, 0.048, 0.06, 0.16, 0, -0.045, 0.33, [0.1, 0, 0]);
  box(g, MAT.polymer, 0.048, 0.025, 0.16, 0, 0.045, 0.33, [0.1, 0, 0]);
  box(g, MAT.rubber, 0.05, 0.1, 0.02, 0, -0.01, 0.415);
  box(g, MAT.gunmetal, 0.01, 0.03, 0.012, 0.03, -0.03, 0.18);
  addFlash(g, -0.585);
  return g;
}
function buildSVD() {
  const g = new THREE3.Group();
  box(g, MAT.gunmetal, 0.052, 0.065, 0.24, 0, 0.02, 0.06);
  box(g, MAT.steel, 0.048, 0.02, 0.24, 0, 0.062, 0.06);
  box(g, MAT.wood, 0.048, 0.055, 0.3, 0, 0.012, -0.19);
  for (let i = 0; i < 3; i++) box(g, MAT.woodDark, 0.05, 0.012, 0.05, 0, 0.012, -0.28 + i * 0.09);
  cyl(g, MAT.steel, 0.012, 0.24, 0, 0.048, -0.22);
  cyl(g, MAT.gunmetal, 0.011, 0.4, 0, 0.012, -0.5);
  cyl(g, MAT.gunmetal, 0.016, 0.075, 0, 0.012, -0.72);
  for (let i = 0; i < 3; i++) box(g, MAT.steel, 0.036, 8e-3, 0.012, 0, 0.012 + (i - 1) * 0.014, -0.72);
  box(g, MAT.gunmetal, 0.012, 0.045, 0.012, 0, 0.062, -0.35);
  box(g, MAT.wood, 0.04, 0.1, 0.055, 0, -0.075, 0.145, [0.35, 0, 0]);
  box(g, MAT.woodDark, 0.03, 0.05, 0.02, 0, -0.045, 0.125);
  box(g, MAT.steel, 0.036, 0.075, 0.058, 0, -0.075, -0.025, [0.15, 0, 0]);
  box(g, MAT.steel, 0.036, 0.065, 0.05, 0, -0.135, -5e-3, [0.42, 0, 0]);
  box(g, MAT.gunmetal, 0.028, 8e-3, 0.075, 0, -0.05, 0.045);
  box(g, MAT.gunmetal, 8e-3, 0.04, 8e-3, 0, -0.032, 0.075);
  box(g, MAT.wood, 0.045, 0.075, 0.3, 0, 0.01, 0.34);
  box(g, MAT.wood, 0.045, 0.055, 0.3, 0, -0.055, 0.34);
  box(g, MAT.rubber, 0.052, 0.115, 0.025, 0, -0.015, 0.5);
  box(g, MAT.rubber, 0.02, 0.03, 0.14, -0.033, 0.045, 0.4);
  cyl(g, MAT.gunmetal, 0.019, 0.2, 0, 0.082, 0.09, "z");
  cyl(g, MAT.gunmetal, 0.024, 0.035, 0, 0.082, -5e-3, "z");
  cyl(g, MAT.gunmetal, 0.021, 0.03, 0, 0.082, 0.185, "z");
  cyl(g, MAT.glass, 0.017, 8e-3, 0, 0.082, -0.02, "z");
  cyl(g, MAT.glass, 0.018, 8e-3, 0, 0.082, 0.198, "z");
  box(g, MAT.gunmetal, 0.022, 0.022, 0.05, 0.028, 0.082, 0.13);
  box(g, MAT.gunmetal, 0.012, 0.032, 0.012, 0, 0.052, 0.05);
  box(g, MAT.gunmetal, 0.012, 0.032, 0.012, 0, 0.052, 0.14);
  box(g, MAT.steel, 0.02, 0.014, 0.045, 0.034, 0.045, 0.13);
  addFlash(g, -0.77);
  return g;
}
function buildVAL() {
  const g = new THREE3.Group();
  box(g, MAT.gunmetal, 0.05, 0.062, 0.26, 0, 0.02, 0.05);
  box(g, MAT.gunmetal, 0.052, 0.03, 0.08, 0, -0.012, -0.02);
  cyl(g, MAT.gunmetal, 0.023, 0.24, 0, 0.02, -0.29);
  for (let i = 0; i < 3; i++) box(g, MAT.steel, 0.05, 8e-3, 0.028, 0, 0.02, -0.21 - i * 0.055);
  box(g, MAT.gunmetal, 0.014, 0.042, 0.02, 0, 0.052, -0.38);
  box(g, MAT.gunmetal, 8e-3, 0.02, 8e-3, 0, 0.08, -0.38);
  box(g, MAT.polymer, 0.04, 0.07, 0.05, 0, -0.05, -0.13, [0.35, 0, 0]);
  box(g, MAT.polymer, 0.036, 0.13, 0.062, 0, -0.105, 0, [0.1, 0, 0]);
  box(g, MAT.polymerTan, 0.038, 0.025, 0.065, 0, -0.175, 8e-3);
  box(g, MAT.polymer, 0.042, 0.1, 0.05, 0, -0.075, 0.115, [0.3, 0, 0]);
  box(g, MAT.gunmetal, 0.028, 8e-3, 0.08, 0, -0.032, 0.04);
  box(g, MAT.gunmetal, 8e-3, 0.036, 8e-3, 0, -0.016, 0.07);
  cyl(g, MAT.steel, 0.016, 0.18, 0, 0.015, 0.26, "z");
  box(g, MAT.steel, 0.012, 0.045, 0.012, 0, 0.03, 0.3);
  box(g, MAT.steel, 0.012, 0.045, 0.012, 0, -0.02, 0.3);
  box(g, MAT.steel, 0.014, 0.09, 0.014, 0, 5e-3, 0.36);
  box(g, MAT.rubber, 0.045, 0.095, 0.02, 0, 0, 0.375);
  box(g, MAT.steel, 0.01, 0.03, 0.16, -0.032, 0.02, 0.1);
  box(g, MAT.steel, 0.02, 0.014, 0.04, 0.034, 0.045, 0.1);
  addFlash(g, -0.43);
  return g;
}
function buildRPG7() {
  const g = new THREE3.Group();
  cyl(g, MAT.gunmetal, 0.045, 0.72, 0, 0.02, -0.16);
  cyl(g, MAT.gunmetal, 0.048, 0.34, 0, 0.02, 0.28);
  const bell = new THREE3.Mesh(new THREE3.CylinderGeometry(0.045, 0.075, 0.16, 12), MAT.gunmetal);
  bell.rotation.x = Math.PI / 2;
  bell.position.set(0, 0.02, 0.52);
  g.add(bell);
  cyl(g, MAT.wood, 0.052, 0.22, 0, 0.02, -0.02);
  cyl(g, MAT.woodDark, 0.053, 0.05, 0, 0.02, -0.15);
  const rocket = new THREE3.Mesh(new THREE3.ConeGeometry(0.038, 0.19, 10), MAT.olive);
  rocket.rotation.x = -Math.PI / 2;
  rocket.position.set(0, 0.02, -0.6);
  g.add(rocket);
  cyl(g, MAT.olive, 0.028, 0.16, 0, 0.02, -0.44);
  cyl(g, MAT.oliveDark, 0.03, 0.06, 0, 0.02, -0.34);
  for (let i = 0; i < 4; i++) {
    const fin = new THREE3.Mesh(new THREE3.BoxGeometry(8e-3, 0.05, 0.09), MAT.oliveDark);
    const a = i / 4 * Math.PI * 2;
    fin.position.set(Math.cos(a) * 0.032, 0.02 + Math.sin(a) * 0.032, -0.37);
    fin.rotation.z = a;
    g.add(fin);
  }
  box(g, MAT.gunmetal, 0.014, 0.05, 0.03, 0, 0.075, -0.28);
  cyl(g, MAT.gunmetal, 0.026, 0.09, 0.028, 0.075, 0.12, "z");
  cyl(g, MAT.glass, 0.022, 8e-3, 0.028, 0.075, 0.075, "z");
  box(g, MAT.gunmetal, 0.012, 0.09, 0.02, 0.028, 0.03, 0.12);
  box(g, MAT.woodDark, 0.04, 0.11, 0.055, 0, -0.075, -0.06, [0.2, 0, 0]);
  box(g, MAT.wood, 0.038, 0.1, 0.045, 0, -0.07, -0.28, [0.45, 0, 0]);
  box(g, MAT.rubber, 0.09, 0.11, 0.05, 0, 0.02, 0.61);
  box(g, MAT.steel, 0.02, 0.03, 0.02, 0.05, 0.02, 0.1);
  addFlash(g, -0.55);
  return g;
}
function buildAKS74U() {
  const g = new THREE3.Group();
  box(g, MAT.gunmetal, 0.05, 0.06, 0.24, 0, 0.02, 0.06);
  box(g, MAT.gunmetal, 0.052, 0.014, 0.22, 0, 0.055, 0.05);
  cyl(g, MAT.gunmetal, 0.014, 0.09, 0, 0.02, -0.155);
  const brake = new THREE3.Mesh(new THREE3.CylinderGeometry(0.02, 0.03, 0.09, 10), MAT.gunmetal);
  brake.rotation.x = Math.PI / 2;
  brake.position.set(0, 0.02, -0.245);
  g.add(brake);
  for (const oz of [-0.26, -0.225]) for (const oy of [0.033, 7e-3]) {
    box(g, MAT.steel, 0.012, 8e-3, 0.014, 0, oy, oz);
  }
  box(g, MAT.gunmetal, 0.014, 0.038, 0.02, 0, 0.058, -0.235);
  box(g, MAT.gunmetal, 0.03, 8e-3, 0.02, 0, 0.082, -0.235);
  box(g, MAT.gunmetal, 0.03, 0.03, 0.05, 0, 0.05, -0.13);
  cyl(g, MAT.gunmetal, 9e-3, 0.1, 0, 0.05, -0.05);
  box(g, MAT.wood, 0.044, 0.036, 0.1, 0, 0.028, -0.115);
  box(g, MAT.polymerTan, 0.03, 0.075, 0.055, 0, -0.055, -0.02, [0.12, 0, 0]);
  box(g, MAT.polymerTan, 0.03, 0.075, 0.05, 0, -0.115, 0.012, [0.3, 0, 0]);
  box(g, MAT.polymerTan, 0.032, 0.03, 0.052, 0, -0.168, 0.048);
  box(g, MAT.gunmetal, 0.044, 0.026, 0.06, 0, -0.012, -0.015);
  box(g, MAT.polymer, 0.042, 0.1, 0.05, 0, -0.07, 0.105, [0.28, 0, 0]);
  box(g, MAT.gunmetal, 0.028, 8e-3, 0.075, 0, -0.03, 0.04);
  box(g, MAT.gunmetal, 8e-3, 0.034, 8e-3, 0, -0.015, 0.07);
  box(g, MAT.steel, 0.014, 0.02, 0.05, 0.032, 0.045, 0.1);
  box(g, MAT.steel, 0.012, 0.05, 0.2, -0.033, 0.015, 0.13);
  box(g, MAT.steel, 0.012, 0.012, 0.05, -0.033, -8e-3, 0.22);
  box(g, MAT.rubber, 0.02, 0.07, 0.05, -0.033, 0, 0.26);
  box(g, MAT.steel, 0.054, 0.07, 0.016, 0, 0.01, 0.19);
  box(g, MAT.steel, 0.02, 0.026, 0.02, 0.03, -0.012, 0.15);
  addFlash(g, -0.3);
  return g;
}
function buildBinoc() {
  const g = new THREE3.Group();
  const armor = M(2303530, 0.05, 0.85);
  const armor2 = M(3027510, 0.05, 0.85);
  for (const side of [-1, 1]) {
    const x = side * 0.032;
    const tube = new THREE3.Mesh(new THREE3.CylinderGeometry(0.021, 0.028, 0.11, 12), armor);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(x, 0, 0);
    g.add(tube);
    cyl(g, MAT.glass, 0.026, 6e-3, x, 0, -0.056, "z", 12);
    cyl(g, armor2, 0.018, 0.024, x, 0, 0.066, "z", 10);
    cyl(g, MAT.rubber, 0.02, 0.012, x, 0, 0.082, "z", 10);
    if (side === 1) {
      cyl(g, armor2, 0.028, 0.014, x, 0, -0.066, "z", 12);
    }
  }
  box(g, armor2, 0.02, 0.03, 0.07, 0, 0, 0);
  box(g, armor2, 0.048, 0.012, 0.02, 0, 0.016, -0.02);
  const wheel = new THREE3.Mesh(new THREE3.CylinderGeometry(0.016, 0.016, 0.05, 10), armor2);
  wheel.rotation.z = Math.PI / 2;
  wheel.position.set(0, -0.024, 0.03);
  g.add(wheel);
  box(g, MAT.steel, 0.012, 0.02, 0.02, 0, 0.032, 0.02);
  return g;
}
function buildMachete() {
  const g = new THREE3.Group();
  const bladeMat = M(10134184, 0.75, 0.32);
  const edgeMat = M(13160404, 0.8, 0.22);
  box(g, bladeMat, 6e-3, 0.062, 0.2, 0, 0, 5e-3);
  box(g, bladeMat, 5e-3, 0.054, 0.16, 0, 1e-3, -0.155);
  box(g, bladeMat, 45e-4, 0.044, 0.11, 0, 3e-3, -0.285);
  box(g, bladeMat, 4e-3, 0.03, 0.05, 0, 6e-3, -0.395, [0.18, 0, 0]);
  box(g, edgeMat, 35e-4, 0.014, 0.42, 0, -0.028, -0.16);
  for (let i = 0; i < 7; i++) {
    box(g, M(8028808, 0.7, 0.35), 8e-3, 0.012, 0.014, 0, 0.033, -0.06 - i * 0.045);
  }
  box(g, MAT.steel, 0.014, 0.085, 0.014, 0, 2e-3, 0.105);
  box(g, MAT.steel, 0.012, 0.02, 0.012, 0, -0.04, 0.105);
  box(g, MAT.wood, 0.03, 0.03, 0.115, 0, 0, 0.17);
  box(g, M(4994072, 0.03, 0.6), 0.032, 0.018, 0.115, 0, 0.016, 0.17);
  box(g, M(4994072, 0.03, 0.6), 0.032, 0.018, 0.115, 0, -0.016, 0.17);
  for (const rz of [0.135, 0.175, 0.215]) {
    cyl(g, MAT.brass, 4e-3, 0.036, 0, 0, rz, "x", 6);
  }
  cyl(g, MAT.rubber, 9e-3, 0.014, 0, 0, 0.235, "z", 8);
  return g;
}
function buildFists() {
  const g = new THREE3.Group();
  const skin = M(13148288);
  const sleeve = M(5925704);
  box(g, skin, 0.09, 0.09, 0.12, -0.16, -0.02, -0.12);
  box(g, sleeve, 0.1, 0.1, 0.16, -0.16, -0.02, 0.04);
  box(g, skin, 0.09, 0.09, 0.12, 0.16, -0.04, -0.16);
  box(g, sleeve, 0.1, 0.1, 0.16, 0.16, -0.04, 0);
  return g;
}
function buildCrossbow() {
  const g = new THREE3.Group();
  box(g, MAT.woodDark, 0.05, 0.052, 0.46, 0, -5e-3, -0.02);
  box(g, MAT.wood, 0.052, 0.014, 0.42, 0, 0.026, -0.03);
  box(g, MAT.woodDark, 0.044, 0.11, 0.06, 0, -0.082, 0.1, [0.32, 0, 0]);
  box(g, MAT.woodDark, 0.05, 0.075, 0.2, 0, 6e-3, 0.22, [0.06, 0, 0]);
  box(g, MAT.rubber, 0.052, 0.085, 0.018, 0, 8e-3, 0.325);
  box(g, MAT.gunmetal, 0.012, 0.035, 0.012, 0, -0.05, 0.03);
  box(g, MAT.gunmetal, 0.026, 7e-3, 0.07, 0, -0.072, 0.035);
  box(g, MAT.steel, 0.034, 0.02, 0.5, 0, 0.048, -0.22);
  for (const dx of [-0.014, 0.014]) box(g, MAT.steel, 8e-3, 0.012, 0.5, dx, 0.06, -0.22);
  cyl(g, MAT.wood, 65e-4, 0.44, 0, 0.052, -0.28);
  cyl(g, MAT.steel, 5e-3, 0.07, 0, 0.052, -0.525);
  box(g, MAT.polymerTan, 4e-3, 0.018, 0.05, 0, 0.066, -0.1);
  box(g, MAT.polymerTan, 0.018, 4e-3, 0.05, 0, 0.062, -0.1);
  box(g, MAT.gunmetal, 0.075, 0.05, 0.055, 0, 0.055, -0.44);
  for (const side of [-1, 1]) {
    box(g, MAT.olive, 0.03, 0.032, 0.13, side * 0.055, 0.062, -0.42, [0, side * 0.5, 0]);
    box(g, MAT.olive, 0.24, 0.026, 0.05, side * 0.17, 0.068, -0.4, [0, side * 0.12, 0]);
    box(g, MAT.oliveDark, 0.1, 0.024, 0.036, side * 0.31, 0.07, -0.39, [0, -side * 0.45, 0]);
    box(g, MAT.polymerTan, 4e-3, 4e-3, 0.3, side * 0.335, 0.062, -0.3, [0, side * 0.028, 0]);
  }
  box(g, MAT.gunmetal, 0.028, 0.026, 0.05, 0, 0.05, -0.16);
  box(g, MAT.steel, 8e-3, 8e-3, 0.05, -0.025, 5e-3, -0.62);
  box(g, MAT.steel, 8e-3, 8e-3, 0.05, 0.025, 5e-3, -0.62);
  box(g, MAT.steel, 0.058, 8e-3, 8e-3, 0, -0.02, -0.645);
  box(g, MAT.steel, 0.058, 8e-3, 8e-3, 0, 0.03, -0.645);
  box(g, MAT.steel, 8e-3, 0.05, 8e-3, 0, 5e-3, -0.665);
  box(g, MAT.gunmetal, 0.01, 0.028, 0.01, 0, 0.088, -0.5);
  box(g, MAT.gunmetal, 0.036, 0.012, 0.012, 0, 0.084, -0.5);
  box(g, MAT.gunmetal, 0.024, 0.018, 0.012, 0, 0.085, -0.08);
  box(g, MAT.gunmetal, 0.01, 0.024, 0.012, 0.026, -0.02, 0.05);
  return g;
}
function buildFlare() {
  const g = new THREE3.Group();
  cyl(g, MAT.gunmetal, 0.021, 0.3, 0, 0.045, -0.1);
  cyl(g, MAT.gunmetal, 0.024, 0.03, 0, 0.045, -0.245);
  box(g, MAT.gunmetal, 0.052, 0.06, 0.11, 0, 0.035, 0.055);
  cyl(g, MAT.steel, 8e-3, 0.056, 0, 0.03, 0.105, "x");
  box(g, MAT.steel, 0.018, 0.014, 0.05, 0, -4e-3, 0.075);
  box(g, MAT.steel, 0.014, 0.026, 0.014, 0, 0.07, 0.115);
  box(g, M(11547672, 0.05, 0.8), 0.046, 0.125, 0.062, 0, -0.06, 0.09, [0.3, 0, 0]);
  for (let i = 0; i < 4; i++) box(g, MAT.rubber, 0.048, 8e-3, 0.052, 0, -0.028 - i * 0.024, 0.1 - i * 7e-3, [0.3, 0, 0]);
  box(g, MAT.gunmetal, 0.044, 0.02, 0.05, 0, -0.122, 0.125);
  box(g, MAT.gunmetal, 0.012, 0.03, 0.012, 0, -0.028, 0.045);
  box(g, MAT.gunmetal, 0.03, 6e-3, 0.055, 0, -0.048, 0.05);
  box(g, MAT.gunmetal, 6e-3, 0.03, 6e-3, 0, -0.034, 0.075);
  box(g, MAT.steel, 8e-3, 0.014, 0.01, 0, 0.072, -0.225);
  box(g, MAT.steel, 0.03, 0.016, 0.012, 0, 0.07, 0.1);
  box(g, MAT.steel, 8e-3, 0.016, 0.012, -0.011, 0.07, 0.1);
  box(g, MAT.steel, 8e-3, 0.016, 0.012, 0.011, 0.07, 0.1);
  cyl(g, M(16734768, 0.05, 0.6), 0.011, 0.02, 0, 0.045, -0.25);
  addFlash(g, -0.27);
  return g;
}
function buildPistolCompact(len = 0.33, steelC = 4408906) {
  const g = new THREE3.Group();
  const steel = M(steelC, 0.6, 0.38);
  box(g, steel, 0.036, 0.04, len * 0.62, 0, 0.03, -0.035);
  for (let i = 0; i < 4; i++) box(g, MAT.gunmetal, 0.038, 8e-3, 8e-3, 0, 0.028 + i * 9e-3, 0.075);
  box(g, MAT.gunmetal, 0.038, 0.018, 0.04, 0.019, 0.033, -0.02);
  box(g, MAT.polymer, 0.033, 0.032, len * 0.45, 0, 0, -0.01);
  cyl(g, MAT.gunmetal, 8e-3, 0.018, 0, 0.033, -len / 2 + 0.02);
  box(g, MAT.polymer, 0.032, 0.095, 0.048, 0, -0.058, 0.055, [0.2, 0, 0]);
  for (let i = 0; i < 3; i++) box(g, MAT.rubber, 0.034, 6e-3, 0.05, 0, -0.03 - i * 0.014, 0.052 + i * 6e-3);
  box(g, MAT.polymer, 0.024, 5e-3, 0.04, 0, -0.026, 5e-3);
  box(g, MAT.polymer, 5e-3, 0.026, 5e-3, 0, -0.014, 0.025);
  box(g, MAT.steel, 7e-3, 0.018, 7e-3, 0, -0.022, 0.012);
  box(g, MAT.steel, 7e-3, 0.011, 7e-3, 0, 0.056, -len / 2 + 0.06);
  box(g, MAT.steel, 0.018, 9e-3, 7e-3, 0, 0.054, 0.052);
  addFlash(g, -len / 2);
  return g;
}
function buildBattleRifle(tan = false) {
  const g = new THREE3.Group();
  const bodyM = tan ? MAT.polymerTan : MAT.polymer;
  box(g, MAT.gunmetal, 0.055, 0.06, 0.26, 0, 0.02, 0.02);
  for (let i = 0; i < 6; i++) box(g, MAT.steel, 0.028, 0.01, 0.018, 0, 0.056, -0.09 + i * 0.04);
  box(g, bodyM, 0.05, 0.052, 0.26, 0, 0.018, -0.24);
  cyl(g, MAT.steel, 0.01, 0.24, 0, 0.02, -0.48);
  cyl(g, MAT.gunmetal, 0.015, 0.06, 0, 0.02, -0.6);
  box(g, MAT.gunmetal, 0.011, 0.04, 0.011, 0, 0.05, -0.56);
  box(g, bodyM, 0.04, 0.1, 0.05, 0, -0.08, 0.1, [0.25, 0, 0]);
  box(g, MAT.polymer, 0.036, 0.12, 0.06, 0, -0.1, -0.03, [0.1, 0, 0]);
  box(g, bodyM, 0.028, 7e-3, 0.06, 0, -0.05, 0.03);
  cyl(g, bodyM, 0.02, 0.14, 0, 5e-3, 0.2, "z");
  box(g, bodyM, 0.048, 0.085, 0.06, 0, -8e-3, 0.29);
  box(g, MAT.rubber, 0.05, 0.09, 0.014, 0, -8e-3, 0.325);
  addFlash(g, -0.64);
  return g;
}
function buildWoodShotgun() {
  const g = new THREE3.Group();
  cyl(g, MAT.gunmetal, 0.014, 0.5, 0, 0.035, -0.2);
  cyl(g, MAT.gunmetal, 0.011, 0.4, 0, 5e-3, -0.17);
  box(g, MAT.wood, 0.05, 0.05, 0.16, 0, 5e-3, -0.15);
  for (let i = 0; i < 5; i++) box(g, MAT.woodDark, 0.052, 8e-3, 0.012, 0, 5e-3, -0.21 + i * 0.03);
  box(g, MAT.gunmetal, 0.045, 0.06, 0.16, 0, 0.02, 0.08);
  box(g, MAT.wood, 0.042, 0.075, 0.2, 0, 0, 0.26, [0.12, 0, 0]);
  box(g, MAT.rubber, 0.046, 0.09, 0.014, 0, -5e-3, 0.365);
  box(g, MAT.wood, 0.038, 0.05, 0.07, 0, -0.04, 0.16, [0.3, 0, 0]);
  box(g, MAT.steel, 0.024, 5e-3, 0.05, 0, -0.045, 0.06);
  box(g, MAT.steel, 5e-3, 0.03, 5e-3, 0, -0.032, 0.08);
  addFlash(g, -0.46);
  return g;
}
var BUILDERS = {
  m416: buildM416,
  akm: buildAKM,
  kar98: buildKar98,
  sks: buildSKS,
  ump: buildUMP,
  uzi: buildUzi,
  s686: buildS686,
  p92: buildP92,
  awm: buildAWM,
  rpk: buildRPK,
  vss: buildVSS,
  fists: buildFists,
  s1897: buildS1897,
  voron: buildVoron,
  bizon: buildBizon,
  nagant: buildNagant,
  // v16 «ЗАПРАВКА»
  svd: buildSVD,
  // v22 «ПОЛДЕНЬ»
  rpg7: buildRPG7,
  // v23 «ГОРН»
  val: buildVAL,
  // v24 «ГЛУБИНА»
  aks74u: buildAKS74U,
  binoc: buildBinoc,
  // v25 «ЗЕНИТ»
  machete: buildMachete,
  // v26 «СОСНА»
  saiga12: buildSaiga12,
  // v30 «ВЕТЕР»
  crossbow: buildCrossbow,
  // v31 «ЗАСОВ»
  flare: buildFlare,
  // v61 «ЗАРНИЦА»
  // v234 «СЕРЫЕ БЛОКИ В РУКЕ»: стволы v93/v85 без билдера падали
  // в buildM416() — пистолет выглядел винтовкой из серых блоков
  g17: () => buildPistolCompact(0.31, 3752010),
  // Г-17
  p250: () => buildPistolCompact(0.33, 3026480),
  // П-250 «КОМПАКТ»
  colt: buildWoodShotgun,
  // «КОЛЬТ» 1873 (ружьё-рукоять)
  l1a1: () => buildBattleRifle(false),
  // L1A1 СЛР
  scarh: () => buildBattleRifle(true),
  // SCAR-H (тан)
  romero: buildWoodShotgun
  // «РОМЕО» помпа
};
function mergeWeaponMeshes(g) {
  g.updateMatrixWorld(true);
  const flash = g.getObjectByName("flash");
  const parts = [];
  g.traverse((o) => {
    const m = o;
    if (m.isMesh && m !== flash) parts.push(m);
  });
  if (parts.length <= 1) return;
  const byMat = /* @__PURE__ */ new Map();
  for (const m of parts) {
    const cg = m.geometry.clone().applyMatrix4(m.matrixWorld);
    if (!cg.index) cg.setIndex(Array.from({ length: cg.attributes.position.count }, (_, i) => i));
    if (!cg.attributes.uv) {
      cg.setAttribute("uv", new THREE3.BufferAttribute(new Float32Array(cg.attributes.position.count * 2), 2));
    }
    const list = byMat.get(m.material);
    if (list) list.push(cg);
    else byMat.set(m.material, [cg]);
  }
  const mats = [];
  const geos = [];
  for (const [mat, list] of byMat) {
    const norm = list.map((g2) => {
      const c = g2.clone();
      for (const key of Object.keys(c.attributes)) {
        if (key !== "position" && key !== "normal" && key !== "uv") c.deleteAttribute(key);
      }
      return c;
    });
    const m2 = list.length === 1 ? norm[0] : mergeGeometries(norm, false);
    if (!m2) continue;
    geos.push(m2);
    mats.push(mat);
  }
  if (geos.length === 1) {
    const mesh = new THREE3.Mesh(geos[0], mats[0]);
    mesh.name = "merged";
    g.add(mesh);
  } else if (geos.length > 1) {
    const mergedGeo = mergeGeometries(geos, true);
    if (mergedGeo) {
      const mesh = new THREE3.Mesh(mergedGeo, mats);
      mesh.name = "merged";
      g.add(mesh);
    } else {
      for (let i = 0; i < geos.length; i++) {
        const mesh = new THREE3.Mesh(geos[i], mats[i]);
        mesh.name = "merged";
        g.add(mesh);
      }
    }
  }
  for (const m of parts) {
    m.parent?.remove(m);
    m.geometry.dispose();
  }
}
var weaponProtoCache = /* @__PURE__ */ new Map();
function buildShooterGun(id) {
  const inner = fpsGunProto(id)?.getObjectByName("fpsInner");
  if (!inner) return buildWeaponModel(id);
  const g = new THREE3.Group();
  g.name = `weapon_${id}`;
  for (const o of inner.children) {
    const m = o;
    if (!m.isMesh) continue;
    const c = new THREE3.Mesh(m.geometry, m.material);
    c.name = m.name;
    if (m.name === "flash") c.material = m.material.clone();
    g.add(c);
  }
  return g;
}
function buildWeaponModel(id) {
  let proto = weaponProtoCache.get(id);
  if (!proto) {
    const b = BUILDERS[id];
    proto = b ? b() : buildM416();
    proto.name = `weapon_${id}`;
    mergeWeaponMeshes(proto);
    weaponProtoCache.set(id, proto);
  }
  const model = proto.userData.animatedGun ? cloneSkinned(proto) : proto.clone();
  model.name = `weapon_${id}`;
  const fl = model.getObjectByName("flash");
  if (fl && fl.material) fl.material = fl.material.clone();
  return model;
}
function weaponLength(id) {
  switch (id) {
    case "awm":
      return 1.55;
    case "rpk":
      return 1.6;
    case "vss":
      return 1.1;
    case "kar98":
      return 1.3;
    case "sks":
      return 1.2;
    case "m416":
      return 1.45;
    case "akm":
      return 1.1;
    case "s686":
      return 1;
    case "ump":
      return 0.75;
    case "uzi":
      return 0.55;
    case "p92":
      return 0.35;
    case "mk23":
      return 0.39;
    // v88 «АРСЕНАЛ ИГРОКА»
    case "m16a2":
      return 1.12;
    // v89 «АРСЕНАЛ 9»
    case "aug":
      return 0.79;
    // v89 «АРСЕНАЛ 9»
    case "s1897":
      return 0.95;
    case "voron":
      return 0.4;
    case "bizon":
      return 0.9;
    // v16
    case "nagant":
      return 0.42;
    // v16
    case "p90":
      return 0.55;
    // v85 «АНИМИРОВАННЫЕ СТВОЛЫ» (ПП, компакт)
    case "svd":
      return 1.3;
    // v22 «ПОЛДЕНЬ»
    case "rpg7":
      return 1.15;
    // v23 «ГОРН» (труба + ракета)
    case "val":
      return 0.9;
    // v24 «ГЛУБИНА» (глушитель до -0.41)
    case "aks74u":
      return 0.68;
    // v25 «ЗЕНИТ» (компакт)
    case "binoc":
      return 0.17;
    // v25 «ЗЕНИТ» (ширина/высота малы)
    case "machete":
      return 0.62;
    // v26 «СОСНА» (острие до -0.42, темляк +0.24)
    case "flare":
      return 0.26;
    // v61 «ЗАРНИЦА» (раструб дула на -0.245)
    case "saiga12":
      return 1.02;
    // v30 «ВЕТЕР» (чок до -0.58, приклад +0.43)
    case "crossbow":
      return 0.99;
    // v31 «ЗАСОВ» (стремя до -0.67, затыльник +0.33)
    case "g17":
      return 0.31;
    // v93 «АРСЕНАЛ 15»
    // v283 «НОВЫЙ АРСЕНАЛ»
    case "aks74":
      return 0.94;
    // АКС-74 (сталкер-кит, сложенный приклад)
    case "ak74m":
      return 0.94;
    // АК-74М
    case "saiga12":
      return 1.05;
    // v283: живой кит
    case "sv99":
      return 1.25;
    // СВ-99 снайперская
    case "tt43":
      return 0.4;
    // ТТ-тактикал
    case "p250":
      return 0.33;
    // v93
    case "colt":
      return 0.42;
    // v93 (ружьё-рукоять 1873)
    case "l1a1":
      return 1.12;
    // v93 (СЛР)
    case "scarh":
      return 1.02;
    // v93
    case "romero":
      return 0.98;
    // v93
    default:
      return 0.8;
  }
}
function hasFlash(id) {
  return id !== "fists" && id !== "machete" && id !== "crossbow";
}
var ATT_ANCHORS = {
  m416: { muzzleZ: -0.66, barrelY: 0.02, railY: 0.058, railZ: -0.05, magY: -0.09, magZ: -0.02 },
  akm: { muzzleZ: -0.5, barrelY: 0.02, railY: 0.055, railZ: 0.02, magY: -0.1, magZ: -0.01 },
  kar98: { muzzleZ: -0.6, barrelY: 0.015, railY: 0.05, railZ: 0.1, magY: -0.055, magZ: 0.03 },
  sks: { muzzleZ: -0.56, barrelY: 0.012, railY: 0.045, railZ: 0.08, magY: -0.06, magZ: 0.02 },
  ump: { muzzleZ: -0.29, barrelY: 0.01, railY: 0.052, railZ: -0.03, magY: -0.075, magZ: -0.03 },
  uzi: { muzzleZ: -0.2, barrelY: 0.015, railY: 0.058, railZ: -0.02, magY: -0.12, magZ: 0.05 },
  s686: { muzzleZ: -0.45, barrelY: 0.03, railY: 0.02, railZ: -0.05, magY: -0.02, magZ: 0.05 },
  p92: { muzzleZ: -0.15, barrelY: 0.035, railY: 0.058, railZ: -0.03, magY: -0.06, magZ: 0.06 },
  awm: { muzzleZ: -0.83, barrelY: 0.02, railY: 0.065, railZ: 0.02, magY: -0.085, magZ: 0.03 },
  rpk: { muzzleZ: -0.75, barrelY: 0.02, railY: 0.055, railZ: 0.02, magY: -0.11, magZ: -0.02 },
  vss: { muzzleZ: -0.53, barrelY: 0.02, railY: 0.06, railZ: 0.03, magY: -0.08, magZ: -0.01 },
  // v16: точки крепления модулей новых стволов
  bizon: { muzzleZ: -0.43, barrelY: 0.02, railY: 0.062, railZ: -0.05, magY: -0.055, magZ: -0.16 },
  nagant: { muzzleZ: -0.175, barrelY: 0.035, railY: 0.052, railZ: -0.02, magY: -0.05, magZ: 0.065 },
  // v22: СВД — оптика уже стоит, точки под глушитель/магазин
  svd: { muzzleZ: -0.76, barrelY: 0.012, railY: 0.062, railZ: 0.09, magY: -0.09, magZ: -0.025 },
  // v23: РПГ — модули несовместимы (кроме запаса ракет — их нет),
  // якорь для единообразия
  rpg7: { muzzleZ: -0.66, barrelY: 0.02, railY: 0.075, railZ: 0.12, magY: -0.07, magZ: -0.06 },
  // v24: ВАЛ — планка слева, но якоря те же (коллиматор/4x, магаз+)
  val: { muzzleZ: -0.41, barrelY: 0.02, railY: 0.06, railZ: 0.08, magY: -0.105, magZ: 0 },
  // v25: «Ксюха» — боковая планка, якоря по размеру
  aks74u: { muzzleZ: -0.29, barrelY: 0.02, railY: 0.058, railZ: 0.06, magY: -0.1, magZ: -0.01 },
  // v25: бинокль — модули несовместимы, якорь для единообразия
  binoc: { muzzleZ: -0.06, barrelY: 0.02, railY: 0.03, railZ: 0.02, magY: -0.02, magZ: 0.02 },
  // v26: мачете — модули несовместимы, якорь для единообразия
  machete: { muzzleZ: -0.42, barrelY: 0, railY: 0.03, railZ: 0.1, magY: -0.02, magZ: 0.17 },
  // v30: «Вихрь» — дробовик: коллиматор несовместим (отдача сбивает),
  // якоря для единообразия (глушитель на чок, магазин+)
  saiga12: { muzzleZ: -0.55, barrelY: 0.025, railY: 0.07, railZ: 0.05, magY: -0.11, magZ: -0.02 },
  // v31: арбалет — модули несовместимы (дуга/тетива), якорь для единообразия
  crossbow: { muzzleZ: -0.56, barrelY: 0.052, railY: 0.085, railZ: -0.2, magY: -0.05, magZ: -0.02 }
};
function applyAttachments(model, atts) {
  const old = model.getObjectByName("atts");
  if (old) model.remove(old);
  if (!atts.length) return;
  const wid = model.name.replace("weapon_", "");
  const a = model.userData.realGun ? getRealGunAnchor(wid) : ATT_ANCHORS[wid] ?? ATT_ANCHORS.m416;
  const grp = new THREE3.Group();
  grp.name = "atts";
  for (const id of atts) {
    switch (id) {
      case "suppressor": {
        cyl(grp, MAT.polymer, 0.021, 0.17, 0, a.barrelY, a.muzzleZ - 0.075);
        cyl(grp, MAT.gunmetal, 0.013, 0.02, 0, a.barrelY, a.muzzleZ - 0.165);
        break;
      }
      case "compensator": {
        cyl(grp, MAT.steel, 0.018, 0.06, 0, a.barrelY, a.muzzleZ - 0.028);
        box(grp, MAT.gunmetal, 0.045, 8e-3, 0.02, 0, a.barrelY + 0.012, a.muzzleZ - 0.03);
        box(grp, MAT.gunmetal, 0.045, 8e-3, 0.02, 0, a.barrelY - 0.012, a.muzzleZ - 0.03);
        break;
      }
      case "reddot": {
        box(grp, MAT.gunmetal, 0.032, 0.026, 0.045, 0, a.railY + 0.043, a.railZ);
        box(grp, MAT.gunmetal, 0.012, 0.03, 0.012, 0, a.railY + 0.02, a.railZ);
        const dot = new THREE3.Mesh(
          new THREE3.CircleGeometry(4e-3, 8),
          new THREE3.MeshBasicMaterial({ color: 16719904 })
        );
        dot.position.set(0, a.railY + 0.043, a.railZ - 0.023);
        grp.add(dot);
        break;
      }
      case "scope4x": {
        cyl(grp, MAT.gunmetal, 0.017, 0.15, 0, a.railY + 0.052, a.railZ - 0.01);
        cyl(grp, MAT.gunmetal, 0.021, 0.028, 0, a.railY + 0.052, a.railZ - 0.085);
        cyl(grp, MAT.gunmetal, 0.019, 0.025, 0, a.railY + 0.052, a.railZ + 0.065);
        cyl(grp, MAT.glass, 0.016, 6e-3, 0, a.railY + 0.052, a.railZ - 0.1);
        cyl(grp, MAT.glass, 0.015, 6e-3, 0, a.railY + 0.052, a.railZ + 0.078);
        box(grp, MAT.gunmetal, 0.012, 0.032, 0.012, 0, a.railY + 0.018, a.railZ - 0.02);
        box(grp, MAT.gunmetal, 0.012, 0.032, 0.012, 0, a.railY + 0.018, a.railZ + 0.03);
        break;
      }
      case "extmag": {
        box(grp, MAT.polymerTan, 0.04, 0.09, 0.055, 0, a.magY - 0.055, a.magZ);
        box(grp, MAT.gunmetal, 0.045, 0.012, 0.06, 0, a.magY - 0.012, a.magZ);
        break;
      }
      default:
        break;
    }
  }
  model.add(grp);
}
var REAL_GUN_FILES = {
  m416: "m416.glb",
  akm: "akm.glb",
  aks74u: "aks74u.glb",
  val: "val.glb",
  vss: "vss.glb",
  rpk: "rpk.glb",
  sks: "sks.glb",
  svd: "svd.glb",
  kar98: "kar98.glb",
  awm: "awm.glb",
  ump: "ump.glb",
  bizon: "bizon.glb",
  uzi: "uzi.glb",
  p92: "p92.glb",
  voron: "voron.glb",
  nagant: "nagant.glb",
  s686: "s686.glb",
  s1897: "s1897.glb",
  saiga12: "saiga12.glb"
};
var realGunMat = null;
var realGunsLoaded = false;
var realGunsPromise = null;
var realGunsCbs = [];
var realGunAnchorsCache = /* @__PURE__ */ new Map();
var _white = new THREE3.Color(1, 1, 1);
var _bakeC = new THREE3.Color();
function realGunIds() {
  return [...Object.keys(REAL_GUN_FILES), ...Object.keys(ANIM_GUN_FILES)];
}
function isFpsGunId(id) {
  return id in FPS_GUN_FILES;
}
var AXIS_Z = new THREE3.Vector3(0, 0, 1);
var ANIM_GUN_FILES = {
  akm: "anim/akm.fbx",
  awm: "anim/awm.fbx",
  s1897: "anim/s1897.fbx",
  p92: "anim/p92.fbx",
  nagant: "anim/nagant.fbx",
  p90: "anim/p90.fbx"
};
var FPS_GUN_FILES = {
  akm: "anim/akm_fps.glb",
  m416: "anim/hk416fps.glb",
  m16a2: "anim/m16a2.glb",
  uzi: "anim/uzi_fps.glb",
  aug: "anim/aug.glb",
  awm: "anim/awp_cs2.glb",
  mk23: "anim/mark23.glb",
  p92: "anim/pistol_blend.glb",
  s1897: "anim/remington.glb",
  // v93 «АРСЕНАЛ 15»: +6 китов игрока (пережаты 111→23 МБ)
  g17: "anim/g17.glb",
  p250: "anim/p250.glb",
  colt: "anim/colt.glb",
  l1a1: "anim/l1a1.glb",
  scarh: "anim/scarh.glb",
  romero: "anim/romero.glb",
  // v283 «НОВЫЙ АРСЕНАЛ» (6 китов от юзера, upload/): живой путь
  // v282 (скины+клипы, руки скрыты v283)
  aks74: "anim/aks74_stalker.glb",
  ak74m: "anim/ak74m.glb",
  saiga12: "anim/saiga.glb",
  // v283: живой кит вместо процедурного «ВИХРЯ»
  sv99: "anim/sniper_fps.glb",
  tt43: "anim/tt_tactical.glb",
  crossbow: "anim/crossbow.glb"
  // v283: живой кит «ЕГЕРЯ»
};
var animGunClips = /* @__PURE__ */ new Map();
var fpsProtoCache = /* @__PURE__ */ new Map();
function fpsGunProto(id) {
  return fpsProtoCache.get(id) ?? null;
}
function gunPrincipalAxes(inner) {
  inner.updateMatrixWorld(true);
  const pts = [];
  inner.traverse((o) => {
    const m = o;
    if (!m.isMesh || m.name === "flash") return;
    const p = m.geometry.attributes.position;
    if (!p) return;
    const e = m.matrixWorld.elements;
    const stride = Math.max(1, Math.floor(p.count / 2500));
    for (let i = 0; i < p.count; i += stride) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      pts.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
    }
  });
  const n = pts.length / 3;
  if (n < 16) return null;
  const r = pca3(pts);
  return r ? { len: r.axes[0], mid: r.axes[1], thin: r.axes[2] } : null;
}
function pca3(pts) {
  const n = pts.length / 3;
  if (n < 4) return null;
  let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < n; i++) {
    cx += pts[i * 3];
    cy += pts[i * 3 + 1];
    cz += pts[i * 3 + 2];
  }
  cx /= n;
  cy /= n;
  cz /= n;
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < n; i++) {
    const dx = pts[i * 3] - cx, dy = pts[i * 3 + 1] - cy, dz = pts[i * 3 + 2] - cz;
    const d = [dx, dy, dz];
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) C[a][b] += d[a] * d[b];
  }
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) C[a][b] /= n;
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let it = 0; it < 32; it++) {
    let p = 0, q = 1, mx = Math.abs(C[0][1]);
    if (Math.abs(C[0][2]) > mx) {
      p = 0;
      q = 2;
      mx = Math.abs(C[0][2]);
    }
    if (Math.abs(C[1][2]) > mx) {
      p = 1;
      q = 2;
      mx = Math.abs(C[1][2]);
    }
    if (mx < 1e-14) break;
    const theta = 0.5 * Math.atan2(2 * C[p][q], C[q][q] - C[p][p]);
    const c = Math.cos(theta), s = Math.sin(theta);
    for (let k = 0; k < 3; k++) {
      const kp = C[k][p], kq = C[k][q];
      C[k][p] = c * kp - s * kq;
      C[k][q] = s * kp + c * kq;
    }
    for (let k = 0; k < 3; k++) {
      const pk = C[p][k], qk = C[q][k];
      C[p][k] = c * pk - s * qk;
      C[q][k] = s * pk + c * qk;
      const vp = v[k][p], vq = v[k][q];
      v[k][p] = c * vp - s * vq;
      v[k][q] = s * vp + c * vq;
    }
  }
  const order = [0, 1, 2].sort((a, b) => C[b][b] - C[a][a]);
  const axis = (j) => new THREE3.Vector3(v[0][j], v[1][j], v[2][j]).normalize();
  return { axes: [axis(order[0]), axis(order[1]), axis(order[2])], vals: order.map((j) => C[j][j]), c: [cx, cy, cz] };
}
var groundPoseCache = /* @__PURE__ */ new Map();
function gunGroundPose(id, inner) {
  if (groundPoseCache.has(id)) return groundPoseCache.get(id) ?? null;
  let pose = null;
  const ax = gunPrincipalAxes(inner);
  if (ax) {
    const det = ax.mid.dot(new THREE3.Vector3().crossVectors(ax.thin, ax.len));
    const sl = ax.len.z >= 0 ? 1 : -1;
    const st = 1;
    const sm = det * sl * st;
    const m = new THREE3.Matrix4().makeBasis(ax.mid, ax.thin, ax.len).transpose();
    const flip = new THREE3.Matrix4().makeScale(sm, st, sl);
    const q = new THREE3.Quaternion().setFromRotationMatrix(new THREE3.Matrix4().multiplyMatrices(flip, m));
    const probe = new THREE3.Group();
    probe.quaternion.copy(q);
    inner.traverse((o) => {
      const mesh = o;
      if (mesh.isMesh && mesh.name !== "flash") probe.add(mesh.clone());
    });
    probe.updateMatrixWorld(true);
    const bb = new THREE3.Box3().setFromObject(probe);
    if (!bb.isEmpty()) pose = { q, c: bb.getCenter(new THREE3.Vector3()).negate() };
  }
  groundPoseCache.set(id, pose);
  return pose;
}
function buildGroundGun(id) {
  const inner = fpsGunProto(id)?.getObjectByName("fpsInner");
  if (!inner) return null;
  const pose = gunGroundPose(id, inner);
  if (!pose) return null;
  const g = new THREE3.Group();
  g.name = `gunhq_${id}`;
  g.quaternion.copy(pose.q);
  g.position.copy(pose.c);
  let meshes = 0;
  inner.traverse((o) => {
    const m = o;
    if (!m.isMesh || m.name === "flash") return;
    g.add(m.clone());
    meshes++;
  });
  return meshes > 0 ? g : null;
}
function installFpsGun(id, proto) {
  fpsProtoCache.set(id, proto);
}
function animGunActions(id) {
  const clips = animGunClips.get(id);
  if (!clips || clips.length === 0) return null;
  return pickGunActions(clips);
}
function pickGunActions(clips) {
  if (!clips || clips.length === 0) return null;
  let fire = clips.find((c) => c.name.includes("FireWOBullet")) ?? clips.find((c) => /(^|\|)(shot|fire)$/i.test(c.name) || /_shot_|_fire$/i.test(c.name)) ?? clips.find((c) => c.name.includes("Fire")) ?? null;
  if (!fire) fire = clips.find((c) => /shoot/i.test(c.name)) ?? null;
  if (!fire) fire = clips.find((c) => /attack/i.test(c.name) || /2hrat/i.test(c.name)) ?? null;
  if (!fire) fire = clips.find((c) => c.name.includes("Slide")) ?? null;
  if (fire && /repose/i.test(fire.name)) fire = null;
  if (!fire && clips.length === 1) fire = clips[0];
  if (!fire) {
    const nonDraw = clips.find((c) => !/draw|equip|hide|reload|reloat|jump|walk|run|inspect|repose/i.test(c.name));
    if (nonDraw) fire = nonDraw;
  }
  let reload = clips.find((c) => /Reload_(Complete|Full)/i.test(c.name)) ?? clips.find((c) => /2hrre/i.test(c.name)) ?? clips.find((c) => c.name.includes("Reload")) ?? clips.find((c) => c.name.includes("Reloat")) ?? clips.find((c) => c.name.includes("Unload")) ?? null;
  if (!reload) reload = clips.find((c) => /reload/i.test(c.name)) ?? null;
  return { fire, reload };
}
function realGunsReady() {
  return realGunsLoaded;
}
function onRealGunsLoaded(cb) {
  if (realGunsLoaded) {
    cb();
    return;
  }
  realGunsCbs.push(cb);
}
function slicePainted(src, a, b, color) {
  const n = b - a;
  const pos = src.attributes.position;
  const nor = src.attributes.normal;
  const g = new THREE3.BufferGeometry();
  g.setAttribute("position", new THREE3.BufferAttribute(
    pos.array.slice(a * 3, b * 3),
    3
  ));
  if (nor) g.setAttribute("normal", new THREE3.BufferAttribute(
    nor.array.slice(a * 3, b * 3),
    3
  ));
  const cArr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    cArr[i * 3] = color.r;
    cArr[i * 3 + 1] = color.g;
    cArr[i * 3 + 2] = color.b;
  }
  g.setAttribute("color", new THREE3.BufferAttribute(cArr, 3));
  return g;
}
function flipWinding(g) {
  const p = g.attributes.position;
  const arr = p.array;
  const n = g.attributes.normal;
  const nar = n ? n.array : null;
  for (let i = 0; i + 8 < arr.length; i += 9) {
    for (let k = 0; k < 3; k++) {
      const t = arr[i + 3 + k];
      arr[i + 3 + k] = arr[i + 6 + k];
      arr[i + 6 + k] = t;
      if (nar) {
        const u = nar[i + 3 + k];
        nar[i + 3 + k] = nar[i + 6 + k];
        nar[i + 6 + k] = u;
      }
    }
  }
  p.needsUpdate = true;
  if (n) n.needsUpdate = true;
}
function majorityInward(g) {
  const arr = g.attributes.position.array;
  if (arr.length < 9) return false;
  if (!g.boundingBox) g.computeBoundingBox();
  const bb = g.boundingBox;
  const cx = (bb.max.x + bb.min.x) / 2, cy = (bb.max.y + bb.min.y) / 2, cz = (bb.max.z + bb.min.z) / 2;
  let out = 0, tot = 0;
  for (let i = 0; i + 8 < arr.length; i += 9) {
    const ux = arr[i + 3] - arr[i], uy = arr[i + 4] - arr[i + 1], uz = arr[i + 5] - arr[i + 2];
    const vx = arr[i + 6] - arr[i], vy = arr[i + 7] - arr[i + 1], vz = arr[i + 8] - arr[i + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const mx = (arr[i] + arr[i + 3] + arr[i + 6]) / 3 - cx;
    const my = (arr[i + 1] + arr[i + 4] + arr[i + 7]) / 3 - cy;
    const mz = (arr[i + 2] + arr[i + 5] + arr[i + 8]) / 3 - cz;
    tot++;
    if (nx * mx + ny * my + nz * mz > 0) out++;
  }
  return out * 2 < tot;
}
function gunSectionCaps(id) {
  switch (id) {
    case "p92":
    case "voron":
    case "nagant":
      return { h: 0.58, w: 0.14 };
    case "ump":
    case "uzi":
    case "bizon":
      return { h: 0.36, w: 0.11 };
    case "m416":
    case "akm":
    case "aks74u":
    case "val":
      return { h: 0.34, w: 0.09 };
    case "vss":
    case "sks":
    case "rpk":
      return { h: 0.3, w: 0.09 };
    case "svd":
    case "kar98":
    case "awm":
      return { h: 0.26, w: 0.15 };
    case "s686":
    case "s1897":
    case "saiga12":
      return { h: 0.2, w: 0.12 };
    default:
      return { h: 0.4, w: 0.16 };
  }
}
function bakeRealGun(id, scene) {
  scene.updateMatrixWorld(true);
  const parts = [];
  scene.traverse((o) => {
    const m = o;
    if (!m.isMesh || m.name === "flash") return;
    const geo = m.geometry;
    if (!geo || !geo.attributes.position || !geo.attributes.position.count) return;
    const flat = geo.index ? geo.toNonIndexed() : geo.clone();
    flat.applyMatrix4(m.matrixWorld);
    if (m.matrixWorld.determinant() < 0) flipWinding(flat);
    if (majorityInward(flat)) flipWinding(flat);
    const nV = flat.attributes.position.count;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const groups = geo.groups && geo.groups.length > 0 ? geo.groups : null;
    if (groups && mats.length > 1) {
      for (const gr of groups) {
        const mat = mats[(gr.materialIndex ?? 0) % mats.length];
        _bakeC.copy(mat?.color ?? _white);
        const end = Math.min(gr.start + gr.count, nV);
        if (gr.start >= end) continue;
        parts.push(slicePainted(flat, gr.start, end, _bakeC));
      }
    } else {
      _bakeC.copy(mats[0]?.color ?? _white);
      parts.push(slicePainted(flat, 0, nV, _bakeC));
    }
    flat.dispose();
  });
  if (!parts.length) return null;
  const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts, false);
  if (!merged) return null;
  if (!merged.attributes.normal) merged.computeVertexNormals();
  merged.rotateY(Math.PI / 2);
  merged.computeBoundingBox();
  const bb = merged.boundingBox;
  const span = bb.max.z - bb.min.z;
  if (!(span > 0.01)) return null;
  const L = weaponLength(id);
  const s = L / span;
  merged.scale(s, s, s);
  merged.computeBoundingBox();
  const c = merged.boundingBox.getCenter(new THREE3.Vector3());
  merged.translate(-c.x, -c.y, -c.z);
  merged.computeBoundingBox();
  const bb2 = merged.boundingBox;
  const h2 = bb2.max.y - bb2.min.y;
  const w2 = bb2.max.x - bb2.min.x;
  const cap = gunSectionCaps(id);
  const sy = Math.min(1, cap.h * L / Math.max(h2, 1e-4));
  const sx = Math.min(1, cap.w * L / Math.max(w2, 1e-4));
  if (sy < 0.999 || sx < 0.999) merged.scale(sx, sy, 1);
  realGunMat ??= new THREE3.MeshLambertMaterial({ vertexColors: true, side: THREE3.FrontSide });
  const proto = new THREE3.Group();
  proto.name = `weapon_${id}`;
  proto.userData.realGun = true;
  const mesh = new THREE3.Mesh(merged, realGunMat);
  mesh.name = "merged";
  proto.add(mesh);
  if (hasFlash(id)) addFlash(proto, -L / 2 + 0.03);
  return proto;
}
var GUN_MAT_PALETTE = {
  LightWood: 10251068,
  DarkWood: 6241568,
  Wood: 8014374,
  Black: 3027254,
  Metal: 8554124,
  DarkMetal: 3817028,
  Barrels: 4869716,
  Barrel: 4869716,
  Steel: 6974834,
  BulletYellow: 13214538,
  BulletOrange: 14245678,
  BulletRed: 11546672,
  BulletTip: 12088115,
  Trigger: 3816770,
  Green: 4478783,
  Magazine: 4145994,
  Muzzle: 3356219,
  Slide: 4145992,
  DarkerMetal: 3356219
};
var GUN_MAT_PALETTE_PER_ID = {
  s1897: { Barrels: 9080210 },
  // серебристый ствол дробовика
  nagant: { Metal: 10133670, Wood: 9067580 },
  // серебро револьвера
  p92: { Material003: 10123868, Wood: 9067580, Metal: 6974834 },
  // тан-рукоять
  p90: { Material001: 3620940, Material002: 2369067, Material003: 5132890, Material004: 2040102 },
  awm: { Green: 4149824 }
  // зелёный корпус снайперки
};
function buildAnimGunFromFBX(id, buf) {
  try {
    const root = new FBXLoader().parse(buf, "");
    root.updateMatrixWorld(true);
    let found = null;
    let mats = [];
    root.traverse((o2) => {
      const m = o2;
      if (found || !m.isMesh) return;
      found = m;
      mats = Array.isArray(m.material) ? m.material : [m.material];
    });
    if (!found) return null;
    const mesh = found;
    const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
    const pos = geo.attributes.position;
    const nV = pos.count;
    const col = new Float32Array(nV * 3);
    const groups = geo.groups && geo.groups.length ? geo.groups : [{ start: 0, count: nV, materialIndex: 0 }];
    const perId = GUN_MAT_PALETTE_PER_ID[id] ?? {};
    const _pc = new THREE3.Color();
    for (const gr of groups) {
      const mat = mats[(gr.materialIndex ?? 0) % mats.length];
      const nm = (mat?.name ?? "").replace(/[^A-Za-z0-9]/g, "");
      _pc.setHex(perId[nm] ?? GUN_MAT_PALETTE[nm] ?? 4869458);
      const end = Math.min(gr.start + gr.count, nV);
      for (let i = gr.start; i < end; i++) {
        col[i * 3] = _pc.r;
        col[i * 3 + 1] = _pc.g;
        col[i * 3 + 2] = _pc.b;
      }
    }
    geo.setAttribute("color", new THREE3.BufferAttribute(col, 3));
    mesh.geometry = geo;
    mesh.name = "merged";
    const mw = mesh.matrixWorld;
    const e = mw.elements;
    const wp = new Float32Array(nV * 3);
    for (let i = 0; i < nV; i++) {
      const x = pos.array[i * 3], y = pos.array[i * 3 + 1], z = pos.array[i * 3 + 2];
      wp[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
      wp[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      wp[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    const o = animGunOrientation(wp);
    let magFlip = false;
    if (id !== "p90") {
      let magBone = null;
      root.traverse((b) => {
        if (magBone || !b.isBone) return;
        if (/magazine/i.test(b.name)) magBone = b;
      });
      if (magBone) {
        root.updateMatrixWorld(true);
        const mp = new THREE3.Vector3();
        magBone.getWorldPosition(mp);
        const off = mp.getComponent(o.downAxis) - o.center[o.downAxis];
        if (Math.abs(off) > 0.5 && Math.sign(off) !== o.downSign) magFlip = true;
      }
    }
    const L = weaponLength(id);
    const muzzleDir = new THREE3.Vector3();
    muzzleDir.setComponent(o.axis, o.muzzleSign);
    const downDir = new THREE3.Vector3();
    downDir.setComponent(o.downAxis, o.downSign);
    const fwd = muzzleDir.clone().negate();
    const up = downDir.clone().negate();
    const right = new THREE3.Vector3().crossVectors(up, fwd).normalize();
    const up2 = new THREE3.Vector3().crossVectors(fwd, right).normalize();
    const basis = new THREE3.Matrix4().makeBasis(right, up2, fwd);
    const q = new THREE3.Quaternion().setFromRotationMatrix(basis);
    if (magFlip) q.premultiply(new THREE3.Quaternion().setFromAxisAngle(AXIS_Z, Math.PI));
    const s = L / o.span;
    root.quaternion.copy(q);
    root.scale.setScalar(s);
    const cW = new THREE3.Vector3(o.center[0], o.center[1], o.center[2]);
    root.position.copy(cW.clone().multiplyScalar(s).applyQuaternion(q).negate());
    root.name = `weapon_${id}_fbx`;
    const wrap = new THREE3.Group();
    wrap.name = `weapon_${id}`;
    wrap.userData.realGun = true;
    wrap.userData.animatedGun = true;
    wrap.add(root);
    const proto = wrap;
    proto.updateMatrixWorld(true);
    const smesh = mesh;
    smesh.bind(smesh.skeleton, smesh.matrixWorld);
    smesh.skeleton.calculateInverses();
    realGunMat ??= new THREE3.MeshLambertMaterial({ vertexColors: true, side: THREE3.FrontSide });
    mesh.material = realGunMat;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    const fm = new THREE3.MeshBasicMaterial({ color: 16763989, transparent: true, opacity: 0, depthWrite: false });
    const flash = new THREE3.Mesh(new THREE3.SphereGeometry(0.05, 6, 4), fm);
    flash.position.set(0, 0, -L / 2 + 0.04);
    flash.name = "flash";
    proto.add(flash);
    const clips = (root.animations || []).filter((cl) => cl.name.includes("|") && cl.tracks.length > 0);
    if (clips.length) animGunClips.set(id, clips);
    return proto;
  } catch {
    return null;
  }
}
function animGunOrientation(wp) {
  const n = wp.length / 3;
  let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < n; i++) {
    cx += wp[i * 3];
    cy += wp[i * 3 + 1];
    cz += wp[i * 3 + 2];
  }
  cx /= n;
  cy /= n;
  cz /= n;
  const d = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    d[i] = Math.hypot(wp[i * 3] - cx, wp[i * 3 + 1] - cy, wp[i * 3 + 2] - cz);
  }
  const sd = Array.from(d).sort((a, b) => a - b);
  const cut = sd[Math.floor(n * 0.99)];
  const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
  for (let i = 0; i < n; i++) {
    if (d[i] > cut) continue;
    for (let a = 0; a < 3; a++) {
      const v = wp[i * 3 + a];
      if (v < min[a]) min[a] = v;
      if (v > max[a]) max[a] = v;
    }
  }
  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  const axis = size[0] >= size[1] && size[0] >= size[2] ? 0 : size[1] >= size[2] ? 1 : 2;
  const N = 12;
  const cnt = new Array(N).fill(0);
  const lo = min[axis], hi = max[axis];
  for (let i = 0; i < n; i++) {
    if (d[i] > cut) continue;
    let sIdx = Math.floor((wp[i * 3 + axis] - lo) / (hi - lo) * N);
    if (sIdx < 0) sIdx = 0;
    if (sIdx >= N) sIdx = N - 1;
    cnt[sIdx]++;
  }
  const head = cnt[0] + cnt[1] + cnt[2];
  const tail = cnt[N - 1] + cnt[N - 2] + cnt[N - 3];
  const muzzleSign = head <= tail ? -1 : 1;
  const tAxes = [0, 1, 2].filter((a) => a !== axis);
  const mid = (lo + hi) / 2;
  let downAxis = tAxes[0];
  let downSign = 1;
  let best = -1;
  for (const ta of tAxes) {
    for (const sgn of [1, -1]) {
      let cnt2 = 0, far = 0;
      for (let i = 0; i < n; i++) {
        if (d[i] > cut) continue;
        const v = wp[i * 3 + ta];
        if ((sgn > 0 ? v > 0 : v < 0) && Math.abs(wp[i * 3 + axis] - mid) < (hi - lo) * 0.25) {
          cnt2++;
          far = Math.max(far, Math.abs(v));
        }
      }
      const score = cnt2 * far;
      if (score > best) {
        best = score;
        downAxis = ta;
        downSign = sgn;
      }
    }
  }
  return { axis, muzzleSign, downAxis, downSign, span: size[axis], center: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2] };
}
function parseGLBData(buf) {
  return new Promise((resolve, reject) => {
    getGLTFLoader().parse(buf, "", (g) => resolve(g.scene), (e) => reject(e));
  });
}
async function buildRealGunFromData(id, buf) {
  try {
    return bakeRealGun(id, await parseGLBData(buf));
  } catch {
    return null;
  }
}
async function buildFpsGunFromData(id, buf) {
  try {
    const root = await parseGLBData(trimGlbJsonTail(buf));
    const proto = bakeFpsGun(id, root);
    if (proto) applyGunTextureAnisotropy(proto);
    return proto;
  } catch {
    return null;
  }
}
var liveFpsKits = /* @__PURE__ */ new Map();
function liveFpsClone(id) {
  const kit = liveFpsKits.get(id);
  if (!kit) return null;
  const g = cloneSkinned(kit.scene);
  const L = weaponLength(id);
  g.updateMatrixWorld(true);
  const bb = new THREE3.Box3().setFromObject(g);
  if (!bb.isEmpty()) {
    const span = Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z);
    if (span > 0.01) {
      const s = L / span;
      g.scale.setScalar(s);
    }
  }
  g.userData.realGun = true;
  g.userData.animatedGun = true;
  g.userData.fpsGun = true;
  g.userData.liveFps = true;
  return g;
}
function hasLiveFpsKit(id) {
  return liveFpsKits.has(id);
}
function trimGlbJsonTail(buf) {
  const dv = new DataView(buf);
  if (buf.byteLength < 20 || dv.getUint32(0, true) !== 1179937895) return buf;
  const jsonLen = dv.getUint32(12, true);
  const jsonStart = 20;
  const jsonEnd = jsonStart + jsonLen;
  if (jsonEnd > buf.byteLength) return buf;
  const bytes = new Uint8Array(buf, jsonStart, jsonLen);
  let depth = 0, end = -1, inStr = false, esc = false;
  for (let i = 0; i < bytes.length; i++) {
    const ch = bytes[i];
    if (esc) {
      esc = false;
      continue;
    }
    if (ch === 92) {
      esc = true;
      continue;
    }
    if (ch === 34) {
      inStr = !inStr;
      continue;
    }
    if (inStr) continue;
    if (ch === 123) depth++;
    else if (ch === 125) {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end < 0) return buf;
  let hasTail = false;
  for (let i = end + 1; i < bytes.length; i++) {
    const b = bytes[i];
    if (b !== 32 && b !== 10 && b !== 13 && b !== 9) {
      hasTail = true;
      break;
    }
  }
  if (!hasTail) return buf;
  const cleanLen = end + 1;
  const pad = (4 - cleanLen % 4) % 4;
  const total = 12 + 8 + cleanLen + pad + (buf.byteLength - jsonEnd);
  const out = new Uint8Array(total);
  const odv = new DataView(out.buffer);
  odv.setUint32(0, 1179937895, true);
  odv.setUint32(4, dv.getUint32(4, true), true);
  odv.setUint32(8, total, true);
  odv.setUint32(12, cleanLen + pad, true);
  odv.setUint32(16, 1313821514, true);
  out.set(bytes.subarray(0, cleanLen), 20);
  for (let i = 0; i < pad; i++) out[20 + cleanLen + i] = 32;
  out.set(new Uint8Array(buf, jsonEnd, buf.byteLength - jsonEnd), 20 + cleanLen + pad);
  return out.buffer;
}
function gunClipIsWanted(nm) {
  const l = nm.toLowerCase();
  if (/walk|run|jog|jump|sprint|inspect|draw|equip|hide|idle|aim|not_|dropped|holstered|inventory|lookat|deploy|crouch|firemode|unequip|additive|2hr(ai|eq|ja|un)/.test(l)) {
    return false;
  }
  return true;
}
function isMegaGunClip(clip) {
  if (clip.duration <= 1) return false;
  if (/reload|reloat|unload/i.test(clip.name)) return false;
  return true;
}
function extractFireSubclip(clip) {
  const WIN = 0.1;
  const nWin = Math.max(1, Math.floor(clip.duration / WIN));
  const score = new Float64Array(nWin);
  for (const tr of clip.tracks) {
    const nm = tr.name.toLowerCase();
    const isPos = nm.endsWith(".position");
    const isQuat = nm.endsWith(".quaternion");
    if (!isPos && !isQuat) continue;
    const t = tr.times, v = tr.values;
    for (let i = 0; i + 1 < t.length; i++) {
      const w = Math.floor(t[i] / WIN);
      if (w < 0 || w >= nWin) continue;
      if (isPos) {
        const dx = v[(i + 1) * 3] - v[i * 3];
        const dy = v[(i + 1) * 3 + 1] - v[i * 3 + 1];
        const dz = v[(i + 1) * 3 + 2] - v[i * 3 + 2];
        score[w] += Math.sqrt(dx * dx + dy * dy + dz * dz);
      } else {
        let dot = 0;
        for (let k = 0; k < 4; k++) dot += v[i * 4 + k] * v[(i + 1) * 4 + k];
        score[w] += 2 * Math.acos(Math.min(1, Math.abs(dot)));
      }
    }
  }
  let peak = -1, best = -1;
  for (let w = 0; w < nWin; w++) if (score[w] > best) {
    best = score[w];
    peak = w;
  }
  if (peak < 0 || best <= 1e-6) return null;
  const peakT = peak * WIN + WIN / 2;
  const t0 = Math.max(0, peakT - 0.15);
  const t1 = Math.min(clip.duration, peakT + 0.35);
  if (t1 - t0 < 0.2) return null;
  const tracks = [];
  for (const tr of clip.tracks) {
    const vs = tr.getValueSize();
    const times = [];
    const values = [];
    for (let j = 0; j < tr.times.length; j++) {
      const tt = tr.times[j];
      if (tt < t0 || tt > t1) continue;
      times.push(tt - t0);
      for (let k = 0; k < vs; k++) values.push(tr.values[j * vs + k]);
    }
    if (times.length === 0) continue;
    const nt = tr.clone();
    nt.times = new Float32Array(times);
    nt.values = new Float32Array(values);
    tracks.push(nt);
  }
  if (tracks.length === 0) return null;
  const sub = new THREE3.AnimationClip(clip.name + "_fire", t1 - t0, tracks);
  if (!(sub.duration > 0.05)) return null;
  let alive = 0;
  for (const tr of sub.tracks) {
    const nm = tr.name.toLowerCase();
    if ((nm.endsWith(".position") || nm.endsWith(".quaternion")) && tr.times.length >= 2) alive++;
  }
  return alive > 0 ? sub : null;
}
function filterGunClips(animations) {
  const kept = animations.filter((c) => gunClipIsWanted(c.name));
  const src = kept.length > 0 ? kept : animations;
  const out = [];
  for (const c of src) {
    let clip = c;
    let minT = Infinity;
    for (const tr of clip.tracks) if (tr.times.length > 0) minT = Math.min(minT, tr.times[0]);
    if (isFinite(minT) && minT > 1e-3) {
      const shift = clip.clone();
      for (const tr of shift.tracks) {
        for (let i = 0; i < tr.times.length; i++) tr.times[i] -= minT;
        tr.validate();
      }
      clip = shift;
    }
    if (isMegaGunClip(clip)) {
      const sub = extractFireSubclip(clip);
      if (sub) clip = sub;
    }
    out.push(clip);
  }
  return out;
}
var GUN_TEX_ANISOTROPY = 8;
function applyGunTextureAnisotropy(root) {
  root.traverse((o) => {
    const m = o;
    if (!m.isMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats) {
      if (!mat) continue;
      for (const t of [mat.map, mat.emissiveMap, mat.normalMap]) {
        if (t) t.anisotropy = GUN_TEX_ANISOTROPY;
      }
    }
  });
}
async function buildLiveFpsKit(id, buf) {
  try {
    const gltf = await new Promise((resolve, reject) => {
      getGLTFLoader().parse(trimGlbJsonTail(buf), "", (g) => resolve(g), (e) => reject(e));
    });
    const scene = gltf.scene;
    scene.traverse((o) => {
      const m = o;
      if (!m.isMesh) return;
      const rawMats = Array.isArray(m.material) ? m.material : [m.material];
      if (FPS_HANDS_NODE.test(m.name) || fpsHandsMat(m.name) || rawMats.some((mat) => fpsHandsMat(mat?.name ?? ""))) {
        m.visible = false;
        m.userData.handsMesh = true;
      }
      m.material = rawMats.map((std) => {
        const phong = new THREE3.MeshPhongMaterial({
          name: std?.name ?? "",
          // v282-3: имя исходника (матчеры рук/ствола)
          map: std?.map ?? null,
          color: std?.color ? std.color.clone() : new THREE3.Color(16777215),
          emissive: std?.emissive ? std.emissive.clone() : new THREE3.Color(0),
          shininess: 18,
          specular: new THREE3.Color(1710618),
          transparent: !!std?.transparent,
          opacity: std?.opacity ?? 1,
          alphaTest: std?.alphaTest ?? 0,
          side: THREE3.FrontSide
        });
        return phong;
      });
      if (Array.isArray(m.material) && m.material.length === 1) m.material = m.material[0];
      m.castShadow = false;
      m.receiveShadow = false;
      m.frustumCulled = false;
    });
    applyGunTextureAnisotropy(scene);
    const clips = filterGunClips(gltf.animations);
    liveFpsKits.set(id, { scene, clips });
    if (clips.length > 0) animGunClips.set(id, clips);
    return true;
  } catch {
    return false;
  }
}
function fpsHandsMat(nm) {
  return /(^|[^a-z])hands?([^a-z]|$)|glove|cloths|watch|^arms?$|(^|[^a-z])arms([^a-z]|$)|sleeve|^background$|^organic$|^textura$|arm-diff|sleeve-diff|^body$|bf3_|_bf3|perchatka/i.test(nm);
}
var FPS_HANDS_NODE = /^Object_67$/;
function bakeSkinIntoVertices(mesh) {
  const geo = mesh.geometry;
  const posA = geo.attributes.position;
  const si = geo.attributes.skinIndex;
  const sw = geo.attributes.skinWeight;
  if (!si || !sw) return;
  mesh.updateMatrixWorld(true);
  const bones = mesh.skeleton.bones;
  const invs = mesh.skeleton.boneInverses;
  const bm = mesh.bindMatrix.elements;
  const bmi = mesh.bindMatrixInverse.elements;
  const arr = posA.array;
  const cnt = posA.count;
  const im = mesh.matrixWorld.clone().invert().elements;
  for (let i = 0; i < cnt; i++) {
    const vx = arr[i * 3], vy = arr[i * 3 + 1], vz = arr[i * 3 + 2];
    const bx = bm[0] * vx + bm[4] * vy + bm[8] * vz + bm[12];
    const by = bm[1] * vx + bm[5] * vy + bm[9] * vz + bm[13];
    const bz = bm[2] * vx + bm[6] * vy + bm[10] * vz + bm[14];
    let wx = 0, wy = 0, wz = 0, ws = 0;
    for (let k = 0; k < 4; k++) {
      const w = k === 0 ? sw.getX(i) : k === 1 ? sw.getY(i) : k === 2 ? sw.getZ(i) : sw.getW(i);
      if (w <= 0) continue;
      const bi = si.array[i * 4 + k];
      const b = bones[bi];
      if (!b) continue;
      const iv = invs[bi].elements;
      const ix = iv[0] * bx + iv[4] * by + iv[8] * bz + iv[12];
      const iy = iv[1] * bx + iv[5] * by + iv[9] * bz + iv[13];
      const iz = iv[2] * bx + iv[6] * by + iv[10] * bz + iv[14];
      const el = b.matrixWorld.elements;
      wx += w * (el[0] * ix + el[4] * iy + el[8] * iz + el[12]);
      wy += w * (el[1] * ix + el[5] * iy + el[9] * iz + el[13]);
      wz += w * (el[2] * ix + el[6] * iy + el[10] * iz + el[14]);
      ws += w;
    }
    if (ws <= 0) continue;
    arr[i * 3] = im[0] * wx + im[4] * wy + im[8] * wz + im[12];
    arr[i * 3 + 1] = im[1] * wx + im[5] * wy + im[9] * wz + im[13];
    arr[i * 3 + 2] = im[2] * wx + im[6] * wy + im[10] * wz + im[14];
  }
  posA.needsUpdate = true;
}
function dequantizeGeometry(mesh) {
  const g = mesh.geometry;
  for (const key of ["position", "normal"]) {
    const a = g.attributes[key];
    if (!a || a.array instanceof Float32Array && !a.normalized) continue;
    const f = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++) {
      f[i * 3] = a.getX(i);
      f[i * 3 + 1] = a.getY(i);
      f[i * 3 + 2] = a.getZ(i);
    }
    g.setAttribute(key, new THREE3.BufferAttribute(f, 3));
  }
  g.boundingBox = null;
  g.boundingSphere = null;
}
function stripUziBullets(g) {
  const pos = g.attributes.position;
  if (!pos || pos.count < 9) return;
  const n = pos.count;
  const parent = new Int32Array(n);
  const keyOf = /* @__PURE__ */ new Map();
  for (let i = 0; i < n; i++) {
    const k = pos.getX(i).toFixed(5) + "," + pos.getY(i).toFixed(5) + "," + pos.getZ(i).toFixed(5);
    const ex = keyOf.get(k);
    if (ex === void 0) {
      keyOf.set(k, i);
      parent[i] = i;
    } else parent[i] = ex;
  }
  const find = (x) => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const triCount = g.index ? g.index.count : n;
  const idxAt = (t) => g.index ? g.index.getX(t) : t;
  for (let t = 0; t + 2 < triCount; t += 3) {
    const a = find(idxAt(t)), b = find(idxAt(t + 1)), c = find(idxAt(t + 2));
    if (a !== b) parent[a] = b;
    if (b !== c) parent[b] = c;
  }
  const drop = new Uint8Array(n);
  const compCnt = /* @__PURE__ */ new Map();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    compCnt.set(r, (compCnt.get(r) ?? 0) + 1);
  }
  for (let i = 0; i < n; i++) if ((compCnt.get(find(i)) ?? 0) <= 1200) drop[i] = 1;
  const keep = [];
  if (g.index) {
    const idx = g.index.array;
    for (let t = 0; t + 2 < idx.length; t += 3) {
      if (drop[idx[t]] || drop[idx[t + 1]] || drop[idx[t + 2]]) continue;
      keep.push(idx[t], idx[t + 1], idx[t + 2]);
    }
  } else {
    for (let t = 0; t + 2 < n; t += 3) {
      if (drop[t] || drop[t + 1] || drop[t + 2]) continue;
      keep.push(t, t + 1, t + 2);
    }
  }
  if (keep.length === 0) {
    g.setDrawRange(0, 0);
    return;
  }
  if (g.index) {
    g.setIndex(keep);
    return;
  }
  const used = new Uint8Array(n);
  for (const v of keep) used[v] = 1;
  for (const name of Object.keys(g.attributes)) {
    const attr = g.attributes[name];
    const itemSize = attr.itemSize;
    const arr = attr.array;
    const out = new Float32Array(keep.length * itemSize);
    for (let k = 0; k < keep.length; k++) {
      for (let c = 0; c < itemSize; c++) out[k * itemSize + c] = arr[keep[k] * itemSize + c];
    }
    g.setAttribute(name, new THREE3.BufferAttribute(out, itemSize));
  }
}
function bakeFpsGun(id, root) {
  try {
    root.updateMatrixWorld(true);
    root.traverse((o2) => {
      const sm = o2;
      if (sm.isMesh) dequantizeGeometry(sm);
    });
    root.updateMatrixWorld(true);
    root.traverse((o2) => {
      const sm = o2;
      if (sm.isSkinnedMesh && sm.skeleton && sm.geometry.attributes.skinIndex) bakeSkinIntoVertices(sm);
    });
    root.updateMatrixWorld(true);
    const matMap = /* @__PURE__ */ new Map();
    const allMeshes = [];
    root.traverse((o2) => {
      const m = o2;
      if (!m.isMesh || m.geometry.attributes.position.count < 50) return;
      allMeshes.push(m);
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const conv = mats.map((mat) => {
        const std = mat;
        const key = std?.name + "|" + std?.map?.uuid;
        let cm = matMap.get(key);
        if (!cm) {
          const phong = new THREE3.MeshPhongMaterial({
            map: std?.map ?? null,
            color: std?.color ? std.color.clone() : new THREE3.Color(16777215),
            emissive: std?.emissive ? std.emissive.clone() : new THREE3.Color(0),
            emissiveMap: std?.emissiveMap ?? null,
            shininess: 18,
            specular: new THREE3.Color(1710618),
            transparent: !!std?.transparent,
            opacity: std?.opacity ?? 1,
            alphaTest: std?.alphaTest ?? 0,
            side: THREE3.FrontSide
          });
          cm = phong;
          matMap.set(key, cm);
        }
        return cm;
      });
      m.material = conv.length === 1 ? conv[0] : conv;
      m.castShadow = false;
      m.receiveShadow = false;
      m.userData.srcMatNames = mats.map((mat) => mat?.name ?? "").join("|");
      m.userData.wasHandMat = FPS_HANDS_NODE.test(m.name) || fpsHandsMat(m.name) || mats.some((mat) => fpsHandsMat(mat?.name ?? ""));
      if (m.geometry.index) m.geometry = m.geometry.toNonIndexed();
      if (id === "uzi") stripUziBullets(m.geometry);
    });
    if (allMeshes.length === 0) return null;
    let nAll = 0;
    for (const m of allMeshes) {
      if (m.userData.wasHandMat !== true) nAll += m.geometry.attributes.position.count;
    }
    if (nAll === 0) nAll = allMeshes.reduce((s2, m) => s2 + m.geometry.attributes.position.count, 0);
    const stride = Math.max(1, Math.floor(nAll / 24e3));
    const wp = new Float32Array(Math.ceil(nAll / stride) * 3);
    let wi = 0;
    for (const m of allMeshes) {
      if (m.userData.wasHandMat === true) continue;
      const arr = m.geometry.attributes.position.array;
      const cnt = m.geometry.attributes.position.count;
      const e = m.matrixWorld.elements;
      for (let k = 0; k < cnt; k += stride) {
        const x = arr[k * 3], y = arr[k * 3 + 1], z = arr[k * 3 + 2];
        wp[wi * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
        wp[wi * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        wp[wi * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        wi++;
      }
    }
    wp.fill(0, wi * 3);
    const o = animGunOrientation(wp.subarray(0, wi * 3));
    const L = weaponLength(id);
    const muzzleDir = new THREE3.Vector3();
    muzzleDir.setComponent(o.axis, o.muzzleSign);
    const downDir = new THREE3.Vector3();
    downDir.setComponent(o.downAxis, o.downSign);
    const fwd = muzzleDir.clone().negate();
    const up = downDir.clone().negate();
    const right = new THREE3.Vector3().crossVectors(up, fwd).normalize();
    const up2 = new THREE3.Vector3().crossVectors(fwd, right).normalize();
    const basis = new THREE3.Matrix4().makeBasis(right, up2, fwd);
    const q = new THREE3.Quaternion().setFromRotationMatrix(basis);
    const s = L / o.span;
    const M2 = new THREE3.Matrix4().makeRotationFromQuaternion(q);
    M2.multiply(new THREE3.Matrix4().makeScale(s, s, s));
    M2.multiply(new THREE3.Matrix4().makeTranslation(-o.center[0], -o.center[1], -o.center[2]));
    const proto = new THREE3.Group();
    proto.name = `weapon_${id}`;
    proto.userData.realGun = true;
    proto.userData.animatedGun = false;
    proto.userData.fpsGun = true;
    const inner = new THREE3.Group();
    inner.name = "fpsInner";
    for (const m of allMeshes) {
      if (m.userData.wasHandMat === true) continue;
      const g = m.geometry.clone();
      const mw = new THREE3.Matrix4().multiplyMatrices(M2, m.matrixWorld);
      g.applyMatrix4(mw);
      for (const key of Object.keys(g.attributes)) {
        if (!["position", "normal", "uv"].includes(key)) g.deleteAttribute(key);
      }
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) {
        const n = g.attributes.position.count;
        g.setAttribute("uv", new THREE3.BufferAttribute(new Float32Array(n * 2), 2));
      }
      if (g.attributes.position.count === 0) continue;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const mm2 = new THREE3.Mesh(g, mats.length === 1 ? mats[0] : mats);
      mm2.name = m.name || "fpsMesh";
      mm2.userData.srcMatNames = m.userData.srcMatNames ?? "";
      inner.add(mm2);
    }
    proto.add(inner);
    if (id === "uzi") {
      for (const m of inner.children) {
        const mm = m;
        if (!mm.isMesh) continue;
        if (!/Magazine/i.test(String(mm.userData.srcMatNames ?? ""))) continue;
        mm.geometry.applyMatrix4(new THREE3.Matrix4().makeRotationZ(Math.PI));
        mm.geometry.computeBoundingBox();
        const bb2 = mm.geometry.boundingBox;
        const dy = -0.06 - bb2.max.y;
        mm.geometry.translate(0, dy, 0);
      }
    }
    proto.updateMatrixWorld(true);
    let realMinZ = -L / 2;
    {
      const bbF = new THREE3.Box3().setFromObject(inner);
      if (!bbF.isEmpty()) realMinZ = bbF.min.z;
    }
    const fm = new THREE3.MeshBasicMaterial({ color: 16763989, transparent: true, opacity: 0, depthWrite: false });
    const flash = new THREE3.Mesh(new THREE3.SphereGeometry(0.05, 6, 4), fm);
    flash.position.set(0, 0, Math.max(-1.5, realMinZ + 0.04));
    flash.name = "flash";
    inner.add(flash);
    return proto;
  } catch {
    return null;
  }
}
function loadRealGuns() {
  if (realGunsPromise) return realGunsPromise;
  const ids = Object.keys(REAL_GUN_FILES);
  const animIds = Object.keys(ANIM_GUN_FILES);
  const fpsIds = Object.keys(FPS_GUN_FILES);
  if (typeof window === "undefined" || ids.length === 0 && animIds.length === 0 && fpsIds.length === 0) {
    realGunsPromise = Promise.resolve(false);
    return realGunsPromise;
  }
  realGunsPromise = (async () => {
    let ok = 0;
    await Promise.all(ids.map(async (id) => {
      try {
        const r = await fetch(`/models/weapons/${REAL_GUN_FILES[id]}`);
        if (!r.ok) return;
        const proto = await buildRealGunFromData(id, await r.arrayBuffer());
        if (!proto) return;
        weaponProtoCache.set(id, proto);
        realGunAnchorsCache.delete(id);
        ok++;
      } catch {
      }
    }));
    await Promise.all(animIds.map(async (id) => {
      try {
        const r = await fetch(`/models/weapons/${ANIM_GUN_FILES[id]}`);
        if (!r.ok) return;
        const proto = buildAnimGunFromFBX(id, new Uint8Array(await r.arrayBuffer()).buffer);
        if (!proto) return;
        weaponProtoCache.set(id, proto);
        realGunAnchorsCache.delete(id);
        ok++;
      } catch {
      }
    }));
    await Promise.all(fpsIds.map(async (id) => {
      try {
        const r = await fetch(`/models/weapons/${FPS_GUN_FILES[id]}`);
        if (!r.ok) return;
        const buf = await r.arrayBuffer();
        if (await buildLiveFpsKit(id, buf)) {
          const baked = await buildFpsGunFromData(id, buf);
          if (baked) fpsProtoCache.set(id, baked);
          ok++;
          return;
        }
        const proto = await buildFpsGunFromData(id, buf);
        if (!proto) return;
        fpsProtoCache.set(id, proto);
        ok++;
      } catch {
      }
    }));
    realGunsLoaded = ok > 0;
    const cbs = realGunsCbs.splice(0);
    for (const cb of cbs) {
      try {
        cb();
      } catch {
      }
    }
    return realGunsLoaded;
  })();
  return realGunsPromise;
}
function installRealGun(id, proto) {
  weaponProtoCache.set(id, proto);
  realGunAnchorsCache.delete(id);
}
function getRealGunAnchor(id) {
  let a = realGunAnchorsCache.get(id);
  if (!a) {
    a = {
      muzzleZ: -weaponLength(id) / 2 + 0.04,
      barrelY: 0,
      railY: 0.03,
      railZ: 0,
      magY: -0.03,
      magZ: 0.1
    };
    const proto = weaponProtoCache.get(id);
    if (proto?.userData.animatedGun) {
      const bb = new THREE3.Box3().setFromObject(proto);
      a.railY = bb.max.y + 0.012;
      a.barrelY = Math.min(0.03, (bb.max.y + bb.min.y) / 2);
      a.magY = bb.min.y - 0.02;
      a.muzzleZ = bb.min.z + 0.04;
    } else {
      const mesh = proto?.getObjectByName("merged");
      if (mesh?.geometry) {
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        const bb = mesh.geometry.boundingBox;
        a.railY = bb.max.y + 0.012;
        a.barrelY = Math.min(0.03, (bb.max.y + bb.min.y) / 2);
        a.magY = bb.min.y - 0.02;
        a.muzzleZ = bb.min.z + 0.04;
      }
    }
    realGunAnchorsCache.set(id, a);
  }
  return a;
}
export {
  ATT_ANCHORS,
  FPS_GUN_FILES,
  animGunActions,
  applyAttachments,
  buildAnimGunFromFBX,
  buildFpsGunFromData,
  buildGroundGun,
  buildRealGunFromData,
  buildShooterGun,
  buildWeaponModel,
  extractFireSubclip,
  filterGunClips,
  fpsGunProto,
  gunClipIsWanted,
  hasFlash,
  hasLiveFpsKit,
  installFpsGun,
  installRealGun,
  isFpsGunId,
  isMegaGunClip,
  liveFpsClone,
  loadRealGuns,
  onRealGunsLoaded,
  pca3,
  pickGunActions,
  realGunIds,
  realGunsReady,
  trimGlbJsonTail,
  weaponLength
};
