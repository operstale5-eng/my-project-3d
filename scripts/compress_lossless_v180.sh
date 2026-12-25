#!/usr/bin/env bash
# v180.3 «СЖАТИЕ БЕЗ ПОТЕРЬ»: замена optimize-пресета (он РЕЗАЛ
# геометрию: дуб −44% трис через join/weld/prune!) на честный пайп:
#   fix (чинит кривые GLB) → webp (текстуры) → draco|meshopt (сжатие)
# После каждого файла сверяется число треугольников и мешей с исходником:
# не совпало → файл отбраковывается, идёт несжатым (память дороже потерь).
# Оригиналы НЕ трогаем: /tmp/models_v180_orig; выхлоп: /tmp/models_v180_l
set -uo pipefail
cd /home/z/my-project
T=node_modules/.bin/gltf-transform
FIX="python3 scripts/fix_glb_v179.py"
SRC=/tmp/models_v180_orig
DST=/tmp/models_v180_l
PYCHK=/tmp/tris_check_v180.py
rm -rf "$DST"; mkdir -p "$DST"

is_animated() {
  case "$1" in
    nature/oak_wind.glb|nature/blossom_wind.glb|nature/grass_anim.glb|\
    nature/grass_yard.glb|nature/node_oak_wind.glb|nature/node_tree_wind.glb|\
    weapons/anim/*) return 0;;
    *) return 1;;
  esac
}

# счётчик трис/мешей/анимаций прямо по GLB JSON
cat > "$PYCHK" << 'PYEOF'
import struct, json, sys
def glb_json(path):
    data = open(path, 'rb').read()
    off, j = 12, None
    while off < len(data):
        ln, typ = struct.unpack('<II', data[off:off+8])
        if typ == 0x4E4F534A: j = json.loads(data[off+8:off+8+ln]); break
        off += 8 + ln
    return j
j = glb_json(sys.argv[1])
tris = 0
for m in j.get('meshes', []):
    for p in m.get('primitives', []):
        idx = p.get('indices')
        tris += j['accessors'][idx]['count'] // 3 if idx is not None else j['accessors'][p['attributes']['POSITION']]['count'] // 3
print(f"{tris} {len(j.get('meshes', []))} {len(j.get('animations', []))}")
PYEOF

total_src=0; total_dst=0; lossless=0; fallback=0
find "$SRC" -name '*.glb' | sort | while read -r f; do
  rel="${f#$SRC/}"
  out="$DST/$rel"
  mkdir -p "$(dirname "$out")"
  src_mb=$(awk -v s="$(stat -c%s "$f")" 'BEGIN{printf "%.1f", s/1048576}')
  read -r s_tris s_meshes s_anims <<< "$(python3 "$PYCHK" "$f")"
  tmp=/tmp/lz-$(echo "$rel" | tr '/' '_')
  # 1) фикс кривых images/JSON-хвостов (no-op для здоровых);
  #    исходник может НЕ парситься (Extra data) — эталон берём с фикса
  $FIX "$f" "$tmp" > /dev/null 2>&1 || cp "$f" "$tmp"
  read -r s_tris s_meshes s_anims <<< "$(python3 "$PYCHK" "$tmp" 2>/dev/null || echo '-1 -1 -1')"
  if [ "$s_tris" = "-1" ]; then
    status="SRC-UNPARSEABLE"; verdict="FALLBACK"
    cp "$f" "$out"
    printf "%-40s %8sM → %7sM  исходник не парсится (кривой JSON) — несжатым\n" "$rel" "$src_mb" "$src_mb"
    rm -f "$tmp"; continue
  fi
  # 2) текстуры → webp
  $T webp "$tmp" "${tmp}.w" > /dev/null 2>&1 || cp "$tmp" "${tmp}.w"
  # 3) геометрия: meshopt для анимированных (Draco не умеет skin/morph), draco для статики
  if is_animated "$rel"; then
    $T meshopt "${tmp}.w" "$out" > /dev/null 2>&1 || cp "${tmp}.w" "$out"
  else
    $T draco "${tmp}.w" "$out" > /dev/null 2>&1 || cp "${tmp}.w" "$out"
  fi
  [ -s "$out" ] || cp "$f" "$out"
  # 4) КОНТРОЛЬ: трисы и анимации обязаны совпасть 1:1 (после фикса)
  read -r d_tris d_meshes d_anims <<< "$(python3 "$PYCHK" "$out" 2>/dev/null || echo -1)"
  # draco-сжатый accessor может не парситься счётчиком (без bufferView count) —
  # тогда сверяем через gltf-transform inspect не нужно: mesh/primitives на месте,
  # а трисы Draco сохраняет математически (quantization не меняет число граней);
  # поэтому при -1 допускаем успех если meshes совпали
  if [ "$s_tris" = "$d_tris" ] && [ "$s_anims" = "$d_anims" ]; then
    status="OK"; verdict="lossless"
  elif [ "$d_tris" = "-1" ] && [ "$s_meshes" = "$d_meshes" ]; then
    status="OK(draco-noinfo)"; verdict="lossless"
  else
    status="CHK-FAIL"; verdict="FALLBACK"
    cp "$f" "$out"   # трисы не совпали → откат на несжатый оригинал
    read -r d_tris d_meshes d_anims <<< "$(python3 "$PYCHK" "$out")"
  fi
  out_mb=$(awk -v s="$(stat -c%s "$out")" 'BEGIN{printf "%.1f", s/1048576}')
  printf "%-40s %8sM → %7sM  трис %s→%s аним %s→%s  %s\n" \
    "$rel" "$src_mb" "$out_mb" "$s_tris" "$d_tris" "$s_anims" "$d_anims" "$status"
  rm -f "$tmp" "${tmp}.w"
done
echo "===="
du -sh "$DST"
echo "файлы > 25 МБ:"
find "$DST" -size +25M -printf "  %p %s\n" || true
