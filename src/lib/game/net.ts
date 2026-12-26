// ============================================================
// v198 «МУЛЬТИПЛЕЕР»: P2P-сеть на PeerJS (WebRTC) — БЕЗ своего
// сервера. Хост создаёт лобби (peer id = сталрев-<код>), клиенты
// подключаются по 6-значному коду. Хост авторитарен по правилам
// (зона/убийства/лут — позже), но трафик позиций P2P напрямую.
// Архитектура: net.ts — транспорт и state, интеграция в game.ts
// (тик 10 Гц отправка / 20 Гц интерполяция), UI — CoopTab.
// ============================================================
import type peer from 'peerjs'

/** состояние сети для UI и движка */
export interface NetPlayer {
  id: string
  nick: string
  x: number; y: number; z: number
  yaw: number; pitch: number
  hp: number
  kills: number
  alive: boolean
  /** для интерполяции: последнее сообщение */
  lastMs: number
  /** сглаженные экранные координаты (lerp-цели) */
  tx?: number; ty?: number; tz?: number; tyaw?: number
}

export type NetState = 'off' | 'hosting' | 'joining' | 'connected' | 'error'

/** сообщения протокола (компактные, буквы — тип) */
export type NetMsg =
  | { t: 'hi'; id: string; nick: string }                       // вход в лобби
  | { t: 'roster'; players: { id: string; nick: string }[] }     // хост → всем: состав
  | { t: 'p'; x: number; y: number; z: number; yaw: number; pitch: number; hp: number; k: number; a: 0 | 1 } // позиция 10 Гц
  | { t: 'shot'; x: number; y: number; z: number; dx: number; dy: number; dz: number; w: string } // выстрел (эхо трассера)
  | { t: 'kill'; by: string; victim: string; w: string }         // событие киллфида
  | { t: 'chat'; from: string; text: string }                    // чат лобби
  | { t: 'bye'; id: string }                                     // выход

class Net {
  peer: peer | null = null
  state: NetState = 'off'
  lobbyCode = ''
  isHost = false
  myId = ''
  nick = 'Боец'
  players = new Map<string, NetPlayer>()
  /** подключения: id → DataConnection */
  conns = new Map<string, { send: (m: NetMsg) => void; close: () => void }>()
  onChat: ((from: string, text: string) => void) | null = null
  onKill: ((by: string, victim: string, w: string) => void) | null = null
  onShot: ((x: number, y: number, z: number, dx: number, dy: number, dz: number, w: string) => void) | null = null
  onRoster: (() => void) | null = null

  /** 6-значный код лобби */
  genCode(): string {
    let s = ''
    for (let i = 0; i < 6; i++) s += Math.floor(Math.random() * 36).toString(36)
    return s
  }

  log(...a: unknown[]): void { console.log('[net]', ...a) }

  /** СОЗДАТЬ лобби (хост) */
  async host(nick: string): Promise<string> {
    this.reset()
    this.isHost = true
    this.nick = nick || 'Хост'
    this.lobbyCode = this.genCode()
    const Peer = (await import('peerjs')).default
    this.peer = new Peer('stalrev-' + this.lobbyCode, { debug: 1 })
    return new Promise((resolve, reject) => {
      const to = setTimeout(() => reject(new Error('таймаут соединения с сигнальным сервером (30с)')), 30_000)
      this.peer!.on('open', id => {
        clearTimeout(to)
        this.myId = id
        this.state = 'hosting'
        this.log('лобби открыто:', id)
        resolve(this.lobbyCode)
      })
      this.peer!.on('connection', conn => {
        conn.on('open', () => {
          this.conns.set(conn.peer, {
            send: m => { try { conn.send(m) } catch { /* закрыто */ } },
            close: () => { try { conn.close() } catch { /* уже */ } },
          })
        })
        conn.on('data', (raw: unknown) => this.onData(conn.peer, raw as NetMsg))
        conn.on('close', () => this.dropPeer(conn.peer))
      })
      this.peer!.on('error', e => {
        clearTimeout(to)
        this.state = 'error'
        reject(e)
      })
    })
  }

  /** ПОДКЛЮЧИТЬСЯ по коду */
  async join(code: string, nick: string): Promise<void> {
    this.reset()
    this.isHost = false
    this.nick = nick || 'Гость'
    this.lobbyCode = code.toLowerCase().trim()
    const Peer = (await import('peerjs')).default
    // клиент получает СЛУЧАЙНЫЙ id; хост узнает наш peer id из conn.peer
    this.peer = new Peer({ debug: 1 })
    return new Promise((resolve, reject) => {
      let conn: { peer: string; send: (m: NetMsg) => void; close: () => void } | null = null
      const to = setTimeout(() => reject(new Error('не удалось подключиться: проверь код и хост в сети (30с)')), 30_000)
      this.peer!.on('open', myId => {
        this.myId = myId
        const c = this.peer!.connect('stalrev-' + this.lobbyCode, { reliable: true })
        c.on('open', () => {
          clearTimeout(to)
          this.state = 'connected'
          conn = {
            peer: c.peer,
            send: m => { try { c.send(m) } catch { /* закрыто */ } },
            close: () => { try { c.close() } catch { /* уже */ } },
          }
          this.conns.set(c.peer, conn)
          conn.send({ t: 'hi', id: this.myId, nick: this.nick })
          this.log('подключился к лобби', this.lobbyCode)
          resolve()
        })
        c.on('data', (raw: unknown) => this.onData(c.peer, raw as NetMsg))
        c.on('close', () => { if (this.state === 'connected') { this.state = 'off'; this.log('хост отключился') } })
      })
      this.peer!.on('error', e => { clearTimeout(to); this.state = 'error'; reject(e) })
    })
  }

