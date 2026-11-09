'use client'

// ============================================================
// v61 «ПУСК»: error boundary корневого маршрута. Раньше ЛЮБОЕ
// необработанное исключение в React-дереве (/play) роняло всю
// страницу до пустого белого экрана «игра не запускается»
// (в чате это выглядело как session_failed). Теперь — честная
// панель в стилистике игры с кнопкой перезапуска: WebGL-сбой
// или битое состояние после стрима-превью — не приговор матчу
// ============================================================

import { useEffect } from 'react'

export default function PlayError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('[СТАЛЬНОЙ РЕВЕРС] ошибка страницы:', error)
  }, [error])

  return (
    <div className="fixed inset-0 bg-black/90 flex items-center justify-center font-mono p-4">
      <div className="bg-neutral-900/95 border border-red-500/40 rounded-lg p-6 w-[26rem] max-w-full text-white space-y-4 text-center">
        <h2 className="text-lg font-bold text-red-300 tracking-widest">СБОЙ СТРАНИЦЫ</h2>
        <p className="text-xs text-white/60 leading-relaxed">
          Матч упал из-за внутреннего исключения (чаще всего — потеря WebGL-контекста,
          когда GPU делит стрим-превью в чате). Перезапуск пересоздаёт движок
          с чистого листа — прогресс матча при этом теряется.
        </p>
        <p className="text-[10px] text-white/40 break-words">
          {error.message || 'неизвестная ошибка'}{error.digest ? ` · digest ${error.digest}` : ''}
        </p>
        <button
          onClick={reset}
          className="w-full py-2.5 bg-yellow-500 hover:bg-yellow-400 text-black font-bold rounded text-sm tracking-wider"
        >
          ПЕРЕЗАПУСТИТЬ
        </button>
      </div>
    </div>
  )
}
