// ============================================================
// Процедурный звук (WebAudio) — выстрелы, шаги, зона, эмбиент
// v216 «РЕАЛИСТИЧНЫЕ ЗВУКИ ПРЯМ ВСЕ»: базовый слой — реальные
// сэмплы из открытых источников (OpenGameArt CC0/BY, конверт OGG
// mono 32k, public/sounds/*.ogg). Синтез остаётся ФОЛЛБЭКОМ:
// пока сэмпл не загружен/не декодировался — играется синтез, как
// раньше. Слой sfx: fetch + decodeAudioData + кеш AudioBuffer,
// воспроизведение через BufferSource с rate/pitch-вариацией.
// ============================================================

type Vec3ish = { x: number; y: number; z: number }

// v216: карта доступных сэмплов (ключ файла без расширения);
// заполняется v216_sounds_manifest после загрузки — пустой
// файл означает «синтез-фоллбэк»
const SFX_KEYS = [
  'rifle_shot', 'pistol_shot', 'shotgun_shot', 'suppressed',
  'bodyhit', 'hitmarker', 'click',
  'footstep_grass', 'footstep_gravel', 'hard_landing', 'elevator_run', 'door',
  'thunder', 'rain', 'wind', 'waterfall', 'leaves',
  'engine_start', 'engine_loop', 'crash', 'metal_hit', 'plane',
  'explosion', 'shell_whistle', 'flashbang',
  'siren', 'zone_warning',
  'fire_crackle', 'smoke_hiss',
  'reload', 'rocket_launch', 'parachute', 'molo_break',
  'eat', 'pickup', 'fishing_cast', 'win', 'death',
  // v219 «АРЕНА»: шаги по материалам, категории оружия, взрыв машины, амбиент
  'footstep_metal', 'footstep_wood', 'footstep_dirt', 'footstep_concrete', 'footstep_water',
  'smg_shot', 'sniper_shot', 'lmg_shot',
  'car_explosion',
  'birds', 'insects', 'hum', 'water_lap',
] as const
type SfxKey = typeof SFX_KEYS[number]

export class GameAudio {
  ctx: AudioContext | null = null
  master: GainNode | null = null
  volume = 0.7
  private ambientNodes: AudioNode[] = []
  /** v58 «ДЕСАНТ»: gain-узел ветра — управляем громкость по скорости падения */
  private windGain: GainNode | null = null
  private engineNodes: { osc: OscillatorNode; osc2: OscillatorNode; gain: GainNode; lp: BiquadFilterNode } | null = null
  // v20 «РАЗБЕГ»: мотор БЛИЖАЙШЕЙ чужой машины (бот за рулём) —
  // с панорамой: слышишь, откуда едет. Громкость — по дистанции
  private enemyEngineNodes: { osc: OscillatorNode; osc2: OscillatorNode; gain: GainNode; pan: StereoPannerNode; lp: BiquadFilterNode } | null = null
  /** v65 «ВЫСОТКА»: ноды лебёдки грузового подъёмника (гул на ходу) */
  private hoistNodes: { osc: OscillatorNode; osc2: OscillatorNode; gain: GainNode; lp: BiquadFilterNode } | null = null
  private initialized = false
  /** v14: поколение матча — отложенные setTimeout-звуки не играют
   * в меню после выхода из матча (guard по generation) */
  private matchGen = 0
  // ---- v216: слой реальных сэмплов ----
  /** декодированные буферы: ключ → AudioBuffer */
  private sfxBufs = new Map<SfxKey, AudioBuffer>()
  /** флаги неудачной загрузки (не ретраим каждую пулю) */
  private sfxFailed = new Set<SfxKey>()
  // ---- v219 «АРЕНА»: амбиент-зоны (петли: птицы/комары/гул/вода) ----
  private ambLoops: { key: SfxKey; src: AudioBufferSourceNode; gain: GainNode; pan: StereoPannerNode }[] = []
  private ambZone = ''
  /** v224: фаза суток последней установки (ночь→день пересоздаёт петли) */
  private ambNight = false
  /** v243 «ЗИМА»: зимний амбиент — птицы другие (вороны/синицы
   *  вместо летнего хора), метель усиливает вой ветра */
  private ambWinter = false
  /** загрузка запущена (один раз на матч) */
  private sfxLoadStarted = false

  // ---------------- v219 «АРЕНА»: амбиент-зоны ----------------
  /** Зоны: '' (выкл) | 'forest' | 'town' | 'industry' | 'water'
   *  Переключение плавное: старые петли гаснут за 1.5с и снимаются.
   *  v224 «СИНХРОНИЗАЦИЯ С ПРОИСХОДЯЩИМ» (репорт: «звуки птиц
   *  звучит постоянно»): параметр night — ночью птицы НЕ поются
   *  (замолкают полностью), в лесу/городе/у воды выходят НАСЕКОМЫЕ.
   *  Днём — как раньше. Зона с тем же набором, но другой фазой
   *  суток — пересоздаётся (early-return снят при смене night). */
  setAmbientZone(zone: '' | 'forest' | 'town' | 'industry' | 'water', gainMul = 1, night = false, winter = false) {
    if (zone === this.ambZone && night === this.ambNight && winter === this.ambWinter && this.ambLoops.length) { this.ambLoops.forEach(l => { if (l.gain.gain) l.gain.gain.value = 0.5 * gainMul }); return }
    this.ambZone = zone
    this.ambNight = night
    this.ambWinter = winter
    // v243: зимние птицы (таймер) гаснут при любой смене зоны/фазы
    this.stopWinterBirds()
    // погасить старые
    for (const l of this.ambLoops) {
      try {
        const t = this.ctx!.currentTime
        l.gain.gain.setTargetAtTime(0, t, 0.4)
        l.src.stop(t + 1.6)
      } catch { /* уже мёртв */ }
    }
    this.ambLoops = []
    if (!zone || !this.ctx || !this.master) return
    const startLoop = (key: SfxKey, g0: number) => {
      const buf = this.sfxBufs.get(key)
      if (!buf) return
      try {
        const src = this.ctx!.createBufferSource()
        src.buffer = buf; src.loop = true
        const gain = this.ctx!.createGain()
        gain.gain.value = 0
        gain.gain.setTargetAtTime(g0 * gainMul, this.ctx!.currentTime, 0.6)
        const pan = this.ctx!.createStereoPanner(); pan.pan.value = (Math.random() - 0.5) * 0.3
        src.connect(gain); gain.connect(pan); pan.connect(this.master!)
        src.start(0, Math.random() * buf.duration * 0.8)
        this.ambLoops.push({ key, src, gain, pan })
      } catch { /* нет буфера — тихо пропускаем */ }
    }
    // v223: hum/metal_hit УДАЛЕНЫ по выбору юзера (каталог
    // v222); промзона — тишина. v231 «ПЛЕСК» (выбор юзера 15.2,
    // пробный): у воды снова ШУМ ВОДЫ — реальный плеск Pixabay
    // (луп 9.3с) вместо одних насекомых.
    if (night) {
      if (winter) {
        // v243 «ЗИМА»: ночью — только вой ветра да редкий скрип
        // снега (морозная тишина: ни насекомых, ни птиц)
        startLoop('wind', 0.30)
      } else if (zone === 'forest') { startLoop('insects', 0.30); startLoop('leaves', 0.22) }
      else if (zone === 'town') { startLoop('insects', 0.22) }
      else if (zone === 'industry') { /* ночь: тишина */ }
      else if (zone === 'water') { startLoop('insects', 0.30); startLoop('water_lap', 0.26) }
    } else {
      if (winter) {
        // v243 «ЗИМА»: днём — ВОРОНЫ (город/лес: низкий «кар»,
        // синтез каждые 7-15 с) + СИНИЦЫ (лес: тонкое «пии-пии»,
        // короткие серии) + вой ветра. У воды — тишина льда да ветер
        startLoop('wind', 0.18)
        if (zone === 'forest') { this.startWinterBirds('forest') }
        else if (zone === 'town') { this.startWinterBirds('town') }
      } else if (zone === 'forest') { startLoop('birds', 0.5); startLoop('leaves', 0.22) }
      else if (zone === 'town') { startLoop('birds', 0.25) }
      else if (zone === 'industry') { /* v223: гул удалён */ }
      else if (zone === 'water') { startLoop('insects', 0.18); startLoop('water_lap', 0.26) }
    }
  }

