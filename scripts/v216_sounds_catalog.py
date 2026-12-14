#!/usr/bin/env python3
# v216_sounds_catalog.py — каталог реальных звуков для игры.
# Составляет маппинг «игровой метод → поисковый запрос → источник».
# Затем v216_sounds_fetch.py скачает их через API.
#
# Источники (проверены 200):
#  - Wikimedia Commons API (аудио свободных лицензий, прямые ссылки)
#  - OpenGameArt (скрейп страниц файлов)
# Kenney/BBC/gamesounds.xyz — 403 (в песочнице недоступны).
import json

# (ключ, метод audio.ts, запрос Wikimedia, запрос-фолбэк OGA, комментарий)
CATALOG = [
    # --- оружие: выстрелы ---
    ('rifle_shot',   'gunshot(akm/m16/scar...) основной класс', 'rifle shot audio', 'rifle gunshot', 'выстрел винтовки вблизи'),
    ('pistol_shot',  'gunshot(пистолеты g17/p250/mark23)', 'pistol shot sound', 'pistol gunshot', 'выстрел пистолета'),
    ('shotgun_shot', 'gunshot(remington/romero)', 'shotgun blast sound', 'shotgun firing', 'дробовик'),
    ('suppressed',   'gunshot(suppressed=true)', 'gun suppressed silencer', 'suppressed shot', 'с глушителем'),
    # --- попадания/интерфейс ---
    ('bodyhit',      'bodyHit', 'bullet impact thud', 'body hit', 'попадание в тело'),
    ('hitmarker',    'hitmarker', 'ui click short', 'ui click', 'короткий клик хитмаркера'),
    ('click',        'click', 'ui click', 'ui click', 'клик UI'),
    # --- движение/тело ---
    ('footstep_grass', 'footstep', 'footsteps grass', 'footstep grass', 'шаги по траве'),
    ('footstep_gravel','footstepFar', 'footsteps gravel', 'footstep gravel', 'шаги по гравию'),
    ('hard_landing', 'hardLanding', 'body thud ground', 'hard landing', 'жёсткая посадка'),
    ('elevator_run', 'elevatorRun', 'electric motor hum', 'elevator', 'лифт'),
    ('door',         'door', 'wooden door creak', 'door open', 'дверь'),
    # --- атмосфера ---
    ('thunder',      'thunder', 'thunder clap', 'thunder', 'гром'),
    ('rain',         'startRain (loop)', 'heavy rain loop', 'rain loop', 'дождь (петля)'),
    ('wind',         'wind (loop)', 'wind howling loop', 'wind loop', 'ветер (петля)'),
    ('waterfall',    'waterfallLevel', 'waterfall', 'waterfall', 'водопад (петля)'),
    ('leaves',       'leaves (loop)', 'leaves rustling', 'leaves', 'шелест листвы (петля)'),
    # --- техника ---
    ('engine_start', 'engineStart', 'car engine start', 'engine start', 'старт двигателя'),
    ('engine_loop',  'engineUpdate (loop)', 'car engine idle loop', 'engine loop', 'мотор (петля)'),
    ('crash',        'crash', 'car crash metal', 'car crash', 'авария'),
    ('metal_hit',    'metalHit', 'metal hit clang', 'metal hit', 'удар по металлу'),
    ('plane',        'planeHum', 'propeller plane', 'plane loop', 'гул самолёта (петля)'),
    # --- взрывы/гранаты ---
    ('explosion',    'explosion', 'explosion blast', 'explosion', 'взрыв'),
    ('shell_whistle','shellWhistle', 'artillery shell whistle', 'shell whistle', 'свист снаряда'),
    ('flashbang',    'flashBang', 'flashbang', 'flashbang', 'светошумовая'),
    # --- тревога/сирены ---
    ('siren',        'siren', 'air raid siren', 'siren', 'сирена'),
    ('zone_warning', 'zoneWarning', 'alarm beep', 'alarm', 'предупреждение зоны'),
    # --- прочее ---
    ('fire_crackle', 'fireCrackle', 'fire crackling loop', 'fire crackle', 'треск огня (петля)'),
    ('smoke_hiss',   'smokeHiss', 'gas smoke hiss', 'smoke hiss', 'шипение дыма'),
    ('reload',       'reload', 'gun reload', 'reload', 'перезарядка'),
    ('rocket_launch','rocketLaunch', 'rocket launch', 'rocket launch', 'пуск ракеты'),
    ('parachute',    'parachute', 'parachute opening', 'parachute', 'парашют'),
    ('molo_break',   'molotovBreak', 'glass bottle break', 'bottle break', 'разбитие бутылки'),
    ('eat',          'eat', 'eating apple', 'eat', 'еда'),
    ('pickup',       'pickup', 'item pickup', 'pickup', 'подбор'),
    ('fishing_cast', 'fishing(cast)', 'fishing rod cast', 'fishing', 'заброс'),
    ('win',          'win', 'victory fanfare', 'win jingle', 'победа'),
    ('death',        'death', 'death low tone', 'death', 'смерть'),
]

print(f'каталог: {len(CATALOG)} звуков')
with open('scripts/v216_catalog.json', 'w') as f:
    json.dump([{'key': k, 'method': m, 'wm': w, 'oga': o, 'note': n}
               for k, m, w, o, n in CATALOG], f, ensure_ascii=False, indent=1)
print('scripts/v216_catalog.json записан')
