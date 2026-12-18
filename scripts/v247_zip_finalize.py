#!/usr/bin/env python3
"""v247_zip_finalize.py — проверка сборки v247 и README с новостями v247.
Маркеры правок ищутся в desktop-web/app.js (источник resources.neu), хеши
текстур неба сравниваются с public/; затем архив пересобирается с README v247.
python -I scripts/v247_zip_finalize.py"""
import hashlib
import os
import time
import zipfile

ROOT = '/home/z/my-project'
ZIP = ROOT + '/download/StalnoyRevers-win_x64_v247.zip'
WEB = ROOT + '/desktop-web'
PUB = ROOT + '/public'
MARK = ['uAtlasTexels', 'natcut', 'hero:', 'v247 «', 'vColor.rgb * vGlow', 'abs(vSnowUp)', 'milkyway.webp', 'moon_albedo.webp']
FILES = ['moon_albedo.webp', 'milkyway.webp', 'fir_pack.glb', 'xmas_tree.glb']

NEWS = """  ЧТО НОВОГО В v247 — «ЗИМА · ЛУНА, МЛЕЧНЫЙ ПУТЬ И ЁЛКИ»
  1. ЛУНА: теперь видна БЛИЖНЯЯ сторона с узором морей (детальная карта
     NASA CGI Moon Kit). Раньше была повёрнута обратной, «глухой» стороной.
  2. МЛЕЧНЫЙ ПУТЬ: светящаяся полоса и балдж на ночном небе (ранее файл
     панорамы был повреждён, и купол не показывался).
  3. ПОГОДА: первая зимняя ночь ясная, снеговой фронт приходит позже —
     небо видно сразу, а не после долгого ожидания.
  4. ЁЛКИ: хвоя ажурная (карточки хвои были непрозрачными «пластинами»),
     деревья не исчезают на расстоянии; снег ложится на ветви.
  5. НАРЯДНАЯ ЁЛКА на площадях Лугового и Приморска снова видна: шары,
     мишура, гирлянда и звезда (раньше её материал не компилировался).
  6. ПАМЯТЬ: один общий атлас на набор моделей вместо четырёх — примерно
     0,7 ГБ видеопамяти меньше, меньше вылетов на слабых ПК.
"""

FAIL = False
with open(WEB + '/app.js', encoding='utf-8', errors='replace') as fh:
    app = fh.read()
print('app.js: %d символов, собран %s' % (len(app), time.ctime(os.path.getmtime(WEB + '/app.js'))))
for m in MARK:
    ok = m in app
    FAIL |= not ok
    print('  маркер %-24s %s' % (repr(m), 'есть' if ok else 'НЕТ'))


def sha(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def find(base, name):
    for d, _, fs in os.walk(base):
        if name in fs:
            return os.path.join(d, name)
    return None


for f in FILES:
    a, b = find(WEB + '/models', f), find(PUB, f)
    ok = bool(a and b and sha(a) == sha(b))
    FAIL |= not ok
    print('  файл %-18s в сборке: %s, хеш совпадает с public: %s' % (f, a, ok))
sky = WEB + '/models/sky'
old = [n for n in os.listdir(sky) if n.startswith('milkyway') and not n.endswith('.webp')] if os.path.isdir(sky) else []
print('  старые файлы неба:', old)
res = ROOT + '/desktop-app/dist-final/resources.neu'
print('  resources.neu новее app.js:', os.path.getmtime(res) >= os.path.getmtime(WEB + '/app.js'), '%.0f МБ' % (os.path.getsize(res) / 1048576))

z = zipfile.ZipFile(ZIP)
names = z.namelist()
readmes = [n for n in names if 'readme' in n.lower() and n.lower().endswith('.txt')]
tmp = ZIP + '.tmp'
with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as out:
    for info in z.infolist():
        data = z.read(info.filename)
        if info.filename in readmes:
            try:
                text = data.decode('utf-8')
            except UnicodeDecodeError:
                text = data.decode('cp1251', 'replace')
            lines, inserted = [], False
            for ln in text.split('\n'):
                if not inserted and 'ЧТО НОВОГО' in ln:
                    lines.append(NEWS.rstrip('\n'))
                    lines.append('')
                    lines.append(ln.replace('ЧТО НОВОГО В v246', 'ЧТО НОВОГО В v246 (предыдущая версия)'))
                    inserted = True
                    continue
                lines.append(ln)
            text = '\n'.join(lines) if inserted else NEWS + '\n' + text
            text = text.replace('(v246', '(v247', 1)
            data = text.encode('utf-8')
            print('  README обновлён: v247 в тексте —', 'v247' in text)
        out.writestr(info, data)
z.close()
os.replace(tmp, ZIP)
with open(ROOT + '/download/v247_release_notes.md', 'w', encoding='utf-8') as f:
    f.write('# v247 «ЗИМА · ЛУНА, МЛЕЧНЫЙ ПУТЬ И ЁЛКИ»\n\n' + NEWS)
print('архив: %.1f МБ' % (os.path.getsize(ZIP) / 1048576))
print('ИТОГ:', 'сборка проверена, README обновлён' if not FAIL else 'ЕСТЬ РАСХОЖДЕНИЯ — см. выше')
