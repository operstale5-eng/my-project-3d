// v184_build_web.mjs — веб-бандл игры для десктоп-упаковки.
// Обход OOM Next-сборки: esbuild для JS, @tailwindcss/node для CSS.
// Выход: desktop-web/ (index.html, app.js, app.css, шрифты,
// модели, draco, sky HDR) — самодостаточная статика без /api/ai
// (RadioPanel уже имеет офлайн-заготовки «ГОЛОСА ШТАБА»).
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync, existsSync } from 'node:fs'
import path from 'node:path'

const ROOT = '/home/z/my-project'
const OUT = path.join(ROOT, 'desktop-web')
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })

// ---------- 0. entry: копия GameShell без next/dynamic ----------
const ENTRY = path.join(ROOT, 'src', 'desktop-entry.tsx')
const entrySrc = `// v184: точка входа десктоп-приложения (без next/dynamic).
// Ядро игры — тот же GameShell, что и в веб-версии.
import ReactDOM from 'react-dom/client'
import GameShell from '@/components/game/GameShell'

const root = ReactDOM.createRoot(document.getElementById('root')!)
root.render(<GameShell />)
`
writeFileSync(ENTRY, entrySrc)

// ---------- 1. CSS: tailwind v4 → плоский CSS (изолированный процесс) ----------
console.log('[css] компиляция tailwind v4 через @tailwindcss/node...')
const { compile } = await import('@tailwindcss/node')
const { Scanner } = await import('@tailwindcss/oxide')
const G = path.join(ROOT, 'src/app/globals.css')
const cssSrc = readFileSync(G, 'utf8')

const pattern = '**/*.{ts,tsx,js,jsx,mjs}'
const scanner = new Scanner({
  sources: [
    { base: `${ROOT}/src`, pattern, negated: false },
  ],
})
const candidates = Array.from(new Set(scanner.scan()))
console.log(`[css] скан: ${candidates.length} классов`)

// globals.css ссылается на var(--font-geist-sans) из next/font —
// подменяем на локальные @font-face с file:// путями не нужны:
// в браузере относительные url() относительно app.css
const cssForTw = cssSrc
const compiled = await compile(cssForTw, {
  base: path.dirname(G),
  from: G,
  onDependency: () => {},
})
let outCss = compiled.build(candidates)
console.log(`[css] компиляция: ${(outCss.length / 1024).toFixed(0)} КБ`)

// ---------- 2. шрифты: @font-face Geist + Geist Mono (локальные ttf) ----------
const fontCss = `
/* v184: локальные Geist/Geist Mono (офлайн, без Google CDN) */
@font-face { font-family: 'Geist'; font-style: normal; font-weight: 300; src: url(fonts/Geist-Light.ttf) format('truetype'); }
@font-face { font-family: 'Geist'; font-style: normal; font-weight: 400; src: url(fonts/Geist-Regular.ttf) format('truetype'); }
@font-face { font-family: 'Geist'; font-style: normal; font-weight: 500; src: url(fonts/Geist-Medium.ttf) format('truetype'); }
@font-face { font-family: 'Geist'; font-style: normal; font-weight: 600; src: url(fonts/Geist-SemiBold.ttf) format('truetype'); }
@font-face { font-family: 'Geist'; font-style: normal; font-weight: 700; src: url(fonts/Geist-Bold.ttf) format('truetype'); }
@font-face { font-family: 'Geist Mono'; font-style: normal; font-weight: 400; src: url(fonts/GeistMono-Regular.ttf) format('truetype'); }
@font-face { font-family: 'Geist Mono'; font-style: normal; font-weight: 500; src: url(fonts/GeistMono-Medium.ttf) format('truetype'); }
`
// подмена next/font-переменных: layout.tsx вешал ${geistSans.variable}
// на body — в десктопе переменные задаём на :root вручную
const varsCss = `
/* v184: переменные next/font заменены на локальные */
:root {
  --font-geist-sans: 'Geist', ui-sans-serif, system-ui, sans-serif;
  --font-geist-mono: 'Geist Mono', ui-monospace, monospace;
}
`
mkdirSync(path.join(OUT, 'fonts'))
const FONT_MAP = {
  'Geist-Light.ttf': 'g5.ttf',
  'Geist-Regular.ttf': 'g3.ttf',
  'Geist-Medium.ttf': 'g4.ttf',
  'Geist-SemiBold.ttf': 'g1.ttf',
  'Geist-Bold.ttf': 'g2.ttf',
  'GeistMono-Regular.ttf': 'gm1.ttf',
  'GeistMono-Medium.ttf': 'gm2.ttf',
}
for (const [name, src] of Object.entries(FONT_MAP)) {
  // v235: сначала cache/geist внутри проекта (переживает перезапуск /tmp),
  // затем по-старому /tmp/geist
  // v236: cache/ стирается при откате песочницы — первым ищем
  // scripts/fonts/geist (файлы в git, восстанавливаются с репозиторием)
  const fontDir = [path.join(ROOT, 'scripts', 'fonts', 'geist'), path.join(ROOT, 'cache', 'geist'), '/tmp/geist']
    .find(d => existsSync(path.join(d, src))) || path.join(ROOT, 'cache', 'geist')
  cpSync(path.join(fontDir, src), path.join(OUT, 'fonts', name))
}

