#!/bin/bash
# v249_compress.sh — сжатие 30 SF-моделей sf_raw/v249 → игровые каталоги
# public/models/{nature,props,items,fauna,buildings,vehicles}
# статика: optimize draco+webp (v179-пайплайн; у кого >200К трис —
# сначала simplify), анимированные (pumpjack/elk_anim/hare_anim/
# butterfly): ТОЛЬКО webp (Draco не дружит с morph/skin у three),
# meshopt не нужен — размеры малые.
set -uo pipefail
G=/home/z/my-project/node_modules/.bin/gltf-transform
SRC=/home/z/my-project/sf_raw/v249
M=/home/z/my-project/public/models
TMP=/tmp/v249c
mkdir -p $TMP $M/nature $M/props $M/items $M/fauna $M/buildings $M/vehicles

# ключ:каталог:масштаб-simplify(0=нет)
STATIC=(
  "stump_winter:nature:0"      # 7.1 пень зимний 57К
  "fallen_trunk:nature:0"      # 8.1 валежник 49К
  "moss_stone:nature:0.2"      # 9.1 мох-камень 239К → simplify 20%
  "fairy_lights:props:0"       # 3.1 гирлянда 8К (unlit)
  "lighthouse:buildings:0.25"  # 15.2 маяк 252К → 63К
  "water_tower:buildings:0"    # 16.1 водобашня 12.5К
  "radio_tower:buildings:0.3"  # 18.1 вышка 180К → 54К
  "watch_tower:buildings:0.6"  # 19.1 караулка 6К (уже лёгкая, но 59МБ текстур)
  "harbor_crane:buildings:0.25"# 25.2 кран 255К
  "excavator:vehicles:0.2"     # 26.2 экскаватор 181К
  "hangar:buildings:0.3"       # 28.1 ангар 120К
  "fence_po2:props:0"          # 32.2 забор-секция 5.6К
  "log_cabin:buildings:0.2"    # 39.1 сруб 585К → 117К
  "soviet_dacha:buildings:0"   # 14.2 дача 40К
  "container:props:0"          # 47.1 контейнер 17К
  "snowmobile:vehicles:0"      # 41.1 снегоход 34К
  "handcar:vehicles:0.1"       # 46.4 дрезина 985К → 98К
  "pike:fauna:0.3"             # 55.1 щука 128К → 38К
  "crab:fauna:0.15"            # 56.1 краб 421К → 63К
  "oil_barrel:props:0"         # 60.2 бочка 11.4К
  "firstaid_molle:items:0.3"   # 65.1 аптечка 94К → 28К
  "binoculars_b8:items:0"      # 67.1 бинокль 1.9К
  "cartridges:items:0"         # 72.1 патроны 6.2К
  "tent_military:props:0.3"    # 75.1 палатка 38.5К
  "beach_kit:props:0.3"        # 76.1 пляж 49К
  "beach_umbrella:props:0"     # 76.2 зонт 3.8К
)
# анимированные: только webp-текстуры (Draco ломает скины/morph)
ANIM=( "pumpjack:buildings" "elk_anim:fauna" "hare_anim:fauna" "butterfly:fauna" )

ok=0; fail=0
for spec in "${STATIC[@]}"; do
  key="${spec%%:*}"; rest="${spec#*:}"; dir="${rest%%:*}"; simp="${rest##*:}"
  in="$SRC/$key.glb"; out="$M/$dir/$key.glb"; tmp="$TMP/$key.glb"
  [ -f "$in" ] || { echo "[нет] $key"; continue; }
  cp "$in" "$tmp"
  if [ "$simp" != "0" ]; then
    $G simplify "$tmp" "$tmp" --ratio "$simp" --error 0.001 >/dev/null 2>&1 || echo "[simplify fail] $key (идём без него)"
  fi
  if $G optimize "$tmp" "$out" --compress draco --texture-compress webp >/dev/null 2>&1; then
    ok=$((ok+1)); printf "[ok] %-16s %6.1f → %6.2f МБ  %s\n" "$key" "$(echo "scale=1;$(stat -c%s "$in")/1048576"|bc)" "$(echo "scale=2;$(stat -c%s "$out")/1048576"|bc)" "$dir/"
  else
    fail=$((fail+1)); echo "[DRACO FAIL] $key — пробуем без draco"
    $G optimize "$tmp" "$out" --texture-compress webp >/dev/null 2>&1 && ok=$((ok+1)) || { echo "[FAIL] $key"; fail=$((fail+1)); }
  fi
done

for spec in "${ANIM[@]}"; do
  key="${spec%%:*}"; dir="${spec##*:}"
  in="$SRC/$key.glb"; out="$M/$dir/$key.glb"; tmp="$TMP/$key.glb"
  [ -f "$in" ] || { echo "[нет] $key"; continue; }
  cp "$in" "$tmp"
  if $G optimize "$tmp" "$out" --texture-compress webp >/dev/null 2>&1; then
    ok=$((ok+1)); printf "[ok-anim] %-13s %6.1f → %6.2f МБ  %s\n" "$key" "$(echo "scale=1;$(stat -c%s "$in")/1048576"|bc)" "$(echo "scale=2;$(stat -c%s "$out")/1048576"|bc)" "$dir/"
  else
    fail=$((fail+1)); cp "$in" "$out"; echo "[без сжатия] $key (копия)"
  fi
done

echo "=== итог: ok=$ok fail=$fail ==="
du -sh $M/nature $M/props $M/items $M/fauna $M/buildings $M/vehicles 2>/dev/null
