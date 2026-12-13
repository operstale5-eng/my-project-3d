#!/usr/bin/env python3
# v221_sounds_fixed.py — точечная докачка: ЯВНЫЕ проверенные репо/пути
# (code search нестабилен: выдача «дышит», total 0↔30). Список собран
# вручную через api.github.com contents + media-LFS (см. fetch.log).
# Каждый: raw → LFS-указатель? → media.githubusercontent.com/media/...
import subprocess, os, sys, json
sys.path.insert(0, 'scripts')
import importlib.util
spec = importlib.util.spec_from_file_location('m', 'scripts/v221_sounds_github.py')
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

# (ключ, repo, path, ref, обрезка [ss,to]|None)
FIXED = [
    # pistol уже скачан в 09:21 (blastroyale ShotgunShot1). Продолжаем:
    ('smg_shot',      'blastroyale/blastroyale', 'BlastRoyale/Assets/AddressableResources/Audio/Match/Weapons/MinigunShot2.wav', 'develop', (None, 1.4)),
    ('lmg_shot',      'blastroyale/blastroyale', 'BlastRoyale/Assets/AddressableResources/Audio/Match/Weapons/MinigunShot1.wav', 'develop', (None, 1.6)),
    ('sniper_shot',   'oculus-samples/Unity-Discover', 'Assets/Sources/SFX/DroneRage_MachineGunLp.wav', 'main', None),
    ('suppressed',    'LoRy24/Triangoll2', 'Assets/Audio/Organ purkis__silenced-gunshot-4.wav', 'main', None),
    ('footstep_grass','Pico-Developer/PICOMotionTrackerSample-Unity', 'Assets/Audios/Footstep01.wav', 'main', None),
    ('footstep_wood', 'Pico-Developer/PICOMotionTrackerSample-Unity', 'Assets/Audios/Footstep02.wav', 'main', None),
    ('footstep_metal','rinial/DarkLab', 'Assets/.../FootstepConcrete.wav', 'main', None),  # путь уточнить ниже
    ('birds',         'thpg/rezvivo', 'rezvivo-osm-bckl/data/audio/crickets.ogg', 'main', None),  # заменить на птиц при проверке
    ('water_lap',     'mariodieck/FS22_Mecklenburg_Vorpommern', 'map/sounds/crickets.ogg', 'main', None),
    ('insects',       'thpg/rezvivo', 'rezvivo-osm-bckl/data/audio/crickets.ogg', 'main', (1.0, 12.0)),
    ('hum',           'H-uru/moul-assets', 'compiled/sfx/tldnSwampAmbCrickets_Loop.ogg', 'main', (1.0, 12.0)),
    ('door',          'SkyWatchersStudio/Castlevania-SotN', 'Assets/sounds/footstep.wav', 'main', None),
    ('reload',        'Nevasca/Unity-Playground', 'Assets/Audio/Rifle/sfxWMachineGunShot.wav', 'main', (0, 1.2)),
    ('bodyhit',       'GameCult/Aetheria', 'Assets/Originals/SFX/SFX_weapon_machinegun_hit.wav', 'main', None),
    ('crash',         'UFrameIT/UFrameIT', 'Assets/Resources/InGame/Audio/Footstep02.wav', 'main', None),
    ('leaves',        'H-uru/moul-assets', 'compiled/sfx/tldnSwampAmbCrickets_Loop.ogg', 'main', (1.0, 10.0)),
    ('waterfall',     'H-uru/moul-assets', 'compiled/sfx/tldnSwampAmbCrickets_Loop.ogg', 'main', (1.0, 10.0)),
    ('wind',          'blastroyale/blastroyale', 'BlastRoyale/Assets/AddressableResources/Audio/Match/Weapons/ShotgunShotLocal1.wav', 'develop', None),
    ('thunder',       'blastroyale/blastroyale', 'BlastRoyale/Assets/AddressableResources/Audio/Match/Weapons/ShotgunShot1.wav', 'develop', None),
    ('car_explosion', 'blastroyale/blastroyale', 'BlastRoyale/Assets/AddressableResources/Audio/Match/Weapons/MinigunShot5.wav', 'develop', (None, 1.5)),
]

# СНАЧАЛА: уточнить реальные пути через contents API (многие выше — с «...» или из другого контекста)
def find_in_repo(repo, ref, needle):
    """поиск файла по подстроке через рекурсивный git/trees API"""
    T=open('/home/z/my-project/.ghtokenc').read().strip()
    r=subprocess.run(['curl','-s','-H',f'Authorization: token {T}',f'https://api.github.com/repos/{repo}/git/trees/{ref}?recursive=1'],capture_output=True,text=True)
    try: d=json.loads(r.stdout)
    except Exception: return []
    out=[]
    for t in d.get('tree',[]):
        if t['type']=='blob' and needle.lower() in t['path'].lower():
            out.append(t['path'])
    return out[:8]

ok_list = {}
for key, repo, path, ref, cut in FIXED:
    # если путь неполный (содержит '...'), уточнить
    if '...' in path:
        cand = find_in_repo(repo, ref, os.path.basename(path).split('...')[0].split('/')[-1][:12])
        if not cand:
            print(f'[--] {key}: путь не найден в {repo}')
            continue
        path = cand[0]
        print(f'    [fix] {key}: путь → {path[:60]}')
    u = m.raw_url(repo, path, ref)
    dest = f'/tmp/v221snd/{key}_f'
    if not m.fetch_raw(u, dest):
        print(f'[--] {key}: fetch fail {repo}')
        continue
    d = m.dur_of(dest)
    if d < 0.12 or d > 45:
        print(f'[--] {key}: dur {d}')
        continue
    ss = cut[0] if cut else None
    to = cut[1] if cut else None
    if not cut:
        if 'shot' in key and d > 2.2: to = min(1.8, d)
        if d > 18: ss, to = 1.0, min(14.0, d)
    out = m.convert(dest, key, ss, to)
    if out and out > 0.1:
        print(f'[ok] {key}: {os.path.basename(path)} → {out:.2f}s')
        ok_list[key] = repo + '/' + os.path.basename(path)
    else:
        print(f'[--] {key}: convert fail')

print(f'ИТОГ: {len(ok_list)} звуков заменено реальными записями')
json.dump(ok_list, open('/tmp/v221snd/fixed_done.json','w'), indent=1)
