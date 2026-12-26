// v286_kit_check.mjs — СМОУК новой поз-машины: esbuild-бандл soldier.ts
// (как в игре), загрузка ВСЕХ клипов CLIP_FILES из public/models/anims
// через тот же loadSoldierKit-пайплайн (FBXLoader.parse, preprocessClip,
// обрезка kneelIdle), проверка:
//   • каждый SoldierClipName имеет действие (файл пришёл и распарсился);
//   • новые v286-клипы: pistolWalk/pistolStrafeL/R/pistolRunFR/FL/
//     pistolJump/pistolJumpRun/pistolKneel*/kneelIdle/proneToCrouch/
//     proneTurnR/proneRollL/jumpLong/crawlFaster/runGrenade;
//   • поз-машина updateSoldierAnim гоняется по всем ключевым веткам
//     (пистолет-локомоция, колено, лёжа-повороты) без исключений;
//   • длительность клипов положительная, у once-клипов LoopOnce.
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const ROOT = '/home/z/my-project'

const ENTRY = `
;(globalThis as any).self = (globalThis as any).self ?? globalThis
;(globalThis as any).window = (globalThis as any).window ?? globalThis
;(globalThis as any).ProgressEvent = (globalThis as any).ProgressEvent ?? class {
  constructor(_t: string, _i: any) {}
}
;(globalThis as any).document = (globalThis as any).document ?? {} as any
;(globalThis as any).document.createElement = (globalThis as any).document.createElement
  ?? ((_tag: string) => {
    const el: any = { tagName: _tag, style: {}, setAttribute() {}, appendChild() {}, addEventListener() {}, removeEventListener() {}, width: 0, height: 0, src: '' }
    if (_tag === 'canvas') {
      el.getContext = (_kind: string) => ({
        fillRect() {}, clearRect() {}, drawImage() {}, beginPath() {},
        moveTo() {}, lineTo() {}, closePath() {}, stroke() {}, fill() {}, bezierCurveTo() {}, quadraticCurveTo() {}, arcTo() {}, clip() {}, ellipse() {}, setLineDash() {}, createPattern: () => ({}),
        arc() {}, rect() {}, save() {}, restore() {}, translate() {},
        rotate() {}, scale() {}, setTransform() {}, getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
        putImageData() {}, createLinearGradient: () => ({ addColorStop() {} }),
        fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '',
        measureText: () => ({ width: 0 }), fillText() {}, strokeText() {},
      })
      el.toDataURL = () => 'data:image/png;base64,'
    }
    return el
  })
;(globalThis as any).document.createElementNS = (globalThis as any).document.createElementNS
  ?? ((_ns: string, tag: string) => ({ tagName: tag, style: {}, setAttribute() {}, appendChild() {}, addEventListener() {}, removeEventListener() {}, width: 0, height: 0, src: '' }))
// Node 24: нативные fetch/Request не принимают ОТНОСИТЕЛЬНЫЕ URL —
// подменяем на дисковый читатель public/ с ПОЛНЫМ моком Response
// (three FileLoader ждёт status 200, body.getReader(), headers)
;(globalThis as any).Request = class {
  url: string
  constructor(url: string) { this.url = url }
}
;(globalThis as any).fetch = async (u: any) => {
  const url = typeof u === 'string' ? u : (u?.url ?? String(u))
  const p = ${JSON.stringify(ROOT + '/public')} + decodeURIComponent(url.split('?')[0])
  if (!existsSync(p)) throw new Error('нет файла ' + url)
  const data = readFileSync(p)
  const stream = new ReadableStream({
    start(c: any) { c.enqueue(new Uint8Array(data)); c.close() },
  })
  return {
    status: 200, statusText: 'OK', url,
    headers: { get: () => String(data.byteLength) },
    body: { getReader: () => new ReadableStream({ start: (c: any) => { c.enqueue(new Uint8Array(data)); c.close() } }).getReader() },
    arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
  }
}

import * as THREE from 'three'
import { readFileSync, existsSync } from 'node:fs'
import { loadSoldierKit, createSoldierVisual, updateSoldierAnim, CLIP_FILES, type SoldierClipName } from ${JSON.stringify(ROOT + '/src/lib/game/soldier')}

async function main() {
  // до кита: пофайловая диагностика — какой FBX не грузится
  const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js')
  for (const nm of Object.keys(CLIP_FILES) as SoldierClipName[]) {
    const f = (CLIP_FILES as any)[nm]
    try {
      const g: any = await new FBXLoader().loadAsync('/models/anims/' + f)
      if (!g.animations?.length) console.log('NOANIM  ' + f)
    } catch (e) {
      console.log('FBXFAIL ' + f + ': ' + String(e).slice(0, 90))
    }
  }
  const kit = await loadSoldierKit()
  if (!kit) { console.log('FAIL: kit не собрался'); process.exit(1) }
  const names = Object.keys(CLIP_FILES) as SoldierClipName[]
  console.log('клипов в CLIP_FILES: ' + names.length)
  const missing = names.filter(n => !kit.clips[n])
  if (missing.length) { console.log('FAIL нет клипов: ' + missing.join(', ')); process.exit(1) }
  const zeroDur = names.filter(n => kit.clips[n].duration <= 0.05)
  if (zeroDur.length) console.log('WARN длительность ~0: ' + zeroDur.join(', '))

  // спавн анимации + прогон всех ключевых веток поз-машины
  const root = createSoldierVisual(kit, 'akm', () => 0.5)
  const anim = (root.userData.soldier ?? null) as any
  if (!anim) { console.log('FAIL: soldier-анимация не создана'); process.exit(1) }
  const pistolRoot = createSoldierVisual(kit, 'p92', () => 0.5)
  const pistolAnim = (pistolRoot.userData.soldier ?? null) as any
  if (!pistolAnim) { console.log('FAIL: пистолетная анимация не создана'); process.exit(1) }
  pistolAnim.gunPistol = true

  const cases: [string, any, THREE.AnimationMixer?][] = []
  const mk = (label: string, bot: any) => cases.push([label, bot])
  // v286-ветки
  mk('пистолет: ходьба', { state: 'ground', speedNow: 2, alive: true, fireT: 0, id: 20, fwd: 2, side: 0, gunPistol: true })
  mk('пистолет: стрейф R', { state: 'ground', speedNow: 2, alive: true, fireT: 0, id: 20, fwd: 0, side: 2, gunPistol: true })
  mk('пистолет: стрейф L', { state: 'ground', speedNow: 2, alive: true, fireT: 0, id: 20, fwd: 0, side: -2, gunPistol: true })
  mk('пистолет: дуга FR бег', { state: 'ground', speedNow: 5, alive: true, fireT: 0, id: 20, fwd: 4, side: 3, gunPistol: true })
  mk('пистолет: дуга FL бег', { state: 'ground', speedNow: 5, alive: true, fireT: 0, id: 20, fwd: 4, side: -3, gunPistol: true })
  mk('пистолет: idle', { state: 'ground', speedNow: 0, alive: true, fireT: 0, id: 20, fwd: 0, side: 0, gunPistol: true })
  mk('пистолет: бег прямо', { state: 'ground', speedNow: 5, alive: true, fireT: 0, id: 20, fwd: 5, side: 0, gunPistol: true })
  mk('пистолет: колено статика', { state: 'ground', speedNow: 0, alive: true, fireT: 0, id: 20, kneel: true, gunPistol: true })
  mk('винтовка: колено статика', { state: 'ground', speedNow: 0, alive: true, fireT: 0, id: 20, kneel: true })
  mk('пистолет: выход kneelOut oneShot', { state: 'ground', speedNow: 0, alive: true, fireT: 0, id: 20, oneShot: 'pistolKneelOut', gunPistol: true })
  mk('колено: статика', { state: 'ground', speedNow: 0, alive: true, fireT: 0, id: 20, kneel: true })
  mk('лёжа: поворот вправо', { state: 'ground', speedNow: 0, alive: true, fireT: 0, id: 20, prone: true, turnRate: -0.8 })
  mk('лёжа: поворот влево', { state: 'ground', speedNow: 0, alive: true, fireT: 0, id: 20, prone: true, turnRate: 0.8 })
  mk('лёжа: быстрое ползание', { state: 'ground', speedNow: 1.4, alive: true, fireT: 0, id: 20, prone: true, fwd: 1.4 })
  mk('лёжа: proneToCrouch oneShot', { state: 'ground', speedNow: 0, alive: true, fireT: 0, id: 20, prone: true, oneShot: 'proneToCrouch' })
  // v287
  mk('лёжа: отползание назад на локтях', { state: 'ground', speedNow: 0.6, alive: true, fireT: 0, id: 20, prone: true, fwd: -0.6 })
  mk('усталость: трёт глаза', { state: 'ground', speedNow: 0, alive: true, fireT: 0, id: 20, tired: true })
  // v288
  mk('присед: шаг вперёд PRP', { state: 'ground', speedNow: 1.4, alive: true, fireT: 0, id: 20, crouched: true, fwd: 1.4, side: 0 })
  mk('присед: шаг назад PRP', { state: 'ground', speedNow: 1.4, alive: true, fireT: 0, id: 20, crouched: true, fwd: -1.4, side: 0 })
  mk('присед: шаг влево PRP', { state: 'ground', speedNow: 1.4, alive: true, fireT: 0, id: 20, crouched: true, fwd: 0, side: -1.4 })
  mk('поворот 90° вправо стоя', { state: 'ground', speedNow: 0, alive: true, fireT: 0, id: 20, turnRate: -1.2 })
  mk('поворот 90° влево стоя', { state: 'ground', speedNow: 0, alive: true, fireT: 0, id: 20, turnRate: 1.2 })
  mk('спринт назад', { state: 'ground', speedNow: 6.4, alive: true, fireT: 0, id: 20, fwd: -6.4, side: 0 })
  mk('спринт назад-вправо', { state: 'ground', speedNow: 6.4, alive: true, fireT: 0, id: 20, fwd: -6, side: 3 })
  mk('ходьба диагональ вперёд-влево', { state: 'ground', speedNow: 1.8, alive: true, fireT: 0, id: 20, fwd: 1.6, side: -0.9 })
  mk('старт отползания назад', { state: 'ground', speedNow: 0.4, alive: true, fireT: 0, id: 20, prone: true, proneT: 0.5, fwd: -0.4 })

  let fails = 0
  for (const [label, bot] of cases) {
    try {
      const target = (pistolAnim && bot.gunPistol) ? pistolAnim : anim
      if (pistolAnim && bot.gunPistol) { delete bot.gunPistol }
      // прогон 3 кадров — клип переключается и тикает
      for (let i = 0; i < 3; i++) updateSoldierAnim(bot, target, 1 / 60)
      console.log('OK  ' + label + ' → ' + target.current)
    } catch (e) {
      console.log('FAIL ' + label + ': ' + e)
      fails++
    }
  }

  // once-клипы: LoopOnce выставлен?
  const onceList: SoldierClipName[] = ['pistolKneelIn', 'pistolKneelOut', 'proneToCrouch',
    'proneRollL', 'jumpLong', 'runGrenade', 'pistolJump', 'pistolJumpRun']
  for (const n of onceList) {
    const a = anim.actions[n]
    if (!a) { console.log('FAIL нет действия ' + n); fails++; continue }
    if (a.loop !== THREE.LoopOnce) { console.log('FAIL ' + n + ': loop не Once'); fails++ }
    else console.log('OK  ' + n + ' LoopOnce, dur=' + a.getClip().duration.toFixed(2) + 'с')
  }

  console.log(fails === 0 ? 'ИТОГ: ВСЁ ЧИСТО' : 'ИТОГ: fails=' + fails)
  process.exit(fails === 0 ? 0 : 1)
}
main().catch(e => { console.log('CRASH ' + e); process.exit(1) })
`

const tmp = mkdtempSync(join(tmpdir(), 'v286k-'))
writeFileSync(join(tmp, 'entry.ts'), ENTRY)
await build({
  entryPoints: [join(tmp, 'entry.ts')],
  bundle: true, format: 'esm', platform: 'node', target: 'es2022',
  outfile: join(tmp, 'b.mjs'), logLevel: 'error',
  alias: { three: ROOT + '/node_modules/three' },
  // soldier.ts — прямой путь (entry лежит во временном каталоге)
  tsconfig: ROOT + '/tsconfig.json',
})
const { spawnSync } = await import('node:child_process')
const res = spawnSync('node', [join(tmp, 'b.mjs')], { stdio: 'inherit', cwd: ROOT })
process.exit(res.status ?? 1)
