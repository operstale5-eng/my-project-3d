# v295_dist.py — zip-дистрибутив v295 (README v295: сброс видеокарты + интерьер
# самолёта одним мешем + индексный фюзеляж). По мотивам scripts/v294_dist.py:
# zip пишем напрямую, без промежуточных копий (в песочнице мало места).
import os
import sys
import time
import zipfile

ROOT = '/home/z/my-project'
VER = sys.argv[1] if len(sys.argv) > 1 else 'v297'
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

ЧТО НОВОГО В {VER} — «ПОЛЁТ НОРМАЛЬНЫЙ»
 - Ветрогенераторы: анимация лопастей теперь считается 30 раз в
   секунду вместо 60 — лопасть делает оборот за ~3 секунды,
   разница между соседними кадрами меньше процента оборота, глазу
   не видна, а процессору легче. Компьютер теперь не заносит
   вхолостую скелетную анимацию пяти турбин.
 - Убитые животные: раньше игра продолжала «анимировать» тушу все
   20 секунд до её исчезновения — хотя клип падения давно
   доигрался и зверь просто лежит. Теперь анимация останавливается,
   когда падение закончилось: поза та же, картинка та же.
 - Все оптимизации прошлых версий (отсечение егозы, звери за
   спиной не рисуются, сообщение «СБРОС ВИДЕОКАРТЫ») — на месте.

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
