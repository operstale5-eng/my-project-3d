// ============================================================
// Процедурные текстуры (canvas) + трипланарная детализация
// материалов в мировых координатах. Текстуры — множители цвета
// (grayscale вокруг 1.0), поэтому сочетаются с любым color.
// ============================================================

import * as THREE from 'three'

function makeCanvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  return [cv, cv.getContext('2d')!]
}

function rnd(a: number, b: number): number { return a + Math.random() * (b - a) }

function toTexture(cv: HTMLCanvasElement, aniso = 4): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(cv)
  t.wrapS = THREE.RepeatWrapping
  t.wrapT = THREE.RepeatWrapping
  t.anisotropy = aniso
  return t
}

// ------------------------------------------------------------
// Кирпич (тычковая кладка). grayscale-множитель
// ------------------------------------------------------------
export function makeBrickTexture(): THREE.CanvasTexture {
  const [cv, g] = makeCanvas(256)
  g.fillStyle = '#9b9b9b' // раствор
  g.fillRect(0, 0, 256, 256)
  const rows = 8
  const bh = 256 / rows
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * 32
    for (let bx = -32; bx < 256; bx += 64) {
      const x = bx + off
      const v = Math.round(rnd(178, 235))
      g.fillStyle = `rgb(${v},${v},${v})`
      g.fillRect(x + 2, r * bh + 2, 60, bh - 4)
      // лёгкая пестрота внутри кирпича
      for (let i = 0; i < 14; i++) {
        const dv = Math.round(rnd(-22, 22))
        g.fillStyle = `rgba(${dv > 0 ? 255 : 0},${dv > 0 ? 255 : 0},${dv > 0 ? 255 : 0},${Math.abs(dv) / 255})`
        g.fillRect(x + 2 + rnd(0, 56), r * bh + 2 + rnd(0, bh - 6), rnd(2, 7), rnd(1, 3))
      }
    }
  }
  // потёки
  for (let i = 0; i < 5; i++) {
    g.fillStyle = `rgba(0,0,0,${rnd(0.04, 0.1)})`
    g.fillRect(rnd(0, 240), rnd(0, 40), rnd(3, 10), rnd(60, 190))
  }
  return toTexture(cv)
}

// ------------------------------------------------------------
// Доски (горизонтальные), швы + волокна + сучки
// ------------------------------------------------------------
export function makePlankTexture(): THREE.CanvasTexture {
  const [cv, g] = makeCanvas(256)
  const boards = 6
  const bh = 256 / boards
  for (let b = 0; b < boards; b++) {
    const v = Math.round(rnd(185, 235))
    g.fillStyle = `rgb(${v},${v},${v})`
    g.fillRect(0, b * bh, 256, bh)
    // волокна
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = `rgba(0,0,0,${rnd(0.03, 0.12)})`
      g.lineWidth = rnd(0.5, 1.6)
      const y = b * bh + rnd(1, bh - 1)
      g.beginPath()
      g.moveTo(0, y)
      g.bezierCurveTo(64, y + rnd(-3, 3), 192, y + rnd(-3, 3), 256, y + rnd(-2, 2))
      g.stroke()
    }
    // сучок
    if (Math.random() < 0.55) {
      const kx = rnd(30, 226), ky = b * bh + bh / 2
      g.fillStyle = 'rgba(0,0,0,0.28)'
      g.beginPath(); g.ellipse(kx, ky, rnd(3, 6), rnd(2, 4), rnd(0, 3), 0, Math.PI * 2); g.fill()
      g.fillStyle = 'rgba(0,0,0,0.4)'
      g.beginPath(); g.ellipse(kx, ky, 1.6, 2.2, 0, 0, Math.PI * 2); g.fill()
    }
    // шов между досками
    g.fillStyle = 'rgba(0,0,0,0.42)'
    g.fillRect(0, b * bh, 256, 2)
    // гвозди у краёв
    g.fillStyle = 'rgba(0,0,0,0.35)'
    g.beginPath(); g.arc(rnd(8, 20), b * bh + bh / 2, 1.6, 0, Math.PI * 2); g.fill()
    g.beginPath(); g.arc(rnd(236, 248), b * bh + bh / 2, 1.6, 0, Math.PI * 2); g.fill()
  }
  return toTexture(cv)
}

