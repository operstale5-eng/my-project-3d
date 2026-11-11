#!/bin/bash
# v71_audit.sh — батарея live-регрессий для баг-аудита v71
SUM=/tmp/v71_battery.log
echo "=== БАТАРЕЯ v71: $(date +%H:%M:%S) ===" > $SUM
for t in v59 v60 v61 v62 v63 v64 v65 v66 v67 v68; do
  s=$(date +%s)
  timeout 300 node scripts/${t}_live.js > /tmp/v71_${t}.out 2>&1
  rc=$?
  e=$(( $(date +%s) - s ))
  it=$(grep -a "ИТОГ" /tmp/v71_${t}.out 2>/dev/null | tail -1)
  fl=$(grep -a "^FAIL" /tmp/v71_${t}.out 2>/dev/null | head -4)
  [ -z "$it" ] && it="(нет итога, rc=$rc)"
  echo "[$t] ${e}s $it" >> $SUM
  [ -n "$fl" ] && echo "  FAILs: $fl" >> $SUM
done
echo "=== КОНЕЦ $(date +%H:%M:%S) ===" >> $SUM