  /** v243 «ЗИМА»: зимние птицы — периодические одиночные крики
   *  (ворона: низкий «кар-кар» ×2-3; синица: высокие «пии» ×3-5).
   *  Синтез WebAudio без сэмплов: пила+фильтр для вороны, синус с
   *  вибрато для синицы. Отдельный таймер (живёт, пока амбиент-зона
   *  зимняя; останавливается при смене зоны/фазы) */
  private winterBirdTimer: ReturnType<typeof setInterval> | null = null
  private startWinterBirds(zone: 'forest' | 'town') {
    this.stopWinterBirds()
    if (!this.ctx || !this.master) return
    const tick = () => {
      if (!this.ctx || !this.master) return
      const crow = zone === 'town' || Math.random() < 0.6
      if (crow) this.synthCrow()
      if (!crow || Math.random() < 0.4) this.synthTit()
    }
    tick()
    this.winterBirdTimer = setInterval(tick, 6000 + Math.random() * 7000)
  }
  private stopWinterBirds() {
    if (this.winterBirdTimer) { clearInterval(this.winterBirdTimer); this.winterBirdTimer = null }
  }
  /** ворона: 2-3 «кар» — пила ~300 Гц с падающей высотой, lowpass */
  private synthCrow() {
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t0 = ctx.currentTime
    const n = 2 + Math.floor(Math.random() * 2)
    for (let i = 0; i < n; i++) {
      const st = t0 + i * (0.26 + Math.random() * 0.08)
      const osc = ctx.createOscillator()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(310 + Math.random() * 60, st)
      osc.frequency.exponentialRampToValueAtTime(170, st + 0.16)
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 2
      const g = ctx.createGain()
      g.gain.setValueAtTime(0, st)
      g.gain.linearRampToValueAtTime(0.045, st + 0.02)
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.19)
      const pan = ctx.createStereoPanner()
      pan.pan.value = (Math.random() - 0.5) * 1.2
      osc.connect(lp); lp.connect(g); g.connect(pan); pan.connect(this.master)
      osc.start(st); osc.stop(st + 0.22)
      this.release(osc, lp, g, pan)
    }
  }
  /** синица: 3-5 «пии» — синус ~3.6 кГц с быстрым спадом */
  private synthTit() {
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t0 = ctx.currentTime
    const n = 3 + Math.floor(Math.random() * 3)
    for (let i = 0; i < n; i++) {
      const st = t0 + i * 0.14
      const osc = ctx.createOscillator()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(3400 + Math.random() * 500, st)
      osc.frequency.exponentialRampToValueAtTime(2700, st + 0.09)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0, st)
      g.gain.linearRampToValueAtTime(0.03, st + 0.012)
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.1)
      const pan = ctx.createStereoPanner()
      pan.pan.value = (Math.random() - 0.5) * 1.4
      osc.connect(g); g.connect(pan); pan.connect(this.master)
      osc.start(st); osc.stop(st + 0.12)
      this.release(osc, g, pan)
    }
  }

  /** v216: загрузка ВСЕХ сэмплов одним батчем (по завершении
   *  весь звук игры переходит на реальные записи; до этого —
   *  синтез-фоллбэк, как раньше). Прогресс — в консоль. */
  loadSfx() {
    if (!this.ctx || this.sfxLoadStarted) return
    this.sfxLoadStarted = true
    let done = 0, okN = 0
    const fin = () => {
      done++
      if (done === SFX_KEYS.length) {
        console.log(`[audio] v216 сэмплы: ${okN}/${SFX_KEYS.length} загружено (остальное — синтез-фоллбэк)`)
      }
    }
    for (const k of SFX_KEYS) {
      const url = `/sounds/${k}.ogg`
      fetch(url).then(r => {
        if (!r.ok) throw new Error('HTTP ' + r.status)
        return r.arrayBuffer()
      }).then(ab => {
        if (!this.ctx) throw new Error('no ctx')
        return this.ctx.decodeAudioData(ab)
      }).then(buf => {
        this.sfxBufs.set(k, buf)
        okN++
        fin()
      }).catch(() => {
        this.sfxFailed.add(k)
        fin()
      })
    }
  }

  /** v216: сыграть сэмпл; false — нет сэмпла (фоллбэк на синтез).
   *  variation: 0.92..1.08 — лёгкий pitch-разброс, чтобы очередь
   *  одинаковых выстрелов не звучала «заводской станок». */
  private sfx(k: SfxKey, gain = 1, pan = 0, variation = true): boolean {
    const buf = this.sfxBufs.get(k)
    if (!buf || !this.ctx || !this.master) return false
    try {
      const src = this.ctx.createBufferSource()
      src.buffer = buf
      if (variation) src.playbackRate.value = 0.92 + Math.random() * 0.16
      const g = this.ctx.createGain()
      const v = Number.isFinite(gain) ? Math.max(0, Math.min(2, gain)) : 1
      g.gain.value = v
      let tail: AudioNode = g
      if (pan !== 0 && Number.isFinite(pan)) {
        const p = this.ctx.createStereoPanner()
        p.pan.value = Math.max(-1, Math.min(1, pan))
        g.connect(p); tail = p
      }
      src.connect(g)
      tail.connect(this.master)
      src.start()
      src.onended = () => { try { src.disconnect(); g.disconnect(); tail.disconnect() } catch { /* already */ } }
      return true
    } catch {
      return false
    }
  }

  /** v216: петля (rain/wind/waterfall/leaves/engine/plane/fire) —
   *  возвращает {src,gain,stop()} или null, если сэмпла нет. */
  private sfxLoop(k: SfxKey, gain = 0.5): { stop(): void; gain: GainNode; src: { stop(): void; disconnect(): void } } | null {
    const buf = this.sfxBufs.get(k)
    if (!buf || !this.ctx || !this.master) return null
    try {
      const src = this.ctx.createBufferSource()
      src.buffer = buf
      src.loop = true
      const g = this.ctx.createGain()
      g.gain.value = gain
      src.connect(g); g.connect(this.master)
      src.start()
      // v216: src-подобный объект {stop(), disconnect()} — совместим
      // с полями-петлями (rainNodes и т.д.), которые зовут их напрямую
      const srcLike = {
        stop: () => { try { src.stop() } catch { /* already */ } },
        disconnect: () => { try { src.disconnect(); g.disconnect() } catch { /* already */ } },
      }
      return { gain: g, stop: () => srcLike.stop(), src: srcLike }
    } catch {
      return null
    }
  }

  stopMatchSounds() {
    this.matchGen++
    // v65: лебёдка подъёмника не должна гудеть в меню после конца матча
    this.hoistStop()
  }

  /** v14: отложенный звук с проверкой, что матч ещё жив */
  private later(ms: number, fn: () => void) {
    const gen = this.matchGen
    setTimeout(() => { if (gen === this.matchGen) fn() }, ms)
  }

  init() {
    if (this.initialized) return
    try {
      this.ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
      this.master = this.ctx.createGain()
      this.master.gain.value = this.volume
      this.master.connect(this.ctx.destination)
      this.initialized = true
      // v216: с первым стартом аудио качаем сэмплы (браузер уже
      // разблокировал контекст — fetch пойдёт в фоне матча)
      this.loadSfx()
    } catch {
      // аудио недоступно — играем без звука
    }
  }

  resume() {
    this.ctx?.resume?.()
  }

  setVolume(v: number) {
    this.volume = v
    if (this.master) this.master.gain.value = v
  }

  // v15 ОПТИМИЗАЦИЯ «GC-давление»: раньше КАЖДЫЙ звуковой эффект
  // (выстрел, шаг, гром...) аллоцировал и заполнял случайными
  // числами НОВЫЙ буфер — в перестрелке это десятки аллокаций в
  // секунду и микрофризы от сборщика мусора. Теперь буферы шума
  // кэшируются по длительности (их конечный набор ~11 штук)
  private noiseBufs = new Map<number, AudioBuffer>()

  private noiseBuffer(dur: number): AudioBuffer | null {
    if (!this.ctx) return null
    const key = Math.round(dur * 1000)
    const cached = this.noiseBufs.get(key)
    if (cached) return cached
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur))
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
    this.noiseBufs.set(key, buf)
    return buf
  }

  private panFromDir(dir: number, dist: number): { pan: number; gain: number } {
    // dir: угол источника относительно взгляда (рад), dist — расстояние (м)
    // v71 БАГФИКС «кадр падал от NaN» (репорт аудита): выстрел бота
    // с не-числовой дистанцией (поймано живым прогоном v56: dist
    // NaN → gain NaN → AudioParam.setValueAtTime бросал TypeError —
    // GameShell ловил, но ЦЕЛЫЙ кадр логики терялся). Граница аудио
    // обязана быть робастной: не-число читается как «далеко и по
    // центру» (почти тихо), а не валит обновление игры
    const d = Number.isFinite(dist) ? dist : 900
    const pan = Math.max(-1, Math.min(1, Number.isFinite(dir) ? Math.sin(dir) : 0))
    const gain = 1 / (1 + d * d * 0.0004)
    return { pan, gain }
  }

  // ---------------- Выстрелы ----------------
  gunshot(cls: string, dist = 0, dir = 0, suppressed = false) {
    if (!this.ctx || !this.master) return
    // v216 «РЕАЛИСТИЧНЫЕ ЗВУКИ»: реальный сэмпл в приоритете — класс
    // → файл; дистанция гасит громкость (как у синтеза), глушитель
    // берёт отдельный сэмпл. Нет сэмпла — синтез-фоллбэк ниже.
    {
      const { pan, gain } = this.panFromDir(dir, dist)
      // v219 «АРЕНА»: каждая категория — свой сэмпл (пистолет 0.35с,
      // смг 0.22с, винтовка 0.39с, снайпер 0.55с с басом, лмг — двойной)
      let k: SfxKey | null = null
      if (suppressed) k = 'suppressed'
      else if (cls === 'pistol') k = 'pistol_shot'
      else if (cls === 'smg') k = 'smg_shot'
      else if (cls === 'shotgun') k = 'shotgun_shot'
      else if (cls === 'sniper') k = 'sniper_shot'
      else if (cls === 'lmg') k = 'lmg_shot'
      else if (cls === 'crossbow') k = null // тетива — только синтез
      else k = 'rifle_shot'
      if (k && this.sfx(k, Math.min(1.15, 0.95 * gain + 0.25 * (1 - Math.min(1, dist / 300))), pan * 0.8)) return
    }
    const ctx = this.ctx
    const t = ctx.currentTime
    const { pan, gain } = this.panFromDir(dir, dist)
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer(0.35)
    if (!src.buffer) return

    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'

    let dur = 0.18, vol = 0.5, lowFreq = 2400, highFreq = 180, body = 90
    switch (cls) {
      case 'pistol': dur = 0.12; vol = 0.42; lowFreq = 3200; highFreq = 350; body = 140; break
      case 'smg': dur = 0.1; vol = 0.36; lowFreq = 3600; highFreq = 420; body = 160; break
      case 'shotgun': dur = 0.3; vol = 0.65; lowFreq = 1500; highFreq = 90; body = 55; break
      case 'ar': dur = 0.16; vol = 0.5; lowFreq = 2600; highFreq = 240; body = 100; break
      case 'lmg': dur = 0.19; vol = 0.56; lowFreq = 2100; highFreq = 200; body = 82; break
      case 'dmr': dur = 0.22; vol = 0.58; lowFreq = 2000; highFreq = 160; body = 75; break
      case 'sniper': dur = 0.38; vol = 0.75; lowFreq = 1300; highFreq = 70; body = 48; break
      // v31 «ЗАСОВ»: арбалет — не выстрел, а «тук» тетивы:
      // короткий сухой щелчок без низкого тела и без крэка
      // (пороха нет — только релиз). Бесшумно для дальних ботов
      case 'crossbow': dur = 0.09; vol = 0.3; lowFreq = 2600; highFreq = 900; body = 0; break
      default: break
    }

    // ГЛУШИТЕЛЬ: сухой короткий «пст» — без низкого тела и высоких гармоник
    if (suppressed) {
      vol *= 0.34
      lowFreq = Math.min(lowFreq, 1100)
      highFreq = Math.max(highFreq, 500)
      body *= 0.4
      dur *= 0.7
    }

    // дальние выстрелы глушим и низкочастотим
    if (dist > 60) { lowFreq = Math.max(300, lowFreq * 0.25); vol *= 0.8 }

    lp.frequency.setValueAtTime(lowFreq, t)
    lp.frequency.exponentialRampToValueAtTime(120, t + dur)
    hp.frequency.value = highFreq

    const g = ctx.createGain()
    g.gain.setValueAtTime(vol * gain, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + dur)

    // низкочастотное "тело" выстрела
    const osc = ctx.createOscillator()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(body, t)
    osc.frequency.exponentialRampToValueAtTime(30, t + dur * 0.8)
    const og = ctx.createGain()
    og.gain.setValueAtTime(vol * 0.9 * gain, t)
    og.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.7)

    const panner = ctx.createStereoPanner()
    panner.pan.value = pan * 0.8

    src.connect(hp); hp.connect(lp); lp.connect(g)
    osc.connect(og)
    g.connect(panner); og.connect(panner)
    panner.connect(this.master)

    src.start(t); src.stop(t + 0.4)
    osc.start(t); osc.stop(t + dur)
    // v48: снятие цепочки выстрела (самый горячий звук матча)
    this.release(src, hp, lp, g, panner)
    osc.onended = () => { try { og.disconnect(); osc.disconnect() } catch { /* noop */ } }
  }

  // ---------------- v36 «КАРАУЛ»: станковый НСВ-12,7 «УТЁС» ----------------

  /** очередь «УТЁСА»: двойной удар — раскатистое тело 46→24 Гц
   *  (тяжёлая птица) + жёсткий крэк сквозь lowpass 1100→90. Громче
   *  всего оружия игры (за спиной у стрелка). Нагрев > 0.45 — ствол
   *  «звенит» тонким обертоном (растёт с жарой) */
  turretShot(heat: number) {
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer(0.42)
    if (!src.buffer) return
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(1100, t)
    lp.frequency.exponentialRampToValueAtTime(90, t + 0.34)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.85, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.34)
    src.connect(lp); lp.connect(g); g.connect(this.master)
    src.start(t); src.stop(t + 0.45)
    const osc = ctx.createOscillator()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(46, t)
    osc.frequency.exponentialRampToValueAtTime(24, t + 0.3)
    const og = ctx.createGain()
    og.gain.setValueAtTime(0.8, t)
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.3)
    osc.connect(og); og.connect(this.master)
    osc.start(t); osc.stop(t + 0.32)
    // v51: снятие цепочек (см. release) — транзиенты не копятся
    this.release(src, lp, g)
    osc.onended = () => { try { og.disconnect(); osc.disconnect() } catch { /* noop */ } }
    if (heat > 0.45) {
      const o2 = ctx.createOscillator()
      o2.type = 'sine'
      o2.frequency.setValueAtTime(2300 + heat * 900, t)
      const g2 = ctx.createGain()
      g2.gain.setValueAtTime(0.06 * heat, t)
      g2.gain.exponentialRampToValueAtTime(0.001, t + 0.22)
      o2.connect(g2); g2.connect(this.master)
      o2.start(t); o2.stop(t + 0.24)
      o2.onended = () => { try { g2.disconnect(); o2.disconnect() } catch { /* noop */ } }
    }
  }

  /** заступили за пулемёт: лязг рукояток-«бабочки» (двойной щелчок) */
  turretMount() {
    this.tone(340, 0.05, 0.16, 'square')
    this.later(70, () => this.tone(240, 0.07, 0.14, 'square'))
  }

  /** смена ленты: короб вниз (глухой стук) → пауза → короб вверх,
   *  передёрнутый затвор в конце 6-секундной смены */
  turretBelt() {
    this.tone(120, 0.12, 0.2, 'triangle')
    this.later(600, () => this.tone(90, 0.16, 0.22, 'triangle'))
    this.later(5200, () => this.tone(420, 0.05, 0.16, 'square'))
  }

  /** перегрев: шипение пара из-под ствола (bandpass 2600→700, 1.6 с) */
  turretOverheat() {
    if (this.sfx('eat', 0.6)) return
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer(1.6)
    if (!src.buffer) return
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(2600, t)
    bp.frequency.exponentialRampToValueAtTime(700, t + 1.5)
    bp.Q.value = 1.2
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.3, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.5)
    src.connect(bp); bp.connect(g); g.connect(this.master)
    src.start(t); src.stop(t + 1.6)
    this.release(src, bp, g) // v51
  }

  // ---------------- Попадания ----------------
  hitmarker() {
    if (this.sfx('hitmarker', 0.7)) return
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t = ctx.currentTime
    const osc = ctx.createOscillator()
    osc.type = 'square'
    osc.frequency.setValueAtTime(1600, t)
    osc.frequency.exponentialRampToValueAtTime(900, t + 0.05)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.14, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06)
    osc.connect(g); g.connect(this.master)
    osc.start(t); osc.stop(t + 0.07)
    this.release(osc, g)
  }

  bodyHit() {
    if (this.sfx('bodyhit', 0.8)) return
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer(0.08)
    if (!src.buffer) return
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'; lp.frequency.value = 500
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.3, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08)
    src.connect(lp); lp.connect(g); g.connect(this.master)
    src.start(t); src.stop(t + 0.08)
    this.release(src, lp, g) // v51
  }

  // ---------------- Разное ----------------
  click() { this.tone(700, 0.04, 0.12, 'square') }

  /** v68 «КОЛОС»: ПУСК НОРИИ элеватора — грохот привода на 4 с:
   *  мотор 58 Гц + шнек-скрежет 118 Гц с тремоло (зерно в ковшах),
   *  лязг пуска вверх; к хвосту — спад и стук выбега */
  elevatorRun() {
    if (this.sfx('elevator_run', 0.65)) return   // v216: рёв нории (runT=4с, одноразовый)
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t = ctx.currentTime
    const osc = ctx.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.value = 58
    const osc2 = ctx.createOscillator()
    osc2.type = 'square'
    osc2.frequency.value = 118
    // тремоло — ковши проходят шнек
    const lfo = ctx.createOscillator()
    lfo.type = 'sine'
    lfo.frequency.value = 6.5
    const lfoG = ctx.createGain()
    lfoG.gain.value = 0.018
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 700
    const g = ctx.createGain()
    g.gain.value = 0
    g.gain.setTargetAtTime(0.05, t, 0.2)
    g.gain.setTargetAtTime(0, t + 3.2, 0.5)
    osc.connect(lp)
    osc2.connect(lp)
    lfo.connect(lfoG)
    lfoG.connect(g.gain)
    lp.connect(g)
    g.connect(this.master)
    osc.start(t); osc2.start(t); lfo.start(t)
    osc.stop(t + 4.3); osc2.stop(t + 4.3); lfo.stop(t + 4.3)
    osc.onended = () => { try { g.disconnect(); lp.disconnect(); lfoG.disconnect() } catch { /* noop */ } }
    this.release(osc, g, lp)
    // лязг пуска + стук выбега
    this.tone(190, 0.06, 0.08, 'square')
    this.later(300, () => this.tone(150, 0.07, 0.05, 'square'))
    this.later(3900, () => {
      this.tone(120, 0.09, 0.07, 'square')
      this.later(120, () => this.tone(96, 0.12, 0.05, 'square'))
    })
  }

  /** v26 «СОСНА»: замах ближнего боя — «вжух» рассекаемого воздуха.
   *  Шум через полосовой фильтр с НАСТУПАЮЩИМ переносом вверх (свист
   *  клинка): у мачете шире и ниже (тяжёлый тесак), у кулаков — тише */
  meleeSwing(heavy: boolean) {
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer(0.22)
    if (!src.buffer) return
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'; bp.Q.value = 1.4
    // свист: фильтр едет 900→2400 Гц (тяжёлый) / 700→1700 (кулак)
    bp.frequency.setValueAtTime(heavy ? 900 : 700, t)
    bp.frequency.exponentialRampToValueAtTime(heavy ? 2400 : 1700, t + 0.14)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(heavy ? 0.22 : 0.1, t + 0.08)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2)
    src.connect(bp); bp.connect(g); g.connect(this.master)
    src.start(t); src.stop(t + 0.22)
    this.release(src, bp, g) // v51
  }

  /** v23 «ГОРН»: запуск РПГ-7 — глубокий «бах» раструба + нисходящий
   *  вой реактивной струи (шум с падающим фильтром) */
  rocketLaunch() {
    if (this.sfx('rocket_launch', 0.7)) return
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t = ctx.currentTime
    // удар запуска (низкий, с телом)
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer(0.5)
    if (!src.buffer) return
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(900, t)
    lp.frequency.exponentialRampToValueAtTime(90, t + 0.45)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.85, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.5)
    const osc = ctx.createOscillator()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(70, t)
    osc.frequency.exponentialRampToValueAtTime(28, t + 0.4)
    const og = ctx.createGain()
    og.gain.setValueAtTime(0.7, t)
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.45)
    src.connect(lp); lp.connect(g); g.connect(this.master)
    osc.connect(og); og.connect(this.master)
    src.start(t); src.stop(t + 0.55)
    osc.start(t); osc.stop(t + 0.5)
    // струя двигателя (свист со спадом — ракета уходит)
    const j = ctx.createBufferSource()
    j.buffer = this.noiseBuffer(1.1)
    if (!j.buffer) return
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(1700, t + 0.05)
    bp.frequency.exponentialRampToValueAtTime(420, t + 1.0)
    bp.Q.value = 1.4
    const jg = ctx.createGain()
    jg.gain.setValueAtTime(0.0001, t)
    jg.gain.exponentialRampToValueAtTime(0.30, t + 0.08)
    jg.gain.exponentialRampToValueAtTime(0.001, t + 1.05)
    j.connect(bp); bp.connect(jg); jg.connect(this.master)
    j.start(t); j.stop(t + 1.15)
    // v51: три подцепочки — каждая по своему onended
    this.release(src, lp, g)
    osc.onended = () => { try { og.disconnect(); osc.disconnect() } catch { /* noop */ } }
    this.release(j, bp, jg)
  }

  /** v61 «ЗАРНИЦА»: выстрел сигнальной ракеты — глухой широкий
   *  хлопок пустого ствола 26,5 мм + восходящий свист звезды,
   *  который затухает в высоте (её слышно на полкарты) */
  flareShot() {
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t = ctx.currentTime
    // хлопок (широкополосный, короче и мягче боевого)
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer(0.3)
    if (!src.buffer) return
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(500, t)
    bp.frequency.exponentialRampToValueAtTime(120, t + 0.25)
    bp.Q.value = 0.9
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.6, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3)
    src.connect(bp); bp.connect(g); g.connect(this.master)
    src.start(t); src.stop(t + 0.32)
    // свист звезды: частота ВЗЛЕТАЕТ (пиротехника воет на подъёме)
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(600, t + 0.04)
    osc.frequency.exponentialRampToValueAtTime(1400, t + 0.9)
    const og = ctx.createGain()
    og.gain.setValueAtTime(0.0001, t)
    og.gain.exponentialRampToValueAtTime(0.12, t + 0.12)
    og.gain.exponentialRampToValueAtTime(0.001, t + 1.1)
    osc.connect(og); og.connect(this.master)
    osc.start(t + 0.04); osc.stop(t + 1.15)
    this.release(src, bp, g)
    osc.onended = () => { try { og.disconnect(); osc.disconnect() } catch { /* noop */ } }
  }

  reload() {
    if (this.sfx('reload', 0.7)) return
    this.tone(500, 0.05, 0.15, 'square')
    this.later(140, () => this.tone(350, 0.06, 0.15, 'square'))
    this.later(320, () => this.tone(650, 0.05, 0.18, 'square'))
  }

  /** v46 «РЫБАЛКА»: cast — свист-заброс; bite — бульк-поклёвка;
   *  catch — всплеск с уловом; miss — тихий плеск («сошла») */
  fishing(kind: 'cast' | 'bite' | 'catch' | 'miss') {
    if (kind === 'cast' && this.sfx('fishing_cast', 0.5)) return
    if (kind === 'cast') {
      this.tone(620, 0.22, 0.08, 'sine')
      this.later(180, () => this.tone(310, 0.16, 0.10, 'sine'))
    } else if (kind === 'bite') {
      this.tone(210, 0.08, 0.22, 'sine')
      this.later(90, () => this.tone(160, 0.09, 0.20, 'sine'))
      this.later(190, () => this.tone(1220, 0.06, 0.14, 'square'))
    } else if (kind === 'catch') {
      this.tone(180, 0.12, 0.2, 'sine')
      this.later(120, () => this.tone(240, 0.1, 0.18, 'sine'))
      this.later(260, () => this.tone(880, 0.05, 0.15, 'sine'))
      this.later(330, () => this.tone(1320, 0.07, 0.12, 'sine'))
    } else {
      this.tone(200, 0.1, 0.09, 'sine')
      this.later(140, () => this.tone(150, 0.12, 0.07, 'sine'))
    }
  }

  pickup() {
    if (this.sfx('pickup', 0.6)) return
    this.tone(880, 0.05, 0.15, 'sine')
    this.later(60, () => this.tone(1320, 0.07, 0.12, 'sine'))
  }

  eat() {
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t = ctx.currentTime
    for (let i = 0; i < 3; i++) {
      const osc = ctx.createOscillator()
      osc.type = 'sine'
      osc.frequency.value = 300 + Math.random() * 200
      const g = ctx.createGain()
      const st = t + i * 0.25
      g.gain.setValueAtTime(0.12, st)
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.15)
      osc.connect(g); g.connect(this.master)
      osc.start(st); osc.stop(st + 0.2)
      osc.onended = () => { try { g.disconnect(); osc.disconnect() } catch { /* noop */ } } // v51
    }
  }

  footstep(sprint: boolean, surface?: 'grass' | 'metal' | 'wood' | 'dirt' | 'gravel' | 'concrete' | 'water' | 'snow' | 'ice') {
    // v239 «ЗИМА»: снег хрустит (два коротких «сдавленных» шумовых
    // импульса в полосе ~2.6 кГц), лёд звенит (тонкий звонкий
    // щелчок ~3.6 кГц) — синтез, сэмпла в каталоге нет
    if (surface === 'snow' || surface === 'ice') {
      if (this.footstepSnow(surface === 'ice', sprint)) return
    }
    // v219 «АРЕНА»: шаги по МАТЕРИАЛУ поверхности (метал/дерево/земля/бетон/вода);
    // нет сэмпла или поверхности — трава, как раньше
    if (surface && surface !== 'grass' && surface !== 'snow' && surface !== 'ice') {
      const key: SfxKey = surface === 'gravel' ? 'footstep_gravel' : ('footstep_' + surface) as SfxKey
      if (this.sfx(key, sprint ? 0.5 : 0.34)) return
    }
    if (!surface || surface === 'grass') {
      if (this.sfx('footstep_grass', sprint ? 0.5 : 0.34)) return
    }
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer(0.07)
    if (!src.buffer) return
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'; lp.frequency.value = sprint ? 900 : 600
    const g = ctx.createGain()
    g.gain.setValueAtTime(sprint ? 0.16 : 0.09, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07)
    src.connect(lp); lp.connect(g); g.connect(this.master)
    src.start(t); src.stop(t + 0.07)
    this.release(src, lp, g) // v51: самый частый звук матча (~2/с при беге)
  }

  /** v239 «ЗИМА»: хруст снега / звон льда под ногой (синтез WebAudio) */
  private footstepSnow(ice: boolean, sprint: boolean): boolean {
    if (!this.ctx || !this.master) return false
    const ctx = this.ctx, t = ctx.currentTime
    const bursts = ice ? 1 : 2
    for (let i = 0; i < bursts; i++) {
      const st = t + i * 0.042
      const src = ctx.createBufferSource()
      src.buffer = this.noiseBuffer(0.1)
      if (!src.buffer) return false
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = (ice ? 3600 : 2600) + Math.random() * 900
      bp.Q.value = ice ? 9 : 1.4
      const g = ctx.createGain()
      const amp = (sprint ? 0.17 : 0.1) * (i === 0 ? 1 : 0.7)
      g.gain.setValueAtTime(amp, st)
      g.gain.exponentialRampToValueAtTime(0.001, st + (ice ? 0.16 : 0.08))
      src.connect(bp); bp.connect(g); g.connect(this.master)
      src.start(st); src.stop(st + 0.18)
      this.release(src, bp, g)
    }
    return true
  }

  // чужие шаги — с панорамой и затуханием от дистанции
  footstepFar(dist: number, dir: number) {
    if (dist > 32) return
    { const { pan, gain } = this.panFromDir(dir, dist); if (this.sfx('footstep_gravel', gain * 0.9, pan)) return }
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer(0.07)
    if (!src.buffer) return
    const { pan } = this.panFromDir(dir, dist)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'; lp.frequency.value = 430
    const g = ctx.createGain()
    const vol = 0.22 * Math.max(0, 1 - dist / 32)
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07)
    const panner = ctx.createStereoPanner()
    panner.pan.value = pan * 0.85
    src.connect(lp); lp.connect(g); g.connect(panner); panner.connect(this.master)
    src.start(t); src.stop(t + 0.07)
    this.release(src, lp, g, panner) // v51
  }

  // шипение дымовой гранаты
  smokeHiss() {
    if (this.sfx('smoke_hiss', 0.5)) return
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer(2.4)
    if (!src.buffer) return
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(2600, t)
    lp.frequency.exponentialRampToValueAtTime(500, t + 2.2)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.2, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 2.3)
    src.connect(lp); lp.connect(g); g.connect(this.master)
    src.start(t); src.stop(t + 2.3)
    this.release(src, lp, g) // v51
  }

  // ---------------- Дождь и гром ----------------
  private rainNodes: { src: { stop(): void; disconnect(): void }; gain: GainNode } | null = null

  startRain() {
    if (!this.ctx || !this.master || this.rainNodes) return
    // v216: реальная запись дождя (петля); нет — синтез-шум ниже
    { const l = this.sfxLoop('rain', 0.0)
      if (l) { l.gain.gain.setTargetAtTime(0.085, this.ctx.currentTime, 0.9); this.rainNodes = l; return } }
    const ctx = this.ctx
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer(3)
    if (!src.buffer) return
    src.loop = true
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'; hp.frequency.value = 400
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'; lp.frequency.value = 1500
    const g = ctx.createGain()
    g.gain.value = 0
    g.gain.setTargetAtTime(0.085, ctx.currentTime, 0.9)
    src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(this.master)
    src.start()
    this.rainNodes = { src, gain: g }
  }

  /** v76 «ЦИКЛОН»: громкость дождя — по интенсивности фронта
   * (морось 0.35 → тихий шелест ~0.023, ливень 1.0 → полные
   * 0.085; стартовый разгон 0.9 с уже мягкий) */
  rainSet(k: number) {
    if (!this.ctx || !this.rainNodes) return
    const v = 0.085 * (0.12 + 0.88 * k * k)
    try { this.rainNodes.gain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.6) } catch { /* noop */ }
  }

  stopRain() {
    if (!this.rainNodes) return
    try { this.rainNodes.src.stop() } catch { /* noop */ }
    try { this.rainNodes.src.disconnect() } catch { /* noop */ }
    try { this.rainNodes.gain.disconnect() } catch { /* noop */ }
    this.rainNodes = null
  }

  // ---------------- v55 «ПРИЛИВ»: водопад ГЭС «ПРИЛИВ» ----------------
  // непрерывный шум потока: то же шумовое зерно, что дождь, но
  // «тяжелее» (полоса 110..1100 Гц) и громкость — от дистанции
  // до плотины (управляет game.ts каждый кадр; 0 = выкл/выгрузка)
  private fallNodes: { src: { stop(): void; disconnect(): void }; gain: GainNode } | null = null

  waterfallLevel(v: number) {
    if (!this.ctx || !this.master) return
    if (v <= 0.001) {
      if (this.fallNodes) {
        try { this.fallNodes.src.stop() } catch { /* noop */ }
        try { this.fallNodes.src.disconnect() } catch { /* noop */ }
        try { this.fallNodes.gain.disconnect() } catch { /* noop */ }
        this.fallNodes = null
      }
      return
    }
    if (!this.fallNodes) {
      // v216: реальная запись водопада (петля); фоллбэк — синтез ниже
      const l = this.sfxLoop('waterfall', 0.0)
      if (l) { this.fallNodes = l }
      else {
        const ctx = this.ctx
        const src = ctx.createBufferSource()
        src.buffer = this.noiseBuffer(3)
        if (!src.buffer) return
        src.loop = true
        const hp = ctx.createBiquadFilter()
        hp.type = 'highpass'; hp.frequency.value = 110
        const lp = ctx.createBiquadFilter()
        lp.type = 'lowpass'; lp.frequency.value = 1100
        const g = ctx.createGain()
        g.gain.value = 0
        src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(this.master)
        src.start()
        this.fallNodes = { src, gain: g }
      }
    }
    this.fallNodes.gain.gain.setTargetAtTime(Math.min(0.4, v), this.ctx.currentTime, 0.4)
  }

  thunder(dist = 0) {
    { const gain = 1 / (1 + (Number.isFinite(dist) ? dist : 60) * 0.012); if (this.sfx('thunder', Math.min(1, 0.35 + gain * 0.75))) return }
    if (!this.ctx || !this.master) return
    // v71: тот же NaN-класс, что в panFromDir — гром с не-числовой
    // дистанцией ронял бы кадр на exponentialRamp(vol=NaN)
    if (!Number.isFinite(dist)) dist = 900
    const ctx = this.ctx, t = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer(2.6)
    if (!src.buffer) return
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(dist < 300 ? 480 : 220, t)
    lp.frequency.exponentialRampToValueAtTime(35, t + 2.2)
    const g = ctx.createGain()
    const vol = 0.6 / (1 + dist * 0.002)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + 0.12)
    g.gain.exponentialRampToValueAtTime(0.001, t + 2.4)
    src.connect(lp); lp.connect(g); g.connect(this.master)
    src.start(t); src.stop(t + 2.4)
    this.release(src, lp, g) // v51
  }

  zoneWarning() {
    this.tone(520, 0.25, 0.22, 'sine')
    this.later(300, () => this.tone(440, 0.35, 0.22, 'sine'))
  }

  zoneTick() { this.tone(300, 0.12, 0.1, 'sawtooth') }

  // v18 «БАРРАЖ»: сирена красной зоны — три нарастающих воя
  // (600→900 Гц), как воздушная тревога на объекте
  siren() {
    if (this.sfx('siren', 0.75)) return
    if (!this.ctx || !this.master) return
    const ctx = this.ctx
    for (let i = 0; i < 3; i++) {
      const t = ctx.currentTime + i * 0.85
      const osc = ctx.createOscillator()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(580, t)
      osc.frequency.linearRampToValueAtTime(920, t + 0.42)
      osc.frequency.linearRampToValueAtTime(580, t + 0.8)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.1)
      g.gain.setValueAtTime(0.16, t + 0.62)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8)
      osc.connect(g); g.connect(this.master)
      osc.start(t); osc.stop(t + 0.82)
      osc.onended = () => { try { g.disconnect(); osc.disconnect() } catch { /* noop */ } } // v51
    }
  }

  // v18 «БАРРАЖ»: свист падающего снаряда за ~0.9 с до разрыва —
  // нисходящий тон 1500→480 Гц, громкость по дистанции
  shellWhistle(dist = 0) {
    { const vol = 0.3 / (1 + dist * 0.006); if (this.sfx('shell_whistle', Math.min(1, vol * 2))) return }
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t = ctx.currentTime
    const vol = 0.3 / (1 + dist * 0.006)
    if (vol < 0.02) return
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(1500, t)
    osc.frequency.exponentialRampToValueAtTime(480, t + 0.85)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + 0.18)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85)
    osc.connect(g); g.connect(this.master)
    osc.start(t); osc.stop(t + 0.87)
    osc.onended = () => { try { g.disconnect(); osc.disconnect() } catch { /* noop */ } } // v51
  }

  // v49: + dir — стерео-панорама (взрыв слева гремит слева, а не «в центре черепа»);
  // формула угла та же, что у выстрелов ботов (game.sndDirAt)
  /** v219 «АРЕНА»: взрыв МАШИНЫ — хлопок газобака + металл + треск,
   *  НЕ «арт-бомба» (у бомбы саб-50Гц качает воздух на 3 секунды) */
  carExplosion(dist = 0, dir = 0) {
    { const { pan, gain } = this.panFromDir(dir, dist); if (this.sfx('car_explosion', Math.min(1.1, 0.35 + gain * 0.75), pan)) return }
    this.explosion(dist, dir) // фолбэк
  }

  explosion(dist = 0, dir = 0) {
    { const { pan, gain } = this.panFromDir(dir, dist); if (this.sfx('explosion', Math.min(1.2, 0.4 + gain * 0.8), pan)) return }
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t = ctx.currentTime
    const { pan, gain } = this.panFromDir(dir, dist)
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer(1.1)
    if (!src.buffer) return
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(900, t)
    lp.frequency.exponentialRampToValueAtTime(60, t + 0.9)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.9 * gain, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.0)
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(70, t)
    osc.frequency.exponentialRampToValueAtTime(24, t + 0.7)
    const og = ctx.createGain()
    og.gain.setValueAtTime(0.8 * gain, t)
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.8)
    const panner = ctx.createStereoPanner()
    panner.pan.value = pan * 0.8
    src.connect(lp); lp.connect(g)
    osc.connect(og)
    g.connect(panner); og.connect(panner)
    panner.connect(this.master)
    src.start(t); src.stop(t + 1.0)
    osc.start(t); osc.stop(t + 0.9)
    // v51: цепочка снимается по концу ГОЛОВНОГО src (1.0 с), осц — сам
    this.release(src, lp, g, panner)
    osc.onended = () => { try { og.disconnect(); osc.disconnect() } catch { /* noop */ } }
  }

  parachute() {
    if (this.sfx('parachute', 0.6)) return
    // v58 «ДЕСАНТ»: раскрытие — «ХЛОПОК» ткани (шумовой burst
    // с бандпасом) + низкий рывок-подхват строп; следом — шелест
    // наполнения ячеек. Раньше: одинокий пилообразный писк 240 Гц
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer(0.45)
    if (!src.buffer) return
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'; bp.frequency.value = 850; bp.Q.value = 1.1
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.5, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.38)
    src.connect(bp); bp.connect(g); g.connect(this.master)
    src.start(t); src.stop(t + 0.45)
    this.release(src, bp, g)
    this.tone(95, 0.16, 0.3, 'triangle')
    this.later(150, () => {
      const ctx2 = this.ctx
      if (!ctx2 || !this.master) return
      const src2 = ctx2.createBufferSource()
      src2.buffer = this.noiseBuffer(0.8)
      if (!src2.buffer) return
      const hp = ctx2.createBiquadFilter()
      hp.type = 'highpass'; hp.frequency.value = 1600
      const g2 = ctx2.createGain()
      g2.gain.setValueAtTime(0.11, ctx2.currentTime)
      g2.gain.exponentialRampToValueAtTime(0.001, ctx2.currentTime + 0.75)
      src2.connect(hp); hp.connect(g2); g2.connect(this.master)
      src2.start(); src2.stop(ctx2.currentTime + 0.8)
      this.release(src2, hp, g2)
    })
  }

  /** v58 «ДЕСАНТ»: жёсткая посадка — глухой удар обо что-то твёрдое */
  hardLanding() {
    if (this.sfx('hard_landing', 0.8)) return
    this.tone(62, 0.22, 0.42, 'sine')
    this.later(35, () => this.tone(44, 0.3, 0.3, 'sine'))
  }

  // ---------------- v13 «ЗАРЯ»: светошумовая ----------------
  // резкий хлопок + высокий звенящий «звук в ушах», глохнущий по дистанции
  flashBang(dist = 0) {
    if (this.sfx('flashbang', Math.max(0.2, 1 - dist / 40))) return
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t = ctx.currentTime
    const near = Math.max(0, 1 - dist / 22)
    // хлопок — короткий широкий шум
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer(0.35)
    if (!src.buffer) return
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 0.6
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.55 + 0.4 * near, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.32)
    src.connect(bp); bp.connect(g); g.connect(this.master)
    src.start(t); src.stop(t + 0.32)
    this.release(src, bp, g) // v51
    // звон в ушах — высокие обертона, только если близко
    if (near > 0.15) {
      const osc = ctx.createOscillator()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(4100, t)
      const og = ctx.createGain()
      og.gain.setValueAtTime(0.12 * near, t + 0.05)
      og.gain.exponentialRampToValueAtTime(0.0008, t + 2.6)
      osc.connect(og); og.connect(this.master)
      osc.start(t + 0.05); osc.stop(t + 2.7)
      osc.onended = () => { try { og.disconnect(); osc.disconnect() } catch { /* noop */ } } // v51
      const osc2 = ctx.createOscillator()
      osc2.type = 'sine'
      osc2.frequency.setValueAtTime(6200, t)
      const og2 = ctx.createGain()
      og2.gain.setValueAtTime(0.07 * near, t + 0.05)
      og2.gain.exponentialRampToValueAtTime(0.0006, t + 2.2)
      osc2.connect(og2); og2.connect(this.master)
      osc2.start(t + 0.05); osc2.stop(t + 2.3)
      osc2.onended = () => { try { og2.disconnect(); osc2.disconnect() } catch { /* noop */ } } // v51
    }
  }

  // ---------------- Молотов и огонь ----------------
  // бросок: свист бутылки
  molotovThrow() { this.tone(680, 0.28, 0.06, 'sine') }

  // ---------------- v37 «ЗАПАДНЯ»: мина ----------------
  /** постановка: корпус стукнулся о землю + щелчок взведения */
  minePlant() {
    this.tone(180, 0.06, 0.20, 'triangle')
    this.later(90, () => this.tone(920, 0.04, 0.12, 'square'))
  }

  // ---- v63 «ФИЛИН»: звуки разведдрона ----
  /** запуск: раскрутка винтов — восходящий свист + короткий чирп
   *  готовности (частота поднимается, как обороты моторов) */
  droneLaunch() {
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t = ctx.currentTime
    const osc = ctx.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(320, t)
    osc.frequency.exponentialRampToValueAtTime(1350, t + 0.55)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.18)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6)
    const f = ctx.createBiquadFilter()
    f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 2.5
    osc.connect(g); g.connect(f); f.connect(this.master)
    osc.start(t); osc.stop(t + 0.65)
    osc.onended = () => { try { g.disconnect(); f.disconnect(); osc.disconnect() } catch { /* noop */ } }
    this.later(620, () => this.tone(1750, 0.05, 0.07, 'square'))
  }

  /** тревога батареи: двойной писк «посадка-посадка» */
  droneBeep() {
    this.tone(1420, 0.06, 0.07, 'square')
    this.later(140, () => this.tone(1180, 0.06, 0.06, 'square'))
  }

  /** писк взвода/тревоги: крошечный «цифровой» чирп 2.2 кГц.
   *  Слышишь близко — значит мина уже под чьими-то ногами.
   *  v49: + dir — писк со стерео-направлением (слева/справа) */
  mineBeep(dist = 0, dir = 0) {
    if (!this.ctx || !this.master) return
    const { pan, gain } = this.panFromDir(dir, dist)
    if (gain <= 0.001) return
    const ctx = this.ctx, t = ctx.currentTime
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(2200, t)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.085 * gain, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09)
    const panner = ctx.createStereoPanner()
    panner.pan.value = pan * 0.8
    osc.connect(g); g.connect(panner); panner.connect(this.master)
    osc.start(t); osc.stop(t + 0.1)
    this.release(osc, g, panner) // v51
  }

  // разбитие бутылки + вспышка огня; v49: + dir — стерео-направление
  molotovBreak(dist = 0, dir = 0) {
    { const { pan, gain } = this.panFromDir(dir, dist); if (this.sfx('molo_break', gain, pan)) return }
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t = ctx.currentTime
    const { pan, gain } = this.panFromDir(dir, dist)
    const panner = ctx.createStereoPanner()
    panner.pan.value = pan * 0.8
    // звон стекла — короткий шум с высоким фильтром
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer(0.22)
    if (!src.buffer) return
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'; hp.frequency.value = 2600
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.34 * gain, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2)
    src.connect(hp); hp.connect(g)
    // «фух» возгорания — низкий гул
    const osc = ctx.createOscillator()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(160, t + 0.03)
    osc.frequency.exponentialRampToValueAtTime(46, t + 0.4)
    const og = ctx.createGain()
    og.gain.setValueAtTime(0.4 * gain, t + 0.03)
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.45)
    osc.connect(og)
    g.connect(panner); og.connect(panner)
    panner.connect(this.master)
    src.start(t); src.stop(t + 0.2)
    osc.start(t + 0.03); osc.stop(t + 0.5)
    // v51: panner живёт до конца осц (0.5 с) — снимается его onended
    this.release(src, hp, g)
    osc.onended = () => { try { og.disconnect(); osc.disconnect(); panner.disconnect() } catch { /* noop */ } }
  }

  // потрескивание горящего пятна (вызывается периодически)
  fireCrackle(dist = 0) {
    if (!this.ctx || !this.master || dist > 55) return
    const ctx = this.ctx, t = ctx.currentTime
    const gain = 1 / (1 + dist * dist * 0.0012)
    for (let i = 0; i < 3; i++) {
      const src = ctx.createBufferSource()
      src.buffer = this.noiseBuffer(0.05)
      // v14 БАГФИКС: ранний return обрывал ВСЮ функцию (остальные
      // два потрескивания не играли) — теперь только итерация
      if (!src.buffer) break
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 1400 + Math.random() * 2200
      bp.Q.value = 6
      const g = ctx.createGain()
      const st = t + i * (0.05 + Math.random() * 0.08)
      g.gain.setValueAtTime(0.1 * gain, st)
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.05)
      src.connect(bp); bp.connect(g); g.connect(this.master)
      src.start(st); src.stop(st + 0.05)
      this.release(src, bp, g) // v51
    }
  }

  // ---------------- Двигатель машины ----------------
  engineStart() {
    if (!this.ctx || !this.master || this.engineNodes) return
    // v216: реальный старт двигателя (запуск стартером) — синтез-
    // петля ниже по-прежнему ведёт обороты (rpm-динамика)
    this.sfx('engine_start', 0.8)
    const ctx = this.ctx
    const osc = ctx.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.value = 52
    const osc2 = ctx.createOscillator()
    osc2.type = 'square'
    osc2.frequency.value = 26
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 420
    const g = ctx.createGain()
    g.gain.value = 0
    g.gain.setTargetAtTime(0.1, ctx.currentTime, 0.25)
    osc.connect(lp)
    osc2.connect(lp)
    lp.connect(g)
    g.connect(this.master)
    osc.start()
    osc2.start()
    // v52 БАГФИКС «МОТОРЫ НЕ ОТКЛЮЧАЮТСЯ»: gain/lp — вечные ноды;
    // осцилляторы останавливаются, а молчащие фильтры копились в
    // мастере каждую посадку/высадку. onended рвёт цепь
    osc.onended = () => { try { g.disconnect(); lp.disconnect() } catch { /* noop */ } }
    this.engineNodes = { osc, osc2, gain: g, lp }
  }

  // v149 «ПОДВЕСКА»: третий аргумент rpm — обороты из v.rpm
  // (частота строится от них: 40 + rpm/60 Гц; старая формула — фолбэк)
  engineUpdate(speed: number, throttle: number, rpm?: number) {
    if (!this.engineNodes || !this.ctx) return
    const t = this.ctx.currentTime
    const f = rpm !== undefined && rpm > 0 ? 40 + rpm / 60 : 42 + Math.abs(speed) * 3.1 + throttle * 16
    this.engineNodes.osc.frequency.setTargetAtTime(f, t, 0.09)
    this.engineNodes.osc2.frequency.setTargetAtTime(f * 0.5, t, 0.09)
    const vol = 0.05 + Math.min(0.1, Math.abs(speed) * 0.003 + throttle * 0.05)
    this.engineNodes.gain.gain.setTargetAtTime(vol, t, 0.12)
  }

  engineStop() {
    if (!this.engineNodes || !this.ctx) return
    const { osc, osc2, gain } = this.engineNodes
    const t = this.ctx.currentTime
    gain.gain.setTargetAtTime(0, t, 0.18)
    try { osc.stop(t + 0.8); osc2.stop(t + 0.8) } catch { /* noop */ }
    this.engineNodes = null
  }

  // ---------------- v65 «ВЫСОТКА»: лебёдка грузового подъёмника ----------------
  /** ход люльки: гул мотора 46 Гц + сабтон 23 Гц, зациклен до стопа */
  hoistRun() {
    if (!this.ctx || !this.master || this.hoistNodes) return
    const ctx = this.ctx
    const osc = ctx.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.value = 46
    const osc2 = ctx.createOscillator()
    osc2.type = 'square'
    osc2.frequency.value = 23
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 300
    const g = ctx.createGain()
    g.gain.value = 0
    g.gain.setTargetAtTime(0.055, ctx.currentTime, 0.3)
    osc.connect(lp)
    osc2.connect(lp)
    lp.connect(g)
    g.connect(this.master)
    osc.start()
    osc2.start()
    osc.onended = () => { try { g.disconnect(); lp.disconnect() } catch { /* noop */ } }
    this.hoistNodes = { osc, osc2, gain: g, lp }
  }

  hoistStop() {
    if (!this.hoistNodes || !this.ctx) return
    const { osc, osc2, gain } = this.hoistNodes
    const t = this.ctx.currentTime
    gain.gain.setTargetAtTime(0, t, 0.2)
    try { osc.stop(t + 0.9); osc2.stop(t + 0.9) } catch { /* noop */ }
    this.hoistNodes = null
  }

  /** стук проезда яруса (шаг люльки между этажами — 3 м) */
  hoistClack() {
    this.tone(210, 0.05, 0.05, 'square')
    this.later(60, () => this.tone(160, 0.07, 0.04, 'square'))
  }

  // ---------------- Мотор чужой машины (v20 «РАЗБЕГ») ----------------
  /** активна ли ближняя машина с водителем-ботом; speed — её
   * скорость, dist — дистанция до игрока, pan — [-1..1] слева/справа.
   * Ноды создаём лениво и живят до deactivate — как engineStart */
  enemyEngineUpdate(active: boolean, speed: number, dist: number, pan: number) {
    if (!this.ctx || !this.master) return
    if (!active) {
      if (this.enemyEngineNodes) {
        const { osc, osc2, gain, pan, lp } = this.enemyEngineNodes
        gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25)
        try { osc.stop(this.ctx.currentTime + 1); osc2.stop(this.ctx.currentTime + 1) } catch { /* noop */ }
        // v52: рвём цепь gain→lp→pan→master (osc.onended); ноды
        // захвачены замыканием — к моменту срабатывания поле уже
        // может указывать на НОВУЮ цепь
        osc.onended = () => { try { gain.disconnect(); lp.disconnect(); pan.disconnect() } catch { /* noop */ } }
        this.enemyEngineNodes = null
      }
      return
    }
    if (!this.enemyEngineNodes) {
      const ctx = this.ctx
      const osc = ctx.createOscillator()
      osc.type = 'sawtooth'
      osc.frequency.value = 46
      const osc2 = ctx.createOscillator()
      osc2.type = 'square'
      osc2.frequency.value = 23
      // чуть «грязнее» мотора игрока: фильтр пошире
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 520
      const g = ctx.createGain()
      g.gain.value = 0
      const pn = ctx.createStereoPanner()
      osc.connect(lp)
      osc2.connect(lp)
      lp.connect(g)
      g.connect(pn)
      pn.connect(this.master)
      osc.start()
      osc2.start()
      osc.onended = () => { try { g.disconnect(); lp.disconnect(); pn.disconnect() } catch { /* noop */ } }
      this.enemyEngineNodes = { osc, osc2, gain: g, pan: pn, lp }
    }
    const t = this.ctx.currentTime
    const f = 38 + Math.abs(speed) * 3.3
    this.enemyEngineNodes.osc.frequency.setTargetAtTime(f, t, 0.11)
    this.enemyEngineNodes.osc2.frequency.setTargetAtTime(f * 0.5, t, 0.11)
    // слышно до 90 м: у самых колёс — вполголоса (не глушим всё)
    const vol = Math.max(0, (1 - dist / 90) * 0.085) * (0.6 + Math.min(0.4, Math.abs(speed) / 30))
    this.enemyEngineNodes.gain.gain.setTargetAtTime(vol, t, 0.15)
    this.enemyEngineNodes.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan * 0.85)), t, 0.18)
  }

  enemyEngineStop() {
    if (!this.enemyEngineNodes || !this.ctx) return
    const { osc, osc2, gain } = this.enemyEngineNodes
    const t = this.ctx.currentTime
    gain.gain.setTargetAtTime(0, t, 0.18)
    try { osc.stop(t + 0.8); osc2.stop(t + 0.8) } catch { /* noop */ }
    this.enemyEngineNodes = null
  }

  // ---------------- Двери / металл / аварии ----------------
  door() {
    if (this.sfx('door', 0.55)) return
    this.tone(150, 0.26, 0.09, 'sawtooth')
    this.later(130, () => this.tone(98, 0.2, 0.07, 'sawtooth'))
  }

  // v33 «НОЧНАЯ СМЕНА»: тумблер фонарика — сухой щелчок
  // (включение чуть выше тоном, выключение — ниже и глуше)
  clickFlashlight(on: boolean) {
    this.tone(on ? 2300 : 1600, 0.03, 0.12, 'square')
    this.later(70, () => this.tone(on ? 1150 : 850, 0.025, 0.06, 'square'))
  }

  // ---------------- v38 «СОВА»: ПНВ ----------------
  private nvHumNodes: { osc: OscillatorNode; lfo: OscillatorNode; gain: GainNode } | null = null

  /** тумблер ПНВ: включение — восходящий «писк ЭОП» (прибор ожил),
   *  выключение — нисходящий и глуше */
  clickNV(on: boolean) {
    this.tone(on ? 900 : 700, 0.05, 0.1, 'triangle')
    this.later(60, () => this.tone(on ? 1350 : 500, 0.05, 0.07, 'triangle'))
  }

  /** ровный тихий гул высокого напряжения (питание ЭОП):
   *  треугольник 96 Гц + медленное «дыхание» LFO 0.5 Гц */
  startNVHum() {
    if (!this.ctx || !this.master || this.nvHumNodes) return
    const ctx = this.ctx
    const osc = ctx.createOscillator()
    osc.type = 'triangle'
    osc.frequency.value = 96
    const lfo = ctx.createOscillator()
    lfo.type = 'sine'
    lfo.frequency.value = 0.5
    const lfoGain = ctx.createGain()
    lfoGain.gain.value = 0.004
    const g = ctx.createGain()
    g.gain.value = 0
    g.gain.setTargetAtTime(0.016, ctx.currentTime, 0.4)
    lfo.connect(lfoGain)
    lfoGain.connect(g.gain)
    osc.connect(g)
    g.connect(this.master)
    osc.start()
    lfo.start()
    this.nvHumNodes = { osc, lfo, gain: g }
  }

  stopNVHum() {
    if (!this.nvHumNodes) return
    try { this.nvHumNodes.osc.stop() } catch { /* noop */ }
    try { this.nvHumNodes.lfo.stop() } catch { /* noop */ }
    try { this.nvHumNodes.osc.disconnect() } catch { /* noop */ }
    try { this.nvHumNodes.lfo.disconnect() } catch { /* noop */ }
    try { this.nvHumNodes.gain.disconnect() } catch { /* noop */ }
    this.nvHumNodes = null
  }

  /** батарея на исходе — двойной «пик-пик» (раз в 4 с, тихо) */
  nvLowBeep() {
    this.tone(1750, 0.05, 0.08, 'square')
    this.later(120, () => this.tone(1750, 0.05, 0.08, 'square'))
  }

  /** батарея села: нисходящий «стон» прибора — и тишина */
  nvDead() {
    this.tone(1200, 0.4, 0.1, 'triangle')
    this.later(160, () => this.tone(700, 0.5, 0.08, 'triangle'))
  }

  metalHit() {
    if (this.sfx('metal_hit', 0.75)) return
    if (!this.ctx || !this.master) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const osc = ctx.createOscillator()
    osc.type = 'square'
    osc.frequency.setValueAtTime(420 + Math.random() * 180, t)
    osc.frequency.exponentialRampToValueAtTime(130, t + 0.1)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.16, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12)
    osc.connect(g)
    g.connect(this.master)
    osc.start(t)
    osc.stop(t + 0.14)
    this.release(osc, g) // v51
  }

  crash(intensity: number) {
    if (this.sfx('crash', Math.min(1, 0.4 + intensity * 0.6))) return
    if (!this.ctx || !this.master) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer(0.32)
    if (!src.buffer) return
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 420 + intensity * 28
    const g = ctx.createGain()
    g.gain.setValueAtTime(Math.min(0.5, 0.14 + intensity * 0.02), t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.32)
    src.connect(lp)
    lp.connect(g)
    g.connect(this.master)
    src.start(t); src.stop(t + 0.32)
    this.release(src, lp, g) // v51
  }

  planeHum() {
    if (!this.ctx || !this.master) return
    // v216: реальный гул самолёта (петля); фоллбэк — синт-детюн ниже
    { const l = this.sfxLoop('plane', 0.12)
      if (l) { this.ambientNodes.push(l as unknown as AudioNode); return } }
    const ctx = this.ctx
    const osc = ctx.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.value = 55
    const osc2 = ctx.createOscillator()
    osc2.type = 'sawtooth'
    osc2.frequency.value = 57
    const g = ctx.createGain()
    g.gain.value = 0.12
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'; lp.frequency.value = 240
    osc.connect(lp); osc2.connect(lp); lp.connect(g); g.connect(this.master)
    osc.start(); osc2.start()
    this.ambientNodes.push(osc, osc2, g)
  }

  /** v54:cue пролёта транспортника аирдропа — глухой двухтонный
   *  бас «бу-ум» (слышен издалека, не маскирует бой) */
  airdropCue() {
    if (!this.ctx || !this.master) return
    this.tone(72, 0.5, 0.22, 'sawtooth')
    this.later(420, () => this.tone(58, 0.7, 0.2, 'sawtooth'))
    this.later(880, () => this.tone(72, 0.5, 0.16, 'sawtooth'))
  }

  wind() {
    if (!this.ctx || !this.master || this.windGain) return
    // v216: реальная запись воя ветра (петля); фоллбэк — синтез ниже
    { const l = this.sfxLoop('wind', 0.0)
      if (l) { l.gain.gain.linearRampToValueAtTime(0.35, this.ctx.currentTime + 0.5); this.windGain = l.gain; this.ambientNodes.push(l as unknown as AudioNode); return } }
    if (!this.ctx || !this.master) return
    const ctx = this.ctx
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer(2)
    if (!src.buffer) return
    src.loop = true
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'; lp.frequency.value = 700
    const g = ctx.createGain()
    g.gain.value = 0.0
    g.gain.linearRampToValueAtTime(0.35, ctx.currentTime + 0.5)
    src.connect(lp); lp.connect(g); g.connect(this.master)
    src.start()
    this.windGain = g          // v58: рукоятка громкости ветра
    this.ambientNodes.push(src, g)
  }

  /** v58 «ДЕСАНТ»: интенсивность ветра по скорости падения (0..1)
  *  — свободное падение гудит сильнее, полёт под куполом — мягкий
  *  шелест, на земле — тишина (раньше ветер выл 0.35 и ПОСЛЕ посадки) */
  windSet(k: number) {
    if (!this.ctx || !this.windGain) return
    const v = Math.max(0, Math.min(1, k)) * 0.45
    try {
      this.windGain.gain.cancelScheduledValues(this.ctx.currentTime)
      this.windGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.2)
    } catch { /* контекст закрыт */ }
  }

  /** v206 «ЗВУК ЛЕСА» (запрос юзера: «идеи очень нравятся, но почему
   *  бы и нет»): шелест листвы, когда игрок в лесу. Ветер — это
   *  низкий гул (lowpass 700 Гц); листва в кронах — ВЫСОКИЙ шелест
   *  (bandpass ~2.5 кГц, как настоящие листья на ветру). Громкость
   *  плавно (0.4 с) следует за плотностью леса вокруг игрока —
   *  чаща гудит, поляна замолкает. Отдельный узел от ветра падения:
   *  прыжок с парашютом над лесом слышит и то, и другое. */
  private leavesGain: GainNode | null = null
  leaves() {
    if (!this.ctx || !this.master || this.leavesGain) return
    // v216: реальный шелест листвы (петля); фоллбэк — синтез-шум ниже
    { const l = this.sfxLoop('leaves', 0.0)
      if (l) { l.gain.gain.value = 0.0; this.leavesGain = l.gain; this.ambientNodes.push(l as unknown as AudioNode); return } }
    const ctx = this.ctx
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer(3)
    if (!src.buffer) return
    src.loop = true
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'; bp.frequency.value = 2500; bp.Q.value = 0.7
    const g = ctx.createGain()
    g.gain.value = 0.0
    src.connect(bp); bp.connect(g); g.connect(this.master)
    src.start()
    this.leavesGain = g
    this.ambientNodes.push(src, g)
  }
  /** громкость листвы по плотности леса 0..1 (вызов ~4 р/с из game) */
  leavesSet(k: number) {
    if (!this.ctx || !this.leavesGain) return
    // медленное дыхание громкости (0.4 с) — вход/выход из чащи
    const v = Math.max(0, Math.min(1, k)) * 0.30
    try {
      this.leavesGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.4)
    } catch { /* контекст закрыт */ }
  }

  stopAmbient() {
    this.ambientNodes.forEach(n => {
      try { (n as OscillatorNode).stop?.() } catch { /* noop */ }
      try { n.disconnect() } catch { /* noop */ }
    })
    this.ambientNodes = []
    this.windGain = null
    this.leavesGain = null
  }

  win() {
    if (this.sfx('win', 0.8)) return
    const notes = [523, 659, 784, 1047]
    notes.forEach((f, i) => this.later(i * 220, () => this.tone(f, 0.3, 0.25, 'triangle')))
  }

  death() {
    if (this.sfx('death', 0.8)) return
    const notes = [392, 330, 262, 196]
    notes.forEach((f, i) => this.later(i * 260, () => this.tone(f, 0.4, 0.25, 'triangle')))
  }

  killBeep() {
    this.tone(1100, 0.08, 0.2, 'sine')
    this.later(90, () => this.tone(1500, 0.12, 0.2, 'sine'))
  }

  private tone(freq: number, dur: number, vol: number, type: OscillatorType) {
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t = ctx.currentTime
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.value = freq
    const g = ctx.createGain()
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    osc.connect(g); g.connect(this.master)
    osc.start(t); osc.stop(t + dur + 0.05)
    // v48: цепочка снимается по окончании — транзиенты не копятся
    osc.onended = () => { try { g.disconnect(); osc.disconnect() } catch { /* noop */ } }
  }

  /** v48: снятие one-shot цепочки по onended — раньше транзиенты
   * (src→hp→lp→panner→g→master) оставались подключёнными до GC;
   * в затяжных перестрелках голоса/ноды накапливались. Не критично,
   * но на длинных сессиях с десятками ботов — заметно */
  private release(main: AudioScheduledSourceNode, ...nodes: AudioNode[]) {
    main.onended = () => {
      try {
        for (const n of nodes) n.disconnect()
        main.disconnect()
      } catch { /* уже сняты — ок */ }
    }
  }
}