// ------------------------------------------------------------
// Штукатурка: мелкая пестрота + паутинные трещины
// ------------------------------------------------------------
export function makePlasterTexture(): THREE.CanvasTexture {
  const [cv, g] = makeCanvas(256)
  g.fillStyle = '#d8d8d8'
  g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 2600; i++) {
    const v = Math.round(rnd(175, 255))
    g.fillStyle = `rgb(${v},${v},${v})`
    g.fillRect(rnd(0, 255), rnd(0, 255), rnd(1, 3), rnd(1, 3))
  }
  // трещины
  for (let c = 0; c < 3; c++) {
    g.strokeStyle = 'rgba(0,0,0,0.18)'
    g.lineWidth = 1
    let x = rnd(0, 256), y = rnd(0, 256)
    g.beginPath(); g.moveTo(x, y)
    for (let s = 0; s < 6; s++) { x += rnd(-28, 28); y += rnd(-28, 28); g.lineTo(x, y) }
    g.stroke()
  }
  return toTexture(cv)
}

// ------------------------------------------------------------
// Профилированный металл: вертикальные волны + заклёпки + ржавь
// ------------------------------------------------------------
export function makeMetalTexture(): THREE.CanvasTexture {
  const [cv, g] = makeCanvas(256)
  const period = 32
  for (let x = 0; x < 256; x++) {
    const v = Math.round(196 + 44 * Math.sin((x / period) * Math.PI * 2))
    g.fillStyle = `rgb(${v},${v},${v})`
    g.fillRect(x, 0, 1, 256)
  }
  // горизонтальные полосы-усиления
  g.fillStyle = 'rgba(0,0,0,0.16)'
  g.fillRect(0, 52, 256, 3)
  g.fillRect(0, 196, 256, 3)
  // заклёпки
  for (let y = 20; y < 256; y += 48) {
    for (let x = 16; x < 256; x += period) {
      g.fillStyle = 'rgba(0,0,0,0.30)'
      g.beginPath(); g.arc(x, y, 2.1, 0, Math.PI * 2); g.fill()
      g.fillStyle = 'rgba(255,255,255,0.25)'
      g.beginPath(); g.arc(x - 0.7, y - 0.7, 0.9, 0, Math.PI * 2); g.fill()
    }
  }
  // потёки ржавчины (тёплый оттенок окрасит цвет материала)
  for (let i = 0; i < 9; i++) {
    const x = rnd(0, 252)
    const grad = g.createLinearGradient(0, rnd(0, 120), 0, 256)
    grad.addColorStop(0, 'rgba(150,96,60,0.16)')
    grad.addColorStop(1, 'rgba(150,96,60,0)')
    g.fillStyle = grad
    g.fillRect(x, rnd(0, 90), rnd(3, 9), rnd(80, 170))
  }
  return toTexture(cv)
}

// ------------------------------------------------------------
// Черепица-«гонг»: ряды перекрывающихся лепестков
// ------------------------------------------------------------
export function makeShingleTexture(): THREE.CanvasTexture {
  const [cv, g] = makeCanvas(256)
  g.fillStyle = '#8f8f8f'
  g.fillRect(0, 0, 256, 256)
  const rows = 6
  const rh = 256 / rows
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * 21
    for (let x = -42; x < 256; x += 42) {
      const v = Math.round(rnd(160, 225))
      g.fillStyle = `rgb(${v},${Math.round(v * 0.97)},${Math.round(v * 0.93)})`
      g.beginPath()
      const px = x + off, py = r * rh
      g.moveTo(px, py)
      g.lineTo(px + 42, py)
      g.lineTo(px + 42, py + rh - 3)
      g.quadraticCurveTo(px + 21, py + rh + 5, px, py + rh - 3)
      g.closePath()
      g.fill()
      g.strokeStyle = 'rgba(0,0,0,0.35)'
      g.lineWidth = 1
      g.stroke()
    }
    // тень под рядом
    g.fillStyle = 'rgba(0,0,0,0.20)'
    g.fillRect(0, r * rh + rh - 4, 256, 3)
  }
  return toTexture(cv)
}

