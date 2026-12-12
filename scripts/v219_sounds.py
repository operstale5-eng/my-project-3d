#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
v219_sounds.py — «реалистичные звуки как в Арене Брейкаут»:
1) Шаги по МАТЕРИАЛАМ: металл/дерево/грязь/бетон(асфальт)/вода (+трава/гравий есть)
2) Оружие по КАТЕГОРИЯМ: smg/sniper/lmg отдельные (пистолет обрезан — был 1.55с «как винтовка»)
3) car_explosion — хлопок газобака + металл + треск, НЕ «бомба» (50Гц артбомба убрана)
4) Амбиент-петли: birds/insects/hum/water_lap
5) Починка: door 2.0с→0.5с, pistol_shot 1.55с→0.35с
Выход: public/sounds/*.ogg (32к mono, как v216). numpy-синтез + ffmpeg OGG.
"""
import subprocess, sys, os
import numpy as np
import wave, io, struct

SR = 32000
OUT = '/home/z/my-project/public/sounds'
TMP = '/tmp/v219snd'
os.makedirs(TMP, exist_ok=True)

def save_ogg(name: str, x: np.ndarray, gain=1.0):
    """wav-память → ffmpeg → ogg q4 32k mono"""
    x = np.asarray(x, dtype=np.float64) * gain
    peak = np.abs(x).max()
    if peak > 0: x = x / peak * min(1.0, 0.92 / max(peak / np.abs(x).max(), 1e-9) if False else 1)  # no-op guard
    x = np.clip(x, -1, 1)
    pcm = (x * 32767).astype('<i2')
    wpath = f'{TMP}/{name}.wav'
    with wave.open(wpath, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    opath = f'{OUT}/{name}.ogg'
    r = subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wpath,
                        '-c:a', 'libvorbis', '-q:a', '4', '-ar', str(SR), '-ac', '1', opath],
                       capture_output=True, text=True, timeout=60)
    if r.returncode != 0:
        print('FFMPEG FAIL', name, r.stderr[:200]); sys.exit(1)
    dur = subprocess.run(['ffprobe', '-v', 'quiet', '-show_entries', 'format=duration',
                          '-of', 'csv=p=0', opath], capture_output=True, text=True).stdout.strip()
    print(f'{name}.ogg: {float(dur):.3f}s rms={np.sqrt((x**2).mean()):.3f}')

def load_ogg(name: str) -> np.ndarray:
    """ogg → float numpy (ffmpeg pcm)"""
    r = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', f'{OUT}/{name}.ogg',
                         '-f', 's16le', '-ar', str(SR), '-ac', '1', '-'], capture_output=True, timeout=60)
    if r.returncode != 0 or not r.stdout: raise RuntimeError('decode ' + name)
    return np.frombuffer(r.stdout, dtype='<i2').astype(np.float64) / 32767.0

def env_ad(n, a_ms, d_ms, curve=3.0):
    """атака/спад экспон."""
    a = int(SR * a_ms / 1000); d = int(SR * d_ms / 1000)
    a = max(1, min(a, n)); d = max(1, min(d, n - a)) if n > a else 1
    e = np.concatenate([np.linspace(0, 1, a),
                         np.exp(-curve * np.linspace(0, 1, n - a))])
    return e[:n]

def noise(n): return np.random.default_rng(20261212).standard_normal(n)

def bandpass(x, lo, hi, order=4):
    from numpy.fft import rfft, irfft
    X = rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    m = ((f >= lo) & (f <= hi)).astype(float)
    # плавные края (полоса Баттерворта ~2 окт)
    fl = np.maximum(0, lo / 1.4); fh = min(SR / 2, hi * 1.4)
    edge = 1 / (1 + np.exp(-(np.where(f > 0, f, 1) - (lo + hi) / 2) / max(1, (hi - lo) / 8)))
    return irfft(X * edge, len(x))

def lp(x, fc, order=2):
    from numpy.fft import rfft, irfft
    X = rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    H = 1 / (1 + (np.maximum(f, 1) / fc) ** (2 * order))
    return irfft(X * H, len(x))

def hp(x, fc, order=2):
    from numpy.fft import rfft, irfft
    X = rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    H = 1 / (1 + (fc / np.maximum(f, 1)) ** (2 * order))
    return irfft(X * H, len(x))

def sine(n, f, ph=0.0): 
    t = np.arange(n) / SR
    return np.sin(2 * np.pi * f * t + ph)

def mix_at(dst: np.ndarray, src: np.ndarray, at_s: float, gain=1.0):
    i = int(at_s * SR)
    j = min(len(dst), i + len(src))
    if j > i: dst[i:j] += src[:j - i] * gain

# ================= 1. ШАГИ ПО МАТЕРИАЛАМ =================
def mk_footstep_metal():
    n = int(0.20 * SR); x = np.zeros(n)
    x += noise(n) * env_ad(n, 1.5, 60) * 0.5                      # щелчок
    for f, g in [(620, .35), (940, .22), (1480, .14), (2300, .08)]:
        x += sine(n, f) * env_ad(n, 1, 160, 2.2) * g              # резонансы стали
    x += lp(noise(n), 110) * env_ad(n, 4, 70) * 0.7               # вес тела
    return x * 0.9

def mk_footstep_wood():
    n = int(0.18 * SR); x = np.zeros(n)
    x += sine(n, 72) * env_ad(n, 3, 80, 2.5) * 0.9                # глухой удар
    x += bandpass(noise(n), 250, 700) * env_ad(n, 2, 55) * 0.5    # стук доски
    creak = bandpass(noise(n), 400, 900) * env_ad(n, 15, 120, 1.2) * 0.18
    x += creak                                                    # лёгкий скрип
    return x

def mk_footstep_dirt():
    n = int(0.15 * SR); x = np.zeros(n)
    x += lp(noise(n), 300) * env_ad(n, 6, 90, 2) * 0.8            # мягкий шлепок
    x += bandpass(noise(n), 500, 1600) * env_ad(n, 3, 40) * 0.22  # песок
    x += sine(n, 55) * env_ad(n, 5, 70) * 0.5
    return x

def mk_footstep_concrete():
    n = int(0.13 * SR); x = np.zeros(n)
    x += noise(n) * env_ad(n, 1, 35) * 0.65                       # резкий шлепок
    x += lp(noise(n), 180) * env_ad(n, 3, 60) * 0.6               # каблук
    x += hp(bandpass(noise(n), 1500, 5000), 1200) * env_ad(n, 1, 22) * 0.3
    return x

def mk_footstep_water():
    n = int(0.35 * SR); x = np.zeros(n)
    sw = noise(n)
    for i, (t0, g) in enumerate([(0.0, 1.0), (0.12, 0.5), (0.22, 0.3)]):
        seg = bandpass(sw, 700 - i * 200, 3500 - i * 600) * env_ad(n, 3 + i * 2, 90, 1.8) * g
        x += np.roll(seg, int(t0 * SR))
    for t0, g in [(0.16, .12), (0.26, .08), (0.31, .05)]:          # капли
        drop = sine(int(0.03 * SR), 900) * env_ad(int(0.03 * SR), 1, 18) * g
        mix_at(x, drop, t0)
    x += lp(noise(n), 250) * env_ad(n, 8, 200, 1.5) * 0.4
    return x * 0.85

# ================= 2. ОРУЖИЕ ПО КАТЕГОРИЯМ =================
def fix_door():
    d = load_ogg('door')
    # v218 аудит: фронт-тишина убрана; теперь хвост: скрип+хлопок в первых 0.5с
    seg = d[:int(0.50 * SR)]
    tail = seg[-int(0.06 * SR):] * np.linspace(1, 0, int(0.06 * SR))
    seg[-int(0.06 * SR):] = tail
    save_ogg('door', seg)

def fix_pistol():
    d = load_ogg('pistol_shot')
    # выстрел-«винтовка» 1.55с: берём импульс (первые 0.35с) с фейдом
    seg = d[:int(0.35 * SR)]
    seg[-int(0.05 * SR):] *= np.linspace(1, 0, int(0.05 * SR))
    save_ogg('pistol_shot', seg, 0.95)

def mk_smg_from_pistol():
    p = load_ogg('pistol_shot')
    n = int(0.22 * SR)
    seg = p[:n].copy()
    seg[-int(0.04 * SR):] *= np.linspace(1, 0, int(0.04 * SR))
    seg = lp(seg, 7000) + 0.15 * sine(n, 140) * env_ad(n, 1, 60)
    save_ogg('smg_shot', seg * 1.1)

def mk_sniper_from_rifle():
    r = load_ogg('rifle_shot')
    n = int(0.55 * SR); x = np.zeros(n)
    x[:len(r[:int(0.3 * SR)])] = r[:int(0.3 * SR)]
    x += sine(n, 52) * env_ad(n, 2, 320, 1.6) * 0.9               # подгрудный бас
    x += sine(n, 88) * env_ad(n, 2, 220, 1.8) * 0.4
    x += lp(noise(n), 350) * env_ad(n, 6, 400, 1.2) * 0.3         # хвост эха
    save_ogg('sniper_shot', x * 1.05)

def mk_lmg_from_rifle():
    r = load_ogg('rifle_shot')
    n = int(0.30 * SR); x = np.zeros(n)
    x += r[:n] * 1.0
    dup = r[:int(0.22 * SR)].copy()                               # двойной залп
    mix_at(x, dup * 0.55, 0.028)
    x = lp(x, 5200) + 0.2 * sine(n, 95) * env_ad(n, 1, 120)
    x[-int(0.05 * SR):] *= np.linspace(1, 0, int(0.05 * SR))
    save_ogg('lmg_shot', x * 1.02)

# ================= 3. ВЗРЫВ МАШИНЫ (не бомба) =================
def mk_car_explosion():
    n = int(0.9 * SR); x = np.zeros(n)
    # хлопок газобака: средне-низкий, БЫСТРО гаснущий (не 50Гц артбомба)
    x += bandpass(noise(n), 130, 420) * env_ad(n, 3, 200, 3.5) * 1.1
    x += sine(n, 95) * env_ad(n, 2, 140, 4) * 0.55
    # металл: звон смятого кузова
    mh = noise(n)
    for f, g in [(780, .30), (1220, .18), (1900, .10)]:
        x += sine(n, f) * env_ad(n, 4, 260, 2.4) * g
    x += bandpass(mh, 900, 3200) * env_ad(n, 2, 120) * 0.35
    # треск горения + осколки
    cr = hp(noise(n), 1800) * (env_ad(n, 10, 700, 1.1))
    crackle = (np.random.default_rng(7).random(n) < 0.0035).astype(float)
    crackle = np.convolve(crackle, np.exp(-np.arange(60) / 9), 'same')
    x += crackle * hp(noise(n), 2500) * env_ad(n, 30, 650, 1) * 0.5
    # стекло
    for t0, g in [(0.09, .18), (0.14, .12), (0.2, .08)]:
        glass = sine(int(0.08 * SR), 3200) * env_ad(int(0.08 * SR), 1, 30) * g
        mix_at(x, glass, t0)
    x[-int(0.12 * SR):] *= np.linspace(1, 0, int(0.12 * SR))
    return x * 0.95

# ================= 4. АМБИЕНТ-ПЕТЛИ =================
def mk_birds():
    n = int(7.0 * SR); x = np.zeros(n); rng = np.random.default_rng(3)
    for _ in range(11):                                           # разные птицы
        t0 = rng.random() * 6.2
        base = 1900 + rng.random() * 2600
        chirps = 2 + int(rng.random() * 3)
        for c in range(chirps):
            cn = int((0.06 + rng.random() * 0.08) * SR)
            f = base * (0.85 + rng.random() * 0.3) * (1 - 0.18 * c / max(1, chirps))
            sweep = sine(cn, f) * (1 + 0.5 * np.sin(2 * np.pi * 28 * np.arange(cn) / SR))
            sweep *= env_ad(cn, 8, 60, 2)
            mix_at(x, sweep * 0.16, t0 + c * (0.07 + rng.random() * 0.05))
    return x

def mk_insects():
    n = int(7.0 * SR); x = np.zeros(n)
    pul = 0.5 + 0.5 * np.sin(2 * np.pi * 2.1 * np.arange(n) / SR - 1.2)  # стрекот ~2Гц
    pul = np.clip(pul - 0.25, 0, 1) ** 1.5
    x = bandpass(noise(n), 3800, 5200) * pul * 0.5
    x += bandpass(noise(n), 4300, 4700) * 0.1                      # непрерывный слой
    return lp(x, 5500) * 0.4

def mk_hum():
    n = int(7.0 * SR); x = np.zeros(n)
    for f, g in [(50, .5), (100, .3), (150, .16), (200, .08)]:
        x += sine(n, f, 0.1 * f) * g
    x += lp(noise(n), 400) * 0.12                                  # трансформатор
    return x * 0.35

def mk_water_lap():
    n = int(8.0 * SR); x = np.zeros(n); rng = np.random.default_rng(11)
    t = 0.2
    while t < 7.4:                                                 # волны нерегулярно
        dur = 0.5 + rng.random() * 0.6
        cn = int(dur * SR)
        sw = bandpass(noise(cn), 250, 900) * env_ad(cn, 120, 300, 1.6)
        mix_at(x, sw * (0.25 + rng.random() * 0.15), t)
        t += 0.9 + rng.random() * 1.4
    return x * 0.5

if __name__ == '__main__':
    print('== ШАГИ ==')
    save_ogg('footstep_metal', mk_footstep_metal())
    save_ogg('footstep_wood', mk_footstep_wood())
    save_ogg('footstep_dirt', mk_footstep_dirt())
    save_ogg('footstep_concrete', mk_footstep_concrete())
    save_ogg('footstep_water', mk_footstep_water())
    print('== ОРУЖИЕ ==')
    fix_door(); fix_pistol()
    mk_smg_from_pistol(); mk_sniper_from_rifle(); mk_lmg_from_rifle()
    print('== ВЗРЫВ МАШИНЫ ==')
    save_ogg('car_explosion', mk_car_explosion())
    print('== АМБИЕНТ ==')
    save_ogg('birds', mk_birds())
    save_ogg('insects', mk_insects())
    save_ogg('hum', mk_hum())
    save_ogg('water_lap', mk_water_lap())
    print('OK: 15 файлов')
