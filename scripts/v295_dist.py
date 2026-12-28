# v295_dist.py — zip-дистрибутив v295 (README v295: сброс видеокарты + интерьер
# самолёта одним мешем + индексный фюзеляж). По мотивам scripts/v294_dist.py:
# zip пишем напрямую, без промежуточных копий (в песочнице мало места).
import os
import sys
import time
import zipfile

ROOT = '/home/z/my-project'
VER = sys.argv[1] if len(sys.argv) > 1 else 'v295'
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

ЧТО НОВОГО В {VER} — «ПРОДРОЛЖЕНИЕ ОПТИМИЗАЦИИ»
 - СБРОС ВИДЕОКАРТЫ БОЛЬШЕ НЕ ПУГАЕТ: если драйвер видеокарты
   ненадолго сбрасывался (перегрев/нехватка видеопамяти), игра
   молча показывала белый экран и «вылетала». Теперь на экране
   понятное сообщение «СБРОС ВИДЕОКАРТЫ», и игра сама пытается
   восстановить картинку; когда контекст вернётся — игра
   продолжается с того же места.
 - САМОЛЁТ ДЕШЕВЛЕ ДЛЯ ВИДЕОКАРТЫ: салон C-17 (лавки/рёбра/
   рампа/полосы — 44 отдельных объекта) теперь рисуется одним
   вызовом вместо 44; фюзеляж хранится вдвое компактнее.
   Внешний вид — тот же.
 - Проволока-егоза: оптимизация прошлой версии сохранена.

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
