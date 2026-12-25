#!/usr/bin/env bash
# v173.1 ВОССТАНОВЛЕНИЕ: перекачать nature-GLB с Objaverse-HF
# (песочница перезапустилась, незакоммиченные GLB стёрлись).
# Все пути проверены в прошлой сессии (uid из Sketchfab совпадают).
set -u
UA="Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36"
DIR=/home/z/my-project/public/models/nature
mkdir -p "$DIR"
cd "$DIR"

# ключ → путь в датасете allenai/objaverse
declare -A FILES=(
  [oak_scan.glb]=glbs/000-016/e97c98ab3ed0466f8ea08e479472e948.glb
  [oak_group.glb]=glbs/000-001/d841c3bcc5324daebee50f45619e05fc.glb
  [pine_scan.glb]=glbs/000-159/d0937b7682e74e359a7b00dbc73d03b7.glb
  [birch_scan.glb]=glbs/000-016/de6263e5400b4a52a795decf84f06575.glb
  [tree_scan.glb]=glbs/000-019/5f669cbd4a624c648e1bbc1598086a60.glb
  [birch_twist.glb]=glbs/000-062/6fdbf160d2ee4e058da7b16d4443f33c.glb
  [oak_wind.glb]=glbs/000-106/d96cc41d54124d28aa78b559e7c26882.glb
  [blossom_wind.glb]=glbs/000-142/7c256555f2b04315bd301fd42b19be50.glb
  [bush_scan.glb]=glbs/000-091/8db54bf299954daa9ee29b233e923672.glb
  [grass_scan.glb]=glbs/000-082/e58b89ba5b5047338210dbcf730f7b05.glb
  [grass_anim.glb]=glbs/000-103/2696dcbc6b3c40a680f13b681f7ea64c.glb
  [grass_yard.glb]=glbs/000-046/3a67e76decc849c694c228eb590a9902.glb
)

pids=()
for name in "${!FILES[@]}"; do
  [ -s "$name" ] && head -c 4 "$name" | grep -q glTF && continue
  ( curl -s -L -m 600 -A "$UA" \
      "https://huggingface.co/datasets/allenai/objaverse/resolve/main/${FILES[$name]}" \
      -o "$name.part" && mv "$name.part" "$name" ) &
  pids+=($!)
done
for p in "${pids[@]}"; do wait "$p"; done

echo "— итог:"
ok=0; bad=0
for name in "${!FILES[@]}"; do
  if [ -s "$name" ] && head -c 4 "$name" | grep -q glTF; then
    ok=$((ok+1)); echo "  OK  $name $(du -m "$name" | cut -f1)МБ"
  else
    bad=$((bad+1)); echo "  FAIL $name"; rm -f "$name" "$name.part"
  fi
done
echo "OK=$ok FAIL=$bad"
du -sm "$DIR"
