// v185: пред-компиляция Tailwind CSS вне next build (turbopack-воркер
// postcss умираает в песочнице — компилируем сами через @tailwindcss/node,
// затем globals.css подменяется на готовый CSS, postcss-шаг становится
// тривиальным). Запуск: node scripts/tw_compile_v185.mjs
import { compile } from '@tailwindcss/node'
import { readFileSync, writeFileSync } from 'node:fs'

const src = readFileSync('src/app/globals.css', 'utf8')
const compiler = await compile(src, { base: process.cwd() })
const css = compiler.build([])
writeFileSync('/tmp/globals-compiled.css', css)
console.log('[tw] compiled:', css.length, 'bytes')
