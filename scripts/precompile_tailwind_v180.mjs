// v180: прекомпиляция Tailwind v4 ОТДЕЛЬНЫМ процессом.
// Причина: @tailwindcss/postcss внутри Next-сборки поднимает
// воркер до ~2.5 ГБ и его убивает OOM-killer (песочница 4 ГБ).
// Здесь весь пик памяти изолирован в этом процессе (Node-лимит
// действует), а Next получает ГОТОВЫЙ плоский CSS без плагина.
// Использование:
//   node scripts/precompile_tailwind_v180.mjs            # собрать
//   node scripts/precompile_tailwind_v180.mjs --restore  # вернуть как было
import { Scanner } from '@tailwindcss/oxide'
import { compile } from '@tailwindcss/node'
import { readFileSync, writeFileSync, renameSync, existsSync, copyFileSync } from 'node:fs'

const ROOT = '/home/z/my-project'
const G = `${ROOT}/src/app/globals.css`
const G_BAK = `${ROOT}/src/app/globals.css.v180bak`
const PC = `${ROOT}/postcss.config.mjs`
const PC_BAK = `${ROOT}/postcss.config.mjs.v180bak`

if (process.argv.includes('--restore')) {
  if (existsSync(G_BAK)) renameSync(G_BAK, G)
  if (existsSync(PC_BAK)) renameSync(PC_BAK, PC)
  console.log('[tw] восстановлено: globals.css + postcss.config.mjs')
  process.exit(0)
}

// ---------- 1. СКАН классов (oxide, Rust — быстрый) ----------
const t0 = Date.now()
const pattern = '**/*.{ts,tsx,js,jsx,mjs}'
const scanner = new Scanner({
  sources: [
    { base: `${ROOT}/src`, pattern, negated: false },
  ],
})
const candidates = Array.from(new Set(scanner.scan()))
console.log(`[tw] скан: ${candidates.length} классов за ${Date.now() - t0} мс`)

// ---------- 2. КОМПИЛЯЦИЯ (tailwind-node) ----------
const css = readFileSync(G, 'utf8')
const compiled = await compile(css, {
  base: `${ROOT}/src/app`,
  from: G,
  onDependency: () => {},
})
const outCss = compiled.build(candidates)
const outSize = (outCss.length / 1024).toFixed(0)
console.log(`[tw] компиляция: ${outSize} КБ CSS (features: ${Object.keys(compiled.features).filter(k => compiled.features[k]).join(',') || 'none'})`)

// ---------- 3. ПОДМЕНА ----------
copyFileSync(G, G_BAK)
copyFileSync(PC, PC_BAK)
// плоский CSS: то, что сгенерировал tailwind (без @import/@theme —
// они уже развёрнуты), + наш собственный слой (после @layer base
// в оригинале — пользовательские правила, их сохраняем)
const userCss = css.slice(css.indexOf('@layer base'))
writeFileSync(G, outCss + '\n\n' + userCss)
// postcss без tailwind-плагина (minify не нужен — Next сам минифицирует)
writeFileSync(PC, `const config = { plugins: [] };\nexport default config;\n`)
console.log('[tw] globals.css заменён плоским CSS; postcss-плагин отключён')
console.log('[tw] бэкапы: globals.css.v180bak, postcss.config.mjs.v180bak')
console.log('[tw] после сборки: node scripts/precompile_tailwind_v180.mjs --restore')
