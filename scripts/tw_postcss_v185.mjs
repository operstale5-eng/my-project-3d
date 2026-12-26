// v185: пред-компиляция Tailwind через postcss-плагин проекта —
// тот же пайплайн, что запускает next build, но в ручном процессе
// (turbopack-воркер postcss в песочнице умираает). Запуск:
// node scripts/tw_postcss_v185.mjs
import postcss from 'postcss'
import tailwind from '@tailwindcss/postcss'
import { readFileSync, writeFileSync } from 'node:fs'

const src = readFileSync('src/app/globals.css', 'utf8')
const result = await postcss([tailwind()]).process(src, {
  from: 'src/app/globals.css',
  to: '/tmp/globals-compiled.css',
})
writeFileSync('/tmp/globals-compiled.css', result.css)
console.log('[tw] compiled:', result.css.length, 'bytes')
