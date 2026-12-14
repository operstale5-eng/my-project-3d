#!/usr/bin/env python3
# v218: ремонт проблемных сэмплов (аудит v218_audio_audit):
#  - обрезка фронт/хвост тишины (siren 0.21c, bodyhit 0.49c, pistol_shot)
#  - поднять RMS (eat 0.009, waterfall 0.007, footstep_grass 0.01)
#  - кэп 12с файлов (eat/engine_start/rocket_launch/rain/waterfall/leaves)
import subprocess, os, sys

SND = 'public/sounds'
# (файл, операция)
FIX = [
    # тихие → нормализация громкости до RMS ~0.1
    ('eat',              'norm'),      # RMS 0.009
    ('waterfall',        'norm'),      # 0.007
    ('footstep_grass',   'norm'),      # 0.010
    ('door',             'norm'),      # 0.027 + обрезка
    ('reload',           'norm'),      # 0.035
    ('rain',             'norm+trim'), # 0.037
    ('smoke_hiss',       'norm'),      # 0.044
    ('fire_crackle',     'norm'),      # 0.034
    ('wind',             'norm'),      # 0.039
    # фронт-тишина / хвост-тишина → trim
    ('bodyhit',          'trim'),      # lead 0.49c!
    ('siren',            'trim'),      # 0.21c + обрезок 0.43с
    ('pistol_shot',      'trim'),      # выстрел в конце, lead 0.07 + tail 0.2
    ('hard_landing',     'trim+cap'),  # удар в 1-й секунде, дальше тишина 4с
    ('win',              'trim'),      # lead 0.34
    ('zone_warning',     'trim'),      # lead 0.2
    ('molo_break',       'trim'),      # lead 0.33
    ('suppressed',       'trim'),      # tail 0.35
    # слишком длинные → кэп по факту звука
    ('crash',            'trim+cap6'), # 10с, хвост почти пуст (0.026 RMS в 4-й четверти)
    ('thunder',          'trim+cap8'),
    ('flashbang',        'trim+cap4'),
    ('door',             'cap2'),
    ('eat',              'cap4'),
    ('engine_start',     'trim+cap4'),
    ('rocket_launch',    'trim+cap4'),
    ('parachute',        'trim+cap6'),
    ('leaves',           'trim+cap10'),
    ('plane',            'trim+cap4'),
]

def rms(file):
    raw = subprocess.run(['ffmpeg','-v','quiet','-i',file,'-f','f32le','-ac','1','-ar','16000','-'],
                         capture_output=True).stdout
    n = len(raw)//4
    if not n: return 0
    import struct
    s = struct.unpack(f'<{n}f', raw)
    return (sum(x*x for x in s)/n) ** 0.5

os.makedirs('/tmp/v218snd', exist_ok=True)
done = []
for name, ops in FIX:
    src = f'{SND}/{name}.ogg'
    if not os.path.exists(src):
        print(f'  {name}: НЕТ'); continue
    tmp = f'/tmp/v218snd/{name}.ogg'
    steps = []
    if 'trim' in ops or 'trim+' in ops or any(o.startswith('trim') for o in ops.split('+')):
        steps += ['silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05',
                  'areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.08,areverse']
    if 'norm' in ops or 'norm+trim' in ops:
        steps += ['loudnorm=I=-18:TP=-1.5:LRA=7']
    cap = None
    for o in ops.split('+'):
        if o.startswith('cap'):
            try: cap = float(o[3:])
            except ValueError: cap = None
    cmd = ['ffmpeg','-y','-v','error','-i',src]
    if steps:
        cmd += ['-af', ','.join(steps)]
    if cap:
        cmd += ['-t', str(cap)]
    cmd += ['-c:a','libvorbis','-qscale:a','5','-ar','32000','-ac','1', tmp]
    r = subprocess.run(cmd, capture_output=True)
    if r.returncode == 0 and os.path.exists(tmp) and os.path.getsize(tmp) > 200:
        r2 = rms(tmp)
        if 0.002 < r2 < 0.9:
            subprocess.run(['cp', tmp, src])
            done.append((name, round(r2,3)))
        else:
            print(f'  {name}: SKIP — плохой RMS {r2:.3f}')
    else:
        print(f'  {name}: FAIL {r.stderr.decode()[:100]}')

print('OK:', len(done))
for n, r in done: print(f'  {n}: RMS {r}')
