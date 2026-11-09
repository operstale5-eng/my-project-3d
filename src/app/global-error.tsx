'use client'

// ============================================================
// v61 «ПУСК»: global-error — последняя линия обороны: падает сам
// root-layout (например, во время hydration после сброса сессии
// стрима-превью). Next.js обязан здесь получить СОБСТВЕННЫЕ
// <html>/<body>, иначе покажет пустой экран. Кнопка — полный
// location.reload(): живой reload чинит контекст WebGL
// надёжнее, чем мягкий reset маршрута
// ============================================================

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <html lang="ru">
      <body style={{ margin: 0, background: '#0a0a0a' }}>
        <div
          style={{
            position: 'fixed', inset: 0, display: 'flex', alignItems: 'center',
            justifyContent: 'center', fontFamily: 'monospace', padding: '1rem',
          }}
        >
          <div
            style={{
              background: 'rgba(23,23,23,0.95)', border: '1px solid rgba(239,68,68,0.4)',
              borderRadius: 8, padding: 24, width: '26rem', maxWidth: '100%',
              color: '#fff', textAlign: 'center', display: 'flex',
              flexDirection: 'column', gap: 16,
            }}
          >
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#fca5a5', letterSpacing: '0.1em' }}>
              КРИТИЧЕСКИЙ СБОЙ
            </h2>
            <p style={{ margin: 0, fontSize: 12, color: 'rgba(255,255,255,0.6)', lineHeight: 1.6 }}>
              Приложение упало на самом верхнем уровне (обычно — сброс WebGL-контекста
              или памяти браузера, когда GPU делит стрим-превью в чате).
              Полная перезагрузка страницы пересоздаёт контекст с чистого листа.
            </p>
            <p style={{ margin: 0, fontSize: 10, color: 'rgba(255,255,255,0.4)', wordBreak: 'break-word' }}>
              {error.message || 'неизвестная ошибка'}{error.digest ? ` · digest ${error.digest}` : ''}
            </p>
            <button
              onClick={() => { reset(); window.location.reload() }}
              style={{
                padding: '10px 0', background: '#eab308', border: 'none', borderRadius: 6,
                color: '#000', fontWeight: 700, fontSize: 14, letterSpacing: '0.08em', cursor: 'pointer',
              }}
            >
              ПЕРЕЗАПУСТИТЬ СТРАНИЦУ
            </button>
          </div>
        </div>
      </body>
    </html>
  )
}
