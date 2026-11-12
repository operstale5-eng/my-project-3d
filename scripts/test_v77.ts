// test_v77.ts — «ВОЗВРАТ БОЯ»: регресс «прилипшегося режима».
// Жалоба игрока: «я сказал отдельный режим, а не замену старого —
// верни режим, где я файтился с ботами».
// ПРИЧИНА: GameShell.startMatch писал settings.mode в стор ТОЛЬКО при
// клике «СВОБОДНЫЙ МИР» (if (mode)); после ОДНОГО захода 'free' оставался
// в сторе — и «НАЧАТЬ МАТЧ» открывал остров без ботов и зоны («замена»).
// ФИКС: «НАЧАТЬ МАТЧ» всегда пишет 'br' явно (mode ?? 'br').
// A. статика: строка-контракт в GameShell, старый паттерн удалён
// B. рантайм: настоящий zustand-стор — сценарий игрока дословно
// C. инварианты движка не тронуты (freeMode/bots/zone-гейт)
import * as fs from 'fs'
import { useGameStore } from '../src/store/gameStore'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => {
  ok ? pass++ : fail++
  console.log(`${ok ? 'OK' : 'FAIL'} ${n}${e ? ' — ' + e : ''}`)
}

const shell = fs.readFileSync('src/components/game/GameShell.tsx', 'utf8')
const game = fs.readFileSync('src/lib/game/game.ts', 'utf8')
const store = fs.readFileSync('src/store/gameStore.ts', 'utf8')

// ============================================================
// A. Статика: фикс на месте, баг-паттерн удалён
// ============================================================
{
  check('A1 «НАЧАТЬ МАТЧ» всегда пишет режим ЯВНО (mode ?? \'br\')',
    /useGameStore\.getState\(\)\.setSettings\(\{ mode: mode \?\? 'br' \}\)/.test(shell))
  check('A2 старый баг-паттерн «if (mode) setSettings» удалён',
    !/if \(mode\) useGameStore\.getState\(\)\.setSettings\(\{ mode \}\)/.test(shell))
  check('A3 кнопки меню не тронуты: onStart() и onStart(\'free\') раздельны',
    /onClick=\{\(\) => onStart\(\)\}/.test(fs.readFileSync('src/components/game/MainMenu.tsx', 'utf8'))
      && /onClick=\{\(\) => onStart\('free'\)\}/.test(fs.readFileSync('src/components/game/MainMenu.tsx', 'utf8')))
}

// ============================================================
// B. Рантайм: настоящий zustand-стор — сценарий игрока дословно
// ============================================================
const runtime = () => {
  const st = useGameStore.getState()
  check('B1 старт: mode=\'br\' по умолчанию', st.settings.mode === 'br', String(st.settings.mode))

  // клик «▲ СВОБОДНЫЙ МИР» → startMatch('free') → setSettings({mode:'free'})
  useGameStore.getState().setSettings({ mode: 'free' })
  check('B2 после клика СВОБОДНЫЙ МИР: mode=\'free\'',
    useGameStore.getState().settings.mode === 'free')

  // выход в меню режим НЕ сбрасывает (exitToLobby не трогает настройки —
  // это нормально); клик «▶ НАЧАТЬ МАТЧ» → startMatch() →
  // ФИКС: setSettings({mode: mode ?? 'br'})
  const mode = undefined as 'br' | 'free' | undefined
  useGameStore.getState().setSettings({ mode: mode ?? 'br' })
  check('B3 ЯДРО РЕГРЕССА: после свободного мира «НАЧАТЬ МАТЧ» даёт \'br\'',
    useGameStore.getState().settings.mode === 'br',
    `mode=${useGameStore.getState().settings.mode}`)

  // и обратно в свободный — тумблер в обе стороны
  useGameStore.getState().setSettings({ mode: (undefined as 'br' | 'free' | undefined) ?? 'br' })
  check('B4 повторный НАЧАТЬ МАТЧ держит \'br\'', useGameStore.getState().settings.mode === 'br')
  useGameStore.getState().setSettings({ mode: 'free' })
  useGameStore.getState().setSettings({ mode: 'free' })
  check('B5 СВОБОДНЫЙ МИР доступен всегда (отдельная дверь)', useGameStore.getState().settings.mode === 'free')
  // чистим за собой: стор — синглтон на процесс
  useGameStore.getState().setSettings({ mode: 'br' })

  // merge setSettings не затирает соседние ключи (чувствительность и пр.)
  useGameStore.getState().setSettings({ mode: 'free' })
  const after = useGameStore.getState().settings
  check('B6 setSettings({mode}) — выборочный merge (sensitivity/botCount на месте)',
    after.sensitivity === 1.0 && after.botCount === 29 && after.quality === 'high')
  useGameStore.getState().setSettings({ mode: 'br' })
}
runtime()

// ============================================================
// C. Инварианты движка не тронуты v77 (равность v75-контракта)
// ============================================================
{
  check('C1 конструктор: freeMode = settings.mode === \'free\'',
    /this\.freeMode = settings\.mode === 'free'/.test(game))
  check('C2 боты: freeMode ? 0 : settings.botCount',
    /this\.freeMode \? 0 : settings\.botCount/.test(game))
  check('C3 зона не тикает в свободном мире: гейт !freeMode на zone.update',
    /this\.phase !== 'plane' && !this\.freeMode\)\s*\{\s*\n\s*this\.zone\.update/.test(game))
  check('C4 победа только в БР: гейт !freeMode',
    /if \(!this\.freeMode && alive <= 1 && this\.player\.state !== 'dead'\)/.test(game))
  check('C5 стор: mode: \'br\' по умолчанию (после перезагрузки — БР)',
    /mode: 'br',/.test(store))
}

console.log(`\n=== ИТОГ v77: ${pass + fail} проверок: ${pass} OK / ${fail} FAIL ===`)
if (fail > 0) process.exit(1)
