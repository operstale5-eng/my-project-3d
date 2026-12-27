// ============================================================
// HUD: здоровье, боезапас, килл-фид, миникарта, компас, прицел
// ============================================================

'use client'

import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useGameStore } from '@/store/gameStore'
import { MAP_SIZE, NV, nvDarkK } from '@/lib/game/constants'
import { ROAD_LINKS, TOWNS_LAYOUT } from '@/lib/game/world'
import type { Game } from '@/lib/game/game'

// ------------------------------------------------------------
// Миникарта (canvas)
// ------------------------------------------------------------
function Minimap({ gameRef, big = false }: { gameRef: React.RefObject<Game | null>; big?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const imgRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    let raf = 0
    const draw = () => {
      const cv = canvasRef.current
      const game = gameRef.current
      if (cv && game) {
        const g = cv.getContext('2d')
        if (g) {
          const size = cv.width
          // БАГФИКС v9: подтягиваем свежую миникарту при каждом новом матче
          // (раньше кэш imgRef навсегда держал канвас прошлого мира)
          if (imgRef.current !== game.world.minimapImage) {
            imgRef.current = game.world.minimapImage
          }
          const img = imgRef.current
          const scale = size / MAP_SIZE

          // фон — карта
          g.clearRect(0, 0, size, size)
          // v55 БАГФИКС «миникарта врёт у края мира»: v54-кламп окна
          // остановил ФОН у границы картинки, но маркеры (зона/красная
          // зона/машины/мины/аирдроп) и стрелка продолжали считать, что
          // окно ЦЕНТРИРОВАНО на игроке — у шхер/маяка всё смещалось
          // на величину клампа (до ~128 м / 76 px). Теперь единый
          // источник истины — мировое начало заклампленного окна
          let mapX0 = -MAP_SIZE / 2, mapZ0 = -MAP_SIZE / 2
          const viewM = big ? MAP_SIZE : 320
          if (big) {
            g.drawImage(img, 0, 0, size, size)
            // сетка A-F
            g.strokeStyle = 'rgba(255,255,255,0.15)'
            g.lineWidth = 1
            g.font = `${Math.max(10, size / 42)}px monospace`
            g.fillStyle = 'rgba(255,255,255,0.5)'
            for (let i = 1; i < 8; i++) {
              const p = (i / 8) * size
              g.beginPath(); g.moveTo(p, 0); g.lineTo(p, size); g.stroke()
              g.beginPath(); g.moveTo(0, p); g.lineTo(size, p); g.stroke()
            }
            const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
            letters.forEach((L, i) => {
              g.fillText(L, (i + 0.5) * size / 8 - 4, 14)
              g.fillText(String(i + 1), 5, (i + 0.5) * size / 8 + 4)
            })
            // v9 «НАВИГАТОР»: щиты с номерами трасс Р-1…Р-12 на дорогах
            // (координаты считаем прямо здесь — toPx объявлен ниже)
            const midPx = (x: number, z: number): [number, number] =>
              [x / MAP_SIZE * size + size / 2, z / MAP_SIZE * size + size / 2]
            for (let k = 0; k < ROAD_LINKS.length; k++) {
              const [ai, bi] = ROAD_LINKS[k]
              const ta = TOWNS_LAYOUT[ai], tb = TOWNS_LAYOUT[bi]
              const [mx, my] = midPx((ta.x + tb.x) / 2, (ta.z + tb.z) / 2)
              const label = `Р-${k + 1}`
              const tw = 36
              g.fillStyle = '#f5f4ef'
              g.strokeStyle = '#20242a'
              g.lineWidth = 1.5
              if (typeof g.roundRect === 'function') {
                g.beginPath()
                g.roundRect(mx - tw / 2, my - 11, tw, 22, 5)
                g.fill(); g.stroke()
              } else {
                g.fillRect(mx - tw / 2, my - 11, tw, 22)
                g.strokeRect(mx - tw / 2, my - 11, tw, 22)
              }
              g.fillStyle = '#b02020'
              g.font = 'bold 13px Arial'
              g.textAlign = 'center'
              g.textBaseline = 'middle'
              g.fillText(label, mx, my + 1)
            }
          } else {
            // малая карта: окно вокруг игрока
            const px = game.player.pos.x, pz = game.player.pos.z
            const srcS = img.width
            const srcPerM = srcS / MAP_SIZE
            // v54 БАГФИКС «пустая полоса у края мира»: у шхер/маяка
            // окно выборки выходило ЗА канвас карты (sx < 0) — по
            // спецификации холст клипирует source-rect, и треть
            // миникарты оставалась чёрной. Клампим окно в границы
            // картинки (у края карта «доезжает» до края экрана)
            const sx = Math.max(0, Math.min(img.width - viewM * srcPerM, (px + MAP_SIZE / 2) * srcPerM - (viewM / 2) * srcPerM))
            const sy = Math.max(0, Math.min(img.height - viewM * srcPerM, (pz + MAP_SIZE / 2) * srcPerM - (viewM / 2) * srcPerM))
            const sSize = viewM * srcPerM
            g.drawImage(img, sx, sy, sSize, sSize, 0, 0, size, size)
            mapX0 = sx / srcPerM - MAP_SIZE / 2
            mapZ0 = sy / srcPerM - MAP_SIZE / 2
          }

          const toPx = (x: number, z: number): [number, number] =>
            [(x - mapX0) / viewM * size, (z - mapZ0) / viewM * size]

          // v75 «СВОБОДНЫЙ МИР»: кругов зоны/красной зоны на карте нет
          // (plane path ниже уже null-safe: самолёта в режиме нет)
          if (!game.freeMode) {
            // зона
            const [zx, zy] = toPx(game.zone.center.x, game.zone.center.y)
            const zr = game.zone.radius / viewM * size
            g.strokeStyle = '#4da6ff'
            g.lineWidth = 2
            g.beginPath(); g.arc(zx, zy, Math.max(2, zr), 0, Math.PI * 2); g.stroke()
            g.fillStyle = 'rgba(77,166,255,0.08)'
            g.fill()

            // следующая зона (белая)
            if (game.zone.nextRadius < game.zone.radius - 1) {
              const [nx, ny] = toPx(game.zone.nextCenter.x, game.zone.nextCenter.y)
              const nr = game.zone.nextRadius / viewM * size
              g.strokeStyle = 'rgba(255,255,255,0.85)'
              g.lineWidth = 1.5
              g.beginPath(); g.arc(nx, ny, Math.max(2, nr), 0, Math.PI * 2); g.stroke()
            }

            // красная зона
            if (game.zone.redActive) {
              const [rx, ry] = toPx(game.zone.redCenter.x, game.zone.redCenter.y)
              const rr = game.zone.redRadius / viewM * size
              g.fillStyle = 'rgba(220,50,40,0.25)'
              g.strokeStyle = 'rgba(220,50,40,0.8)'
              g.lineWidth = 1.5
              g.beginPath(); g.arc(rx, ry, Math.max(2, rr), 0, Math.PI * 2); g.fill(); g.stroke()
            }
          }

          // путь самолёта
          if (game.plane && game.plane.active) {
            const [ax, ay] = toPx(game.plane.from.x, game.plane.from.y)
            const [bx, by] = toPx(game.plane.to.x, game.plane.to.y)
            const [cx2, cy2] = toPx(game.plane.pos().x, game.plane.pos().z)
            g.strokeStyle = 'rgba(255,255,255,0.55)'
            g.setLineDash([6, 5])
            g.lineWidth = 1.5
            g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke()
            g.setLineDash([])
            g.fillStyle = '#ffffff'
            g.font = 'bold 12px monospace'
            g.fillText('✈', cx2 - 5, cy2 + 4)
          }

          // транспорт
          if (game.vehicles) {
            for (const v of game.vehicles.vehicles) {
              const [vx, vy] = toPx(v.pos.x, v.pos.z)
              if (vx < -10 || vx > size + 10 || vy < -10 || vy > size + 10) continue
              g.save()
              g.translate(vx, vy)
              g.rotate(Math.atan2(Math.cos(v.yaw), Math.sin(v.yaw)))
              // v10: катера — голубой ромб, машины — белый прямоугольник;
              // v35 «ИСКАТЕЛЬ»: пикапы «БАРС» — армейская зелень, крупнее.
              // v56 «КЛЁВ»: вёсельная лодка — тёплая «деревянная»
              g.fillStyle = v.destroyed ? 'rgba(45,45,45,0.95)'
                : v.kind === 'rowboat' ? 'rgba(230,200,140,0.98)'
                  : v.kind === 'boat' ? 'rgba(140,200,255,0.95)'
                    : v.kind === 'pickup' ? 'rgba(140,175,90,0.98)'
                      : 'rgba(250,250,250,0.95)'
              g.strokeStyle = 'rgba(0,0,0,0.7)'
              g.lineWidth = 1
              const vw = v.kind === 'pickup' ? (big ? 12 : 9) : big ? 9 : 7
              const vh = v.kind === 'pickup' ? (big ? 7 : 5) : big ? 5 : 4
              g.fillRect(-vw / 2, -vh / 2, vw, vh)
              g.strokeRect(-vw / 2, -vh / 2, vw, vh)
              g.restore()
            }
          }

          // v63 «ФИЛИН»: МЕТКИ РАЗВЕДДРОНА — враги, засечённые бортовым
          // сканером (48 м от борта): красные точки-«засечки» с обводкой,
          // тают по таймеру метки (10 с). Радиус обзора борта — пунктирный
          // круг, сам дрон — голубая пиктограмма-квадрокоптер
          if (game.drone) {
            const dr = game.drone
            if (dr.active) {
              if (big) {
                // круг «взгляда» сканера — только на большой карте
                const [scx, scy] = toPx(dr.pos.x, dr.pos.z)
                g.save()
                g.strokeStyle = 'rgba(120,200,255,0.35)'
                g.setLineDash([5, 5])
                g.lineWidth = 1.2
                g.beginPath()
                const mr = 48 / viewM * size
                g.arc(scx, scy, Math.max(14, mr), 0, Math.PI * 2)
                g.stroke()
                g.restore()
              }
              for (const mk of dr.marks) {
                const [mx2, my2] = toPx(mk.x, mk.z)
                if (mx2 < -12 || mx2 > size + 12 || my2 < -12 || my2 > size + 12) continue
                g.save()
                g.translate(mx2, my2)
                const fade = Math.max(0.35, Math.min(1, mk.t / 4))
                g.fillStyle = `rgba(255,70,50,${fade})`
                g.strokeStyle = `rgba(255,220,210,${fade * 0.9})`
                g.lineWidth = big ? 2 : 1.5
                const rw = big ? 7 : 5
                g.beginPath()
                g.arc(0, 0, rw, 0, Math.PI * 2)
                g.fill(); g.stroke()
                g.restore()
              }
              // пиктограмма борта: «+» из четырёх лучей + точка
              const [dx4, dy4] = toPx(dr.pos.x, dr.pos.z)
              g.save()
              g.translate(dx4, dy4)
              g.strokeStyle = 'rgba(140,220,255,0.95)'
              g.lineWidth = big ? 2.2 : 1.6
              const dw = big ? 8 : 6
              g.beginPath()
              g.moveTo(-dw, 0); g.lineTo(-dw * 0.35, 0)
              g.moveTo(dw, 0); g.lineTo(dw * 0.35, 0)
              g.moveTo(0, -dw); g.lineTo(0, -dw * 0.35)
              g.moveTo(0, dw); g.lineTo(0, dw * 0.35)
              g.stroke()
              g.fillStyle = 'rgba(140,220,255,0.98)'
              g.beginPath(); g.arc(0, 0, big ? 3 : 2, 0, Math.PI * 2); g.fill()
              g.restore()
            }
          }

          // v37 «ЗАПАДНЯ»: СВОИ мины — красные треугольники (как на
          // военных картах: опасность «постановки»); только свои —
          // чужих мин не видно (в этом и смысл ловушки).
          // v37-фикс: 7px маркер был НЕРАЗЛИЧИМ (уничтожался JPEG-
          // сжатием скриншотов) → крупный знак 15px с жирной обводкой
          if (game.mines && game.mines.length > 0) {
            for (const mn of game.mines) {
              const [mx, my] = toPx(mn.pos.x, mn.pos.z)
              if (mx < -12 || mx > size + 12 || my < -12 || my > size + 12) continue
              g.save()
              g.translate(mx, my)
              g.fillStyle = 'rgba(225,60,45,0.95)'
              g.strokeStyle = 'rgba(255,235,230,0.9)'
              g.lineWidth = big ? 2 : 1.5
              const mw = big ? 15 : 9
              g.beginPath()
              g.moveTo(0, -mw)
              g.lineTo(mw * 0.8, mw * 0.65)
              g.lineTo(-mw * 0.8, mw * 0.65)
              g.closePath()
              g.fill(); g.stroke()
              g.restore()
            }
          }

          // v54 БАГФИКС «аирдропа нет на карте»: ключевой BR-объект
          // (топ-лут + красный луч) не рисовался ни на миникарте, ни
          // на большой карте — игрок узнавал о пропущенном ящике
          // постфактум, хотя боты получали alert(380). Жёлтый ромб с
          // точкой: спуск — с «куполом» (пульс), на земле — статичный
          if (game.airdrop && !game.airdrop.opened) {
            const [dx2, dy2] = toPx(game.airdrop.pos.x, game.airdrop.pos.z)
            if (dx2 > -14 && dx2 < size + 14 && dy2 > -14 && dy2 < size + 14) {
              g.save()
              g.translate(dx2, dy2)
              const pulse = game.airdrop.landed ? 1 : 0.8 + 0.25 * Math.sin(performance.now() / 180)
              const aw = (big ? 16 : 10) * pulse
              g.fillStyle = 'rgba(255,190,40,0.98)'
              g.strokeStyle = 'rgba(60,30,0,0.9)'
              g.lineWidth = big ? 2 : 1.5
              g.beginPath()
              g.moveTo(0, -aw); g.lineTo(aw * 0.75, 0); g.lineTo(0, aw); g.lineTo(-aw * 0.75, 0)
              g.closePath()
              g.fill(); g.stroke()
              // точка-груз в центре; при спуске — «стропы» вверх
              g.fillStyle = 'rgba(60,30,0,0.95)'
              g.beginPath(); g.arc(0, 0, big ? 3 : 2, 0, Math.PI * 2); g.fill()
              if (!game.airdrop.landed) {
                g.strokeStyle = 'rgba(255,235,180,0.9)'
                g.beginPath()
                g.moveTo(-aw * 0.5, -aw * 0.8); g.lineTo(0, -aw * 1.9); g.lineTo(aw * 0.5, -aw * 0.8)
                g.stroke()
              }
              g.restore()
            }
          }

          // v61 «ЗАРНИЦА»: ВЫЗЫВНОЙ ящик №2 — алый ромб (зрительно
          // отличим от жёлтого фазового: это «ваш вызов», а не
          // случайный дар небес); спуск — пульс, на земле — статичный
          if (game.airdrop2box && !game.airdrop2box.opened) {
            const [dx3, dy3] = toPx(game.airdrop2box.pos.x, game.airdrop2box.pos.z)
            if (dx3 > -14 && dx3 < size + 14 && dy3 > -14 && dy3 < size + 14) {
              g.save()
              g.translate(dx3, dy3)
              const pulse3 = game.airdrop2box.landed ? 1 : 0.8 + 0.25 * Math.sin(performance.now() / 180)
              const aw3 = (big ? 16 : 10) * pulse3
              g.fillStyle = 'rgba(255,90,48,0.98)'
              g.strokeStyle = 'rgba(40,10,0,0.9)'
              g.lineWidth = big ? 2 : 1.5
              g.beginPath()
              g.moveTo(0, -aw3); g.lineTo(aw3 * 0.75, 0); g.lineTo(0, aw3); g.lineTo(-aw3 * 0.75, 0)
              g.closePath()
              g.fill(); g.stroke()
              g.fillStyle = 'rgba(40,10,0,0.95)'
              g.beginPath(); g.arc(0, 0, big ? 3 : 2, 0, Math.PI * 2); g.fill()
              if (!game.airdrop2box.landed) {
                g.strokeStyle = 'rgba(255,200,180,0.9)'
                g.beginPath()
                g.moveTo(-aw3 * 0.5, -aw3 * 0.8); g.lineTo(0, -aw3 * 1.9); g.lineTo(aw3 * 0.5, -aw3 * 0.8)
                g.stroke()
              }
              g.restore()
            }
          }

          // v61 «ЗАРНИЦА»: горящие сигнальные ракеты — алая пульсирующая
          // точка (маяк видно с полкарты; в полёте — крошечная, на земле —
          // с ореолом). Пиротехника дрожит — потому маркер «дышит»
          if (game.flares && game.flares.length > 0) {
            const now = performance.now() / 140
            for (const fl of game.flares) {
              const [fx, fy] = toPx(fl.mesh.position.x, fl.mesh.position.z)
              if (fx < -12 || fx > size + 12 || fy < -12 || fy > size + 12) continue
              const flying = fl.burnT < 0
              const rr = flying ? (big ? 3 : 2) : (big ? 4 : 3) + Math.sin(now) * (big ? 1.5 : 1)
              g.save()
              g.translate(fx, fy)
              // «дышащий» ореол маяка
              g.fillStyle = 'rgba(255,90,48,0.35)'
              g.beginPath(); g.arc(0, 0, rr * 2.2, 0, Math.PI * 2); g.fill()
              g.fillStyle = 'rgba(255,220,180,0.98)'
              g.strokeStyle = 'rgba(200,40,20,0.9)'
              g.lineWidth = 1
              g.beginPath(); g.arc(0, 0, Math.max(1.6, rr), 0, Math.PI * 2); g.fill(); g.stroke()
              // в полёте — короткий хвост шлейфа (звезда летит)
              if (flying) {
                g.strokeStyle = 'rgba(255,150,90,0.85)'
                g.lineWidth = big ? 2 : 1.4
                g.beginPath()
                g.moveTo(-rr * 2.4, -rr * 2.4); g.lineTo(0, 0)
                g.stroke()
              }
              g.restore()
            }
          }

          // игрок — стрелка (v55: и у края мира — через toPx от
          // заклампленного окна, раньше — жёстко в центре)
          const [plX, plY] = toPx(game.player.pos.x, game.player.pos.z)
          g.save()
          g.translate(plX, plY)
          // v48 БАГФИКС «СТРЕЛКА НАЗАД»: было rotate(-yaw + π) — формула
          // осталась от старой конвенции forward=(sin,cos); с v12 forward
          // = (−sin, −cos), и остриё смотрело РОВНО НАЗАД (бегу на север —
          // стрелка вниз). Маркеры машин при этом были корректны —
          // рассинхрон внутри одного канваса. Убираем π.
          g.rotate(-game.player.yaw)
          g.fillStyle = '#ffffff'
          g.strokeStyle = '#222'
          g.lineWidth = 1
          g.beginPath()
          g.moveTo(0, -7)
          g.lineTo(5, 6)
          g.lineTo(0, 3)
          g.lineTo(-5, 6)
          g.closePath()
          g.fill(); g.stroke()
          g.restore()
        }
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [gameRef, big])

  return (
    <canvas
      ref={canvasRef}
      width={big ? 640 : 190}
      height={big ? 640 : 190}
      className={big ? 'rounded-lg' : 'rounded-full'}
      style={{ border: big ? '2px solid rgba(255,255,255,0.3)' : '2px solid rgba(255,255,255,0.45)' }}
    />
  )
}

// ------------------------------------------------------------
// Компас (v12: синий ромб — направление на центр синей зоны)
// ------------------------------------------------------------
function Compass({ yaw, zoneRel, redRel }: { yaw: number; zoneRel: number | null; redRel: number | null }) {
  const deg = ((-yaw * 180 / Math.PI) % 360 + 360) % 360
  const marks: { d: number; label: string }[] = []
  const names = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ']
  for (let i = 0; i < 8; i++) {
    marks.push({ d: i * 45, label: names[i] })
  }
  for (let d = 0; d < 360; d += 15) {
    if (d % 45 !== 0) marks.push({ d, label: '' })
  }
  // v12: метка зоны — относительный азимут (0 = прямо, +90 = справа)
  // v75 «СВОБОДНЫЙ МИР»: зоны нет (null) — ромб не рисуем
  let zoneRelDeg: number | null = null
  if (zoneRel !== null) {
    zoneRelDeg = zoneRel * 180 / Math.PI
    if (zoneRelDeg > 180) zoneRelDeg -= 360
    if (zoneRelDeg < -180) zoneRelDeg += 360
  }
  const zoneVisible = zoneRelDeg !== null && Math.abs(zoneRelDeg) <= 55
  const zoneX = 50 + (zoneRelDeg ?? 0) / 55 * 50
  // v18 «БАРРАЖ»: красная зона — ромб-тревога на компасе
  let redRelDeg: number | null = null
  if (redRel !== null) {
    redRelDeg = redRel * 180 / Math.PI
    if (redRelDeg > 180) redRelDeg -= 360
    if (redRelDeg < -180) redRelDeg += 360
    if (Math.abs(redRelDeg) > 55) redRelDeg = null
  }
  const redX = redRelDeg !== null ? 50 + redRelDeg / 55 * 50 : 0
  return (
    <div className="relative h-7 w-72 overflow-hidden bg-black/40 rounded border border-white/20">
      {marks.map((m, i) => {
        let rel = m.d - deg
        if (rel > 180) rel -= 360
        if (rel < -180) rel += 360
        if (Math.abs(rel) > 55) return null
        const x = 50 + rel / 55 * 50
        return (
          <div key={i} className="absolute top-0 h-full flex flex-col items-center justify-center" style={{ left: `${x}%`, transform: 'translateX(-50%)' }}>
            {m.label ? <span className="text-[11px] font-bold text-white/90">{m.label}</span> : <span className="text-white/40 text-[8px]">|</span>}
          </div>
        )
      })}
      {/* v12: синяя зона — куда бежать при сжатии */}
      {zoneVisible && (
        <div className="absolute bottom-0.5" style={{ left: `${zoneX}%`, transform: 'translateX(-50%)' }} title="Синяя зона">
          <div className="w-2.5 h-2.5 rotate-45 border border-white/80" style={{ background: '#4da6ff' }} />
        </div>
      )}
      {/* v18 «БАРРАЖ»: красная зона — куда НЕ ходить */}
      {redRelDeg !== null && (
        <div className="absolute bottom-0.5 animate-pulse" style={{ left: `${redX}%`, transform: 'translateX(-50%)' }} title="Красная зона">
          <div className="w-2.5 h-2.5 rotate-45" style={{ background: '#e03020', boxShadow: '0 0 6px #e03020' }} />
        </div>
      )}
      <div className="absolute left-1/2 top-0 h-full w-px bg-yellow-400/80" />
    </div>
  )
}

// ------------------------------------------------------------
// Основной HUD
// ------------------------------------------------------------
export default function HUD({ gameRef }: { gameRef: React.RefObject<Game | null> }) {
  const hud = useGameStore(s => s.hud)
  const killFeed = useGameStore(s => s.killFeed)
  const lootPrompt = useGameStore(s => s.lootPrompt)
  const mapOpen = useGameStore(s => s.mapOpen)
  const pickupToast = useGameStore(s => s.pickupToast)
  const eventToast = useGameStore(s => s.eventToast)
  // v250 «ПРЯМОЙ ЭФИР» (возвращён в v277): 0 выкл / 1 компакт / 2 полный
  // v293: по умолчанию компактная панель ВКЛ (0 в настройках = выкл)
  const perfOverlay = useGameStore(s => s.settings.perfOverlay) ?? 1

  if (!hud) return null

  const hpPct = Math.max(0, Math.min(100, hud.hp))
  const hpColor = hpPct > 50 ? '#e8e8e8' : hpPct > 25 ? '#e8b830' : '#d03030'
  // v13: килл-фид живёт 9 секунд и тает (раньше висел до вытеснения)
  const now = performance.now()
  const feedLive = killFeed.filter(k => now - k.t < 9000)
  // v15 «ШТУРМ»: боевой тост живёт 2.6 с и тает
  const toastLive = eventToast && now - eventToast.t < 2600 ? eventToast : null

  return (
    <div className="pointer-events-none absolute inset-0 select-none font-mono text-white">
      {/* ------- Кинематографичная виньетка ------- */}
      <div className="absolute inset-0" style={{
        background: 'radial-gradient(ellipse at center, transparent 52%, rgba(0,0,0,0.26) 100%)',
      }} />

      {/* ------- v250 «ПРЯМОЙ ЭФИР»: панель производительности (0 выкл / 1 компакт / 2 полный) -------
           Восстановлена в v277 (выпадала из HUD в v272-v276): большая панель
           слева с FPS/мс/вызовами, при уровне 2 — память, раскладка кадра,
           вердикт железа и ИИ-диагностика узкого места каждый кадр */}
      {perfOverlay > 0 && (() => {
        const frameMs = hud.fps > 0 ? 1000 / hud.fps : 0
        const gpuShare = frameMs > 0 ? Math.min(100, Math.round(hud.renderMs / frameMs * 100)) : 0
        const cpuMs = hud.updateMs
        const gpuMs = hud.renderMs
        const parts: [string, number][] = [['Логика', cpuMs], ['Рендер', gpuMs]]
        const partsTotal = parts.reduce((a, [, v]) => a + v, 0) || 1
        const budget = 1000 / 60
        // ИИ-диагностика: офлайн-анализ метрик кадра (как в v271)
        const hints: { sev: 'ok' | 'warn' | 'bad'; head: string; body: string }[] = []
        {
          const dc = hud.drawCalls, trisM = hud.tris / 1e6, live = hud.liveMeshes ?? 0, heap = hud.heapMb
          if (hud.fps >= 50) {
            hints.push({ sev: 'ok', head: 'ИИ: всё в порядке', body: 'Кадр укладывается в бюджет 16.6 мс с запасом. Вмешательство не требуется.' })
          } else if (hud.bottleneck === 'gpu' && gpuMs > budget * .5) {
            hints.push({ sev: hud.fps < 30 ? 'bad' : 'warn', head: 'ИИ: тормозит ВИДЕОКАРТА', body: `Рендер ${gpuMs} мс против логики ${cpuMs} мс — GPU перегружен. ${dc > 2500 ? `Причина почти наверняка в ${dc} вызовах рисования — слишком много отдельных объектов. ` : ''}Что делать: [Настройки] → снизь «Качество» на ступень (это режет тени и дальность), проверь масштаб рендера 100%→80%. Остальное не поможет — дело не в процессоре.` })
          } else if (hud.bottleneck === 'cpu' && cpuMs > budget * .5) {
            hints.push({ sev: hud.fps < 30 ? 'bad' : 'warn', head: 'ИИ: тормозит ПРОЦЕССОР', body: `Логика ${cpuMs} мс против рендера ${gpuMs} мс. Это физика/боты/предметы, не картинка. Что делать: уменьши число ботов в [Настройках]; на слабых машинах помогает режим «Низкое» (меньше расчётов на кадр). Смена качества видео здесь не поможет.` })
          } else if (hud.fps < 50) {
            hints.push({ sev: 'warn', head: 'ИИ: кадр на грани', body: `Кадр ${frameMs.toFixed(0)} мс (бюджет 16.6). GPU ${gpuMs} мс + CPU ${cpuMs} мс. Начни со снижения качества на ступень — обычно этого достаточно.` })
          }
          if (dc > 2500) hints.push({ sev: dc > 4000 ? 'bad' : 'warn', head: `ИИ: ${dc} вызовов рисования`, body: 'Каждый вызов — отдельный объект для видеокарты; при >2500 это узкое место почти всегда. В игре уже есть склейка статики; если число держится высоким — сообщи разработчику место, где стоишь (скрин с этой панелью).' })
          if (trisM > 1.5) hints.push({ sev: trisM > 2.5 ? 'bad' : 'warn', head: `ИИ: ${trisM.toFixed(1)} млн треугольников`, body: 'Для сравнения: весь мир в кадре — ~1 млн. Если стоишь рядом с крупной моделью (вертолёт/развалины) — это нормально; если на открытом месте — вероятно, рисуется лишняя даль (снизь масштаб рендера).' })
          if (heap > 1400) hints.push({ sev: 'bad', head: `ИИ: память ${heap} МБ`, body: 'Куча JS близка к лимиту браузера (1.5–2 ГБ): возможны фризы сборщика мусора. Закрой другие вкладки/приложения; если повторяется в чистом браузере — сообщи разработчику (вероятна утечка).' })
          if (hud.programs > 90) hints.push({ sev: 'warn', head: `ИИ: ${hud.programs} шейдер-программ`, body: 'Много уникальных материалов → долгие компиляции на старте и рост памяти. На FPS почти не влияет после загрузки; лечится только на стороне движка.' })
          if (live > 1500) hints.push({ sev: 'warn', head: `ИИ: ${live} объектов пересчитывают матрицы`, body: 'Это работа процессора каждый кадр. В v264 статика «замораживается»; если число не падает после полной загрузки мира (1–2 мин) — пришли скрин разработчику.' })
          if (hud.fps < 30 && hud.bottleneck === 'balanced') hints.push({ sev: 'bad', head: 'ИИ: тяжёлый кадр целиком', body: 'CPU и GPU нагружены одинаково — типично для слабых машин. Что делать: [Настройки] → «Низкое» качество + масштаб рендера 75% — это самый большой выигрыш на обоих фронтах сразу.' })
          if (hints.length === 0) hints.push({ sev: 'ok', head: 'ИИ: замечаний нет', body: 'Метрики в норме.' })
        }
        return (
          <div className="absolute top-3 left-3 z-10 w-[340px] bg-black/70 backdrop-blur-sm rounded-lg border border-white/20 p-3 text-[11px] leading-5">
            <div className="flex items-end gap-2 mb-1.5">
              <span className={`text-4xl font-black leading-none ${hud.fps >= 50 ? 'text-green-400' : hud.fps >= 30 ? 'text-yellow-300' : 'text-red-400'}`}>{hud.fps}</span>
              <span className="text-white/55 text-xs pb-0.5">кадров в секунду</span>
              {hud.renderPct < 100 && (
                <span className="ml-auto text-amber-300 text-xs pb-0.5">рендер {hud.renderPct}%</span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-x-3 text-white/75">
              <span>Кадр — {frameMs.toFixed(1)} мс</span>
              <span>Видеокарта — {gpuMs} мс · {gpuShare}%</span>
              <span>Процессор: {cpuMs} мс · {typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? `${navigator.hardwareConcurrency} ядер` : 'н/д'}</span>
              <span>Рендер: {gpuMs} мс</span>
              <span>Вызовы рисования — {hud.drawCalls.toLocaleString('ru-RU')}</span>
              <span>Треугольники — {(hud.tris / 1e6).toFixed(1)} млн</span>
              {/* v293 «КТО РИСУЕТ»: раскладка вызовов по системам + имя
                  видеокарты в компактной панели — по одному скрину видно,
                  чем занят кадр и на чём он рисуется */}
              <span className="col-span-2 text-white/85">
                Кто рисует: {(hud.drawBy ?? []).map(r => `${r.name} ${r.n}`).join(' · ') || 'замер…'}
              </span>
              {hud.gpuInfo && (
                <span className="col-span-2 text-white/85 break-words">
                  Видеокарта: {hud.gpuInfo.replace(/ANGLE \((.+)\)/, '$1')}
                </span>
              )}
            </div>
            {perfOverlay >= 2 && (
              <>
                <div className="mt-1.5 pt-1.5 border-t border-white/10 grid grid-cols-2 gap-x-3 text-white/65">
                  <span>Память — {hud.heapMb >= 0 ? `${hud.heapMb} МБ` : 'н/д'}</span>
                  <span>Геометрия — {hud.memGeo} шт</span>
                  <span>Текстуры — {hud.memTex} шт</span>
                  <span>Программы — {hud.programs} шт</span>
                </div>
                <div className="mt-1.5 pt-1.5 border-t border-white/10 space-y-1">
                  <div className="text-white/45 text-[10px] uppercase tracking-wide">Кадр по частям</div>
                  {parts.map(([name, ms]) => (
                    <div key={name} className="flex items-center gap-2">
                      <span className="w-14 text-white/60">{name}</span>
                      <div className="flex-1 h-2 bg-white/10 rounded overflow-hidden">
                        <div className={`h-full rounded ${name === 'Рендер' ? 'bg-yellow-400/80' : 'bg-sky-400/80'}`} style={{ width: `${Math.min(100, ms / partsTotal * 100)}%` }} />
                      </div>
                      <span className="w-12 text-right text-white/65">{ms} мс</span>
                    </div>
                  ))}
                </div>
              </>
            )}
            {(hud.hwVerdict || hud.gpuInfo) && (
              <div className="mt-1.5 pt-1.5 border-t border-white/10 text-[10px] leading-4">
                <div className="text-white/45 uppercase tracking-wide mb-0.5">Железо</div>
                <div className={hud.hwVerdict?.startsWith('ДА') ? 'text-green-400' : 'text-red-400'}>Видеокарта: {hud.hwVerdict || 'неизвестно'}</div>
                <div className="text-white/55">
                  Процессор: {hud.updateMs} мс · {typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? `${navigator.hardwareConcurrency} ядер` : 'н/д'}{hud.bottleneck === 'cpu' ? ' — узкое место: ЦП' : ''}
                </div>
                {hud.bottleneck === 'gpu' && (
                  <div className="text-amber-300">Узкое место: ВИДЕОКАРТА ({hud.renderMs} мс) — снизь качество/тени</div>
                )}
                {hud.gpuInfo && (
                  <div className="text-white/40 break-words mt-0.5">{hud.gpuInfo.replace(/ANGLE \((.+)\)/, '$1')}</div>
                )}
              </div>
            )}
            <div className="mt-1.5 pt-1.5 border-t border-white/10 space-y-1.5">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] uppercase tracking-wide text-white/45">ИИ-диагностика</span>
                <span className="text-[9px] text-white/30">живые метрики · офлайн-анализ каждый кадр</span>
              </div>
              {hints.map((h, i) => (
                <div key={i} className={`rounded px-1.5 py-1 ${h.sev === 'ok' ? 'bg-green-500/10 border border-green-400/25' : h.sev === 'warn' ? 'bg-amber-500/10 border border-amber-400/25' : 'bg-red-500/10 border border-red-400/30'}`}>
                  <div className={`text-[11px] font-bold ${h.sev === 'ok' ? 'text-green-300' : h.sev === 'warn' ? 'text-amber-300' : 'text-red-300'}`}>{h.head}</div>
                  <div className="text-[10px] leading-4 text-white/70">{h.body}</div>
                </div>
              ))}
              <div className="text-[9px] text-white/35 pt-0.5">Совет не угадывает — он читает метрики кадра. Лаги видны здесь же: узкое место, вызовы, память. Скрин с этой панелью разработчику экономит час диагностики.</div>
            </div>
          </div>
        )
      })()}

      {/* ------- Счётчик ФПС + масштаб рендера + погода (обычный, при выкл. ПРЯМОМ ЭФИРЕ) ------- */}
      {perfOverlay === 0 && (
      <div className="absolute top-3 left-3 z-10 bg-black/45 px-2.5 py-1 rounded border border-white/15 text-[11px] leading-4">
        <span className={hud.fps >= 50 ? 'text-green-400 font-bold' : hud.fps >= 30 ? 'text-yellow-300 font-bold' : 'text-red-400 font-bold'}>
          {hud.fps} FPS
        </span>
        {hud.renderPct < 100 && (
          <span className="text-white/50"> · рендер {hud.renderPct}%</span>
        )}
        {/* v76 «ЦИКЛОН»: время суток (в свободном мире — главные часы) */}
        {hud.dayLabel && (
          <span className={hud.dayLabel === 'НОЧЬ' || hud.dayLabel === 'ПРЕДРАССВЕТ' || hud.dayLabel === 'РАССВЕТ' || hud.dayLabel === 'СУМЕРКИ' ? 'text-indigo-300/80' : 'text-white/55'}>
            {' · '}{hud.dayLabel}
          </span>
        )}
        {/* v76: живая погода фронтом — только не «ЯСНО» (места не жаль) */}
        {hud.weatherLabel && hud.weatherLabel !== 'ЯСНО' && (
          <span className={hud.weatherLabel === 'ГРОЗА' || hud.weatherLabel === 'ЛИВЕНЬ' ? 'text-sky-300/90 font-bold' : 'text-sky-300/70'}>
            {' · '}{hud.weatherLabel}
          </span>
        )}
        {hud.flashOn && (
          <span className="text-amber-200 font-bold"> · ФОНАРИК ВКЛ</span>
        )}
        {/* v38 «СОВА»: ночная оптика включена (пассивная — не демаскирует) */}
        {hud.nvOn && (
          <span className="text-green-300 font-bold"> · ПНВ ВКЛ</span>
        )}
        {/* v34 «ПОДКОП»: подземный ход — темно даже днём */}
        {hud.tunnelIn && (
          <span className="text-amber-300/90 font-bold"> · ПОДЗЕМНЫЙ ХОД{!hud.flashOn ? ` · ТЕМНО — L: ФОНАРИК${hud.nvHas ? ' · N: ПНВ' : ''}` : ''}</span>
        )}
      </div>
      )}

      {/* ------- v9 «НАВИГАТОР»: где я нахожусь ------- */}
      {hud.place && hud.state !== 'plane' && (
        <div className="absolute top-12 left-3 z-10 bg-black/45 px-2.5 py-1 rounded border border-white/15 text-[11px] leading-4">
          <span className="text-white/45">МЕСТО · </span>
          <span className="text-yellow-200 font-bold tracking-wider">{hud.place}</span>
        </div>
      )}

      {/* ------- Баннер режима наблюдателя ------- */}
      {hud.spectating && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 text-center">
          <div className="bg-black/60 px-4 py-1.5 rounded border border-white/25 flex items-center gap-3">
            <span className="text-red-300 font-bold text-sm tracking-widest">НАБЛЮДЕНИЕ</span>
            <span className="text-white/90 text-sm font-bold">{hud.spectateName}</span>
            <span className="text-white/40 text-[10px]">{hud.alive} В ЖИВЫХ</span>
          </div>
          <div className="text-[10px] text-white/50 mt-1 tracking-wider">F — СЛЕДУЮЩИЙ БОЕЦ · ESC — ВЫЙТИ</div>
        </div>
      )}

      {/* ------- v15 «ШТУРМ»: боевой тост (серии фрагов) ------- */}
      {toastLive && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 z-20 text-center pointer-events-none">
          <div className="bg-black/60 px-6 py-1.5 rounded border border-yellow-400/40 toast-pop"
            style={{ opacity: Math.min(1, (2600 - (now - toastLive.t)) / 500) }}>
            <div className="text-yellow-300 font-bold tracking-[0.25em] text-sm">{toastLive.title}</div>
            <div className="text-white/60 text-[10px] mt-0.5">{toastLive.sub}</div>
          </div>
        </div>
      )}

      {/* ------- Цифры урона у прицела ------- */}
      {hud.state === 'ground' && hud.hitDmg > 0 && hud.hitMarker > 0 && (
        <div
          key={hud.hitSeq}
          className="absolute left-1/2 top-1/2 z-20 font-bold text-lg dmg-float"
          style={{
            transform: 'translate(-50%, -130%)',
            color: hud.hitKill ? '#ff5a5a' : '#ffe9a0',
            textShadow: '0 1px 3px rgba(0,0,0,0.9)',
            opacity: Math.min(1, hud.hitMarker * 4),
          }}
        >
          {hud.hitKill ? `☠ ${hud.hitDmg}` : hud.hitDmg}
        </div>
      )}

      {/* ------- v13 «ЗАРЯ»: ослепление — белая пелена, тающая по мере восстановления ------- */}
      {hud.flashT > 0 && (
        <div className="absolute inset-0 z-[45] pointer-events-none bg-white"
          style={{ opacity: Math.min(0.97, hud.flashT * (0.25 + hud.flashPower * 0.9)) }} />
      )}

      {/* ------- v38 «СОВА»: плёнка ЭОП — зелёный фосфор, строчная
                   развёртка и виньетка окуляров (только при включённом
                   ПНВ; z-[5]: ПОВЕРХ 3D-мира, ПОД всеми панелями HUD —
                   интерфейс, как OLED-микросхема, остаётся ярким поверх
                   зелёной картинки) ------- */}
      {hud.nvOn && (
        <div className="absolute inset-0 z-[5] pointer-events-none nv-flicker" style={{
          background: [
            'radial-gradient(ellipse at center, transparent 46%, rgba(0, 10, 4, 0.52) 100%)',
            'repeating-linear-gradient(0deg, rgba(0, 14, 6, 0.13) 0px, rgba(0, 14, 6, 0.13) 1px, transparent 1px, transparent 3px)',
            'linear-gradient(rgba(24, 96, 44, 0.26), rgba(24, 96, 44, 0.26))',
          ].join(', '),
        }} />
      )}
      {/* v38: ДЕНЬ через ЭОП — яркий вход ПЕРЕСЫЩАЕТ усилитель: картинка
          выцветает в бледно-зелёную «пересветку» (слой тает до нуля
          в темноте). Честная плата за забытый включённый прибор */}
      {hud.nvOn && (
        <div className="absolute inset-0 z-[5] pointer-events-none" style={{
          opacity: +(Math.max(0, 1 - nvDarkK(hud.nightK, hud.tunnelIn)) * 0.42).toFixed(3),
          background: 'linear-gradient(rgba(206, 255, 216, 0.95), rgba(206, 255, 216, 0.95))',
        }} />
      )}

      {/* ------- Снайперский прицел ------- */}
      {hud.scoped && (
        <div className="absolute inset-0 z-30">
          <div className="absolute inset-0 bg-black" style={{
            clipPath: 'polygon(0 0, 100% 0, 100% 100%, 0 100%)',
            maskImage: 'radial-gradient(circle at center, transparent 31%, black 33.5%)',
            WebkitMaskImage: 'radial-gradient(circle at center, transparent 31%, black 33.5%)',
          }} />
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <div className="w-px h-4 bg-black absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-8" />
            <div className="w-px h-4 bg-black absolute left-1/2 top-1/2 -translate-x-1/2 translate-y-4" />
            <div className="h-px w-4 bg-black absolute left-1/2 top-1/2 -translate-y-1/2 -translate-x-8" />
            <div className="h-px w-4 bg-black absolute left-1/2 top-1/2 -translate-y-1/2 translate-x-4" />
          </div>
        </div>
      )}

      {/* ------- v25 «ЗЕНИТ»: сетка бинокля (крупный круг + дальномер) ------- */}
      {hud.binoc && (
        <div className="absolute inset-0 z-30">
          <div className="absolute inset-0 bg-black" style={{
            maskImage: 'radial-gradient(circle at center, transparent 42%, black 44.5%)',
            WebkitMaskImage: 'radial-gradient(circle at center, transparent 42%, black 44.5%)',
          }} />
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            {/* центральный крест */}
            <div className="w-px h-8 bg-black/85 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2" />
            <div className="h-px w-8 bg-black/85 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2" />
            {/* дальномерная шкала: деления по горизонтали (каждое 5-е выше) */}
            {[-8, -7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7, 8].map(m => (
              <div key={m} className="absolute bg-black/80" style={{
                left: m * 30, top: 0, width: 1,
                height: Math.abs(m) % 4 === 0 ? 12 : 6,
                transform: 'translate(-50%, 0)',
              }} />
            ))}
            {/* вертикальные деления (дальность) */}
            {[-8, -6, -4, -2, 2, 4, 6, 8].map(m => (
              <div key={'v' + m} className="absolute bg-black/80" style={{
                left: 0, top: m * 16, width: Math.abs(m) % 4 === 0 ? 12 : 6, height: 1,
                transform: 'translate(-50%, -50%)',
              }} />
            ))}
            {/* подпись оптики */}
            <div className="absolute bg-black/70 text-white/85 text-[10px] font-mono tracking-widest px-1.5 py-0.5"
              style={{ left: 0, top: 150, transform: 'translateX(-50%)' }}>
              ЗЕНИТ-10 · ×10
            </div>
            {/* риски дальномера (изогнутая «дальномерная» нить снизу) */}
            <div className="absolute bg-black/80" style={{ left: 0, top: 78, width: 90, height: 1, transform: 'translateX(-50%) rotate(0.6deg)' }} />
            <div className="absolute bg-black/80" style={{ left: 0, top: 78, width: 90, height: 1, transform: 'translateX(-50%) rotate(-0.6deg)' }} />
          </div>
        </div>
      )}

      {/* ------- Прицел (v12: динамический — расходится от бега и стрельбы) -------
          v22: при свободном обзоре (ALT) прицел скрыт — ствол смотрит
          по корпусу, а не по взгляду
          v25: при бинокле «ЗЕНИТ-10» прицел тоже скрыт — рисуем сетку бинокля ------- */}
      {hud.state === 'ground' && !hud.scoped && !hud.driving && !hud.freelook && !hud.binoc && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20"
          style={hud.nvOn
            ? { filter: 'drop-shadow(0 0 1.5px rgba(0, 24, 8, 0.95)) drop-shadow(0 0 1px #eaffea)' }
            : undefined}>
          <div className="relative" style={{ width: 44, height: 44 }}>
            {(() => {
              const gap = 5 + Math.min(17, hud.spreadNow * 260)
              const len = 7
              const line = 'absolute bg-white/90'
              return (
                <>
                  <div className={line} style={{ left: '50%', top: `calc(50% - ${gap + len}px)`, width: 1, height: len, transform: 'translateX(-50%)' }} />
                  <div className={line} style={{ left: '50%', top: `calc(50% + ${gap}px)`, width: 1, height: len, transform: 'translateX(-50%)' }} />
                  <div className={line} style={{ top: '50%', left: `calc(50% - ${gap + len}px)`, height: 1, width: len, transform: 'translateY(-50%)' }} />
                  <div className={line} style={{ top: '50%', left: `calc(50% + ${gap}px)`, height: 1, width: len, transform: 'translateY(-50%)' }} />
                </>
              )
            })()}
            <div className="absolute left-1/2 top-1/2 w-1 h-1 bg-white rounded-full -translate-x-1/2 -translate-y-1/2" />
            {hud.hitMarker > 0 && (
              <>
                <div className="absolute left-1/2 top-1/2 w-3 h-px bg-red-400 -translate-x-1/2 -translate-y-1/2 rotate-45" />
                <div className="absolute left-1/2 top-1/2 w-3 h-px bg-red-400 -translate-x-1/2 -translate-y-1/2 -rotate-45" />
              </>
            )}
          </div>
        </div>
      )}

      {/* ------- v22 «ПОЛДЕНЬ»: свободный обзор — метка «голова свёрнута» ------- */}
      {hud.freelook && hud.state === 'ground' && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-none">
          <div className="mt-24 px-2 py-0.5 bg-black/45 rounded text-[10px] font-mono text-white/70 tracking-widest">
            СВОБОДНЫЙ ОБЗОР · ALT
          </div>
        </div>
      )}

      {/* ------- Индикаторы урона ------- */}
      {hud.damageDirs.map((d, i) => (
        <div key={i} className="absolute left-1/2 top-1/2 z-10" style={{ transform: `rotate(${d.dir * 180 / Math.PI}deg)`, opacity: d.t }}>
          <div className="w-40 h-24 -ml-20 -mt-12 flex items-start justify-center">
            <div className="w-24 h-2 bg-gradient-to-b from-red-500 to-transparent rounded" />
          </div>
        </div>
      ))}

      {/* ------- Верх: живые + зона ------- */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 z-10">
        {hud.state !== 'plane' && !hud.freeMode && (
          <div className="bg-black/50 px-4 py-1 rounded border border-white/20 flex gap-4 items-center">
            <span className="text-sm"><span className="text-yellow-300 font-bold">{hud.alive}</span> <span className="text-white/70 text-xs">В ЖИВЫХ</span></span>
            <span className="text-sm"><span className="text-yellow-300 font-bold">{hud.kills}</span> <span className="text-white/70 text-xs">УБИЙСТВ</span></span>
          </div>
        )}
        {/* v75 «СВОБОДНЫЙ МИР»: вместо счётчика живых — плачка режима */}
        {hud.state !== 'plane' && hud.freeMode && (
          <div className={`bg-black/50 px-4 py-1 rounded border flex gap-3 items-center ${hud.winterMode ? 'border-sky-300/40' : 'border-emerald-400/30'}`}>
            {/* v276: в зимнем режиме — своя плашка (снежинка, лёд) */}
            {hud.winterMode
              ? <span className="text-sm text-sky-200 font-bold tracking-widest">❄ ЗИМНИЙ МИР</span>
              : <span className="text-sm text-emerald-300 font-bold tracking-widest">СВОБОДНЫЙ МИР</span>}
            <span className="text-white/45 text-[10px] tracking-wider">{hud.winterMode ? 'МОРЕ И ОЗЁРА ВО ЛЬДУ' : 'БЕЗ ЗОНЫ И БОТОВ'}</span>
          </div>
        )}
        {!hud.freeMode && (
          <div className={`px-3 py-0.5 rounded text-xs ${hud.zoneLabel.includes('СУЖА') ? 'bg-red-900/70 text-red-200 animate-pulse' : 'bg-black/45 text-white/75'}`}>
            {hud.zoneLabel}
          </div>
        )}
      </div>

      {/* ------- Компас ------- */}
      {hud.state !== 'plane' && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 translate-y-12 z-10">
          <Compass yaw={hud.yaw} zoneRel={hud.zoneRel} redRel={hud.redRel} />
        </div>
      )}

      {/* v18 «БАРРАЖ»: виньетка тревоги — игрок в круге обстрела,
          снаряды уже падают (красное дыхание по краям) */}
      {hud.inRed && hud.redBombing && hud.state === 'ground' && (
        <div className="absolute inset-0 pointer-events-none z-20 animate-pulse"
          style={{ boxShadow: 'inset 0 0 150px 30px rgba(200,32,20,0.45)' }} />
      )}

      {/* ------- Килл-фид (v13: тает по времени) ------- */}
      <div className="absolute top-3 right-3 flex flex-col gap-1 items-end z-10">
        {feedLive.map((k, i) => (
          <div key={k.t + '-' + i} className="bg-black/55 px-2.5 py-1 rounded text-xs flex gap-2 items-center border border-white/10" style={{ opacity: Math.min(1 - i * 0.12, (9000 - (now - k.t)) / 3000) }}>
            <span className={k.killer === hud.nick ? 'text-yellow-300 font-bold' : 'text-white/90'}>{k.killer}</span>
            <span className="text-white/50">›</span>
            <span className="text-red-300/90 text-[10px]">{k.weapon}</span>
            <span className="text-white/50">›</span>
            <span className={k.victim === hud.nick ? 'text-yellow-300 font-bold' : 'text-white/70'}>{k.victim}</span>
          </div>
        ))}
      </div>

      {/* ------- v28: кабина канатки ------- */}
      {hud.driving && hud.riding && (
        <div className="absolute bottom-5 right-5 z-10 text-right">
          <div className="text-xs text-amber-200/80 mb-0.5 tracking-widest">КАНАТКА «ЗАРЯ»</div>
          <div className="text-4xl font-bold leading-none">
            {hud.cableAlt}<span className="text-base text-white/50"> м</span>
          </div>
          <div className="text-[10px] text-white/60 mt-1">над рельефом · до станции {hud.cableLeft} м</div>
          <div className="text-[10px] text-amber-200/70 mt-1.5">F — ВЫЙТИ У ПЛАТФОРМЫ</div>
        </div>
      )}

      {/* ------- v45 «ПРОКАТ»: аттракцион парка (колесо/карусель) -------
          Над миникартой (bottom-24+190px): у правого края живёт
          панель оружия (райдер стреляет!) и миникарта — низ занят */}
      {hud.parkRide && (
        <div className="absolute bottom-[300px] right-5 z-10 text-right">
          <div className="text-xs text-amber-200/80 mb-0.5 tracking-widest">{hud.parkRide}</div>
          <div className="text-4xl font-bold leading-none">
            {hud.altitude}<span className="text-base text-white/50"> м</span>
          </div>
          <div className="text-[10px] text-white/60 mt-1">над рельефом · огонь разрешён</div>
          <div className="text-[10px] text-amber-200/70 mt-1.5">
            {hud.parkRide.startsWith('КОЛЕСО') ? 'F — ВЫЙТИ ВНИЗУ · В ПУТИ — ПРЫЖОК С ПАРАШЮТОМ' : 'F — СПЕШИТЬ'}
          </div>
        </div>
      )}

      {/* ------- v45: счёт ТИРа «МИШЕНЬ» ------- */}
      {hud.tirHits > 0 && (
        <div className="absolute bottom-16 left-1/2 -translate-x-1/2 z-10 text-center pointer-events-none">
          <div className="text-[11px] text-amber-200/90 tracking-wider bg-black/45 px-3 py-1 rounded border border-amber-400/25">
            ТИР «МИШЕНЬ» · ПОПАДАНИЙ: {hud.tirHits}
            {hud.tirHits % 3 === 0 ? ' · ПРИЗ НА ПРИЛАВКЕ' : ` · до приза ${3 - (hud.tirHits % 3)}`}
          </div>
        </div>
      )}

      {/* ------- v46 «МУРАВЕЙ»: панель дрезины (над миникартой,
          как у аттракционов — райдер ещё и осматривается) ------- */}
      {hud.drezina && (
        <div className="absolute bottom-[300px] right-5 z-10 text-right">
          <div className="text-xs text-amber-200/80 mb-0.5 tracking-widest">ДРЕЗИНА «МУРАВЕЙ»</div>
          <div className="text-4xl font-bold leading-none">
            {hud.drezina.speed}<span className="text-base text-white/50"> м/с</span>
          </div>
          <div className="text-[10px] text-white/60 mt-1">до лесопогрузки {hud.drezina.toEnd} м</div>
          <div className="text-[10px] text-amber-200/70 mt-1.5">W/S — КАЧАТЬ · F — СЛЕЗТЬ НА ХОДУ</div>
        </div>
      )}

      {/* ------- v51 «ИКАР»: авиаприборы мотодельтаплана (над
          миникартой; газ — полосой, скорость/высота — крупно) ------- */}
      {hud.trike && (
        <div className="absolute bottom-[300px] right-5 z-10 text-right">
          <div className="text-xs text-sky-200/80 mb-0.5 tracking-widest flex items-center gap-2 justify-end">
            {hud.trike.airborne ? 'В ПОЛЁТЕ' : 'НА ЗЕМЛЕ'}
            <span>МОТОДЕЛЬТАПЛАН «ИКАР»</span>
          </div>
          <div className="text-4xl font-bold leading-none">
            {hud.trike.speed}<span className="text-base text-white/50"> км/ч</span>
          </div>
          <div className="text-[10px] text-white/60 mt-1">высота {hud.trike.alt} м</div>
          <div className="h-1.5 w-40 bg-black/60 mt-2 rounded overflow-hidden ml-auto border border-white/20">
            <div className="h-full" style={{ width: `${hud.trike.gas}%`, background: '#e8963c' }} />
          </div>
          <div className="text-[10px] text-sky-200/70 mt-1">ГАЗ {hud.trike.gas}% · SHIFT/CTRL — РЕГУЛИРОВАТЬ</div>
          <div className="text-[10px] text-amber-200/70 mt-0.5">
            {hud.trike.airborne ? 'S/W — ТАНГАЖ · A/D — РАЗВОРОТ · F — ПРЫЖОК' : 'S — ОТРЫВ НА 61 КМ/Ч · SPACE — ТОРМОЗ · F — ВЫХОД'}
          </div>
        </div>
      )}

      {/* ------- v52 «СТРЕЛА»/v67 «СЕТЬ»: панель зиплайна (скорость +
          до финиша + имя линии; коралловый акцент — как линии сети
          на миникарте; полоса прогресса — по длине ЛИНИИ, не хардкод
          139 м как в v52) ------- */}
      {hud.zipline && (
        <div className="absolute bottom-[300px] right-5 z-10 text-right">
          <div className="text-xs text-amber-200/80 mb-0.5 tracking-widest flex items-center gap-2 justify-end">
            ПО ЛЕТУ
            <span>ТРОС «{hud.zipline.name}»</span>
          </div>
          <div className="text-4xl font-bold leading-none">
            {hud.zipline.speed}<span className="text-base text-white/50"> км/ч</span>
          </div>
          <div className="text-[10px] text-white/60 mt-1">до финиша {hud.zipline.toEnd} м</div>
          <div className="h-1.5 w-40 bg-black/60 mt-2 rounded overflow-hidden ml-auto border border-white/20">
            <div className="h-full" style={{ width: `${Math.max(0, Math.min(100, 100 - (hud.zipline.toEnd / Math.max(1, hud.zipline.len)) * 100))}%`, background: '#e88c5a' }} />
          </div>
          <div className="text-[10px] text-amber-200/70 mt-1">F — СПРЫГНУТЬ (ПАРАШЮТ) · ФИНИШ — САМ</div>
        </div>
      )}

      {/* ------- v63 «ФИЛИН»: панель оператора дрона (над миникартой;
          батарея — полоса, высота/дальность/метки — крупно;
          потеря радиосвязи — предупреждение) ------- */}
      {hud.drone && (
        <div className="absolute bottom-[300px] right-5 z-10 text-right">
          <div className="text-xs text-sky-200/80 mb-0.5 tracking-widest flex items-center gap-2 justify-end">
            {hud.drone.out && <span className="text-[10px] text-red-300 font-bold bg-red-900/40 border border-red-400/40 px-1.5 py-0.5 rounded tracking-wider animate-pulse">КРАЙ РАДИОСВЯЗИ</span>}
            <span>«ФИЛИН» FPV</span>
          </div>
          <div className="text-4xl font-bold leading-none">
            {hud.drone.alt}<span className="text-base text-white/50"> м</span>
          </div>
          <div className="text-[10px] text-white/60 mt-1">дальность {hud.drone.dist} м · метки {hud.drone.marks}</div>
          <div className={`h-1.5 w-40 bg-black/60 mt-2 rounded overflow-hidden ml-auto border ${hud.drone.battery < 15 ? 'border-red-400/60' : 'border-white/20'}`}>
            <div className={`h-full ${hud.drone.battery < 15 ? 'animate-pulse' : ''}`} style={{ width: `${Math.max(0, Math.min(100, hud.drone.battery / 0.75))}%`, background: hud.drone.battery < 15 ? '#e04040' : '#4ec8f0' }} />
          </div>
          <div className="text-[10px] text-sky-200/70 mt-1">БАТАРЕЯ {Math.round(hud.drone.battery)} с · WASD — ПОЛЁТ · SPACE/SHIFT — ВЫСОТА · [V] — ОТЗЫВ</div>
        </div>
      )}

      {/* ------- v63 «ФИЛИН»: уголки бортовой камеры + REC (FPV) ------- */}
      {hud.drone && (
        <div className="absolute inset-0 z-[5] pointer-events-none font-mono">
          {[
            'top-[14%] left-[10%] border-t-2 border-l-2',
            'top-[14%] right-[10%] border-t-2 border-r-2',
            'bottom-[14%] left-[10%] border-b-2 border-l-2',
            'bottom-[14%] right-[10%] border-b-2 border-r-2',
          ].map(cls => (
            <div key={cls} className={`absolute w-7 h-7 border-sky-300/35 ${cls}`} />
          ))}
          <div className="absolute top-[15.5%] left-1/2 -translate-x-1/2 flex items-center gap-2 text-[10px] text-sky-200/70 tracking-widest">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse inline-block" />
            ФИЛИН-1 · ЗАПИСЬ
          </div>
        </div>
      )}

      {/* ------- v46 «РЫБАЛКА»: панель ужения (центр, над ТИРом) ------- */}
      {hud.fishing?.active && (
        <div className="absolute bottom-28 left-1/2 -translate-x-1/2 z-10 text-center pointer-events-none">
          <div className={`text-[11px] tracking-wider bg-black/45 px-3 py-1 rounded border px-4 ${
            hud.fishing.phase === 'bite'
              ? 'text-amber-200 border-amber-400/60 font-bold animate-pulse'
              : 'text-sky-200/90 border-sky-400/25'}`}>
            {hud.fishing.message}
            {hud.fishing.hint && <span className="text-white/60"> · {hud.fishing.hint}</span>}
          </div>
        </div>
      )}

      {/* ------- Спидометр в машине ------- */}
      {/* v51 БАГФИКС «фантомный спидометр»: гейт !riding (только канатка)
          пропускал удочку (fishing.start ставит driving=true) и дрезину —
          всю рыбалку/поездку висела пустая панель «· 0 км/ч · HP 0% ·
          F — ВЫЙТИ · SPACE — ТОРМОЗ», где подсказка F — прямая ложь
          (F = подсечка). Гейт — по НАЛИЧИЮ машины (vehicleName пуст
          для удочки/дрезины — у той своя панель «МУРАВЕЙ») */}
      {hud.driving && !hud.riding && !!hud.vehicleName && (
        <div className="absolute bottom-5 right-5 z-10 text-right">
          <div className="text-xs text-white/70 mb-0.5 tracking-widest flex items-center gap-2 justify-end">
            {/* v35 «ИСКАТЕЛЬ»: фара-прожектор «БАРСА» горит ночью */}
            {hud.vehicleSpot && <span className="text-[10px] text-amber-200 font-bold bg-amber-900/40 border border-amber-400/40 px-1.5 py-0.5 rounded tracking-wider">ИСКАТЕЛЬ ВКЛ · ДЕМАСКАЦИЯ</span>}
            <span>{hud.vehicleName}</span>
          </div>
          <div className="text-4xl font-bold leading-none flex items-baseline gap-2 justify-end">
            {/* v178 «КПП»: передача рядом со скоростью — N/R/1..5 */}
            {hud.vehicleFuelMax > 0 && (
              <span className={`text-lg font-black px-1.5 py-0.5 rounded border ${hud.vehicleGear === -1 ? 'text-amber-200 border-amber-400/50 bg-amber-900/30' : hud.vehicleGear === 0 ? 'text-white/60 border-white/25 bg-black/40' : 'text-emerald-200 border-emerald-400/50 bg-emerald-900/30'}`}>
                {hud.vehicleGear === -1 ? 'R' : hud.vehicleGear === 0 ? 'N' : hud.vehicleGear}
              </span>
            )}
            {hud.speedKmh}<span className="text-base text-white/50"> км/ч</span>
          </div>
          <div className="h-1.5 w-40 bg-black/60 mt-2 rounded overflow-hidden ml-auto border border-white/20">
            <div className="h-full" style={{
              width: `${hud.vehicleHp}%`,
              background: hud.vehicleHp > 50 ? '#7dc95e' : hud.vehicleHp > 25 ? '#e8b830' : '#d03030',
            }} />
          </div>
          {/* v178 «ТОПЛИВО»: бак — только у моторных (у вёсельной/велосипеда fuelMax 0) */}
          {hud.vehicleFuelMax > 0 && (
            <div className="mt-1.5 flex items-center gap-1.5 justify-end">
              <span className={`text-[10px] font-bold tracking-wider ${hud.vehicleFuel <= 0 ? 'text-red-400 animate-pulse' : hud.vehicleFuel / hud.vehicleFuelMax < 0.2 ? 'text-amber-300' : 'text-white/60'}`}>
                {hud.vehicleFuel <= 0 ? 'БАК ПУСТ — ДВИГАТЕЛЬ ЗАГЛОХ' : `БЕНЗИН ${hud.vehicleFuel}/${hud.vehicleFuelMax} л`}
              </span>
              <div className="h-1.5 w-28 bg-black/60 rounded overflow-hidden border border-white/20">
                <div className="h-full" style={{
                  width: `${Math.max(0, Math.min(100, hud.vehicleFuel / hud.vehicleFuelMax * 100))}%`,
                  background: hud.vehicleFuel / hud.vehicleFuelMax > 0.2 ? '#5aa8d8' : '#d03030',
                }} />
              </div>
            </div>
          )}
          <div className="text-[10px] text-white/60 mt-1.5">
            F — ВЫЙТИ · SPACE — ТОРМОЗ{hud.vehicleFuelMax > 0 ? ' · G — ЗАПРАВКА' : ''}
          </div>
        </div>
      )}

      {/* ------- v36 «КАРАУЛ»: панель станкового «УТЁС» -------
          VLM/зонд: панель высотой ~100px упиралась в круг миникарты
          (доступно 76px) → 3 строки: заголовок+лента в одной строке,
          шкала нагрева с подписью, подсказки. Высота ~56px */}
      {hud.turret && (
        <div className="absolute bottom-5 right-5 z-10 text-right leading-tight">
          <div className="flex items-baseline justify-end gap-2.5">
            <span className="text-sm font-bold text-amber-200 tracking-wider">НСВ-12,7 «УТЁС»</span>
            {hud.turretReload > 0 ? (
              <span className="text-sm font-bold text-yellow-300 animate-pulse">СМЕНА ЛЕНТЫ…</span>
            ) : (
              <span className="text-xl font-bold leading-none">
                <span className={hud.turretBelt === 0 ? 'text-red-400' : ''}>{hud.turretBelt}</span>
                <span className="text-white/50 text-xs"> / 50</span>
              </span>
            )}
          </div>
          <div className="flex items-center justify-end gap-2 mt-1">
            <span className={`text-[9px] font-bold tracking-wider ${hud.turretLocked ? 'text-red-400' : 'text-white/55'}`}>
              {hud.turretLocked ? 'ПЕРЕГРЕВ' : 'НАГРЕВ'}
            </span>
            <div className="h-1.5 w-32 bg-black/60 rounded overflow-hidden border border-white/20">
              <div className={`h-full ${hud.turretLocked ? 'animate-pulse' : ''}`} style={{
                width: `${Math.round(hud.turretHeat * 100)}%`,
                background: hud.turretLocked ? '#d03030' : hud.turretHeat > 0.7 ? '#e8b830' : hud.turretHeat > 0.45 ? '#d8c040' : '#7dc95e',
              }} />
            </div>
          </div>
          <div className="text-[10px] text-white/60 mt-0.5">ЛКМ — ОЧЕРЕДЬ · ПКМ — ПРИЦЕЛ · F — СОЙТИ</div>
        </div>
      )}

      {/* ------- Подсказка лута / дверей / машин ------- */}
      {lootPrompt && hud.state === 'ground' && (
        <div className="absolute left-1/2 top-[58%] -translate-x-1/2 z-10 bg-black/60 px-4 py-1.5 rounded border border-white/25 flex items-center gap-3">
          <span className="w-6 h-6 bg-white/15 border border-white/40 rounded text-center text-xs leading-6 font-bold">F</span>
          <span className="text-sm">{lootPrompt}</span>
        </div>
      )}

      {/* ------- Тост подбора ------- */}
      {pickupToast && (
        <div className="absolute left-1/2 top-[64%] -translate-x-1/2 z-10 bg-green-900/60 px-3 py-1 rounded text-xs border border-green-400/30 text-green-200">
          + {pickupToast}
        </div>
      )}

      {/* ------- Высота (падение) — v58 «ДЕСАНТ»: авиапанель ------- */}
      {(hud.state === 'freefall' || hud.state === 'parachute') && (
        <div className="absolute left-1/2 top-16 -translate-x-1/2 z-10 text-center">
          <div className="text-2xl font-bold tabular-nums">{hud.altitude} м</div>
          {/* скорости: вертикальная (↓) и горизонтальная (→) — как на
              высотомере-вариометре; реальные цифры, не декорация */}
          <div className="text-xs text-white/70 tabular-nums">
            ↓ {Math.abs(hud.vspeed ?? 0).toFixed(0)} м/с · → {(hud.hspeed ?? 0).toFixed(0)} м/с
          </div>
          {hud.state === 'freefall' ? (
            <div className={`text-xs mt-0.5 ${hud.altitude > 130 ? 'text-white/60' : 'text-yellow-300 animate-pulse'}`}>
              {hud.altitude > 130
                ? `F / ПРОБЕЛ — парашют · автораскрытие на ${110} м`
                : 'F / ПРОБЕЛ — РАСКРЫТЬ!'}
            </div>
          ) : hud.chutePhase === 'snivel' ? (
            <div className="text-xs text-white/60 mt-0.5">СТРОПЫ НАТЯГИВАЮТСЯ…</div>
          ) : hud.chutePhase === 'inflate' ? (
            <div className="text-xs text-orange-300 mt-0.5 animate-pulse">НАПОЛНЕНИЕ КУПОЛА…</div>
          ) : hud.flareReady ? (
            <div className="text-sm font-bold text-lime-300 mt-0.5 animate-pulse">ПРОБЕЛ — ВЫРАВНИВАНИЕ!</div>
          ) : (
            <div className="text-xs text-white/55 mt-0.5">W тяга · S тормоз · A/D разворот стропами</div>
          )}
        </div>
      )}

      {/* ------- Прыжок из самолёта ------- */}
      {hud.planePrompt && (
        <div className="absolute inset-0 flex items-center justify-center z-20">
          <div className="bg-yellow-500/90 text-black font-bold text-lg px-8 py-3 rounded-lg animate-pulse">
            F — ПРЫЖОК С САМОЛЁТА
          </div>
        </div>
      )}

      {/* ------- Лечение прогресс ------- */}
      {hud.healing && (
        <div className="absolute left-1/2 top-[55%] -translate-x-1/2 z-10 w-56">
          <div className="text-center text-xs mb-1 text-green-200">ЛЕЧЕНИЕ...</div>
          <div className="h-1.5 bg-black/60 rounded overflow-hidden">
            <div className="h-full bg-green-400" style={{ width: `${hud.healProgress * 100}%` }} />
          </div>
        </div>
      )}
      {hud.reloading && (
        <div className="absolute left-1/2 top-[55%] -translate-x-1/2 z-10 text-sm text-white/85 animate-pulse">
          ПЕРЕЗАРЯДКА...
        </div>
      )}

      {/* ------- Здоровье + буст ------- */}
      {hud.state !== 'plane' && hud.state !== 'dead' && (
        <div className="absolute bottom-5 left-5 z-10 w-[320px]">
          {/* v38 «СОВА»: панель ПНВ — над полосами, только когда включён;
              заряд тает на глазах, низкий — красный пульс;
              тёмная подложка — заголовок читается и сквозь зелень */}
          {hud.nvOn && (
            <div className="mb-1.5 bg-black/50 px-2 py-1 rounded border border-green-900/50">
              <div className="flex justify-between text-[10px] font-bold tracking-widest mb-0.5">
                <span className="text-green-300" style={{ textShadow: '0 1px 2px #000' }}>ПНВ «СОВА»</span>
                <span className={hud.nvCharge <= NV.lowBeep ? 'text-red-300 animate-pulse' : 'text-green-200/90'} style={{ textShadow: '0 1px 2px #000' }}>
                  БАТАРЕЯ {Math.ceil(hud.nvCharge)} с
                </span>
              </div>
              <div className="h-1.5 bg-black/60 rounded-sm overflow-hidden border border-green-900/60">
                <div className="h-full transition-all" style={{
                  width: `${Math.min(100, hud.nvCharge / NV.batterySec * 100)}%`,
                  background: hud.nvCharge <= NV.lowBeep ? '#d05050' : 'linear-gradient(to right, #3f9f5f, #6fd08a)',
                }} />
              </div>
            </div>
          )}
          {/* буст */}
          <div className="h-2 bg-black/60 rounded-sm overflow-hidden mb-1 flex">
            <div className="h-full" style={{ width: `${hud.boost}%`, background: 'linear-gradient(to right, #e8a030, #ffd060)' }} />
          </div>
          {/* hp */}
          <div className="h-4 bg-black/60 rounded-sm overflow-hidden border border-white/25 relative">
            <div className="h-full transition-all" style={{ width: `${hpPct}%`, background: hpColor }} />
            <span className="absolute inset-0 flex items-center justify-center text-xs font-bold" style={{ textShadow: '0 1px 2px black' }}>
              {hud.hp}
            </span>
          </div>
          {/* v15 «ШТУРМ» — ВЫНОСЛИВОСТЬ: тонкая полоса под HP; видна,
              когда запас не полон (спринт — на расход) */}
          {hud.stamina < 99 && (
            <div className="h-1.5 bg-black/60 rounded-sm overflow-hidden mt-1 border border-white/10">
              <div className="h-full transition-all" style={{
                width: `${hud.stamina}%`,
                background: hud.stamina < 25 ? '#d05050' : 'linear-gradient(to right, #7db8d9, #a8d0e8)',
              }} />
            </div>
          )}
          {/* броня */}
          <div className="flex gap-3 mt-1.5 text-[11px] text-white/75 flex-wrap">
            <span className={hud.vestLevel > 0 ? 'text-cyan-300' : 'text-white/30'}>◈ Жилет {hud.vestLevel || '—'}</span>
            <span className={hud.helmetLevel > 0 ? 'text-cyan-300' : 'text-white/30'}>⌂ Шлем {hud.helmetLevel || '—'}</span>
            <span className={hud.grenades > 0 ? 'text-green-300' : 'text-white/30'}>✸ Гранаты: {hud.grenades}</span>
            <span className={hud.smokes > 0 ? 'text-sky-200' : 'text-white/30'}>◍ Дымы: {hud.smokes}</span>
            <span className={hud.molotovs > 0 ? 'text-orange-300' : 'text-white/30'}>🔥 Молотовы: {hud.molotovs}</span>
            <span className={hud.flashes > 0 ? 'text-yellow-200' : 'text-white/30'}>⚡ ЗАРЯ: {hud.flashes}</span>
            {/* v37 «ЗАПАДНЯ»: мины + счётчик ПОСТАВЛЕННЫХ (активная ловушка) */}
            <span className={hud.mines > 0 ? 'text-red-300' : 'text-white/30'}>◉ Мины: {hud.mines}{hud.minesActive > 0 ? ` (${hud.minesActive} активна${hud.minesActive > 1 ? 'х' : ''})` : ''}</span>
          </div>
          {/* стойка + заглядывание (v17) */}
          {/* v34.1 ЧИСТЫЕ КЛАВИШИ: крипто-подсказка «C · Z» выглядела как
              «висящая буква Z» в конце строки (дефект-репорт пользователя);
              подсказки стоки теперь только в нижней панели — «C сесть · Z лёжа» */}
          <div className="mt-1.5 flex items-center gap-2">
            <span className={`text-[10px] tracking-widest font-bold ${hud.stance === 'prone' ? 'text-green-300' : hud.stance === 'kneel' ? 'text-cyan-200' : hud.stance === 'crouch' ? 'text-yellow-200' : 'text-white/40'}`}>
              {hud.stance === 'prone' ? '▂ ЛЁЖА' : hud.stance === 'kneel' ? '▃ КОЛЕНО' : hud.stance === 'crouch' ? '▄ СИДЯ' : '█ СТОЯ'}
            </span>
            {Math.abs(hud.lean) > 0.08 && (
              <span className={`text-[10px] font-bold tracking-widest ${hud.lean < 0 ? 'text-cyan-300' : 'text-cyan-300'}`}>
                {hud.lean < 0 ? '◀ ЗАГЛЯД' : 'ЗАГЛЯД ▶'}
              </span>
            )}
          </div>
        </div>
      )}

      {/* ------- Оружие + боезапас + модули ------- */}
      {hud.state === 'ground' && !hud.driving && !hud.turret && (
        <div className="absolute bottom-5 right-5 z-10 text-right">
          <div className="text-sm text-white/85 mb-0.5 flex items-center gap-2 justify-end">
            {hud.silenced && <span className="text-[10px] text-cyan-300/90 bg-cyan-900/40 border border-cyan-400/30 px-1.5 py-0.5 rounded tracking-wider">ТИХИЙ</span>}
            {hud.weaponName}
          </div>
          {hud.atts.length > 0 && (
            <div className="flex gap-1 justify-end mb-1">
              {hud.atts.map(a => (
                <span key={a} className="text-[9px] text-white/75 bg-black/50 border border-white/20 px-1.5 py-0.5 rounded tracking-wider">
                  {a === 'reddot' ? '◎ КОЛЛИМ' : a === 'scope4x' ? '⊕ 4x' : a === 'extmag' ? '▮ МАГ+' : a === 'suppressor' ? '∅ ГЛУШ' : '↧ КОМП'}
                </span>
              ))}
            </div>
          )}
          <div className="text-3xl font-bold leading-none">
            <span className={hud.ammoMag === 0 ? 'text-red-400' : ''}>{hud.ammoMag}</span>
            <span className="text-white/50 text-lg"> / {hud.ammoReserve}</span>
          </div>
        </div>
      )}

      {/* ------- Миникарта ------- */}
      {hud.state !== 'plane' && (
        <div className="absolute bottom-24 right-5 z-10">
          <Minimap gameRef={gameRef} />
        </div>
      )}

      {/* ------- Хоткеи лечения ------- */}
      {hud.state === 'ground' && !hud.driving && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-10 flex gap-2 text-[10px] text-white/60 flex-wrap justify-center">
          <span className="bg-black/40 px-2 py-0.5 rounded border border-white/10">7 бинт</span>
          <span className="bg-black/40 px-2 py-0.5 rounded border border-white/10">8 аптечка</span>
          <span className="bg-black/40 px-2 py-0.5 rounded border border-white/10">5 медпакет</span>
          <span className="bg-black/40 px-2 py-0.5 rounded border border-white/10">9 энергетик</span>
          <span className="bg-black/40 px-2 py-0.5 rounded border border-white/10">0 обезбол.</span>
          {/* v49: улов/добыча — видны в панели (раньше «мёртвый» лут без хоткея) */}
          <span className="bg-black/40 px-2 py-0.5 rounded border border-white/10">6 рыба</span>
          <span className="bg-black/40 px-2 py-0.5 rounded border border-white/10">T дичь</span>
          {/* v51: тихая охота v50 — гриб тоже в панели (см. InventoryUI) */}
          <span className="bg-black/40 px-2 py-0.5 rounded border border-white/10">Y грибы</span>
          <span className="bg-black/40 px-2 py-0.5 rounded border border-white/10">G граната</span>
          <span className="bg-black/40 px-2 py-0.5 rounded border border-white/10">H дым</span>
          <span className="bg-black/40 px-2 py-0.5 rounded border border-white/10">J молотов</span>
          <span className="bg-black/40 px-2 py-0.5 rounded border border-white/10">K заря</span>
          {/* v37 «ЗАПАДНЯ»: мина — четвёртая "стационарная" механика после ночи/тоннеля/пулемёта */}
          <span className="bg-black/40 px-2 py-0.5 rounded border border-white/10">B мина</span>
          {/* v38 «СОВА»: чип появляется только когда прибор в рюкзаке */}
          {hud.nvHas && <span className="bg-black/40 px-2 py-0.5 rounded border border-white/10">N ночник</span>}
          {/* v34.1: «C сесть» переехал сюда из крипто-подсказки «C · Z» у стойки */}
          <span className="bg-black/40 px-2 py-0.5 rounded border border-white/10">C сесть</span>
          <span className="bg-black/40 px-2 py-0.5 rounded border border-white/10">Z лёжа</span>
          {/* v83 «ПЕРСОНАЖ»: вид от третьего лица — тело как у ботов */}
          <span className="bg-black/40 px-2 py-0.5 rounded border border-white/10">X вид</span>
          <span className="bg-black/40 px-2 py-0.5 rounded border border-white/10">TAB инвентарь</span>
          <span className="bg-black/40 px-2 py-0.5 rounded border border-white/10">M карта</span>
        </div>
      )}

      {/* ------- Большая карта ------- */}
      {mapOpen && (
        <div className="absolute inset-0 bg-black/80 z-40 flex items-center justify-center pointer-events-auto">
          <div className="flex flex-col items-center gap-3">
            <div className="text-lg font-bold tracking-wide">КАРТА · М — ЗАКРЫТЬ</div>
            <Minimap gameRef={gameRef} big />
          </div>
        </div>
      )}

      <style>{`
        @keyframes dmgFloat {
          0% { margin-top: 0; }
          100% { margin-top: -14px; }
        }
        .dmg-float { animation: dmgFloat 0.3s ease-out; }
        @keyframes toastPop {
          0% { transform: scale(0.85); opacity: 0; }
          35% { transform: scale(1.06); opacity: 1; }
          100% { transform: scale(1); }
        }
        .toast-pop { animation: toastPop 0.35s ease-out; }
        @keyframes nvFlicker {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.93; }
        }
        .nv-flicker { animation: nvFlicker 2.8s ease-in-out infinite; }
      `}</style>
    </div>
  )
}
