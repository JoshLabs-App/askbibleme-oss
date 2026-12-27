#!/bin/bash
# 上架循环：每 30 分钟跑一轮 run-ship.sh（它自己判断有没有新增、够不够阈值）
cd /Users/joshua/Desktop/APP/TEMP/AskBible-TEMP/batchall
while true; do
  bash run-ship.sh
  sleep 1800
done
