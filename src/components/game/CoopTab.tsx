// ============================================================
// v198 «МУЛЬТИПЛЕЕР»: вкладка КООП — P2P лобби на PeerJS.
// Создать лобби (хост получает 6-значный код) или войти по коду.
// Состав игроков, чат, статус. Бесплатно: сигнальный сервер
// PeerJS (cloudflare) — сам трафик идёт WebRTC P2P напрямую.
// ============================================================
'use client'

import { useEffect, useRef, useState } from 'react'
import { net, type NetState } from '@/lib/game/net'

export default function CoopTab({ onBack, nick }: { onBack: () => void; nick: string }) {
  const [state, setState] = useState<NetState>(net.state)
  const [code, setCode] = useState('')
  const [myCode, setMyCode] = useState('')
  const [roster, setRoster] = useState<{ id: string; nick: string }[]>([])
  const [chat, setChat] = useState<{ from: string; text: string }[]>([])
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const chatRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    net.onRoster = () => { setRoster([...net.players.values()].map(p => ({ id: p.id, nick: p.nick }))) }
    net.onChat = (from, text) => setChat(c => [...c.slice(-30), { from, text }])
    setRoster([...net.players.values()].map(p => ({ id: p.id, nick: p.nick })))
    return () => { net.onRoster = null; net.onChat = null }
  }, [])

  useEffect(() => { chatRef.current?.scrollTo(0, chatRef.current.scrollHeight) }, [chat])

  const host = async () => {
    setBusy(true); setErr('')
    try {
      const c = await net.host(nick)
      setMyCode(c); setState('hosting')
    } catch (e) { setErr((e as Error).message) ; setState('error') }
    setBusy(false)
  }

  const join = async () => {
    if (code.trim().length < 4) { setErr('введи код лобби (6 символов)'); return }
    setBusy(true); setErr('')
    try {
      await net.join(code, nick)
      setMyCode(net.lobbyCode); setState('connected')
    } catch (e) { setErr((e as Error).message); setState('error') }
    setBusy(false)
  }

  const leave = () => { net.reset(); setState('off'); setMyCode(''); setRoster([]); setChat([]) }

  const send = () => {
    const t = msg.trim()
    if (!t) return
    net.sendChat(t)
    setChat(c => [...c.slice(-30), { from: net.nick + ' (ты)', text: t }])
    setMsg('')
  }

  const active = state === 'hosting' || state === 'connected'

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-amber-300 tracking-widest">КООП · P2P МУЛЬТИПЛЕЕР</h2>
        <button onClick={onBack} className="px-3 py-1.5 rounded text-xs bg-black/40 border border-white/20 hover:border-amber-400/60">← НАЗАД</button>
      </div>

      <p className="text-xs text-white/50 leading-relaxed">
        Кооперативный матч по интернету — <span className="text-amber-200">бесплатно, без сервера</span>:
        соединение браузер↔браузер (WebRTC, сигнальный сервер PeerJS). Хост создаёт лобби и
        запускает матч как обычно — гости вводят код и подключаются: вы видите друг друга
        на острове, трассеры и килл-ленту. До 8 игроков. Ник: <span className="text-amber-200">{nick}</span>
      </p>

      {!active && (
        <div className="grid md:grid-cols-2 gap-4">
          {/* Создать лобби */}
          <div className="rounded border border-white/15 bg-black/40 p-4 flex flex-col gap-3">
            <div className="text-sm font-bold text-green-300">СОЗДАТЬ ЛОББИ</div>
            <p className="text-xs text-white/40">Ты — хост. Друзья подключатся по коду.</p>
            <button disabled={busy} onClick={host}
              className="py-2.5 rounded text-xs font-bold bg-green-900/60 border border-green-500/50 text-green-200 hover:border-green-400 disabled:opacity-40">
              {busy ? 'ОТКРЫВАЮ...' : 'ОТКРЫТЬ ЛОББИ'}
            </button>
            {myCode && <div className="text-center text-3xl font-bold tracking-[0.4em] text-amber-300">{myCode}</div>}
          </div>
          {/* Войти по коду */}
          <div className="rounded border border-white/15 bg-black/40 p-4 flex flex-col gap-3">
            <div className="text-sm font-bold text-sky-300">ВОЙТИ ПО КОДУ</div>
            <p className="text-xs text-white/40">Код лобби даст хост.</p>
            <input value={code} onChange={e => setCode(e.target.value.toLowerCase())}
              placeholder="например k3x9qz" maxLength={6}
              className="px-3 py-2 rounded bg-black/60 border border-white/20 text-center text-xl tracking-[0.3em] font-mono focus:border-sky-400/60 outline-none" />
            <button disabled={busy} onClick={join}
              className="py-2.5 rounded text-xs font-bold bg-sky-900/60 border border-sky-500/50 text-sky-200 hover:border-sky-400 disabled:opacity-40">
              {busy ? 'ПОДКЛЮЧАЮСЬ...' : 'ПОДКЛЮЧИТЬСЯ'}
            </button>
          </div>
        </div>
      )}

      {err && <div className="rounded border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs text-red-300">{err}</div>}

      {active && (
        <div className="grid md:grid-cols-2 gap-4">
          {/* Состав */}
          <div className="rounded border border-white/15 bg-black/40 p-4 flex flex-col gap-2">
            <div className="text-sm font-bold text-amber-300">
              ЛОББИ <span className="tracking-[0.3em] text-xl">{myCode || net.lobbyCode}</span>
              <span className="ml-2 text-xs text-white/40">({state === 'hosting' ? 'ты хост' : 'гость'})</span>
            </div>
            <div className="text-xs text-white/60">{roster.length + 1} игрок(ов) в лобби:</div>
            <ul className="text-sm">
              <li className="flex justify-between px-2 py-1 rounded bg-white/5">
                <span>{nick} <span className="text-white/40">(ты)</span></span>
                <span className="text-green-400 text-xs">готов</span>
              </li>
              {roster.map(r => (
                <li key={r.id} className="flex justify-between px-2 py-1 rounded hover:bg-white/5">
                  <span>{r.nick}</span>
                  <span className="text-green-400 text-xs">в сети</span>
                </li>
              ))}
            </ul>
            <p className="text-[11px] text-white/40 mt-1">
              Хост: стартуй матч кнопкой «НАЧАТЬ МАТЧ» — гости пусть запускают после подключения.
              Остров генерируется одинаково у всех (общее зерно мира).
            </p>
            <button onClick={leave} className="mt-2 py-2 rounded text-xs bg-red-950/60 border border-red-500/40 text-red-300 hover:border-red-400">ВЫЙТИ ИЗ ЛОББИ</button>
          </div>
          {/* Чат */}
          <div className="rounded border border-white/15 bg-black/40 p-4 flex flex-col gap-2 min-h-[220px]">
            <div className="text-sm font-bold text-amber-300">ЧАТ ЛОББИ</div>
            <div ref={chatRef} className="flex-1 overflow-y-auto text-xs space-y-1 max-h-40">
              {chat.length === 0 && <div className="text-white/30">сообщений пока нет</div>}
              {chat.map((c, i) => (
                <div key={i}><span className="text-sky-300">{c.from}:</span> <span className="text-white/80">{c.text}</span></div>
              ))}
            </div>
            <div className="flex gap-2">
              <input value={msg} onChange={e => setMsg(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') send() }}
                placeholder="сообщение…" maxLength={120}
                className="flex-1 px-3 py-2 rounded bg-black/60 border border-white/20 text-xs focus:border-amber-400/60 outline-none" />
              <button onClick={send} className="px-4 rounded text-xs bg-amber-900/60 border border-amber-500/50 text-amber-200 hover:border-amber-400">→</button>
            </div>
          </div>
        </div>
      )}

      <div className="text-[11px] text-white/30">
        Как это работает: PeerJS присваивает лобби адрес «stalrev-&lt;код&gt;» на публичном
        сигнальном сервере; далее браузеры соединяются напрямую (STUN). Если у хоста строгий
        NAT (мобильный интернет), P2P может не пробиться — поможет VPN или хостинг
        на проводном интернете.
      </div>
    </div>
  )
}