// ============================================================
// v177 «МУЗЫКА МЕНЮ»: процедурный трек в духе Arena Breakout —
// тёмный военный эмбиент на входе. НИКАКИХ внешних ассетов
// (лицензии!): всё синтезируется WebAudio «на лету»:
//  • суб-бас-пульс 55 Гц (сердцебиение, каждые ~1.85 с),
//  • низкий дрон A1+A2 с медленным LFO-фильтром (тянущая тревога),
//  • редкие «удары» (кик 60→30 Гц + шумовой хвост) на 2/4 доли
//    такта по кругу аккордов Am → F → C → G (тёмная гармония),
//  • «виниловый» шум + редкие далёкие «сигналы» (высокий бип
//    с эхом, как рация в наушниках).
// Цикл бесконечный (4 такта × 16 шагов), громкость ниже боя.
// start() при входе в меню, stop(fade) — при старте матча.
// ============================================================
export class MenuMusic {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private nodes: AudioNode[] = []
  private timers: ReturnType<typeof setTimeout>[] = []
  private playing = false
  private volume = 0.55

  /** запустить трек (idempotent — повторный вызов игнор) */
  start(ctx: AudioContext, dest: AudioNode, vol = 0.55) {
    if (this.playing) return
    this.playing = true
    this.volume = vol
    this.ctx = ctx
    try {
      const g = ctx.createGain()
      g.gain.value = 0
      g.gain.linearRampToValueAtTime(vol, ctx.currentTime + 2.2)  // мягкий вход
      g.connect(dest)
      this.master = g
      this.buildDrone()
      this.loopHeartbeat()
      this.loopHits()
      this.loopRadio()
    } catch { this.playing = false }
  }

