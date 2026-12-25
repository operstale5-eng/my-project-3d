#!/usr/bin/env node
// v257_synth_sounds.mjs — БАГ#3: 4 звука объявлены в SFX_KEYS, но файлов нет
// (eat/engine_start/suppressed/win — 404 в консоли каждого матча).
// Рендерим их процедурно (как живые фоллбэки, но один раз в файл .ogg? —
// Node не умеет ogg-энкодер; РЕШАЕМ иначе: WAV 32k mono — fetch-загрузка
// в audio.ts берёт /sounds/<k>.ogg — меняем на .wav нельзя (общий путь)…
// => ПРАВИЛЬНОЕ решение: рендер в WAV + переименование невозможно.
// Вариант Б: рендер через ffmpeg (есть в системе?) в ogg vorbis.
const { execSync } = require('child_process')
const fs = require('fs')
const path = require('path')

// --- генератор PCM (как фоллбэки audio.ts, но в файл) ---
const SR = 32000
function synth(kind) {
  const dur = { eat: 0.5, engine_start: 1.1, suppressed: 0.22, win: 1.1 }[kind]
  const n = Math.floor(SR * dur)
  const buf = Buffer.alloc(n * 2)
  const rnd = (() => { let s = 12345; return () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff })()
  for (let i = 0; i < n; i++) {
    const t = i / SR
    let v = 0
    if (kind === 'eat') {
      // хруст: шум с полосой + затухание ×3 «жуёв»
      const seg = Math.min(1, Math.floor(t / 0.16))
      const ts = t - seg * 0.16
      const env = Math.exp(-ts * 22) * (0.5 + 0.2 * seg)
      v = (rnd() * 2 - 1) * env * 0.7
      v += Math.sin(2 * Math.PI * 180 * t) * env * 0.15
    } else if (kind === 'engine_start') {
      // стартер (тррр ~0.6с) → схват (рост частоты) → ровный холостой
      const starter = t < 0.55 ? (rnd() * 2 - 1) * 0.45 * (0.7 + 0.3 * Math.sin(t * 55)) : 0
      const k = Math.min(1, Math.max(0, (t - 0.5) / 0.25))
      const f = 26 + 30 * k
      const eng = t > 0.5 ? (Math.sin(2 * Math.PI * f * t) * 0.5 + Math.sin(2 * Math.PI * f * 2 * t) * 0.22) * (0.35 + 0.3 * k) : 0
      v = starter * Math.exp(-Math.max(0, t - 0.5) * 8) + eng
    } else if (kind === 'suppressed') {
      // глушитель: короткий «пфф» — низкочастотный пуф с резкой атакой
      const env = Math.exp(-t * 26)
      v = (rnd() * 2 - 1) * env * 0.5
      v += Math.sin(2 * Math.PI * 140 * t) * env * 0.5
      v = Math.tanh(v * 2.2) / 2.2
    } else if (kind === 'win') {
      // победная фанфара C-E-G-C (как фоллбэк win())
      const notes = [523, 659, 784, 1047]
      let s = 0
      notes.forEach((f, k2) => {
        const t0 = k2 * 0.22
        if (t >= t0 && t < t0 + 0.3) s += Math.sin(2 * Math.PI * f * (t - t0)) * Math.exp(-(t - t0) * 3.2)
      })
      v = s * 0.5
    }
    const cl = Math.max(-1, Math.min(1, v))
    buf.writeInt16LE(Math.round(cl * 32000), i * 2)
  }
  return buf
}
function wav(pcm) {
  const h = Buffer.alloc(44)
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4)
  h.write('WAVE', 8); h.write('fmt ', 12)
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22)
  h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2, 28)
  h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34)
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([h, pcm])
}

const OUT = path.resolve('/home/z/my-project/public/sounds')
let ok = 0
for (const k of ['eat', 'engine_start', 'suppressed', 'win']) {
  const pcm = synth(k)
  const tmp = `/tmp/v257_${k}.wav`
  fs.writeFileSync(tmp, wav(pcm))
  const dst = path.join(OUT, `${k}.ogg`)
  try {
    execSync(`ffmpeg -y -loglevel error -i ${tmp} -c:a libvorbis -qscale:a 4 -ar 32000 -ac 1 ${dst}`)
    const sz = fs.statSync(dst).size
    if (sz > 3000) { ok++; console.log(`${k}.ogg: ${sz} байт — ок`) }
    else console.log(`${k}.ogg: СЛИШКОМ МАЛ ${sz}`)
  } catch (e) {
    console.log(`${k}: ffmpeg упал — ${String(e).slice(0, 120)}`)
  }
}
console.log(ok === 4 ? 'ВСЕ 4 ЗВУКА ГОТОВЫ' : `готово ${ok}/4`)
