# v295_dist.py — zip-дистрибутив v295 (README v295: сброс видеокарты + интерьер
# самолёта одним мешем + индексный фюзеляж). По мотивам scripts/v294_dist.py:
# zip пишем напрямую, без промежуточных копий (в песочнице мало места).
import os
import sys
import time
import zipfile

ROOT = '/home/z/my-project'
VER = sys.argv[1] if len(sys.argv) > 1 else 'v296'
NEU = f'{ROOT}/desktop-app/dist/StalnoyRevers/resources.neu'
EXE = f'{ROOT}/cache/neutralino-win_x64.exe'
OUT = f'{ROOT}/download/StalnoyRevers-win_x64_{VER}.zip'

for p in (NEU, EXE):
    if not os.path.isfile(p):
        sys.exit(f'нет файла: {p}')
with open(EXE, 'rb') as f:
    if f.read(2) != b'MZ':
        sys.exit('exe без заголовка MZ — НЕ Windows-файл')

README = f'''
════════════════════════════════════════════════════
  СТАЛЬНОЙ РЕВЕРС — ОСТРОВ ГРОЗЫ  ({VER}, десктоп)
════════════════════════════════════════════════════
КАК ЗАПУСТИТЬ (Windows 10/11):
1. Распакуй папку ЦЕЛИКОМ в любое место (например, на Рабочий стол).
2. Запусти StalnoyRevers-win_x64.exe — откроется окно игры.
3. Всё: интернет не нужен, браузер не нужен, ничего ставить не нужно.

ЧТО НОВОГО В {VER} — «ТОЧНЕЕ ОТСЕЧЕНИЕ»
 - Колючая проволока (егоза) вокруг баз: клетки отсечения
   уменьшены 80 м → 20 м. Глядя на забор, видеокарта рисует
   только переднюю дугу, а не весь чанк: в самом тяжёлом
   ракурсе (сверху) треугольников в кадре вдвое меньше
   (54 млн → 27,5 млн). С земли эффект ещё заметнее.
 - Животные, кабины канатки и ветряки больше не рисуются
   «за спиной»: раньше их отключение видимости было
   перестраховкой, теперь отсечение честное (сферы с запасом).
   Вид тот же: зверь просто не рисуется, когда его не видно.
 - Сообщения «СБРОС ВИДЕОКАРТЫ» и салон самолёта одним
   вызовом — из прошлой версии, сохранено.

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
    print(f'  {i.filename}: {i.file_size / 1048576:.1f} МБ')