// ------------------------------------------------------------
// Бетон: панели + пятна
// ------------------------------------------------------------
export function makeConcreteTexture(): THREE.CanvasTexture {
  const [cv, g] = makeCanvas(256)
  g.fillStyle = '#c9c9c9'
  g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 3200; i++) {
    const v = Math.round(rnd(168, 245))
    g.fillStyle = `rgb(${v},${v},${v})`
    g.fillRect(rnd(0, 255), rnd(0, 255), rnd(1, 3), rnd(1, 2))
  }
  // швы панелей
  g.fillStyle = 'rgba(0,0,0,0.30)'
  g.fillRect(0, 0, 256, 2)
  g.fillRect(0, 128, 256, 2)
  g.fillRect(0, 254, 256, 2)
  // разводы
  for (let i = 0; i < 6; i++) {
    const x = rnd(0, 220), y = rnd(0, 60)
    const grad = g.createLinearGradient(0, y, 0, y + 150)
    grad.addColorStop(0, 'rgba(70,80,72,0.13)')
    grad.addColorStop(1, 'rgba(70,80,72,0)')
    g.fillStyle = grad
    g.fillRect(x, y, rnd(14, 44), 150)
  }
  return toTexture(cv)
}

// ------------------------------------------------------------
// Мелкое зерно для рельефа (xz-проекция)
// ------------------------------------------------------------
export function makeGroundDetailTexture(): THREE.CanvasTexture {
  const [cv, g] = makeCanvas(128)
  g.fillStyle = '#c4c4c4'
  g.fillRect(0, 0, 128, 128)
  for (let i = 0; i < 2400; i++) {
    const v = Math.round(rnd(120, 255))
    g.fillStyle = `rgb(${v},${Math.round(v * 0.99)},${Math.round(v * 0.9)})`
    g.fillRect(rnd(0, 127), rnd(0, 127), rnd(1, 2), rnd(1, 2))
  }
  return toTexture(cv, 8)
}

// ------------------------------------------------------------
// Мягкий клуб дыма (радиальное облако с клочьями)
// ------------------------------------------------------------
let smokeTex: THREE.CanvasTexture | null = null
export function getSmokeTexture(): THREE.CanvasTexture {
  if (smokeTex) return smokeTex
  const [cv, g] = makeCanvas(128)
  const img = g.createImageData(128, 128)
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const dx = (x - 64) / 64, dy = (y - 64) / 64
      const d = Math.sqrt(dx * dx + dy * dy)
      let a = Math.max(0, 1 - d)
      a = a * a * (0.55 + 0.45 * Math.sin(x * 0.35) * Math.cos(y * 0.27))
      const idx = (y * 128 + x) * 4
      img.data[idx] = 235; img.data[idx + 1] = 232; img.data[idx + 2] = 226
      img.data[idx + 3] = Math.max(0, Math.min(255, Math.round(a * 255)))
    }
  }
  g.putImageData(img, 0, 0)
  smokeTex = toTexture(cv)
  return smokeTex
}

// ------------------------------------------------------------
// След от пули (тёмное пятно с рваными краями)
// ------------------------------------------------------------
let decalTex: THREE.CanvasTexture | null = null
export function getDecalTexture(): THREE.CanvasTexture {
  if (decalTex) return decalTex
  const [cv, g] = makeCanvas(64)
  const img = g.createImageData(64, 64)
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const dx = (x - 32) / 32, dy = (y - 32) / 32
      const d = Math.sqrt(dx * dx + dy * dy)
      const rag = 0.72 + 0.28 * Math.sin(Math.atan2(dy, dx) * 7) * Math.sin(Math.atan2(dy, dx) * 3)
      let a = Math.max(0, 1 - d / rag)
      a = Math.pow(a, 1.6)
      const idx = (y * 64 + x) * 4
      img.data[idx] = 30; img.data[idx + 1] = 26; img.data[idx + 2] = 22
      img.data[idx + 3] = Math.round(a * 220)
    }
  }
  g.putImageData(img, 0, 0)
  decalTex = toTexture(cv)
  return decalTex
}

