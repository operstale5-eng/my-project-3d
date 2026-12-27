#!/usr/bin/env bash
# v179-DEPLOY: фикс + сжатие ВСЕХ моделей в stage.
# Этапы на каждый GLB:
#   1) fix_glb_v179.py — починка кривых images (1×1 PNG) и JSON-хвостов;
#   2) gltf-transform optimize:
#      анимированные → MESHOPT (Draco не умеет morph/skin),
#      статичные     → DRACO;
#      текстуры → WebP ≤2048;
#   3) если optimize упал и после фикса — несжатая копия (игра грузит).
# FBX (Swat, anims) и прочее не трогаем.
set -uo pipefail
cd /home/z/my-project

SRC=public/models
STAGE=.zcode-site/stage/public/models
T=scripts/gltf-tools/node_modules/.bin/gltf-transform
FIX="python3 scripts/fix_glb_v179.py"
mkdir -p "$STAGE"

is_animated() {
  case "$1" in
    nature/oak_wind.glb|nature/blossom_wind.glb|nature/grass_anim.glb|\
    nature/grass_yard.glb|nature/node_oak_wind.glb|nature/node_tree_wind.glb|\
    weapons/anim/*) return 0;;
    *) return 1;;
  esac
}

find "$SRC" -name '*.glb' ! -name '*_test.glb' | sort | while read -r f; do
  rel="${f#$SRC/}"
  out="$STAGE/$rel"
  mkdir -p "$(dirname "$out")"
  src_mb=$(awk -v s="$(stat -c%s "$f")" 'BEGIN{printf "%.1f", s/1048576}')
  tmp=/tmp/gltf-fix-$(echo "$rel" | tr '/' '_')
  # 1) фикс (безопасен и для здоровых файлов)
  if ! $FIX "$f" "$tmp" > /dev/null 2>&1; then
    cp "$f" "$tmp"
  fi
  # 2) сжатие
  if is_animated "$rel"; then
    "$T" optimize "$tmp" "$out" --compress meshopt --texture-compress webp \
      --texture-size 2048 > /dev/null 2>&1 || \
    "$T" optimize "$tmp" "$out" --compress meshopt > /dev/null 2>&1 || cp "$f" "$out"
  else
    "$T" optimize "$tmp" "$out" --compress draco --texture-compress webp \
      --texture-size 2048 > /dev/null 2>&1 || \
    "$T" optimize "$tmp" "$out" --compress draco > /dev/null 2>&1 || cp "$f" "$out"
  fi
  [ -s "$out" ] || cp "$f" "$out"
  out_mb=$(awk -v s="$(stat -c%s "$out")" 'BEGIN{printf "%.1f", s/1048576}')
  printf "%-44s %8sM → %7sM\n" "$rel" "$src_mb" "$out_mb"
  rm -f "$tmp"
done
echo "===="
du -sh "$STAGE"
echo "файлы > 25 МБ:"
find "$STAGE" -size +25M -printf "  %p %s\n" || true
