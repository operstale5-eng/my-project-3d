// ============================================================
// Экран конца матча: победа / поражение + статистика.
// После смерти можно продолжить смотреть матч (режим наблюдателя).
// ============================================================

'use client'

import { useGameStore } from '@/store/gameStore'
import { rankFor } from '@/lib/game/constants'

export default function EndScreen({ onLobby, onSpectate }: { onLobby: () => void; onSpectate: () => void }) {
  const result = useGameStore(s => s.result)
  const spectating = useGameStore(s => s.spectating)
  const stats = useGameStore(s => s.stats)
  const lastXpGain = useGameStore(s => s.lastXpGain)
  const rankUp = useGameStore(s => s.rankUp)
  if (!result || spectating) return null

  const win = result.win
  const rank = rankFor(stats.xp)
  const medals = result.medals ?? []

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm font-mono">
      <div className="text-center max-w-lg w-[92vw]">
        {win ? (
          <>
            <div className="text-yellow-300 text-5xl font-black tracking-wider drop-shadow-[0_0_25px_rgba(255,200,0,0.5)] mb-2 animate-pulse">
              ПОБЕДА!
            </div>
            <div className="text-2xl text-yellow-100 mb-1 tracking-wide">
              #1 из {result.total ?? 30}
            </div>
            <div className="text-lg text-white/80 italic mb-6">
              «Победитель получает куриный ужин!»
            </div>
          </>
        ) : (
          <>
            <div className="text-4xl font-black tracking-wider mb-2 text-neutral-200">
              ВЫ ПОВЕРЖЕНЫ
            </div>
            <div className="text-xl text-white/80 mb-2">
              Место <span className="text-yellow-300 font-bold">#{result.place}</span> из {result.total ?? 30}
            </div>
            {result.killer && (
              <div className="text-sm text-red-300/90 mb-2">
                Вас устранил: <b>{result.killer}</b>
              </div>
            )}
            {result.winner && (
              <div className="text-sm text-yellow-200/95 mb-2">
                Победитель матча: <b>{result.winner}</b>
              </div>
            )}
            <div className="mb-6" />
          </>
        )}

        <div className="bg-neutral-900/90 border border-white/15 rounded-lg p-5 mb-4 grid grid-cols-5 gap-3">
          <div>
            <div className="text-3xl font-bold text-yellow-300">{result.kills}</div>
            <div className="text-[11px] text-white/50 tracking-widest">УБИЙСТВ</div>
          </div>
          <div>
            <div className="text-3xl font-bold">{result.damage}</div>
            <div className="text-[11px] text-white/50 tracking-widest">УРОН</div>
          </div>
          <div>
            <div className="text-3xl font-bold">{Math.floor(result.time / 60)}:{String(result.time % 60).padStart(2, '0')}</div>
            <div className="text-[11px] text-white/50 tracking-widest">ВЫЖИВАНИЕ</div>
          </div>
          <div>
            <div className="text-3xl font-bold text-emerald-300">{result.accuracy ?? 0}%</div>
            <div className="text-[11px] text-white/50 tracking-widest">ТОЧНОСТЬ</div>
          </div>
          <div>
            <div className="text-3xl font-bold text-red-300">{result.headshots ?? 0}</div>
            <div className="text-[11px] text-white/50 tracking-widest">В ГОЛОВУ</div>
          </div>
        </div>

        {/* Медали */}
        {medals.length > 0 && (
          <div className="flex gap-2 justify-center flex-wrap mb-4">
            {medals.map(m => (
              <span key={m} className="px-3 py-1.5 rounded-full text-xs font-bold tracking-wider bg-yellow-500/15 border border-yellow-400/40 text-yellow-200">
                {m}
              </span>
            ))}
          </div>
        )}

        {/* XP и звание */}
        <div className="bg-black/50 border border-white/10 rounded-lg px-4 py-3 mb-6 text-left">
          <div className="flex justify-between items-center mb-1.5">
            <span className="text-xs text-white/60">ЗВАНИЕ: <b className="text-yellow-200 tracking-wider">{rank.name}</b></span>
            <span className="text-xs text-emerald-300 font-bold">+{lastXpGain} XP</span>
          </div>
          {rank.next !== null ? (
            <div className="h-1.5 bg-white/10 rounded overflow-hidden">
              <div className="h-full bg-gradient-to-r from-yellow-500 to-yellow-300" style={{ width: `${Math.min(100, Math.round((stats.xp - rank.cur) / (rank.next - rank.cur) * 100))}%` }} />
            </div>
          ) : (
            <div className="text-[10px] text-yellow-300/80 text-center tracking-widest">МАКСИМАЛЬНОЕ ЗВАНИЕ</div>
          )}
          {rankUp && (
            <div className="text-center text-sm font-bold text-yellow-300 mt-2 animate-pulse tracking-wider">
              ★ ПОВЫШЕНИЕ: {rankUp} ★
            </div>
          )}
        </div>

        <div className="flex gap-3 justify-center">
          {!win && !result.winner && (
            <button
              onClick={onSpectate}
              className="px-6 py-3 bg-white/10 hover:bg-white/20 active:bg-white/25 border border-white/30 text-white font-bold text-base rounded-lg tracking-wider transition-colors"
            >
              НАБЛЮДАТЬ ЗА МАТЧОМ
            </button>
          )}
          <button
            onClick={onLobby}
            className="px-10 py-3 bg-yellow-500 hover:bg-yellow-400 active:bg-yellow-600 text-black font-bold text-lg rounded-lg tracking-wider transition-colors"
          >
            В ЛОББИ
          </button>
        </div>
      </div>
    </div>
  )
}