  /** приём сообщения */
  private onData(fromPeer: string, m: NetMsg): void {
    if (!m || typeof m !== 'object') return
    // от клиента хосту
    if (this.isHost) {
      switch (m.t) {
        case 'hi': {
          this.players.set(fromPeer, { id: fromPeer, nick: m.nick, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, hp: 100, kills: 0, alive: true, lastMs: performance.now() })
          this.broadcast({ t: 'roster', players: [...this.players.values()].map(p => ({ id: p.id, nick: p.nick })) })
          this.onRoster?.()
          break
        }
        case 'p': {
          const p = this.players.get(fromPeer)
          if (p) { p.x = m.x; p.y = m.y; p.z = m.z; p.yaw = m.yaw; p.pitch = m.pitch; p.hp = m.hp; p.kills = m.k; p.alive = !!m.a; p.lastMs = performance.now() }
          // ретрансляция остальным (звезда: хост — хаб)
          this.relay(fromPeer, m)
          break
        }
        case 'shot': this.relay(fromPeer, m); this.onShot?.(m.x, m.y, m.z, m.dx, m.dy, m.dz, m.w); break
        case 'kill': this.relay(fromPeer, m); this.onKill?.(m.by, m.victim, m.w); break
        case 'chat': this.relay(fromPeer, m); this.onChat?.(m.from, m.text); break
        case 'bye': this.dropPeer(fromPeer); break
      }
      return
    }
    // от хоста клиенту
    switch (m.t) {
      case 'roster': {
        const seen = new Set<string>()
        for (const r of m.players) {
          seen.add(r.id)
          if (!this.players.has(r.id)) this.players.set(r.id, { id: r.id, nick: r.nick, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, hp: 100, kills: 0, alive: true, lastMs: performance.now() })
          else this.players.get(r.id)!.nick = r.nick
        }
        for (const id of [...this.players.keys()]) if (!seen.has(id)) this.players.delete(id)
        this.onRoster?.()
        break
      }
      case 'p': {
        let p = this.players.get(fromPeer)
        if (!p) { p = { id: fromPeer, nick: '???', x: m.x, y: m.y, z: m.z, yaw: m.yaw, pitch: m.pitch, hp: m.hp, kills: m.k, alive: !!m.a, lastMs: performance.now() }; this.players.set(fromPeer, p) }
        p.tx = m.x; p.ty = m.y; p.tz = m.z; p.tyaw = m.yaw
        p.hp = m.hp; p.kills = m.k; p.alive = !!m.a; p.lastMs = performance.now()
        break
      }
      case 'shot': this.onShot?.(m.x, m.y, m.z, m.dx, m.dy, m.dz, m.w); break
      case 'kill': this.onKill?.(m.by, m.victim, m.w); break
      case 'chat': this.onChat?.(m.from, m.text); break
      case 'bye': this.players.delete(fromPeer); this.onRoster?.(); break
    }
  }

  /** разослать всем (хост) */
  broadcast(m: NetMsg): void {
    for (const c of this.conns.values()) c.send(m)
  }

  /** ретрансляция от одного клиента остальным (хост-звезда) */
  private relay(from: string, m: NetMsg): void {
    for (const [id, c] of this.conns) if (id !== from) c.send(m)
  }

  /** отправить свою позицию (10 Гц из game.ts) */
  sendPos(x: number, y: number, z: number, yaw: number, pitch: number, hp: number, kills: number, alive: boolean): void {
    if (this.state !== 'hosting' && this.state !== 'connected') return
    const m: NetMsg = { t: 'p', x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2), yaw: +yaw.toFixed(2), pitch: +pitch.toFixed(2), hp, k: kills, a: alive ? 1 : 0 }
    if (this.isHost) this.broadcast(m)
    else for (const c of this.conns.values()) c.send(m)
  }

  sendShot(x: number, y: number, z: number, dx: number, dy: number, dz: number, w: string): void {
    if (this.state !== 'hosting' && this.state !== 'connected') return
    const m: NetMsg = { t: 'shot', x, y, z, dx, dy, dz, w }
    if (this.isHost) this.broadcast(m)
    else for (const c of this.conns.values()) c.send(m)
  }

  sendKill(by: string, victim: string, w: string): void {
    if (this.state !== 'hosting' && this.state !== 'connected') return
    const m: NetMsg = { t: 'kill', by, victim, w }
    if (this.isHost) this.broadcast(m)
    else for (const c of this.conns.values()) c.send(m)
  }

  sendChat(text: string): void {
    if (this.state !== 'hosting' && this.state !== 'connected') return
    const m: NetMsg = { t: 'chat', from: this.nick, text: text.slice(0, 120) }
    if (this.isHost) this.broadcast(m)
    else for (const c of this.conns.values()) c.send(m)
    this.onChat?.(this.nick, text)
  }

  /** отключение пира (хост) */
  private dropPeer(id: string): void {
    this.conns.get(id)?.close()
    this.conns.delete(id)
    if (this.players.has(id)) {
      this.players.delete(id)
      this.broadcast({ t: 'roster', players: [...this.players.values()].map(p => ({ id: p.id, nick: p.nick })) })
      this.onRoster?.()
    }
  }

  reset(): void {
    for (const c of this.conns.values()) c.close()
    this.conns.clear()
    this.players.clear()
    try { this.peer?.destroy() } catch { /* уже */ }
    this.peer = null
    this.state = 'off'
  }
}

/** синглтон сети */
export const net = new Net()
