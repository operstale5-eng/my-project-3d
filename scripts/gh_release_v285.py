#!/usr/bin/env python3
"""gh_release_v285.py — публикация релиза v285 «АНИМАЦИИ + ПОТОЛКИ»
(третья партия FBX + Pro Rifle Pack, смерти по направлению, ролл лёжа,
3-фазы прыжка, потолки ENTERABLE, красный кирпич, лут HQ). Зип."""
import json
import os
import sys
import urllib.request

REPO = 'operstale5-eng/my-project-3d'
TAG = 'v285'
ROOT = '/home/z/my-project'
ZIP = f'{ROOT}/download/StalnoyRevers-win_x64_v285.zip'

BODY = """v285 «АНИМАЦИИ ИГРОКА ×3 ПАРТИИ + ПОТОЛКИ»

АНИМАЦИИ ПЕРСОНАЖА — 24 НОВЫХ КЛИПА (риг 100% совпадает, проверено скриптом):
- Третья партия FBX: колено↔лёжа (переходы), ПЕРЕКАТ ЛЁЖА (Space в prone + рывок корпуса), выход из воды (у кромки без движения — руки на краю), БРОСОК ГРАНАТЫ (анимация тела при G), задний ход с пистолетом, Rifle Idle, вторая поза Pistol Idle, запасная стрельба.
- Pro Rifle Pack (49 клипов, взято 15): ДИАГОНАЛИ БЕГА (вперёд/назад × влево/вправо — корпус развёрнут по диагонали, не скользит боком), СПРИНТ (прямо + диагонали — широкий шаг при высокой скорости), СМЕРТИ ПО НАПРАВЛЕНИЮ (спереди — на спину / в спину — лицом вниз / справа — вбок; направление выстрелаkill), ПРЫЖОК В 3 ФАЗАХ (толчок → полёт-цикл → приземление-подсед).

ОРУЖИЕ: «пиксельный лут» ВЫЛЕЧЕН — текстурная ветка была мертва с v282 (кэш прототипов не заполнялся): теперь все 21 кит дают HQ-модель на земле (anisotropy 8, дистанция 40→60 м).

ДОМА: ПОТОЛОК внутри дачи/сруба (изнутри больше не видно небо сквозь конёк — профлист rust); мебель — на настил (raycast брал скат крыши, мебель висела на +5 м); КИРПИЧИ 2-этажек красные (танг-цвет больше не «штукатурит»).

ПРОВЕРКИ: tsc 0; 22/22 стволов чисты (fire ≤1с); 21/21 кит лута HQ; 24/24 новых клипа 100% риг; зип 531 МБ — целостность OK."""

def gh(url, data=None, method='GET', raw=None, ctype='application/json'):
    tok = open(f'{ROOT}/.ghtokenc').read().strip()
    headers = {'Authorization': 'Bearer ' + tok, 'User-Agent': 'rel285'}
    if ctype: headers['Content-Type'] = ctype
    req = urllib.request.Request(url, data=(raw if raw is not None else json.dumps(data).encode() if data else None), headers=headers, method=method)
    return json.loads(urllib.request.urlopen(req, timeout=300).read())

def main():
    api = f'https://api.github.com/repos/{REPO}/releases'
    name = TAG + ' «АНИМАЦИИ ИГРОКА ×3 ПАРТИИ + ПОТОЛКИ»'
    try:
        rel = gh(f'{api}/tags/{TAG}')
        print('release уже был (текст обновлён):', rel['html_url'])
        rel_id = rel['id']
        gh(f'{api}/{rel_id}', {'tag_name': TAG, 'name': name, 'body': BODY}, 'PATCH')
    except urllib.error.HTTPError:
        rel = gh(api, {'tag_name': TAG, 'name': name, 'body': BODY}, 'POST')
        print('release создан:', rel['html_url'])
        rel_id = rel['id']

    if not os.path.exists(ZIP):
        print(f'нет файла: {ZIP}'); sys.exit(1)
    name2 = 'StalnoyRevers-win_x64_v285.zip'
    for a in gh(f'{api}/{rel_id}/assets'):
        if a['name'] == name2:
            tok = open(f'{ROOT}/.ghtokenc').read().strip()
            req = urllib.request.Request(a['url'], headers={'Authorization': 'Bearer ' + tok, 'User-Agent': 'rel285'}, method='DELETE')
            urllib.request.urlopen(req, timeout=60)
            print('старый asset удалён:', name2)
    print(f'загрузка {name2} (531 МБ, ~2-4 мин)...')
    up = gh(f'https://uploads.github.com/repos/{REPO}/releases/{rel_id}/assets?name={name2}', raw=open(ZIP, 'rb').read(), method='POST', ctype='application/octet-stream')
    print('зип:', up['browser_download_url'])

if __name__ == '__main__':
    main()
