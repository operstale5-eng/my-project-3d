#!/bin/bash
# v185 «ФПС»: децимация тяжёлых массовых ассетов (кусты/камни/пни)
# массовая рассадка требует меньше треугольников; полные сканы
# остаются героями (редкие одиночные экземпляры).
set -euo pipefail
cd /home/z/my-project
N=public/models/nature
GT="bunx --bun @gltf-transform/cli"

decimate() { # in.glb out.glb ratio
  local in="$1" out="$2" ratio="$3"
  local tmp="/tmp/$(basename "$out")"
  $GT weld "$in" "$tmp"
  $GT simplify "$tmp" "$tmp" --ratio "$ratio" --error 0.001
  $GT draco "$tmp" "$out"
  echo "  -> $out $(du -h "$out" | cut -f1)"
}

echo "bush_scan_lod (57К) -> bush_lod2 ~20К"
decimate $N/bush_scan_lod.glb $N/bush_lod2.glb 0.35
echo "rock_moss_set (61К) -> rock_moss_lod ~15К"
decimate $N/rock_moss_set.glb $N/rock_moss_lod.glb 0.25
echo "rock_moss_set2 (55К) -> rock_moss2_lod ~14К"
decimate $N/rock_moss_set2.glb $N/rock_moss2_lod.glb 0.25
echo "stones_set (62К) -> stones_lod ~15К"
decimate $N/stones_set.glb $N/stones_lod.glb 0.25
echo "tree_stump (39К) -> stump_lod ~15К"
decimate $N/tree_stump.glb $N/stump_lod.glb 0.4
echo "tree_stump2 (54К) -> stump2_lod ~16К"
decimate $N/tree_stump2.glb $N/stump2_lod.glb 0.3
echo "ГОТОВО"
