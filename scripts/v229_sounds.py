"""
v229_sounds.py (v2) — честные кандидаты на пробелы аудио-карты.
Правила:
- GitHub code search c extension:wav/ogg/mp3
- ИМЯ файла должно соответствовать смыслу (никаких crickets-суррогатов
  как v221 — юзер их удалил в v223 за несоответствие)
- длительность 0.15..15с, размер >5КБ, ffprobe-валидно
- по 2 кандидата на событие (юзер слушает и выбирает)
Выход: /tmp/v229/sounds.json + файлы /tmp/v229/snd/<key>_<i>.<ext>
"""
import json, subprocess, time, os

TOKEN = open('/home/z/my-project/.ghtokenc').read().strip()
UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36'
os.makedirs('/tmp/v229/snd', exist_ok=True)

def api(url, tries=3):
    for i in range(tries):
        r = subprocess.run(['curl', '-s', '-m', '30', '-A', UA,
                             '-H', f'Authorization: token {TOKEN}',
                             '-H', 'Accept: application/vnd.github+json', url],
                            capture_output=True, text=True)
        try:
            d = json.loads(r.stdout)
            if isinstance(d, dict):
                if 'items' in d or 'content' in d or 'default_branch' in d:
                    return d
                if 'message' in d and 'rate limit' in d['message'].lower():
                    print('  rate-limit, жду 40с'); time.sleep(40); continue
            return d
        except Exception:
            pass
    return {}

def fetch_raw(repo, path):
    rd = api(f'https://api.github.com/repos/{repo}')
    if not isinstance(rd, dict) or 'default_branch' not in rd: return None, None
    br = rd['default_branch']
    raw = f'https://raw.githubusercontent.com/{repo}/{br}/{path}'
    dst = '/tmp/v229/probe.bin'
    subprocess.run(['curl', '-s', '-m', '25', '-A', UA, '-o', dst, raw], capture_output=True)
    if not os.path.exists(dst) or os.path.getsize(dst) < 5000: return None, None
    p = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', dst], capture_output=True, text=True)
    try: dur = float(p.stdout.strip())
    except Exception: return None, None
    if not (0.15 <= dur <= 15): return None, None
    return raw, (dur, os.path.getsize(dst))

# событие → список (запрос, [подстроки имени файла])
WANTED = [
    ('eat',           'bite chew eating sound',   ['eat', 'chew', 'bite', 'crunch']),
    ('reload',        'gun reload sound',         ['reload', 'reloading', 'magazine']),
    ('lmg_shot',      'machine gun shot',         ['minigun', 'machinegun', 'lmg', 'saw']),
    ('smg_shot',      'smg pistol shot',          ['smg', 'mp5', 'uzi', 'submachine']),
    ('sniper_shot',   'sniper rifle shot',        ['sniper', 'awp', 'mosin', 'rifle']),
    ('shotgun_shot',  'shotgun blast',            ['shotgun', 'buckshot']),
    ('suppressed',    'silenced gun shot',        ['silenc', 'suppress']),
    ('rocket_launch', 'rocket launch whoosh',     ['rocket', 'missile', 'launch']),
    ('engine_start',  'engine start ignition',    ['engine', 'ignition', 'starter']),
    ('crash',         'metal crash impact',       ['crash', 'impact_metal', 'collis']),
    ('footstep_grass','footstep grass',           ['footstep', 'step', 'walk']),
    ('hum',           'electric hum ambience',     ['hum', 'ambient', 'roomtone', 'fluoresc']),
    ('water_lap',     'water lapping lake',       ['waterlap', 'lake', 'lap', 'water']),
    ('win',           'win fanfare victory',      ['win', 'victory', 'fanfare']),
    ('death',         'death grunt pain',         ['death', 'grunt', 'dying', 'pain']),
    ('fishing_cast',  'fishing reel cast',        ['fishing', 'reel', 'cast']),
]

out = []
for key, q, pats in WANTED:
    found_for_key = 0
    for suffix in ('wav', 'ogg', 'mp3'):
        if found_for_key >= 2: break
        d = api(f'https://api.github.com/search/code?q={q.replace(" ", "+")}%20extension:{suffix}&per_page=12')
        items = d.get('items', []) if isinstance(d, dict) else []
        for it in items:
            if found_for_key >= 2: break
            repo = it['repository']['full_name']
            path = it['path']
            fname = path.split('/')[-1].lower()
            if not any(p in fname for p in pats): continue
            # не предлагать то, что юзер уже забраковал (v221-суррогаты)
            if 'cricket' in fname: continue
            raw, info = fetch_raw(repo, path)
            if not raw: continue
            dur, size = info
            ext = path.split('.')[-1].lower()
            local = f'/tmp/v229/snd/{key}_{found_for_key + 1}.{ext}'
            subprocess.run(['cp', '/tmp/v229/probe.bin', local])
            out.append({'key': key, 'repo': repo, 'path': path, 'raw': raw, 'dur': round(dur, 2), 'size': size, 'local': local})
            print(f"[OK] {key:14s} #{found_for_key+1} {dur:5.2f}с  {fname[:40]:40s} {repo[:35]}")
            found_for_key += 1
            time.sleep(1)
        time.sleep(2)
    if found_for_key == 0:
        print(f"[--] {key:14s} честных кандидатов нет (остаётся синтез)")

json.dump(out, open('/tmp/v229/sounds.json', 'w'), ensure_ascii=False, indent=1)
print('итого кандидатов:', len(out))