  /** остановить с fade-out (сек) — при старте матча */
  stop(fadeSec = 2.4) {
    if (!this.playing || !this.ctx || !this.master) { this.hardStop(); return }
    this.playing = false
    try {
      const t = this.ctx.currentTime
      this.master.gain.cancelScheduledValues(t)
      this.master.gain.setValueAtTime(this.master.gain.value, t)
      this.master.gain.linearRampToValueAtTime(0.0001, t + fadeSec)
    } catch { /* noop */ }
    setTimeout(() => this.hardStop(), (fadeSec + 0.3) * 1000)
  }

  private hardStop() {
    this.timers.forEach(id => clearTimeout(id))
    this.timers = []
    for (const n of this.nodes) {
      try { (n as OscillatorNode).stop?.() } catch { /* noop */ }
      try { n.disconnect() } catch { /* noop */ }
    }
    this.nodes = []
    this.playing = false
    this.master = null
  }

  private later(ms: number, fn: () => void) {
    this.timers.push(setTimeout(fn, ms))
  }

  /** дрон: два детюненных sawtooth A1/A2 через медленный lowpass-LFO */
  private buildDrone() {
    if (!this.ctx || !this.master) return
    const ctx = this.ctx
    const mk = (f: number, det: number) => {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = f
      o.detune.value = det
      return o
    }
    const o1 = mk(55, -6), o2 = mk(55, 7), o3 = mk(110, -4), o4 = mk(110, 5)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 320
    lp.Q.value = 1.2
    // LFO на фильтр: тянущее «дыхание» 0.07 Гц
    const lfo = ctx.createOscillator()
    lfo.type = 'sine'
    lfo.frequency.value = 0.07
    const lfoG = ctx.createGain()
    lfoG.gain.value = 170
    lfo.connect(lfoG); lfoG.connect(lp.frequency)
    const g = ctx.createGain()
    g.gain.value = 0.16
    o1.connect(lp); o2.connect(lp); o3.connect(lp); o4.connect(lp)
    lp.connect(g); g.connect(this.master)
    o1.start(); o2.start(); o3.start(); o4.start(); lfo.start()
    this.nodes.push(o1, o2, o3, o4, lfo, lp, g, lfoG)
  }

