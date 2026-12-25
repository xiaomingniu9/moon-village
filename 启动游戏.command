#!/bin/zsh
set -eu
cd "${0:A:h}"
dir="$PWD/.rooms/parallel"
label=local.moonvillage.parallel
node="$(command -v node || true)"
if [[ -z "$node" ]]; then
 echo "请先安装 Node.js 22 或更新版本：https://nodejs.org"
 exit 1
fi
mkdir -p "$dir"
chmod 700 .rooms "$dir"
if ! launchctl list "$label" >/dev/null 2>&1; then
 launchctl submit -l "$label" -o "$dir/server.log" -e "$dir/error.log" -- /usr/bin/env PORT=8788 ROOM_DIR=.rooms/parallel "$node" "$PWD/host.js"
fi
for i in {1..25}; do
 if curl --silent --fail --max-time 1 http://127.0.0.1:8788/ >/dev/null; then
   if [[ "${1:-}" != "--background" ]]; then open http://127.0.0.1:8788/; fi
   exit 0
 fi
 sleep 0.4
done
echo "未能启动，请检查 .rooms/parallel/error.log"
exit 1
