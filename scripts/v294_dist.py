#!/usr/bin/env python3
# v294_dist.py — дистрибутив Windows «СТАЛЬНОЙ РЕВЕРС» v294 в один шаг.
# В отличие от v184_dist.sh не копирует resources.neu в промежуточный
# каталог (в песочнице мало места): архив пишется прямо из
# desktop-app/dist/StalnoyRevers/ + cache/neutralino-win_x64.exe.
# .neu уже сжат — хранится в архиве без сжатия (STORED).
import os, sys, zipfile, time

ROOT = '/home/z/my-project'
VER = sys.argv[1] if len(sys.argv) > 1 else 'v294'
NEU = f'{ROOT}/desktop-app/dist/StalnoyRevers/resources.neu'
EXE = f'{ROOT}/cache/neutralino-win_x64.exe'
OUT = f'{ROOT}/download/StalnoyRevers-win_x64_{VER}.zip'

for p in (NEU, EXE):
    if not os.path.isfile(p):
        sys.exit(f'нет файла: {p}')
with open(EXE, 'rb') as f:
    if f.read(2) != b'MZ':
        sys.exit('exe без заголовка MZ — НЕ Windows-файл')

README = f'''════════════════════════════════════════════════════
  СТАЛЬНОЙ РЕВЕРС — ОСТРОВ ГРОЗЫ  ({VER}, десктоп)
════════════════════════════════════════════════════
КАК ЗАПУСТИТЬ (Windows 10/11):
1. Распакуй папку ЦЕЛИКОМ в любое место (например, на Рабочий стол).
2. Запусти StalnoyRevers-win_x64.exe — откроется окно игры.
3. Всё: интернет не нужен, браузер не нужен, ничего ставить не нужно.

ЧТО НОВОГО В {VER} — «ОПТИМИЗАЦИЯ БЕЗ ПОТЕРИ КАРТИНКИ»
 - Найдена главная причина падения FPS: колючая проволока (егоза)
   вдоль заборов — 6 540 секций по 9 628 треугольников = 63 млн
   треугольников — рисовалась ЦЕЛИКОМ каждый кадр, даже когда забор
   за спиной. Теперь она разбита на 12 участков, и видеокарта рисует
   только те, которые в кадре: в среднем на 68 % меньше треугольников,
   при взгляде в противоположную от забора сторону — почти ноль.
   Внешний вид проволоки не изменился.
 - Проверьте в панели производительности: строка треугольников
   должна стать заметно меньше (прежде 12–148 млн).

Если игра не открывается — обновите драйвер видеокарты.
'''

t0 = time.time()
tmp = OUT + '.part'
with zipfile.ZipFile(tmp, 'w', allowZip64=True) as z:
    zi = zipfile.ZipInfo('StalnoyRevers-win_x64.exe', date_time=time.localtime()[:6])
    zi.compress_type = zipfile.ZIP_DEFLATED
    with open(EXE, 'rb') as f:
        z.writestr(zi, f.read())
    zn = zipfile.ZipInfo('resources.neu', date_time=time.localtime()[:6])
    zn.compress_type = zipfile.ZIP_STORED
    with open(NEU, 'rb') as f:
        z.writestr(zn, f.read())
    z.writestr('README-запуск.txt', README.encode('utf-8'))
os.replace(tmp, OUT)
bad = zipfile.ZipFile(OUT).testzip()
print(f'ГОТОВО: {OUT}')
print(f'  размер {os.path.getsize(OUT) / 1048576:.1f} МБ, проверка архива: {"ОК" if bad is None else "БИТЫЙ " + str(bad)}, {time.time() - t0:.0f} с')
for i in zipfile.ZipFile(OUT).infolist():
    print(f'  {i.file_size:>11}  {i.filename}')