  /** сердцебиение: суб-бас 55 Гц, двухударный пульс «туду-тудум» */
  private loopHeartbeat() {
    const beat = () => {
      if (!this.playing) return
      this.thump(55, 0.5, 0.34)
      this.later(310, () => this.thump(49, 0.42, 0.26))
      // темп чуть «дышит» (живой пульс, не метроном)
      this.later(1780 + Math.random() * 160, beat)
    }
    beat()
  }

  private thump(freq: number, dur: number, vol: number) {
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t = ctx.currentTime
    const o = ctx.createOscillator()
    o.type = 'sine'
    o.frequency.setValueAtTime(freq * 1.6, t)
    o.frequency.exponentialRampToValueAtTime(freq, t + 0.09)
    const g = ctx.createGain()
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    o.connect(g); g.connect(this.master)
    o.start(t); o.stop(t + dur + 0.05)
    o.onended = () => { try { g.disconnect(); o.disconnect() } catch { /* noop */ } }
  }

  /** редкие «удары» (кик + шумовой хвост) на слабые доли —
   *  акцент каждые ~3.7 с, как сведение боя вдалеке */
  private loopHits() {
    const hit = () => {
      if (!this.playing) return
      // кик 90→35 Гц
      if (Math.random() < 0.75) {
        this.later(0, () => this.kick())
        // шумовой хвост (реверб-подобный)
        this.later(30, () => this.noiseTail())
      }
      this.later(3300 + Math.random() * 900, hit)
    }
    this.later(1200, hit)
  }

