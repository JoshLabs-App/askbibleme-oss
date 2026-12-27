#!/bin/bash
# 审阅页更新循环：出图跟上就重建分卷审阅页并传到 R2，JOSHUA 随时打开网址看最新
cd /Users/joshua/Desktop/APP/TEMP/AskBible-TEMP/batchall
while true; do
  node make-review.mjs >> review-loop.log 2>&1
  node upload-review.mjs >> review-loop.log 2>&1
  sleep 900
done
