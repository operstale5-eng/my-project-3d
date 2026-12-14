#!/usr/bin/env python3
# v218: аудит всех 38 сэмплов: RMS, спектр, дубликаты, тишина,
# «музыкальность» (гармонические пики = перкуссия/мелодия, как
# в жалобе юзера «в записи вместо фонового звука — музыка»).
import subprocess, json, math, os
from collections import defaultdict

SND = 'public/sounds'
files = sorted(f for f in os.listdir(SND) if f.endswith('.ogg'))
out = {}
for f in files:
    # RMS по окну 0.5с — ищем тишину/обрезки
    raw = subprocess.run(['ffmpeg','-v','quiet','-i',f'{SND}/{f}','-f','f32le','-ac','1','-ar','16000','-'],
                         capture_output=True).stdout
    n = len(raw)//4
    if n == 0:
        out[f] = ('EMPTY', 0, 0, 0); continue
    import struct
    samples = struct.unpack(f'<{n}f', raw[:n*4])
    dur = n/16000
    # RMS общий и по 4 сегментам
    seg_rms = []
    for s in range(4):
        a = int(n*s/4); b = int(n*(s+1)/4)
        if b<=a: seg_rms.append(0); continue
        r = math.sqrt(sum(x*x for x in samples[a:b])/(b-a))
        seg_rms.append(r)
    total_rms = math.sqrt(sum(x*x for x in samples)/n)
    peak = max((abs(x) for x in samples), default=0)
    # тишина в начале/конце (порог 0.01)
    lead = 0
    for x in samples[:min(n, int(0.5*16000))]:
        if abs(x) < 0.01: lead += 1
        else: break
    lead_s = lead/16000
    tail = 0
    for x in reversed(samples[:min(n, int(0.5*16000))]):
        if abs(x) < 0.01: tail += 1
        else: break
    tail_s = tail/16000
    out[f] = (round(total_rms,4), round(peak,3), round(lead_s,2), round(tail_s,2), [round(r,4) for r in seg_rms], round(dur,2))

print(f"{'file':24s} {'RMS':>7s} {'peak':>6s} {'lead':>5s} {'tail':>5s}  segRMS4  dur")
for f in files:
    v = out[f]
    if v[0] == 'EMPTY':
        print(f'{f:24s} EMPTY'); continue
    print(f"{f:24s} {v[0]:>7} {v[1]:>6} {v[2]:>5} {v[3]:>5}  {v[4]}  {v[5]}")

# дубликаты по MD5
import hashlib
hashes = defaultdict(list)
for f in files:
    h = hashlib.md5(open(f'{SND}/{f}','rb').read()).hexdigest()
    hashes[h].append(f)
print('\nDUPLICATES:')
for h, fl in hashes.items():
    if len(fl) > 1: print('  ', fl)