  private kick() {
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t = ctx.currentTime
    const o = ctx.createOscillator()
    o.type = 'sine'
    o.frequency.setValueAtTime(90, t)
    o.frequency.exponentialRampToValueAtTime(34, t + 0.16)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.4, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.34)
    o.connect(g); g.connect(this.master)
    o.start(t); o.stop(t + 0.4)
    o.onended = () => { try { g.disconnect(); o.disconnect() } catch { /* noop */ } }
  }

  private noiseTail() {
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t = ctx.currentTime
    const len = Math.floor(ctx.sampleRate * 0.9)
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6)
    const src = ctx.createBufferSource()
    src.buffer = buf
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'; lp.frequency.value = 900
    const g = ctx.createGain()
    g.gain.value = 0.1
    src.connect(lp); lp.connect(g); g.connect(this.master)
    src.start(t)
    src.onended = () => { try { g.disconnect(); lp.disconnect(); src.disconnect() } catch { /* noop */ } }
  }

  /** «рация»: редкий высокий бип с эхом — сигнал оператора,
   *  как звуки лута/экипировки в меню AB */
  private loopRadio() {
    const beep = () => {
      if (!this.playing) return
      const f = 640 + Math.floor(Math.random() * 3) * 160
      this.later(0, () => this.blip(f, 0.09))
      this.later(190, () => this.blip(f * 0.995, 0.06))  // эхо-повтор
      this.later(6400 + Math.random() * 5200, beep)
    }
    this.later(4100 + Math.random() * 2400, beep)
  }

  private blip(freq: number, vol: number) {
    if (!this.ctx || !this.master) return
    const ctx = this.ctx, t = ctx.currentTime
    const o = ctx.createOscillator()
    o.type = 'square'
    o.frequency.value = freq
    const g = ctx.createGain()
    g.gain.setValueAtTime(vol * 0.5, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'; lp.frequency.value = 2200
    o.connect(lp); lp.connect(g); g.connect(this.master)
    o.start(t); o.stop(t + 0.14)
    o.onended = () => { try { g.disconnect(); lp.disconnect(); o.disconnect() } catch { /* noop */ } }
  }
}

export const audio = new GameAudio()
export const menuMusic = new MenuMusic()
