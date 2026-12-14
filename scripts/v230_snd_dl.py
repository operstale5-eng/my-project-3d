"""
v230_snd_dl.py — скачать mp3-кандидаты Pixabay (юзер не может открыть
Pixabay — аудио вшивается прямо в каталог плеерами):
- из found.json/more.json/win_q.json берём ТОЛЬКО .mp3 (картинки-обложки отфильтровать)
- по 2 на событие, curl UA, ffprobe 0.15..15с
- конверт: ffmpeg → ogg q4 mono 32k (как игровые звуки)
- выход: /tmp/v230_snd/<key>_<i>.ogg + snd.json (для каталога)
"""
import json, subprocess, os

OUT = '/tmp/v230_snd'
UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36'

found = json.load(open(f'{OUT}/found.json'))
more = json.load(open(f'{OUT}/more.json'))
win = json.load(open(f'{OUT}/win_q.json'))

# собрать пул по событиям
pools = {}
for k, links in found.items():
    mp3 = [l for l in links if l.endswith('.mp3')]
    if mp3: pools.setdefault(k, []).extend(mp3)
for k, links in more.items():
    mp3 = [l for l in links if l.endswith('.mp3')]
    if mp3: pools.setdefault(k, []).extend(mp3)
if win: pools['win'] = [l for l in win if l.endswith('.mp3')]

meta = []
for key, links in pools.items():
    got = 0
    for u in links:
        if got >= 2: break
        dst = f'{OUT}/{key}_{got+1}.mp3'
        r = subprocess.run(['curl', '-s', '-m', '40', '-A', UA, '-o', dst, u], capture_output=True)
        if not os.path.exists(dst) or os.path.getsize(dst) < 3000: continue
        # валидность
        p = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', dst], capture_output=True, text=True)
        try: dur = float(p.stdout.strip())
        except Exception: continue
        if not (0.15 <= dur <= 15): continue
        # ogg для inline (меньше base64)
        og = f'{OUT}/{key}_{got+1}.ogg'
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', dst, '-c:a', 'libvorbis', '-q:a', '4', '-ar', '32000', '-ac', '1', og], capture_output=True)
        if not os.path.exists(og) or os.path.getsize(og) < 2000: continue
        meta.append({'key': key, 'i': got + 1, 'dur': round(dur, 2), 'ogg': og, 'src': u[:80]})
        print(f'[OK] {key}_{got+1} {dur:5.2f}с {os.path.getsize(og)//1024}КБ ← {u[-40:]}')
        got += 1
    if got == 0: print(f'[--] {key}: mp3-кандидатов нет')

json.dump(meta, open(f'{OUT}/snd.json', 'w'), ensure_ascii=False, indent=1)
print('итого плееров:', len(meta))
