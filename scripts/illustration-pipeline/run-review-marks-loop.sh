#!/bin/bash
# 常驻：每 10 分钟扫一次 review-marks/，把 JOSHUA 导出的人工反审标记回流到流水线。
#
# 跟本目录其它常驻脚本一样是 while true + sleep 的写法；
# 由 run-review-marks-loop.sh 在后台起，日志写 review-marks-loop.log。
cd /Users/joshua/Desktop/APP/TEMP/AskBible-TEMP/batchall || exit 1
while true; do
  bash watch-review-marks.sh >> review-marks-loop.log 2>&1
  sleep 600
done
