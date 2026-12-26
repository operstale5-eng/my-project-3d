// v284 «ПРИ ВЫСТРЕЛЕ ВСЁ АНИМАЦИИ РАЗОМ» — проверка конвейера клипов
// live-китов на РЕАЛЬНЫХ GLB: фильтр gunClipIsWanted + мега-субклипы
// extractFireSubclip + выбор fire/reload pickGunActions. Логика
// импортируется изweapons3d.ts напрямую (компиляция esbuild'ом),
// т.е. скрипт проверяет РОВНО то, что делает игра.
//
// Запуск: node scripts/v284_anim_check.mjs
// Node-полифиллы браузерного окружения (GLTFLoader ждёт self/Image)
globalThis.self = globalThis
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

// 1) компилируем weapons3d.ts → scripts/.build/w3d.mjs (three — external;
// ВАЖНО: бандл кладём ВНУТРИ проекта — из /tmp пакет three не резолвится)
import { mkdirSync } from 'node:fs'
const ROOT = '/home/z/my-project'
mkdirSync(`${ROOT}/scripts/.build`, { recursive: true })
execFileSync('npx', ['esbuild', `${ROOT}/src/lib/game/weapons3d.ts`,
  '--bundle', '--format=esm', '--outfile=/home/z/my-project/scripts/.build/w3d.mjs', '--external:three',
  '--log-level=error'], { cwd: ROOT, stdio: 'inherit' })
const w3d = await import(`${ROOT}/scripts/.build/w3d.mjs`)

// 2) id стволов игры → файл кита (как FPS_GUN_FILES в weapons3d.ts)
const { FPS_GUN_FILES, trimGlbJsonTail, filterGunClips, pickGunActions } = w3d
const byFile = new Map(Object.entries(FPS_GUN_FILES).map(([id, f]) => [f.replace('anim/', ''), id]))

// 3) поехали по всем GLB
const dir = `${ROOT}/public/models/weapons/anim`
const files = readdirSync(dir).filter(f => f.endsWith('.glb')).sort()
const loader = new GLTFLoader()
loader.setMeshoptDecoder(MeshoptDecoder)   // сжатые GLB (травы-ветер и др.)
const rows = []
let fails = 0
for (const f of files) {
  const id = byFile.get(f) ?? f.replace('.glb', '')
  const buf = trimGlbJsonTail(readFileSync(`${dir}/${f}`).buffer.slice(0))
  let all
  try {
    all = await new Promise((res, rej) =>
      loader.parse(buf, '', g => res(g.animations ?? []), rej))
  } catch (e) {
    rows.push({ id, file: f, err: String(e) }); fails++
    continue
  }
  const clips = filterGunClips(all)
  const acts = pickGunActions(clips)
  const fire = acts?.fire ?? null, reload = acts?.reload ?? null
  const mega = all.filter(c => w3d.isMegaGunClip(c))
  const subclipped = clips.filter(c => c.name.endsWith('_fire')).length
  // проверка требований: fire ≤ 1.0 с; в отфильтрованном списке нет нежелательных
  const unwanted = clips.filter(c => !w3d.gunClipIsWanted(c.name))
  const fireOk = !fire || fire.duration <= 1.0
  const ok = fireOk && unwanted.length === 0 && clips.length > 0
  if (!ok) fails++
  rows.push({
    id, file: f, ok, fireOk, unwanted: unwanted.map(c => c.name),
    fire: fire && { name: fire.name, dur: +fire.duration.toFixed(2), tracks: fire.tracks.length },
    reload: reload && { name: reload.name, dur: +reload.duration.toFixed(2) },
    megaIn: mega.map(c => `${c.name}(${c.duration.toFixed(1)}s)`),
    subclipped, clips: clips.map(c => `${c.name}[${c.duration.toFixed(2)}s]`),
    allCount: all.length,
  })
}

// 4) отчёт
console.log(`v284_anim_check: ${rows.length} GLB, fails=${fails}\n`)
for (const r of rows) {
  console.log(`${r.ok ? 'OK ' : 'FAIL'} ${r.id.padEnd(8)} (${r.file}, клипов в GLB: ${r.allCount})`)
  if (r.err) { console.log(`     ERROR: ${r.err}`); continue }
  console.log(`     fire  : ${r.fire ? `${r.fire.name} | ${r.fire.dur}s | ${r.fire.tracks} треков` : '—'}`)
  console.log(`     reload: ${r.reload ? `${r.reload.name} | ${r.reload.dur}s` : '—'}`)
  if (r.megaIn.length) console.log(`     mega→subclip: ${r.megaIn.join(', ')} → ${r.subclipped} fire-субклип(ов)`)
  console.log(`     clips после фильтра (${r.clips.length}): ${r.clips.join(', ') || '—'}`)
  if (r.unwanted.length) console.log(`     !!! нежелательные прошли фильтр: ${r.unwanted.join(', ')}`)
  if (!r.fireOk) console.log(`     !!! fire длиннее 1.0 с`)
}
console.log(`\nИТОГ: ${fails === 0 ? 'ВСЕ СТВОЛЫ ЧИСТЫ' : `ЕСТЬ ПРОБЛЕМЫ: ${fails}`}`)
process.exit(fails === 0 ? 0 : 1)
