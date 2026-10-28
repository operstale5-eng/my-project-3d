// ============================================================
// Экран конца матча: победа / поражение + статистика
// ============================================================

'use client'

import { useGameStore } from '@/store/gameStore'

export default function EndScreen({ onLobby }: { onLobby: () => void }) {
  const result = useGameStore(s => s.result)
  if (!result) return null

  const win = result.win

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm font-mono">
      <div className="text-center max-w-lg w-[92vw]">
        {win ? (
          <>
            <div className="text-yellow-300 text-5xl font-black tracking-wider drop-shadow-[0_0_25px_rgba(255,200,0,0.5)] mb-2 animate-pulse">
              ПОБЕДА!
            </div>
            <div className="text-2xl text-yellow-100 mb-1 tracking-wide">
              #1 из 30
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
              Место <span className="text-yellow-300 font-bold">#{result.place}</span> из 30
            </div>
            {result.killer && (
              <div className="text-sm text-red-300/90 mb-6">
                Вас устранил: <b>{result.killer}</b>
              </div>
            )}
          </>
        )}

        <div className="bg-neutral-900/90 border border-white/15 rounded-lg p-5 mb-6 grid grid-cols-3 gap-4">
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
        </div>

        <button
          onClick={onLobby}
          className="px-10 py-3 bg-yellow-500 hover:bg-yellow-400 active:bg-yellow-600 text-black font-bold text-lg rounded-lg tracking-wider transition-colors"
        >
          В ЛОББИ
        </button>
      </div>
    </div>
  )
}
