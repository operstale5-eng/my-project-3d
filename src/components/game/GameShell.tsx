// ============================================================
// GameShell: монтирует движок, ввод (мышь/клавиатура), пауза
// ============================================================

'use client'

import { useEffect, useRef, useCallback, useState } from 'react'
import { Game } from '@/lib/game/game'
import type { GameSettings } from '@/lib/game/game'
import { terrainHeight } from '@/lib/game/world'
import { audio, menuMusic } from '@/lib/game/audio'
import { useGameStore } from '@/store/gameStore'
import HUD from './HUD'
import RadioPanel from './RadioPanel'
import InventoryUI from './InventoryUI'
import EndScreen from './EndScreen'
import MainMenu from './MainMenu'
import LoadingScreen from './LoadingScreen'

declare global {
  interface Window { __gameRef?: { current: Game | null } }
}

export default function GameShell() {
  const screen = useGameStore(s => s.screen)
  const setScreen = useGameStore(s => s.setScreen)
  const setHUD = useGameStore(s => s.setHUD)
  const addKill = useGameStore(s => s.addKill)
  const setResult = useGameStore(s => s.setResult)
  const recordResult = useGameStore(s => s.recordResult)
  const setInventoryOpen = useGameStore(s => s.setInventoryOpen)
  const setMapOpen = useGameStore(s => s.setMapOpen)
  const inventoryOpen = useGameStore(s => s.inventoryOpen)
  const mapOpen = useGameStore(s => s.mapOpen)
  const paused = useGameStore(s => s.paused)
  const result = useGameStore(s => s.result)
  const setSpectating = useGameStore(s => s.setSpectating)
  const setPaused = useGameStore(s => s.setPaused)
  const settings = useGameStore(s => s.settings)
  const setSettings = useGameStore(s => s.setSettings)
  const setLootPrompt = useGameStore(s => s.setLootPrompt)
  const setPickupToast = useGameStore(s => s.setPickupToast)
  // v15 «ШТУРМ»: сброс протекающего UI + боевые тосты
  const resetTransient = useGameStore(s => s.resetTransient)
  const pushEventToast = useGameStore(s => s.pushEventToast)

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const gameRef = useRef<Game | null>(null)
  const rafRef = useRef(0)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [gameKey, setGameKey] = useState(0)
  const [mouseLocked, setMouseLocked] = useState(false)
  // v61 «ПУСК»: сбой создания движка (WebGL/GPU) — вместо белого экрана
  const [engineError, setEngineError] = useState<string | null>(null)
  // v196 «ЭКРАН ЗАГРУЗКИ» (возвращён в v277 — выпадал из меню в v272-v276):
  // кнопки меню сначала показывают экран загрузки (прогрев оружия/леса),
  // матч стартует по «ИГРАТЬ СЕЙЧАС» или автоматически при готовности
  const [loading, setLoading] = useState(false)
  const pendingModeRef = useRef<'br' | 'free' | 'winter' | 'victory'>('br')

  useEffect(() => {
    window.__gameRef = gameRef
    // v15 БАГФИКС «ESC не открывает паузу»: при захваченной мыши браузер
    // ПЕРВЫЙ ESC съедает сам (выход из lock) — keydown до страницы не
    // доходит, и обещанная подсказкой пауза не открывалась. Теперь потеря
    // lock-а в игре без открытого UI = запрос паузы (как в десктопных играх)
    const onLockChange = () => {
      const locked = document.pointerLockElement === canvasRef.current
      setMouseLocked(locked)
      if (!locked) {
        const st = useGameStore.getState()
        const inGame = st.screen === 'game' && !st.inventoryOpen && !st.mapOpen
          && !st.paused && st.result === null
        if (inGame && gameRef.current && !gameRef.current.spectating) setPaused(true)
      }
    }
    document.addEventListener('pointerlockchange', onLockChange)
    return () => {
      document.removeEventListener('pointerlockchange', onLockChange)
      if (window.__gameRef) window.__gameRef.current = null
    }
  }, [setPaused])

  // ------------------------------------------------------------
  // Запуск матча: игра создаётся в эффекте ниже после монтирования канваса
  // v75 «СВОБОДНЫЙ МИР»: тот же конвейер, но settings.mode='free'
  // ------------------------------------------------------------
  const startMatch = useCallback((mode?: 'br' | 'free' | 'winter' | 'victory') => {
    if (gameRef.current) {
      gameRef.current.dispose()
      gameRef.current = null
    }
    // v292 «ПОВТОР = НОВЫЙ CANVAS»: после dispose WebGL-контекст
    // канваса мёртв, а второй контекст на том же канвасе браузер не
    // даёт — рендер молча рисовал в пустоту (белый экран). Ключ
    // инкрементится ЗДЕСЬ, до setScreen: React подменит canvas на
    // новый DOM-узел, движок получит чистый контекст
    setGameKey(k => k + 1)
    // v277: экран загрузки — кнопки меню зовут beginLoading, сам старт
    // происходит отсюда по «ИГРАТЬ СЕЙЧАС»/автовходу (как в v271)
    useGameStore.getState().setSettings({ mode: mode ?? 'br' })
    // v15 БАГФИКС «прошлый матч протекает в новый»: HP/патроны/килл-фид
    // и тосты прошлого матча оставались на экране первые секунды нового
    resetTransient()
    setResult(null)
    setSpectating(false)
    setInventoryOpen(false)
    setMapOpen(false)
    setPaused(false)
    setScreen('game')
  }, [setScreen, setResult, setSpectating, setInventoryOpen, setMapOpen, setPaused, resetTransient])

  // v196/v277: кнопка меню → показать экран загрузки (режим ждёт в ref),
  // «ИГРАТЬ СЕЙЧАС»/автовход → начать матч с сохранённым режимом
  const beginLoading = useCallback((mode?: 'br' | 'free' | 'winter' | 'victory') => {
    pendingModeRef.current = mode ?? 'br'
    setLoading(true)
  }, [])
  const enterFromLoading = useCallback(() => {
    const mode = pendingModeRef.current
    pendingModeRef.current = 'br'
    setLoading(false)
    startMatch(mode)
  }, [startMatch])

  // ------------------------------------------------------------
  // v177 «МУЗЫКА МЕНЮ»: тёмный военный эмбиент (Arena Breakout-
  // стиль) играет в ГЛАВНОМ МЕНЮ. Браузеры разрешают аудио только
  // после жеста пользователя — слушаем первый клик/клавишу/тач в
  // меню и запускаем трек (fade-in 2.2 с). При старте матча —
  // fade-out 2.4 с (музыка уступает месту боевым звукам), при
  // возврате в меню (смерть → «В ЛОББИ») — запускается снова.
  // ------------------------------------------------------------
  useEffect(() => {
    if (screen === 'game') {
      // старт матча: гасим музыку с фейдом
      menuMusic.stop(2.4)
      return
    }
    // мы в меню (или на экране выбора): ждём первый жест
    const kick = () => {
      audio.init()
      audio.resume()
      if (audio.ctx && audio.master) {
        menuMusic.start(audio.ctx, audio.master, 0.5)
      }
      window.removeEventListener('pointerdown', kick)
      window.removeEventListener('keydown', kick)
      window.removeEventListener('touchstart', kick)
    }
    window.addEventListener('pointerdown', kick)
    window.addEventListener('keydown', kick)
    window.addEventListener('touchstart', kick)
    return () => {
      window.removeEventListener('pointerdown', kick)
      window.removeEventListener('keydown', kick)
      window.removeEventListener('touchstart', kick)
    }
  }, [screen])

  // ------------------------------------------------------------
  // Создание игры + игровой цикл (один эффект — без setState внутри)
  // v15 КРИТ. БАГФИКС «замерзание при смене настроек»: settings был в
  // зависимостях эффекта — любое движение ползунка в паузе
  // пересоздавало эффект, cleanup гасил RAF-цикл, а guard
  // (gameRef.current уже создан) не давал запустить его заново —
  // мир замирал навсегда. Теперь настройки читаются из стора
  // ВНУТРИ эффекта, а эффект зависит только от screen/gameKey.
  // ------------------------------------------------------------
  useEffect(() => {
    if (screen !== 'game' || !canvasRef.current || gameRef.current) return
    const st0 = useGameStore.getState()
    // v15 «ПОЗЫВНОЙ»: ник из меню finally доезжает до движка — раньше
    // собирался в меню, но нигде не использовался (килл-фид всегда «ВЫ»)
    let nick = 'ВЫ'
    try { nick = (window.localStorage.getItem('br_nick') ?? '').trim().toUpperCase() || 'ВЫ' } catch { /* noop */ }
    const s: GameSettings = { ...st0.settings, nick }
    // v61 «ПУСК»: ЛЮБАЯ ошибка создания мира (WebGL недоступен,
    // сбой GPU/драйвера, OOM на слабой машине, битые настройки
    // после стрима превью в чате) раньше роняла ВЕСЬ React-апгрейд
    // до белого экрана «игра не запускается». Теперь — экран ошибки
    // с кнопкой «в меню»: пользователь может попробовать снова
    // (например, после перезапуска превью) вместо вечной загрузки
    let game: Game | null = null
    try {
      game = new Game(canvasRef.current, s, {
      onHUD: h => setHUD(h),
      onKillFeed: e => addKill(e),
      // v15 БАГФИКС «невидимый курсор на экране смерти»: раньше замок
      // мыши не снимался — итоговый экран рисовался с заблокированным
      // (невидимым) курсором, и первой ESC «съедался» браузером
      onMatchEnd: r => {
        document.exitPointerLock?.()
        setResult(r)
        recordResult(r)
      },
      onLootPrompt: p => setLootPrompt(p),
      onEventToast: (title, sub) => pushEventToast(title, sub),
      onSpectateEnd: () => {
        // матч в наблюдении закончился — показываем итог с победителем
        document.exitPointerLock?.()
        setSpectating(false)
        const g = gameRef.current
        if (g?.result) setResult(g.result)
      },
    })
    } catch (err) {
      console.error('[СТАЛЬНОЙ РЕВЕРС] не удалось создать движок:', err)
      setEngineError(String((err as Error)?.message ?? err ?? 'неизвестная ошибка'))
      return
    }
    const game1 = game
    gameRef.current = game1
    game1.start()

    // v61 «ПУСК»: исключение в кадре (граничный случай физики, битые
    // настройки после сбоя стрима-превью, OOM посреди матча) раньше
    // убивало RAF-цикл НАВСЕГДА — картинка замирала в «игра не
    // запускается» без единого сообщения. Теперь: единичный кадр падает —
    // логируем и живём дальше; ЛАВИНА (120 подряд, ~2 с) — движок
    // останавливаем и честно показываем панель сбоя
    let frameErrors = 0

    // v290 «ЛИМИТ FPS»: пропуск кадров — движок знает потолок
    let lastTick = performance.now()
    const loop = () => {
      const now = performance.now()
      const g = gameRef.current
      if (g && !g.isDisposed()) {
        const st = useGameStore.getState()
        // в режиме наблюдателя матч жив — ввод игрока отключён, но ESC работает
        const anyUi = st.inventoryOpen || st.mapOpen || st.paused
          || (st.result !== null && !st.spectating)
        if (anyUi) {
          g.player.keys = {}
          g.player.firing = false
        }
        // v54: pointer lock потерян (alt-tab/ESC браузера) — спуск
        // обязан отжаться, иначе автоогонь (теперь в game.update,
        // а не в setInterval) продолжился бы без прицела
        if (!document.pointerLockElement) g.player.firing = false
        // v15 БАГФИКС «пауза не останавливает мир»: раньше боты/зона/
        // гранаты жили при открытом меню паузы — игрока могли убить
        // «во время паузы». Пауза теперь ДЕЙСТВИТЕЛЬНО замораживает
        // матч (инвентарь и карта, как в PUBG, игру НЕ ставят)
        // v290: целевой FPS (fpsCap) — кадры чаще 1000/cap мс
        // пропускаются (рендер дешевле, VRAM кулер тише)
        const minMs = g.fpsMinMs ?? 0
        if (minMs > 0 && now - lastTick < minMs) {
          rafRef.current = requestAnimationFrame(loop)
          return
        }
        lastTick = now
        if (!st.paused) {
          try {
            g.update()
            frameErrors = 0
          } catch (err) {
            console.error('[СТАЛЬНОЙ РЕВЕРС] кадр упал:', err)
            if (++frameErrors > 120) {
              setEngineError(String((err as Error)?.message ?? err ?? 'движок упал в кадре'))
              try { g.dispose() } catch { /* уже мёртв — просто отпускаем */ }
              gameRef.current = null
              return
            }
          }
        }
        // v22: свободный обзор гасим при любом UI (залипание ALT)
        if (anyUi) g.player.freeLook = false
      }
      rafRef.current = requestAnimationFrame(loop)
    }
    rafRef.current = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(rafRef.current)
    // v15: settings СОЗНАТЕЛЬНО исключён из зависимостей (см. комментарий выше);
    // ник — только при создании матча, дальше не меняется
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, gameKey, setHUD, addKill, setResult, recordResult, setLootPrompt, pushEventToast])

  // ------------------------------------------------------------
  // Ввод
  // ------------------------------------------------------------
  useEffect(() => {
    if (screen !== 'game') return

    const onKeyDown = (e: KeyboardEvent) => {
      const g = gameRef.current
      if (!g) return
      // v49 БАГФИКС «клавиатура за экраном победы»: anyUi в keyDown не
      // учитывал result — победитель мог кидать гранаты/садиться за
      // пулемёт «сквозь» итоговый экран (в RAF-цикле и кликах гейт
      // был). Синхронизировано с loop/onMouseDown
      const anyUi = useGameStore.getState().inventoryOpen || useGameStore.getState().mapOpen || useGameStore.getState().paused
        || (useGameStore.getState().result !== null && !useGameStore.getState().spectating)
      // v54 БАГФИКС «автоповтор клавиш»: keyDown не фильтровал e.repeat —
      // залипшая/удерживаемая клавиша дёргала ДИСКРЕТНЫЕ действия: G
      // выбрасывала весь запас гранат «кластером», ESC мигала меню.
      // Движение не страдает: первый keydown уже записал keys[]=true
      if (e.repeat) {
        if (e.code === 'Tab') e.preventDefault()
        return
      }
      if (e.code === 'Tab') {
        e.preventDefault()
        // v54: за экраном итога (не в наблюдении) интерфейсы закрыты
        if (useGameStore.getState().result !== null && !useGameStore.getState().spectating) return
        const cur = useGameStore.getState().inventoryOpen
        setInventoryOpen(!cur)
        setMapOpen(false)
        document.exitPointerLock?.()
        return
      }
      if (e.code === 'KeyM') {
        if (useGameStore.getState().result !== null && !useGameStore.getState().spectating) return
        const cur = useGameStore.getState().mapOpen
        setMapOpen(!cur)
        setInventoryOpen(false)
        document.exitPointerLock?.()
        return
      }
      if (e.code === 'Escape') {
        e.preventDefault()
        // v54 БАГФИКС «ESC в наблюдении открывал паузу»: HUD обещает
        // «ESC — ВЫЙТИ» — теперь честно выходим с итоговым экраном.
        // Пауза из наблюдения недоступна (матч ещё идёт — как в PUBG)
        if (gameRef.current?.spectating) {
          gameRef.current.exitSpectate()
          return
        }
        // v54: на экране итога ESC не поднимает паузу «под» оверлей
        if (useGameStore.getState().result !== null) return
        const cur = useGameStore.getState().paused
        setPaused(!cur)
        setInventoryOpen(false)
        setMapOpen(false)
        if (!cur) document.exitPointerLock?.()
        return
      }
      // в режиме наблюдателя F переключает ботов
      if (gameRef.current?.spectating) {
        if (e.code === 'KeyF') gameRef.current.cycleSpectate()
        return
      }
      if (anyUi) return

      g.player.keys[e.code] = true
      // v22 «ПОЛДЕНЬ»: СВОБОДНЫЙ ОБЗОР — удерживаем ALT, мышь крутит
      // голову (камеру), корпус и прицеливание не меняются.
      // preventDefault: без него keyup ALT в некоторых браузерах
      // уводит фокус в главное меню страницы
      if (e.code === 'AltLeft' || e.code === 'AltRight') {
        e.preventDefault()
        g.player.freeLook = true
        return
      }
      // v12: ПРОБЕЛ тоже раскрывает парашют (раньше — только ЛКМ,
      // хотя подсказка в HUD обещала F)
      // v58 «ДЕСАНТ»: под куполом у земли ПРОБЕЛ = ВЫРАВНИВАНИЕ (фларе) —
      // резкий выброс строп гасит скорости для мягкой посадки
      if (e.code === 'Space') {
        if (g.player.state === 'freefall') {
          g.player.openParachute()
          return
        }
        if (g.player.state === 'parachute' && g.player.agl() <= 10) {
          g.player.flare()
          return
        }
      }
      if (e.code === 'KeyF') {
        // прыжок с самолёта, парашют или подбор
        if (g.phase === 'plane' && !(g as unknown as { planeJumped: boolean }).planeJumped) {
          g.jumpFromPlane()
        } else if (g.player.state === 'freefall') {
          g.player.openParachute()
        } else {
          const label = g.interact()
          if (label) {
            setPickupToast(label)
            if (toastTimer.current) clearTimeout(toastTimer.current)
            toastTimer.current = setTimeout(() => setPickupToast(null), 1600)
          }
        }
      }
      if (e.code === 'KeyZ') g.player.toggleProne()
      // v286 «КОЛЕНО»: X — стойка на одном колене (ниже приседа,
      // стабильнее стрельба); повторное X — встать
      if (e.code === 'KeyX') g.player.toggleKneel()
      // v178 «ТОПЛИВО»: G — заправка машины канистрой из рюкзака
      // (+20 л мгновенно) или у колонки АЗС «Галоген» (повторные
      // нажатия/удержание — насос качает по 2 л)
      if (e.code === 'KeyG' && !e.repeat) {
        // v272 «КОНТЕКСТНЫЙ [G]»: у машины/колонки — ТОЛЬКО заправка;
        // вне контекста — [G] как граната (гейт ниже)
        const label = g.refuel()
        if (label) {
          setPickupToast(label)
          if (toastTimer.current) clearTimeout(toastTimer.current)
          toastTimer.current = setTimeout(() => setPickupToast(null), 1900)
        }
      }
      // v33 «НОЧНАЯ СМЕНА»: фонарик — конус света от камеры;
      // ночью ДЕМАСКИРУЕТ (боты замечают с ×1.55 дистанции)
      if (e.code === 'KeyL') {
        const label = g.toggleFlashlight()
        if (label) {
          setPickupToast(label)
          if (toastTimer.current) clearTimeout(toastTimer.current)
          toastTimer.current = setTimeout(() => setPickupToast(null), 1600)
        }
      }
      // v38 «СОВА»: ПНВ — пассивная ночная оптика: не демаскирует,
      // но батарея тает (90 с), а «ЗАРЯ»/молния слепят сильнее
      if (e.code === 'KeyN') {
        const label = g.toggleNV()
        if (label) {
          setPickupToast(label)
          if (toastTimer.current) clearTimeout(toastTimer.current)
          toastTimer.current = setTimeout(() => setPickupToast(null), 1600)
        }
      }
      if (e.code === 'KeyR') g.player.tryReload()
      if (e.code === 'Digit1') g.player.switchSlot(0)
      if (e.code === 'Digit2') g.player.switchSlot(1)
      if (e.code === 'Digit3') g.player.switchSlot(2)
      if (e.code === 'Digit4') g.player.switchSlot(3)
      // v272: [G] у машины/колонки занят заправкой — граната только вне контекста
      if (e.code === 'KeyG' && !g.canRefuelHere()) g.throwGrenade()
      if (e.code === 'KeyH') g.throwSmoke()
      if (e.code === 'KeyJ') g.throwMolotov()
      // v13 «ЗАРЯ»: светошумовая граната
      if (e.code === 'KeyK') g.throwFlash()
      // v37 «ЗАПАДНЯ»: постановка мины «ЛЕПЕСТОК» — с тостом-результатом
      // (лимит/вода/стена — игроку видно ПОЧЕМУ не поставилось)
      if (e.code === 'KeyB') {
        const label = g.placeMine()
        if (label) {
          setPickupToast(label)
          if (toastTimer.current) clearTimeout(toastTimer.current)
          toastTimer.current = setTimeout(() => setPickupToast(null), 1600)
        }
      }
      // v63 «ФИЛИН»: запуск/отзыв разведдрона — [V]
      if (e.code === 'KeyV') {
        const label = g.toggleDrone()
        if (label) {
          setPickupToast(label)
          if (toastTimer.current) clearTimeout(toastTimer.current)
          toastTimer.current = setTimeout(() => setPickupToast(null), 2600)
        }
      }
      // v12 БАГФИКС: медпакет был без хоткея — предмет нельзя было применить
      if (e.code === 'Digit5') g.player.useHeal('medkit')
      if (e.code === 'Digit6') g.player.useHeal('fish')   // v46: улов с рыбалки
      // v49: дичь с охоты — Т (трапеза); раньше предмет подбирался, но
      // НЕ имел ни хоткея, ни строчки в инвентаре — «мёртвый лут»
      if (e.code === 'KeyT') g.player.useHeal('meat')
      // v50 «ГРИБ»: тихая охота — трапеза грибами с лесной поляны
      if (e.code === 'KeyY') g.player.useHeal('mushroom')
      // v83 «ПЕРСОНАЖ»: [X] — вид от первого/третьего лица (тело —
      // тот же SWAT, что у ботов, ствол в руках)
      if (e.code === 'KeyX') {
        const label = g.toggleCamera()
        if (label) {
          setPickupToast(label)
          if (toastTimer.current) clearTimeout(toastTimer.current)
          toastTimer.current = setTimeout(() => setPickupToast(null), 1600)
        }
      }
      if (e.code === 'Digit7') g.player.useHeal('bandage')
      if (e.code === 'Digit8') g.player.useHeal('firstaid')
      if (e.code === 'Digit9') g.player.useHeal('energy')
      if (e.code === 'Digit0') g.player.useHeal('painkiller')
    }

    const onKeyUp = (e: KeyboardEvent) => {
      const g = gameRef.current
      if (!g) return
      g.player.keys[e.code] = false
      // v22: отпустили ALT — голова плавно возвращается (в player.update)
      if (e.code === 'AltLeft' || e.code === 'AltRight') {
        g.player.freeLook = false
      }
    }

    const onMouseDown = (e: MouseEvent) => {
      const g = gameRef.current
      if (!g) return
      const st = useGameStore.getState()
      // v15 КРИТ. БАГФИКС «кнопки итогового экрана не нажимаются»:
      // раньше result не учитывался — клик по «В ЛОББИ» сначала
      // захватывал pointer lock, и click улетал в канвас: кнопка не
      // срабатывала (soft-lock на экране смерти/победы)
      const anyUi = st.inventoryOpen || st.mapOpen || st.paused
        || (st.result !== null && !st.spectating)
      if (anyUi) return
      // клик по канвасу → pointer lock
      if (document.pointerLockElement !== canvasRef.current) {
        canvasRef.current?.requestPointerLock?.()
        audio.resume()
        return
      }
      if (e.button === 0) {
        // v63 «ФИЛИН»: оператор у пульта — без оружия в руках
        if (g.drone?.active) return
        g.player.firing = true
        if (g.player.state === 'freefall') g.player.openParachute()
        else g.player.tryFire()
      }
      if (e.button === 2) g.player.ads = true
    }

    const onMouseUp = (e: MouseEvent) => {
      const g = gameRef.current
      if (!g) return
      if (e.button === 0) g.player.firing = false
      if (e.button === 2) g.player.ads = false
    }

    const onMouseMove = (e: MouseEvent) => {
      const g = gameRef.current
      if (!g) return
      if (document.pointerLockElement === canvasRef.current) {
        // v63 «ФИЛИН»: за пультом оператора мышь ведёт FPV борта
        if (g.drone?.active) g.droneMouse(e.movementX, e.movementY)
        else g.player.onMouseMove(e.movementX, e.movementY)
      }
    }

    const onContext = (e: Event) => e.preventDefault()
    const onWheel = (e: WheelEvent) => {
      const g = gameRef.current
      if (!g) return
      // v51 БАГФИКС «скролл за экраном победы»: anyUi в keyDown/кликах
      // (v49) учитывал паузу и result — здесь НЕТ: скролл при открытом
      // меню/итоге менял слот (щелчок + СБРОС идущей перезарядки —
      // switchSlot обнуляет reloadTimer). Тот же гейт, что в keyDown
      const st = useGameStore.getState()
      const anyUi = st.inventoryOpen || st.mapOpen || st.paused
        || (st.result !== null && !st.spectating)
      if (anyUi) return
      const dir = e.deltaY > 0 ? 1 : -1
      let slot = g.player.inv.activeSlot
      for (let i = 0; i < 4; i++) {
        slot = (slot + dir + 4) % 4
        if (g.player.inv.slots[slot].weaponId !== null) break
      }
      g.player.switchSlot(slot)
    }

    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('keyup', onKeyUp)
    document.addEventListener('mousedown', onMouseDown)
    document.addEventListener('mouseup', onMouseUp)
    document.addEventListener('mousemove', onMouseMove)
    document.addEventListener('contextmenu', onContext)
    document.addEventListener('wheel', onWheel, { passive: true })

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('keyup', onKeyUp)
      document.removeEventListener('mousedown', onMouseDown)
      document.removeEventListener('mouseup', onMouseUp)
      document.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('contextmenu', onContext)
      document.removeEventListener('wheel', onWheel as EventListener)
    }
  }, [screen, setInventoryOpen, setMapOpen, setPaused, setPickupToast])

  // ------------------------------------------------------------
  // v54 БАГФИКС: автоогонь перенесён В КАДР (game.update) — интервал
  // 50 мс квантовал темп: БИЗОН терял 34% в/с, М-416 −12%. Код выше,
  // useEffect удалён (RAF-цикл уже гасит player.firing на anyUi/потере
  // pointer lock)
  // ------------------------------------------------------------

  // ------------------------------------------------------------
  const exitToLobby = () => {
    if (gameRef.current) {
      gameRef.current.dispose()
      gameRef.current = null
    }
    resetTransient()
    setResult(null)
    setSpectating(false)
    setPaused(false)
    setInventoryOpen(false)
    setMapOpen(false)
    setScreen('menu')
    document.exitPointerLock?.()
  }

  // ------------------------------------------------------------
  return (
    <div className="fixed inset-0 bg-black">
      {screen === 'menu' && <MainMenu onStart={beginLoading} />}
      {loading && screen === 'menu' && <LoadingScreen onEnter={enterFromLoading} />}

      {screen === 'game' && (
        <>
          <canvas
            key={gameKey}
            ref={canvasRef}
            className="absolute inset-0 w-full h-full block cursor-crosshair"
          />

          {/* v291 «ВЫБРОСИЛО С БЕЛЫМ ФОНОМ» (репорт юзера): WebGL-контекст
              умер посреди игры (драйвер/перегрев/OOM) — движок честно
              ждёт восстановления, но ЮЗЕР ЭТОГО НЕ ВИДЕЛ: белый экран
              без единого слова. Теперь — панель с кнопкой перезапуска */}
          {!engineError && gameRef.current?.contextLost && (
            <div className="absolute inset-0 z-[55] bg-black/85 backdrop-blur-sm flex items-center justify-center font-mono p-4">
              <div className="bg-neutral-900/95 border border-amber-500/40 rounded-lg p-6 w-[26rem] max-w-full text-white space-y-4 text-center">
                <h2 className="text-lg font-bold text-amber-300 tracking-widest">ГРАФИКА ПЕРЕЗАПУСКАЕТСЯ</h2>
                <p className="text-xs text-white/60 leading-relaxed">
                  Видеокарта сбросила графический контекст (перегрев, драйвер
                  или нехватка видеопамяти). Игра не вылетела — подождите пару
                  секунд, картинка вернётся сама. Если дольше 10 секунд —
                  перезапустите матч кнопкой ниже.
                </p>
                <button
                  onClick={() => { setEngineError(null); startMatch() }}
                  className="w-full py-2.5 bg-yellow-500 hover:bg-yellow-400 text-black font-bold rounded text-sm tracking-wider"
                >
                  ПЕРЕЗАПУСТИТЬ МАТЧ
                </button>
              </div>
            </div>
          )}

          {/* v61 «ПУСК»: сбой движка (WebGL/GPU/OOM/лавина ошибок кадра) —
              вместо белого/вечно-загружающегося экрана честная панель */}
          {engineError && (
            <div className="absolute inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center font-mono p-4">
              <div className="bg-neutral-900/95 border border-red-500/40 rounded-lg p-6 w-[26rem] max-w-full text-white space-y-4 text-center">
                <h2 className="text-lg font-bold text-red-300 tracking-widest">СБОЙ ДВИЖКА</h2>
                <p className="text-xs text-white/60 leading-relaxed">
                  {/WebGL context/i.test(engineError)
                    ? 'Окно игры потеряло графический процесс (чаще всего — сбой драйвера видеокарты или нехватка памяти). Полный перезапуск игры создаёт графический процесс заново.'
                    : 'Движок не смог создать или вести мир матча: перегруженная видеокарта (драйвер сбросил контекст), нехватка видеопамяти или сбой в кадре. Перезапустите матч — канвас будет создан заново. Если повторяется — перезапустите игру.'}
                </p>
                {/* v293 «ДИАГНОСТИКА НА МЕСТЕ»: что за видеокарта, сколько
                    памяти и вызовов было в момент сбоя — по одному скрину
                    панели видно причину без угадывания */}
                {(() => {
                  const h = useGameStore.getState().hud
                  const gpu = h?.gpuInfo?.replace(/ANGLE \((.+)\)/, '$1')
                  if (!h && !gpu) return null
                  return (
                    <p className="text-[10px] text-white/55 leading-relaxed bg-black/30 rounded p-2">
                      Видеокарта: {gpu || 'не определена'}<br />
                      Память игры: {h && h.heapMb >= 0 ? `${h.heapMb} МБ` : 'н/д'} · вызовов рисования: {h?.drawCalls ?? 'н/д'} · качество: {useGameStore.getState().settings.quality}
                    </p>
                  )
                })()}
                <p className="text-[10px] text-white/40 break-words">{engineError}</p>
                <button
                  onClick={() => { setEngineError(null); startMatch() }}
                  className="w-full py-2.5 bg-yellow-500 hover:bg-yellow-400 text-black font-bold rounded text-sm tracking-wider"
                >
                  ПОВТОРИТЬ ЗАПУСК
                </button>
                {/* v293: полный перезапуск — единственное лечение при
                    «Error creating WebGL context»: окно игры создаёт
                    графический процесс и память заново, как при запуске exe */}
                <button
                  onClick={() => { window.location.reload() }}
                  className="w-full py-2.5 bg-red-600/80 hover:bg-red-500 text-white font-bold rounded text-sm tracking-wider"
                >
                  ПЕРЕЗАПУСТИТЬ ИГРУ ЦЕЛИКОМ
                </button>
                <button
                  onClick={() => { setEngineError(null); exitToLobby() }}
                  className="w-full py-2.5 bg-black/50 border border-white/20 hover:border-red-400/60 text-white/80 font-bold rounded text-sm tracking-wider"
                >
                  В МЕНЮ
                </button>
              </div>
            </div>
          )}

          {/* Подсказка захвата мыши */}
          {!mouseLocked && !paused && !inventoryOpen && !mapOpen && !result && (
            <div className="absolute inset-0 z-[38] flex items-center justify-center pointer-events-none">
              <div className="bg-black/70 border border-white/25 rounded-lg px-8 py-4 text-center font-mono text-white">
                <div className="text-lg font-bold tracking-widest">КЛИКНИТЕ, ЧТОБЫ ЗАХВАТИТЬ МЫШЬ</div>
                <div className="text-xs text-white/60 mt-1">WASD — движение · ЛКМ — огонь · ПКМ — прицел · F — прыжок/подбор/пулемёт · Q/E — заглядывание · ALT — осмотреться · C/Z — стойка · L — фонарик · G/H/J/K — гранаты · B — мина · V — дрон «ФИЛИН» · ESC — пауза</div>
              </div>
            </div>
          )}

          <HUD gameRef={gameRef} />
          <InventoryUI gameRef={gameRef} />
          {/* v123 «ГОЛОСА ШТАБА»: радиопанель 5 ИИ-агентов (Num1-5).
              getSituation собирает сводку из живого состояния игры */}
          <RadioPanel
            active={screen === 'game'}
            getSituation={() => {
              const g = gameRef.current
              if (!g) return 'игрок на острове'
              const p = g.player
              // v178 БАГФИКС «ЖИВОЙ ЭФИР»: формат сводки РАССИНХРОНИЛСЯ с
              // parseHud() в RadioPanel (v98-v163 сброс: сводку переписали,
              // парсер остался на старых регэкспах «убито: N»/«за рулём» —
              // всё парсилось нулями, штаб МОЛЧАЛ: ни фрагов, ни ранений,
              // ни «финал близко»). Теперь сводка содержит ВСЕ маркеры,
              // которые ждёт парсер: «убито: N», «здоровье N», «скорость N»,
              // «за рулём», «в живых ещё N», «подземка» — эфир снова живой
              const drv = g.vehicles?.current?.() ?? null
              const fuelNote = drv && drv.fuelMax > 0 ? `; бензин ${Math.round(drv.fuel)}/${drv.fuelMax} л` : ''
              // v129-триггер «ГОЛОС ПОДЗЕМКИ»: игрок глубоко под землёй
              // (подземный город/тех-зал ИЛИ тайный ход ИТК-9 — оба
              // ниже рельефа на 3+ м)
              const underground = p.pos.y < terrainHeight(p.pos.x, p.pos.z) - 3
              return `фаза ${g.phase}; позиция ${Math.round(p.pos.x)},${Math.round(p.pos.z)}${underground ? ', подземка' : ''}; здоровье ${Math.round(p.hp)}; убито: ${p.stats.kills}; ${drv ? 'за рулём' : 'пешком'}${drv ? `, скорость ${Math.abs(Math.round(drv.speed * 3.6))}` : ''}; в живых ещё ${g.bots?.bots?.filter((b: { hp: number }) => b.hp > 0).length ?? '?'}${fuelNote}`
            }}
          />

          {/* Пауза */}
          {paused && (
            <div className="absolute inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center font-mono">
              <div className="bg-neutral-900/95 border border-white/15 rounded-lg p-6 w-80 text-white space-y-4">
                <h2 className="text-lg font-bold text-yellow-100 text-center tracking-widest">ПАУЗА</h2>

                <label className="block text-xs">
                  <span className="text-white/60">Чувствительность: {settings.sensitivity.toFixed(1)}</span>
                  <input type="range" min={0.3} max={3} step={0.1} value={settings.sensitivity}
                    onChange={e => {
                      setSettings({ sensitivity: parseFloat(e.target.value) })
                      if (gameRef.current) gameRef.current.player.sensitivity = parseFloat(e.target.value)
                    }}
                    className="w-full mt-1 accent-yellow-500" />
                </label>
                <label className="block text-xs">
                  <span className="text-white/60">Громкость: {Math.round(settings.volume * 100)}%</span>
                  <input type="range" min={0} max={1} step={0.05} value={settings.volume}
                    onChange={e => {
                      const v = parseFloat(e.target.value)
                      setSettings({ volume: v })
                      audio.setVolume(v)
                    }}
                    className="w-full mt-1 accent-yellow-500" />
                </label>

                {/* v250 «ПРЯМОЙ ЭФИР» (возвращён в v277 — выпадал из паузы
                    в v272-v276): 0 выкл / 1 компакт / 2 полный с ИИ-диагностикой */}
                <label className="block text-xs">
                  <span className="text-white/60">
                    ПРЯМОЙ ЭФИР (производительность): {(settings.perfOverlay ?? 0) === 0 ? 'ВЫКЛ' : (settings.perfOverlay ?? 0) === 1 ? 'КОМПАКТ' : 'ПОЛНЫЙ'}
                  </span>
                  <input type="range" min={0} max={2} step={1} value={settings.perfOverlay ?? 0}
                    onChange={e => setSettings({ perfOverlay: parseInt(e.target.value) as 0 | 1 | 2 })}
                    className="w-full mt-1 accent-yellow-500" />
                </label>

                <button
                  onClick={() => { setPaused(false); canvasRef.current?.requestPointerLock?.() }}
                  className="w-full py-2.5 bg-yellow-500 hover:bg-yellow-400 text-black font-bold rounded text-sm tracking-wider"
                >
                  ПРОДОЛЖИТЬ
                </button>
                <button
                  onClick={exitToLobby}
                  className="w-full py-2.5 bg-black/50 border border-white/20 hover:border-red-400/60 text-white/80 font-bold rounded text-sm tracking-wider"
                >
                  ПОКИНУТЬ МАТЧ
                </button>
              </div>
            </div>
          )}

          <EndScreen onLobby={exitToLobby} onSpectate={() => {
            gameRef.current?.startSpectate()
            setSpectating(true)
          }} />

          {/* Затемнение при открытом UI */}
          {(inventoryOpen || mapOpen) && !paused && <div className="absolute inset-0 bg-black/40 z-[35]" />}
        </>
      )}
    </div>
  )
}
