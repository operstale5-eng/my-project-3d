#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
v224_sounds.py — звуковой конвейер по репорту юзера:
1) ДВЕРЬ «как в v219»: извлечь из коммита 778e56d (там 0.5с —
   юзеру нравился тот звук; v221 заменил его на 4.5с footstep).
2) METAL_HIT «пуля по металлу»: юзер удалил сэмпл в v223 (как
   «crash-шаг»), но просит вернуть звук попадания по металлу —
   ищем НОВУЮ запись (metal impact/bullet metal) через GitHub.
3) ENGINE_START: юзер НЕ хочет недавно добавленный звук завода —
   файл удалить (синтез-фоллбэк).
4) СЖАТЬ длинновесы (юзер: «некоторые нужно сжать»):
   pistol 1.8→0.4с, car_explosion 4.1→1.2с, flashbang 4→1.5с,
   bodyhit 1.02→0.5с, birds 20.3→8с, insects 36.6→12с,
   + трим тишины по краям всем.
"""
import subprocess, os, sys, json, time, urllib.parse

OUT = '/home/z/my-project/public/sounds'
TMP = '/tmp/v224snd'
os.makedirs(TMP, exist_ok=True)

def dur_of(p):
    r = subprocess.run(['ffprobe','-v','quiet','-show_entries','format=duration','-of','csv=p=0',p],capture_output=True,text=True)
    try: return float(r.stdout.strip())
    except Exception: return -1.0

def sh(args, timeout=120):
    return subprocess.run(args, capture_output=True, timeout=timeout)

done = {}

# ---------- 1) ДВЕРЬ из v219 ----------
print('=== 1. ДВЕРЬ v219 ===')
r = subprocess.run(['git','show','778e56d:public/sounds/door.ogg'], capture_output=True, cwd='/home/z/my-project')
if r.returncode == 0 and len(r.stdout) > 2000:
    with open(OUT+'/door.ogg','wb') as f: f.write(r.stdout)
    print(f'  [ok] door.ogg из 778e56d: {dur_of(OUT+"/door.ogg"):.2f}с')
    done['door'] = 'v219 (778e56d), 0.50с'
else:
    print('  [--] git show fail')

# ---------- 3) ENGINE_START удалить ----------
print('=== 3. ENGINE_START удалить ===')
if os.path.exists(OUT+'/engine_start.ogg'):
    os.remove(OUT+'/engine_start.ogg')
    print('  [ok] engine_start.ogg удалён (синтез-фоллбэк)')
    done['engine_start'] = 'удалён — синтез'
else:
    print('  [--] уже нет')

# ---------- 4) СЖАТИЕ ----------
print('=== 4. СЖАТИЕ ===')
# (ключ, новая длительность или None=только трим)
SQUEEZE = [
    ('pistol_shot',   0.40),
    ('car_explosion', 1.20),
    ('flashbang',     1.50),
    ('bodyhit',       0.50),
    ('birds',         8.00),
    ('insects',       12.0),
]
for key, to in SQUEEZE:
    src = f'{OUT}/{key}.ogg'
    if not os.path.exists(src):
        print(f'  [--] {key}: нет файла'); continue
    d0 = dur_of(src)
    # трим: silenceremove по краям + обрезка до to + граница fade
    dst = f'{TMP}/{key}_s.ogg'
    r = subprocess.run(['ffmpeg','-y','-v','quiet','-i',src,
        '-af', f'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,'
               f'areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse',
        '-t', str(to), '-ac','1','-ar','32000','-c:a','libvorbis','-q:a','4', dst],
        capture_output=True)
    if r.returncode == 0 and os.path.exists(dst):
        d1 = dur_of(dst)
        sz0, sz1 = os.path.getsize(src), os.path.getsize(dst)
        # принять если стало короче и файл валиден
        if 0.05 < d1 <= d0:
            os.replace(dst, src)
            print(f'  [ok] {key}: {d0:.2f}с → {d1:.2f}с ({sz0//1024}→{sz1//1024}КБ)')
            done[key] = f'{d0:.2f}→{d1:.2f}с'
        else:
            print(f'  [--] {key}: странная длительность {d1}')
    else:
        print(f'  [--] {key}: ffmpeg fail')

# трим остальным (без обрезки): только silenceremove краёв
for f in sorted(os.listdir(OUT)):
    if not f.endswith('.ogg'): continue
    key = f[:-4]
    if key in [k for k,_ in SQUEEZE] + ['door']:
        continue
    src = os.path.join(OUT, f)
    dst = os.path.join(TMP, 't_' + f)
    r = subprocess.run(['ffmpeg','-y','-v','quiet','-i',src,
        '-af', 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,'
               'areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse',
        '-ac','1','-ar','32000','-c:a','libvorbis','-q:a','4', dst], capture_output=True)
    if r.returncode == 0 and os.path.exists(dst):
        d0, d1 = dur_of(src), dur_of(dst)
        if 0.05 < d1 < d0 * 0.98:
            os.replace(dst, src)
            print(f'  [trim] {key}: {d0:.2f}→{d1:.2f}с')

print()
print('ИТОГ:', json.dumps(done, ensure_ascii=False, indent=1))
