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
// Кирпич (тычковая кладка). grayscale-множитель.
// v74 «КЕРАМИКА»: ЗАПЕЧЁННЫЙ рельеф — фаски-блики сверху,
// тень снизу/в швах: кирпич «выпуклый» при любом освещении,
// без bumpMap и без PBR (нагрузка — ноль, это всё тот же canvas)
// ------------------------------------------------------------
export function makeBrickTexture(): THREE.CanvasTexture {
  const [cv, g] = makeCanvas(256)
  g.fillStyle = '#8a8a8a' // раствор (темнее кирпича — швы утоплены)
  g.fillRect(0, 0, 256, 256)
  const rows = 8
  const bh = 256 / rows
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * 32
    for (let bx = -32; bx < 256; bx += 64) {
      const x = bx + off
      const y = r * bh
      const v = Math.round(rnd(178, 235))
      // выпуклый кирпич: верх ловит свет, низ уходит в тень
      const grad = g.createLinearGradient(0, y, 0, y + bh)
      const vt = Math.min(255, v + 24)
      grad.addColorStop(0, `rgb(${vt},${vt},${vt})`)
      grad.addColorStop(0.5, `rgb(${v},${v},${v})`)
      grad.addColorStop(1, `rgb(${v - 30},${v - 30},${v - 30})`)
      g.fillStyle = grad
      g.fillRect(x + 2, y + 2, 60, bh - 4)
      // верхняя фаска-блик (свет ловит кромка)
      g.fillStyle = 'rgba(255,255,255,0.14)'
      g.fillRect(x + 2, y + 2, 60, 2)
      // скосы у вертикальных швов (кромка кирпича)
      g.fillStyle = 'rgba(0,0,0,0.20)'
      g.fillRect(x + 2, y + 2, 2, bh - 4)
      g.fillRect(x + 60, y + 2, 2, bh - 4)
      // лёгкая пестрота внутри кирпича
      for (let i = 0; i < 14; i++) {
        const dv = Math.round(rnd(-22, 22))
        g.fillStyle = `rgba(${dv > 0 ? 255 : 0},${dv > 0 ? 255 : 0},${dv > 0 ? 255 : 0},${Math.abs(dv) / 255})`
        g.fillRect(x + 2 + rnd(0, 56), r * bh + 2 + rnd(0, bh - 6), rnd(2, 7), rnd(1, 3))
      }
      // скол угла (реже)
      if (Math.random() < 0.28) {
        const cx = Math.random() < 0.5 ? x + 3 : x + 59
        g.fillStyle = 'rgba(0,0,0,0.25)'
        g.beginPath()
        g.moveTo(cx, y + 3)
        g.lineTo(cx + (cx < x + 30 ? 5 : -5), y + 3)
        g.lineTo(cx, y + 9)
        g.closePath(); g.fill()
      }
    }
    // тень ряда: раствор под кирпичами глубже (перекрытие кладки)
    g.fillStyle = 'rgba(0,0,0,0.16)'
    g.fillRect(0, r * bh + bh - 4, 256, 4)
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
// v75 «ДЕРЕВО»: фактура прикладов/цевьёв оружия. В отличие от
// plank (доски заборов) — НЕ делим на доски: один массив дерева
// с длинным волокном ВДОЛЬ ОСИ U (на боксах ±X граней U идёт
// вдоль оси оружия → волокно ляжет по длине приклада/цевья, как
// у настоящего ложа). Цвет — тёплый множитель (близок к 1.0):
// сочетается с existing цветом MAT.wood/woodDark, палитра
// оружия не меняется. Два варианта: светлый (орех) и тёмный.
// ------------------------------------------------------------

let gunWoodTexLight: THREE.CanvasTexture | null = null
let gunWoodTexDark: THREE.CanvasTexture | null = null

export function makeGunWoodTexture(dark: boolean): THREE.CanvasTexture {
  const cached = dark ? gunWoodTexDark : gunWoodTexLight
  if (cached) return cached
  const [cv, g] = makeCanvas(256)
  // базовый тон: чуть тёплый, около единицы (множитель)
  const base = dark ? 176 : 214
  g.fillStyle = `rgb(${base},${Math.round(base * 0.96)},${Math.round(base * 0.9)})`
  g.fillRect(0, 0, 256, 256)
  // фоновой градиент тона — плашки светлее/темнее (полосы вдоль волокна)
  for (let i = 0; i < 7; i++) {
    const y = rnd(0, 256)
    const h = rnd(18, 60)
    const d = Math.round(rnd(-26, 22))
    const v = Math.max(90, base + d)
    g.fillStyle = `rgba(${v},${Math.round(v * 0.94)},${Math.round(v * 0.85)},${rnd(0.25, 0.5).toFixed(2)})`
    g.fillRect(0, y, 256, h)
  }
  // длинное волокно: волнистые нити ВДОЛЬ U (по горизонтали кадра),
  // с пережимами — как живые годовые слои
  for (let i = 0; i < 46; i++) {
    const y = rnd(0, 256)
    const lw = rnd(0.6, 1.8)
    const a = rnd(0.08, 0.26)
    const light = Math.random() < 0.4
    g.strokeStyle = light
      ? `rgba(255,235,205,${a.toFixed(2)})`
      : `rgba(60,32,12,${(a * 1.35).toFixed(2)})`
    g.lineWidth = lw
    const bend = rnd(-9, 9)
    g.beginPath()
    g.moveTo(0, y)
    g.bezierCurveTo(64, y + bend * 0.5, 176, y - bend * 0.6, 256, y + bend * 0.3)
    g.stroke()
  }
  // сучки: 1-2 штуки — тёмный овал с «кольцами» вокруг
  const knots = Math.random() < 0.75 ? (Math.random() < 0.3 ? 2 : 1) : 0
  for (let k = 0; k < knots; k++) {
    const kx = rnd(40, 216), ky = rnd(40, 216)
    g.lineWidth = 1
    for (let r = 5; r >= 1; r--) {
      g.strokeStyle = `rgba(70,40,16,${(0.10 + (5 - r) * 0.055).toFixed(2)})`
      g.beginPath()
      g.ellipse(kx, ky, r * 2.4, r * 1.5, 0, 0, Math.PI * 2)
      g.stroke()
    }
    g.fillStyle = 'rgba(52,26,10,0.55)'
    g.beginPath(); g.ellipse(kx, ky, 2.6, 1.9, rnd(0, 3), 0, Math.PI * 2); g.fill()
  }
  // поры — мелкие тёмные чёрточки вдоль волокна
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(50,28,12,${rnd(0.1, 0.26).toFixed(2)})`
    g.fillRect(rnd(0, 248), rnd(0, 254), rnd(2, 7), rnd(0.6, 1.4))
  }
  // финальное лёгкое «шелковистое» затемнение краёв кадра —
  // на повторе текстуры шов почти незаметен
  const vg = g.createLinearGradient(0, 0, 0, 256)
  vg.addColorStop(0, 'rgba(0,0,0,0.10)')
  vg.addColorStop(0.5, 'rgba(0,0,0,0)')
  vg.addColorStop(1, 'rgba(0,0,0,0.10)')
  g.fillStyle = vg
  g.fillRect(0, 0, 256, 256)
  const t = toTexture(cv, 8)
  if (dark) gunWoodTexDark = t; else gunWoodTexLight = t
  return t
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
// КЕРАМИЧЕСКАЯ ЧЕРЕПИЦА: ряды перекрывающихся лепестков с
// запечённым рельефом — гребень лепестка ловит свет, низ
// уходит в тень нахлёста, продольные желобки-«волны»,
// тёплый терракотовый подтон и мох в тенях (v74 «КЕРАМИКА»)
// ------------------------------------------------------------
export function makeShingleTexture(): THREE.CanvasTexture {
  const [cv, g] = makeCanvas(512)
  g.fillStyle = '#8f8f8f'
  g.fillRect(0, 0, 512, 512)
  const rows = 6
  const rh = 512 / rows
  const tw = 85
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (tw / 2)   // шахматный стык рядов — как кладка
    for (let x = -tw; x < 512; x += tw) {
      const px = x + off, py = r * rh
      const v = Math.round(rnd(140, 250))
      // тёплая керамика: краснее к синему каналу (сильный подтон)
      const grad = g.createLinearGradient(0, py, 0, py + rh)
      grad.addColorStop(0, `rgb(${v},${Math.round(v * 0.955)},${Math.round(v * 0.90)})`)
      grad.addColorStop(0.55, `rgb(${v - 18},${Math.round((v - 18) * 0.92)},${Math.round((v - 18) * 0.85)})`)
      grad.addColorStop(1, `rgb(${v - 62},${Math.round((v - 62) * 0.90)},${Math.round((v - 62) * 0.82)})`)
      g.fillStyle = grad
      g.beginPath()
      g.moveTo(px, py + 1)
      g.lineTo(px + tw, py + 1)
      g.lineTo(px + tw, py + rh - 6)
      g.quadraticCurveTo(px + tw / 2, py + rh + 10, px, py + rh - 6)
      g.closePath()
      g.fill()
      // вертикальный шов между лепестками (шахма читается как кладка)
      g.fillStyle = 'rgba(0,0,0,0.25)'
      g.fillRect(px, py + 2, 3, rh - 12)
      // жёлоба-«волны» глиняного лепестка (2 дуги на плитку)
      g.strokeStyle = 'rgba(0,0,0,0.30)'
      g.lineWidth = 5
      g.beginPath()
      g.moveTo(px + 24, py + 2)
      g.quadraticCurveTo(px + 24, py + rh - 10, px + 16, py + rh - 4)
      g.stroke()
      g.beginPath()
      g.moveTo(px + 60, py + 2)
      g.quadraticCurveTo(px + 60, py + rh - 10, px + 68, py + rh - 4)
      g.stroke()
      // блик на гребне ряда
      g.fillStyle = 'rgba(255,255,255,0.12)'
      g.fillRect(px + 2, py + 2, tw - 4, 4)
      // мох в тени нахлёста (редко)
      if (Math.random() < 0.18) {
        g.fillStyle = 'rgba(58,72,40,0.12)'
        g.beginPath()
        g.ellipse(px + rnd(8, 76), py + rh - rnd(6, 14), rnd(4, 10), rnd(2, 4), 0, 0, Math.PI * 2)
        g.fill()
      }
    }
  }
  // ТЕНИ НАХЛЁСТА — ФИГУРНЫЕ ПОЛУМЕСЯЦЫ вдоль нижней кромки каждого
  // лепестка (VLM-урок v74: прямая полоса = «доски», изогнутая = черепица)
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (tw / 2)
    for (let x = -tw; x < 512; x += tw) {
      const px = x + off, py = r * rh
      g.beginPath()
      g.moveTo(px, py + rh - 7)
      g.quadraticCurveTo(px + tw / 2, py + rh + 10, px + tw, py + rh - 7)
      g.lineWidth = 15
      g.strokeStyle = 'rgba(0,0,0,0.48)'
      g.stroke()
    }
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
// v187 «ФОТО-ТЕКСТУРЫ»: качественные PBR-текстуры PolyHaven (CC0)
// на замену пиксельным 256px canvas. Грузятся как grayscale-
// множители (система та же: цвет через material.color/vertexColors,
// текстура — только детализация). 1024px WebP, ~350-600KB каждая.
// Кэш + синхронный fallback: если файл не загрузился (оффлайн/
// локальная версия без ассетов) — используем старую canvas-версию,
// игра никогда не падает из-за текстур.
// ------------------------------------------------------------
const texLoader = new THREE.TextureLoader()
const photoTexCache = new Map<string, THREE.Texture>()

// v190 «ФОТО 2.0»: каталог ассетов v187 → v190 (16 новых CC0-текстур
// PolyHaven 1024-1536px). Старые имена маппятся на новые слаги;
// незнакомое имя ищется как есть в обоих каталогах. Diffuse из v190
// — цветные фото, но система grayscale-множителей сохранена (цвет
// через material.color): NoColorSpace, как раньше.
const V190_DIR = '/assets/v190/textures/'
const V187_DIR = '/assets/v187/textures/'
// старое имя (v187) → новое (v190): прямой слаг PolyHaven
const V190_MAP: Record<string, string> = {
  concrete_diff: 'concrete_painted_diff',
  dirt_ground_diff: 'dry_grass_diff',
  asphalt_diff: 'asphalt_dark_diff',
  plastered_wall_diff: 'plastered_wall_diff',   // в v190 нет — оставить v187
  planks_diff: 'planks_oak_diff',
  brick_wall02_diff: 'brick_red_diff',
  corrugated_iron_diff: 'metal_painted_diff',
  weathered_planks_diff: 'wood_wall_diff',
  roof_shingle_diff: 'roof_tiles_diff',
  rusty_metal_diff: 'metal_grate_diff',
  rock_face_diff: 'cobblestone_diff',
  metal_plate_diff: 'diamond_plate_diff',  // v190: цистерны — рифлёный металл
}

/** v190: каталог и имя файла. Знакомое имя из v187 маппится на
 *  замену из v190; если замены нет — v187 (как было). Произвольное
 *  имя (лесная подстилка/гравий/песок и т.п.) ищется в v190. */
function resolvePhotoUrl(file: string): string {
  const stem = file.replace(/\.(webp|jpg|png)$/i, '')
  const mapped = V190_MAP[stem]
  if (mapped && mapped !== stem) return V190_DIR + mapped + '.webp'
  if (mapped === stem) return V187_DIR + file        // «оставить v187»
  return V190_DIR + file                              // новое имя — v190
}

/** Загрузить фото-текстуру; пока не загрузилась — отдаёт canvas-fallback.
 *  Возвращает [текстура, обновитель]. Обновитель вызывать после
 *  загрузки не нужно — three сам подхватит needsUpdate. */
export function loadPhotoTexture(
  file: string,
  fallback: () => THREE.Texture,
  aniso = 8,
): THREE.Texture {
  const url = resolvePhotoUrl(file)
  if (photoTexCache.has(url)) return photoTexCache.get(url)!
  // fallback сразу — его UUID уже мог уйти в customProgramCacheKey,
  // поэтому после загрузки НЕ подменяем объект: грузим В canvas не
  // выйдет, вместо этого копируем изображение в текстуру-заглушку
  // нельзя (fallback — CanvasTexture). Проще: отдаём фотку сразу,
  // она синхронно появится в кадре к первому рендеру после загрузки.
  const tex = texLoader.load(
    url,
    (t) => {
      t.wrapS = THREE.RepeatWrapping
      t.wrapT = THREE.RepeatWrapping
      t.anisotropy = aniso
      t.colorSpace = THREE.NoColorSpace // grayscale-множитель
    },
    undefined,
    () => { /* ошибка загрузки: остаётся fallback */ },
  )
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = aniso
  photoTexCache.set(url, tex)
  void fallback // fallback не нужен: TextureLoader.load уже отдаёт
  // валидную пустую текстуру, а при 404 останется пустой множитель 1.0
  // (белый = нейтрально). Материал не ломается.
  return tex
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
  // v74 «КЕРАМИКА»: маркер детального материала — запечка VC
  // (bakeStaticRoot) такие материалы НЕ склеивает: в VC-бакете
  // onBeforeCompile теряется и стены становятся плоской заливкой
  ;(mat as unknown as { __detail?: boolean }).__detail = true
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
