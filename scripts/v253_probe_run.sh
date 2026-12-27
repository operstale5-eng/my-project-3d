#!/usr/bin/env bash
# v253: прогон headless-зонда с временно остановленным dev-сервером Next
# (он держит ~1,2 ГБ из 4 ГБ песочницы, Chrome-рендерер игры падал по OOM
# на 1,45 ГБ). После прогона — в любом случае — dev-сервер поднимается
# снова той же командой (bun run dev). Использование: scripts/v253_probe_run.sh
set -u
cd /home/z/my-project
MODE="${1:-all}"
PIDS=$(pgrep -f "bun run dev|next dev -p 3000|next-server|\.next/dev/build/postcss" | tr '\n' ' ')
echo "останавливаю dev-сервер: $PIDS"
[ -n "$PIDS" ] && kill $PIDS 2>/dev/null
sleep 3
[ -n "$PIDS" ] && kill -9 $PIDS 2>/dev/null
sleep 1
free -m | sed -n 2p
restart_dev() {
  echo "поднимаю dev-сервер"
  if ! pgrep -f "next dev -p 3000" >/dev/null; then
    nohup bun run dev >/dev/null 2>&1 &
  fi
}
trap restart_dev EXIT
# монитор RSS процессов Chrome (рендерер / GPU-процесс) — кто растёт до OOM
( while true; do
    date +%T
    ps -eo pid,rss,args | grep chrome-headless | grep -v grep | sed -E 's/ +/ /g' | awk '{ t = ($0 ~ /--type=gpu-process/) ? "GPU" : (($0 ~ /--type=renderer/) ? "REN" : "BRO"); print t, $1, int($2 / 1024) " МБ" }'
    sleep 3
  done ) > /tmp/v253_rss.log 2>&1 &
MON=$!
MODE="$MODE" timeout 590 node scripts/v253_probe.mjs > /tmp/v253_probe_run.log 2>&1
echo "probe exit $?"
kill $MON 2>/dev/null
echo "пик RSS по типам:"; awk '/^(GPU|REN|BRO) / { if ($3 + 0 > m[$1]) m[$1] = $3 + 0 } END { for (k in m) print "  " k, m[k], "МБ" }' /tmp/v253_rss.log
free -m | sed -n 2p
restart_dev
trap - EXIT
sleep 8
pgrep -f "next dev -p 3000" >/dev/null && echo "dev-сервер поднят" || echo "ВНИМАНИЕ: dev-сервер НЕ поднялся"