// ------------------------------------------------------------
// Трипланарная детализация материала текстурой в мировых
// координатах: не зависит от масштаба каждого меша, кирпичи
// и доски везде одного физического размера.
// mode 'xz' — проекция сверху (рельеф, дороги)
// ------------------------------------------------------------
export function applyWorldTexture(
  mat: THREE.Material,
  tex: THREE.Texture,
  scale: number,
  strength = 0.5,
  mode: 'triplanar' | 'xz' = 'triplanar',
): THREE.Material {
  const frag = mode === 'xz'
    ? 'vec3 dcol = texture2D(uDetailMap, vWPos.xz * uDetailScale).rgb;'
    : `vec3 an = abs(vWNorm);
        vec2 duv;
        if (an.x >= an.y && an.x >= an.z) duv = vWPos.zy;
        else if (an.y >= an.z) duv = vWPos.xz;
        else duv = vWPos.xy;
        vec3 dcol = texture2D(uDetailMap, duv * uDetailScale).rgb;`

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDetailMap = { value: tex }
    shader.uniforms.uDetailScale = { value: scale }
    shader.vertexShader = 'varying vec3 vWPos;\nvarying vec3 vWNorm;\n' + shader.vertexShader
      .replace(
        '#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\n\tvWNorm = normalize(mat3(modelMatrix) * objectNormal);',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n\tvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      )
    shader.fragmentShader =
      'uniform sampler2D uDetailMap;\nuniform float uDetailScale;\nvarying vec3 vWPos;\nvarying vec3 vWNorm;\n'
      + shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          ${frag}
          diffuseColor.rgb *= mix(vec3(1.0), dcol, ${strength.toFixed(3)});
        }`,
      )
  }
  // разные текстуры → разные варианты программы
  mat.customProgramCacheKey = () => `wtex_${tex.uuid}_${scale.toFixed(3)}_${strength.toFixed(3)}_${mode}`
  return mat
}

/** v55 «ПРИЛИВ»: текстура ВОДОПАДА — вертикальные бело-голубые
 *  струи на прозрачном (repeat по Y, offset бежит вниз в game.ts).
 *  Плотность струй растёт к кромке ворот (верх текстуры) */
export function makeWaterfallTexture(): THREE.CanvasTexture {
  const [cv, g] = makeCanvas(256)
  g.clearRect(0, 0, 256, 256)
  // общий градиент: плотнее вверху (выход из ворот), суше внизу
  g.fillStyle = 'rgba(214,232,242,0.32)'
  g.fillRect(0, 0, 256, 256)
  // струи: детерминированные (seed-паттерн rnd); VLM-урок v55:
  // «плотнее к кромке» делало НИЗ разрежённым — водопад «обрывался
  // в воздухе». Теперь плотность РАВНОМЕРНАЯ + гуще к низу (комель)
  for (let i = 0; i < 64; i++) {
    const x = Math.round(rnd(0, 255))
    const w = rnd(2, 8)
    const top = rnd(0, 30)
    const len = rnd(150, 256)
    const a = rnd(0.72, 1.0)
    g.fillStyle = `rgba(${Math.round(rnd(225, 255))},${Math.round(rnd(235, 255))},255,${a.toFixed(2)})`
    g.fillRect(x, top, w, Math.min(len, 256 - top))
  }
  // «комель» — широкие мутные полосы у самой воды (пена от удара)
  for (let i = 0; i < 10; i++) {
    const x = Math.round(rnd(0, 240))
    g.fillStyle = `rgba(238,248,252,${rnd(0.5, 0.8).toFixed(2)})`
    g.fillRect(x, 216, rnd(8, 26), 40)
  }
  // брызги-точки
  for (let i = 0; i < 60; i++) {
    const x = Math.round(rnd(0, 255)), y = Math.round(rnd(0, 255))
    g.fillStyle = `rgba(255,255,255,${rnd(0.25, 0.7).toFixed(2)})`
    g.fillRect(x, y, rnd(1, 3), rnd(2, 6))
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  return tex
}