// ---------- 3. index.html ----------
const indexHtml = `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>СТАЛЬНОЙ РЕВЕРС — ОСТРОВ ГРОЗЫ</title>
<link rel="icon" href="icon.png">
<link rel="stylesheet" href="app.css">
</head>
<body>
<div id="root"></div>
<script type="module" src="app.js"></script>
</body>
</html>
`
writeFileSync(path.join(OUT, 'index.html'), indexHtml)

// ---------- 4. esbuild: JS-бандл ----------
console.log('[js] esbuild бандл...')
const t0 = Date.now()
const res = await build({
  entryPoints: [ENTRY],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  jsx: 'automatic',
  minify: true,
  sourcemap: false,
  outfile: path.join(OUT, 'app.js'),
  legalComments: 'none',
  logLevel: 'warning',
  define: {
    'process.env.NODE_ENV': '"production"',
    'process.env.NEXT_PUBLIC_DISABLE_API': '"1"',
  },
  alias: { '@': path.join(ROOT, 'src') },
  loader: { '.png': 'dataurl', '.svg': 'dataurl', '.jpg': 'dataurl' },
  external: [],
})
console.log(`[js] готово за ${((Date.now() - t0) / 1000).toFixed(1)} с`)

// ---------- 5. статика игры: модели, draco, небо, ЗВУКИ ----------
console.log('[assets] копирование моделей...')
// v233 ОПТИМИЗАЦИЯ: fresh/ (342МБ исходников-долгов v224/v178) НЕ
// интегрированы в игру — в resources.neu им не место; копируем
// игровые каталоги явно, чтобы свежескачанное не раздувало зип
// v245 «ЗВЁЗДЫ И ЛУНА»: + sky (moon.glb, milkyway.glb)
for (const d of ['items', 'nature', 'weapons', 'wrecks', 'vehicles', 'props', 'fauna', 'anims', 'draco', 'sky', 'buildings', 'equipment', 'soldier']) {   // v274: + equipment; v275: + soldier (клипы SF: swim/openDoor/pickUp/pushButton)
  // v236-ФИКС: Swat.fbx лежит в корне public/models — солдат (тело
  // игрока в 3-м лице, боты) не попадал в десктоп-сборку и bundle
  { const s = path.join(ROOT, 'public/models/Swat.fbx'); if (existsSync(s)) cpSync(s, path.join(OUT, 'models/Swat.fbx')) }
  const src = path.join(ROOT, 'public/models', d)
  if (existsSync(src)) cpSync(src, path.join(OUT, 'models', d), { recursive: true })
}
// v217 «ЗВУКИ В ДЕСКТОП» (репорт: «звуки ведь старые не вроде да и
// нужно было скачать а не создавать»): 38 реальных сэмплов v216
// (OGG, 1.2МБ) НЕ паковались в resources.neu — build_web копировал
// только models/assets/fonts, десктоп играл синтез-фоллбэком.
cpSync(path.join(ROOT, 'public/sounds'), path.join(OUT, 'sounds'), { recursive: true })
// v259: HDRI мог быть потерян при сбросе песочницы (не в git) — копируем
// если есть; игра переживает отсутствие (фоллбэк-IBL комната, см. game.ts)
mkdirSync(path.join(OUT, 'assets/v180/hdri'), { recursive: true })
if (existsSync(path.join(ROOT, 'public/assets/v180/hdri/sky_day_2k.hdr'))) {
  cpSync(
    path.join(ROOT, 'public/assets/v180/hdri/sky_day_2k.hdr'),
    path.join(OUT, 'assets/v180/hdri/sky_day_2k.hdr'),
  )
} else {
  console.log('[build] HDRI sky_day_2k.hdr отсутствует — пропущен (игра использует фолбэк-IBL)')
}
// v187 «ФОТО»: PBR-текстуры PolyHaven (loadPhotoTexture в world.ts)
// v267: каталог v187 исчез при рецикле песочницы; рантайм маппит
// v187→v191 (текстуры.ts resolvePhotoUrl), поэтому копируем v191
// и (для совместимости) v187 — только если он существует
if (existsSync(path.join(ROOT, 'public/assets/v187/textures'))) {
  mkdirSync(path.join(OUT, 'assets/v187/textures'), { recursive: true })
  cpSync(
    path.join(ROOT, 'public/assets/v187/textures'),
    path.join(OUT, 'assets/v187/textures'),
    { recursive: true },
  )
} else {
  console.log('[build] v187 нет (сброс) — пропущен, рантайм использует v191')
}
// v191 «ФОТО 3.0» (210-фикс десктопа): все 33 фото-текстуры зданий —
// текстуры.ts resolvePhotoUrl маппит v187→v191; без каталога v191
// десктоп-бандл тихо падал на canvas-fallback (смок-лог 404)
// v273: v191 мог потеряться при рецикле песочницы (в git его нет —
// лимит размера). Не ронять бандл: рантайм живёт на canvas-фолбэках
// (textures.ts loadPhotoTexture), каталог восстановлен — перекачкой
// из релиза (см. v273_restore_assets.sh).
if (existsSync(path.join(ROOT, 'public/assets/v191/textures'))) {
  mkdirSync(path.join(OUT, 'assets/v191/textures'), { recursive: true })
  cpSync(
    path.join(ROOT, 'public/assets/v191/textures'),
    path.join(OUT, 'assets/v191/textures'),
    { recursive: true },
  )
} else {
  console.log('[build] v191 нет (рецикл) — пропущен, рантайм на canvas-фолбэках')
}

// ---------- 6. финальный CSS ----------
writeFileSync(path.join(OUT, 'app.css'), varsCss + fontCss + outCss)
console.log(`[css] app.css: ${((varsCss + fontCss + outCss).length / 1024).toFixed(0)} КБ`)

// ---------- 7. итог ----------
const { execSync } = await import('node:child_process')
const total = execSync(`du -sh ${OUT}`).toString().trim()
const files = execSync(`find ${OUT} -type f | wc -l`).toString().trim()
console.log(`\n=== desktop-web готов: ${total}, файлов: ${files} ===`)
console.log(`app.js: ${(stat(path.join(OUT, 'app.js')) / 1024 / 1024).toFixed(1)} МБ`)
function stat(p) { return readFileSync(p).length }
