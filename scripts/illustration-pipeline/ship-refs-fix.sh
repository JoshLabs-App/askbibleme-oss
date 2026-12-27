#!/bin/bash
# 等当前上架轮次结束（释放 ship-loop.lock），然后立刻以 MIN_NEW=0 跑一轮，
# 把「refs 以本行文案为准」的更正提交、推送并发布。
# 阈值放 0 是因为这次不是新增图，而是更正已上线条目的图注节范围。
set -u
TEMP=/Users/joshua/Desktop/APP/TEMP/AskBible-TEMP/batchall
cd "$TEMP" || exit 1

# 等锁释放（当前轮次在跑 npm run ship）
for i in $(seq 1 180); do
  if [ ! -d "$TEMP/ship-loop.lock" ]; then break; fi
  sleep 20
done
if [ -d "$TEMP/ship-loop.lock" ]; then
  echo "等锁超时，本轮不跑"
  exit 1
fi
echo "锁已释放，开始跑一轮 MIN_NEW=0 的上架"

MIN_NEW=0 bash run-ship.sh
echo "run-ship.sh 退出码 $?"
