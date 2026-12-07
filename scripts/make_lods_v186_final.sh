#!/usr/bin/env bash
# v186 проход 3 (финальный): упрощение → сразу Draco+WebP сжатие.
# Выяснено: gltf-transform пишет ВАЛИДНЫЙ GLB только когда вход
# и выход — оба .glb (вход .glb → выход .glb.tmp без расширения
# на входе ломал контейнер — на выходе получался голый JSON).
set -e
cd /home/z/my-project
G="bun x @gltf-transform/cli"

mk () { # src dst ratio err
  $G simplify "$1" /tmp/v186_s.glb --ratio "$3" --error "$4" 2>/dev/null | tail -1
  $G optimize /tmp/v186_s.glb "$2" --compress draco --texture-compress webp --texture-size 1024 2>/dev/null | tail -1
}

mk .backup_models/nature/oak_group.glb    public/models/nature/oak_group_lod.glb  0.10 0.02
mk .backup_models/nature/birch_scan.glb   public/models/nature/birch_scan_lod.glb  0.08 0.02
mk public/models/nature/pine_scan_lod.glb public/models/nature/pine_lod2.glb       0.10 0.02
mk .backup_models/nature/bush_scan.glb    public/models/nature/bush_lod3.glb       0.02 0.05

rm -f /tmp/v186_s.glb
echo "=== Контроль ==="
for f in oak_group_lod birch_scan_lod pine_lod2 bush_lod3; do
  p=public/models/nature/$f.glb
  head -c4 "$p" | grep -q "glTF" && echo "OK: $p" || echo "BAD: $p"
done
python3 scripts/count_tris_v185.py \
  public/models/nature/oak_group_lod.glb \
  public/models/nature/birch_scan_lod.glb \
  public/models/nature/pine_lod2.glb \
  public/models/nature/bush_lod3.glb
ls -la public/models/nature/oak_group_lod.glb public/models/nature/birch_scan_lod.glb \
       public/models/nature/pine_lod2.glb public/models/nature/bush_lod3.glb | awk '{print $5, $9}'
