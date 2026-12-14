#!/bin/bash
# ============================================================
# v184_dist.sh — финальный дистрибутив Windows «СТАЛЬНОЙ РЕВЕРС»
# Состав: StalnoyRevers-win_x64.exe (рантайм Neutralino 6.11.0)
#       + resources.neu (вся игра: бандл + модели)
#       + README-запуск.txt (+ ЛИЦЕНЗИИ-модели.txt, если собран
#         скриптом scripts/v235_licences.py)
# Архив → download/StalnoyRevers-win_x64_<VER>.zip (VER=v235 по умолчанию)
# v235: версия — в переменной VER; архив собирает Python zipfile —
# он ставит флаг UTF-8 для русских имён (Info-ZIP его не ставил, и имя
# README портилось в проводнике Windows).
# ============================================================
set -euo pipefail
VER="${VER:-v235}"
cd /home/z/my-project/desktop-app

DIST=dist-final
rm -rf "$DIST"
mkdir -p "$DIST"

cp dist/StalnoyRevers/resources.neu "$DIST/"
cp ../cache/neutralino-win_x64.exe "$DIST/StalnoyRevers-win_x64.exe"
[ "$(head -c 2 "$DIST/StalnoyRevers-win_x64.exe")" = "MZ" ] || { echo "exe без заголовка MZ — НЕ Windows-файл"; exit 1; }

cat > "$DIST/README-запуск.txt" <<'EOF'
════════════════════════════════════════════════════
  СТАЛЬНОЙ РЕВЕРС — ОСТРОВ ГРОЗЫ  (v235, десктоп)
════════════════════════════════════════════════════

КАК ЗАПУСТИТЬ (Windows 10/11):
1. Распакуй папку ЦЕЛИКОМ в любое место (например, на Рабочий стол).
2. Запусти StalnoyRevers-win_x64.exe — откроется окно игры.
3. Всё: интернет не нужен, браузер не нужен, ничего ставить не нужно.

ЧТО НОВОГО В v235 — «МАССОВЫЙ ЛУТ В ИСХОДНОМ КАЧЕСТВЕ»:
- Патроны, аптечки, медпакеты, таблетки, энергетики и гранаты —
  оригинальные 3D-модели с текстурами (Sketchfab), в одном качестве
  с машинами, фоновыми машинами и колесом обозрения.
- Жилет и шлем — объёмные модели Summer Engine (жилет — с подсумками
  и лямками, шлем — с ремешком и креплением).
- Первые секунды после старта матча предметы видны упрощёнными
  моделями; как только оригиналы догружаются, они подменяются.
- Бинт, дымовая шашка, болты и сигнальные патроны остались
  упрощёнными моделями: оригиналов в открытых источниках не нашлось.
- Исправлено в v235.1: раньше предметы одного вида могли делить одну
  модель и пропадать, а часть предметов навсегда оставалась
  упрощённой; шлем лежал «тёмным шаром», жилет — «тёмным кольцом» —
  теперь оба лежат на земле в узнаваемом виде.

УПРАВЛЕНИЕ (кратко):
  WASD — ходьба, МЫШЬ — обзор, ЛКМ — огонь, ПКМ — прицел
  F — прыжок / подбор лута / сесть в технику
  TAB — инвентарь, M — карта, C/Z — стойка
  Q/E — заглядывание, ALT — осмотреться, L — фонарик
  G/H/J/K — гранаты, B — мина, V — дрон «ФИЛИН»
  Numpad1-8 — вызвать штаб по рации (офлайн-заготовки)
  ESC — пауза

АВТОРЫ 3D-МОДЕЛЕЙ (лицензии CC BY / Free требуют указания авторов;
полный список — в файле «ЛИЦЕНЗИИ-модели.txt» рядом с exe):
  Патроны 9х18 и .45 — Aparicio Silva 3D; пачка винтовочных
  патронов — mana5677; ящик 12 калибра — Console Art Cybernetic;
  аптечка — meipal; медпакет — BarnusModels; таблетки — nomercy.rms;
  энергетик — hexabear2020; граната РГД-5 — soviyy (все — Sketchfab).
  Жилет «Low Poly Tactical Vest» — Cody Stanton; шлем «Olive Green
  Combat Helmet» — mmjj1 (обе — Summer Engine).

ВОЗМОЖНЫЕ СЛУЧАИ:
- SmartScreen может предупредить о неизвестном издатателе —
  «Подробнее» → «Выполнить в любом случае» (приложение без
  цифровой подписи, это нормально для личных сборок).
- Если окно не открылось: убедись, что в папке рядом с exe
  лежит файл resources.neu (это сама игра).

Если Windows 7/8 — скорее всего не запустится (нужен WebView2,
который есть в Win10/11 из коробки).

Приятной игры! Версия игры: v235 (полный офлайн, «ГОЛОСА ШТАБА»
работают на заготовках — интернет не нужен).
EOF

# список лицензий моделей (scripts/v235_licences.py), если он собран
if [ -f ../download/v235_модели_лицензии.txt ]; then
  cp ../download/v235_модели_лицензии.txt "$DIST/ЛИЦЕНЗИИ-модели.txt"
fi

echo "=== dist-final ==="
ls -la "$DIST/"
du -sh "$DIST"

ZIP="../StalnoyRevers-win_x64_$VER.zip"
rm -f "$ZIP" "/home/z/my-project/download/StalnoyRevers-win_x64_$VER.zip"
python3 - "$DIST" "$ZIP" <<'PY'
import os, sys, zipfile
src, out = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    for f in sorted(os.listdir(src)):
        if f.startswith('.'):
            continue
        z.write(os.path.join(src, f), f)
print('[zip]', out, os.path.getsize(out), 'байт;',
      'файлов:', len(zipfile.ZipFile(out).namelist()))
PY
echo "=== архив ==="
ls -la "$ZIP"
cp "$ZIP" /home/z/my-project/download/
echo "скопировано в download/StalnoyRevers-win_x64_$VER.zip"
