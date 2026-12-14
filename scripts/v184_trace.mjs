// v184: трассировка импорт-замыкания от GameShell для desktop-сборки.
// Ищем: next/* импорты, process.env, серверные пакеты, CSS-импорты.
// Выход: полный список файлов в замыкании + список «проблемных».
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'

const ROOT = '/home/z/my-project'
const START = [
  'src/components/game/GameShell.tsx',
  'src/store/gameStore.ts',
]
const EXTS = ['', '.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.tsx']

const seen = new Set()
const problems = []
const order = []

function resolveSpec(spec, fromFile) {
  let base = null
  if (spec.startsWith('@/')) base = path.join(ROOT, 'src', spec.slice(2))
  else if (spec.startsWith('~/')) base = path.join(ROOT, 'src', spec.slice(2))
  else if (spec.startsWith('.') || spec.startsWith('/'))
    base = spec.startsWith('/')
      ? path.join(ROOT, spec.slice(1))
      : path.resolve(path.dirname(path.join(ROOT, fromFile)), spec)
  else return null // пакет
  for (const e of EXTS) {
    const p = base + e
    if (existsSync(p) && readFileSync ? true : false) {
      try { if (require('node:fs').statSync(p).isFile()) return p } catch {}
    }
  }
  return null
}

// простая версия без statSync-обёрток
import { statSync } from 'node:fs'
function resolve2(spec, fromFile) {
  let base
  if (spec.startsWith('@/')) base = path.join(ROOT, 'src', spec.slice(2))
  else if (spec.startsWith('.')) base = path.resolve(path.dirname(path.join(ROOT, fromFile)), spec)
  else return null
  for (const e of EXTS) {
    const p = base + e
    try { if (statSync(p).isFile()) return p } catch {}
  }
  return null
}

function walk(file) {
  const rel = path.relative(ROOT, file)
  if (seen.has(rel)) return
  seen.add(rel)
  order.push(rel)
  const src = readFileSync(file, 'utf8')
  if (/from\s+['"]next[/-]/.test(src) || /import\s+['"]next[/-]/.test(src))
    problems.push(`${rel}: next/* импорт`)
  if (/process\.env/.test(src)) problems.push(`${rel}: process.env`)
  if (/['"]server-only['"]/.test(src)) problems.push(`${rel}: server-only`)
  const re = /(?:import|export)\s+[^'"]*?from\s+['"]([^'"]+)['"]|import\s+['"]([^'"]+)['"]/g
  let m
  while ((m = re.exec(src))) {
    const spec = m[1] ?? m[2]
    if (!spec) continue
    const f = resolve2(spec, rel)
    if (f) walk(f)
  }
}

for (const s of START) walk(path.join(ROOT, s))

const pkgs = new Set()
for (const rel of order) {
  const src = readFileSync(path.join(ROOT, rel), 'utf8')
  const re = /(?:import|export)\s+[^'"]*?from\s+['"]([^'"]+)['"]|import\s+['"]([^'"]+)['"]/g
  let m
  while ((m = re.exec(src))) {
    const spec = m[1] ?? m[2]
    if (!spec.startsWith('.') && !spec.startsWith('@/') && !spec.startsWith('/'))
      pkgs.add(spec)
  }
}

console.log(`=== файлов в замыкании: ${order.length}`)
for (const f of order) console.log('  ' + f)
console.log(`\n=== пакеты (${pkgs.size}):`)
console.log('  ' + [...pkgs].sort().join('\n  '))
console.log(`\n=== ПРОБЛЕМЫ (${problems.length}):`)
console.log(problems.length ? '  ' + problems.join('\n  ') : '  нет — чисто для Vite')
