#!/bin/bash
# v185 «ЛИМИТ СТЕЙДЖА 200МБ»: weapons/anim раздут несжатыми GLB
# (uzi_fps/aug по 17.8МБ — восстановлены из снапшота v183r в
# ДО-компрессионном виде). Прогон meshopt (как pipeline v179 для
# анимаций: драко не умеет morph/skin).
set -uo pipefail
cd /home/z/my-project
GT="bunx --bun @gltf-transform/cli"
cd public/models/weapons/anim
for f in *.glb; do
  sz=$(stat -c%s "$f")
  if [ "$sz" -le 1048576 ]; then continue; fi
  echo "→ $f ($(echo "scale=1; $sz/1048576" | bc)МБ)"
  $GT meshopt "$f" "/tmp/anim_c.glb" 2>&1 | grep -E "^info" | tail -1 || true
  if [ -s /tmp/anim_c.glb ]; then
    mv /tmp/anim_c.glb "$f"
  else
    echo "  !! meshopt упал — оставляем как есть"
  fi
done
echo "--- итог ---"
du -sh .
