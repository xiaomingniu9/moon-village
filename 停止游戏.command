#!/bin/zsh
cd "${0:A:h}"
for label in local.moonvillage.parallel local.moonvillage.party; do
 if launchctl list "$label" >/dev/null 2>&1; then
   launchctl remove "$label" || exit 1
 fi
done
echo "游戏服务和临时外网入口已关闭"
