// src/lib/game/textures.ts
import * as THREE from "three";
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
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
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
var texLoader = new THREE.TextureLoader();
var photoTexCache = /* @__PURE__ */ new Map();
var V190_DIR = "/assets/v191/textures/";
var V187_DIR = "/assets/v187/textures/";
var V190_MAP = {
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
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = aniso;
      t.colorSpace = THREE.NoColorSpace;
    },
    void 0,
    () => {
    }
  );
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = aniso;
  photoTexCache.set(url, tex);
  void fallback;
  return tex;
}
var grassDetailDrawn = false;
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
  tex.colorSpace = THREE.NoColorSpace;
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
var smokeTex = null;
function getSmokeTexture() {
  if (smokeTex) return smokeTex;
  const [cv, g] = makeCanvas(128);
  const img = g.createImageData(128, 128);
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const dx = (x - 64) / 64, dy = (y - 64) / 64;
      const d = Math.sqrt(dx * dx + dy * dy);
      let a = Math.max(0, 1 - d);
      a = a * a * (0.55 + 0.45 * Math.sin(x * 0.35) * Math.cos(y * 0.27));
      const idx = (y * 128 + x) * 4;
      img.data[idx] = 235;
      img.data[idx + 1] = 232;
      img.data[idx + 2] = 226;
      img.data[idx + 3] = Math.max(0, Math.min(255, Math.round(a * 255)));
    }
  }
  g.putImageData(img, 0, 0);
  smokeTex = toTexture(cv);
  return smokeTex;
}
var decalTex = null;
function getDecalTexture() {
  if (decalTex) return decalTex;
  const [cv, g] = makeCanvas(64);
  const img = g.createImageData(64, 64);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const dx = (x - 32) / 32, dy = (y - 32) / 32;
      const d = Math.sqrt(dx * dx + dy * dy);
      const rag = 0.72 + 0.28 * Math.sin(Math.atan2(dy, dx) * 7) * Math.sin(Math.atan2(dy, dx) * 3);
      let a = Math.max(0, 1 - d / rag);
      a = Math.pow(a, 1.6);
      const idx = (y * 64 + x) * 4;
      img.data[idx] = 30;
      img.data[idx + 1] = 26;
      img.data[idx + 2] = 22;
      img.data[idx + 3] = Math.round(a * 220);
    }
  }
  g.putImageData(img, 0, 0);
  decalTex = toTexture(cv);
  return decalTex;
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
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
export {
  applyWorldTexture,
  getDecalTexture,
  getSmokeTexture,
  loadPhotoTexture,
  makeBrickTexture,
  makeConcreteTexture,
  makeGrassDetailTexture,
  makeGroundDetailTexture,
  makeGunWoodTexture,
  makeMetalTexture,
  makePlankTexture,
  makePlasterTexture,
  makeShingleTexture,
  makeWaterfallTexture
};
