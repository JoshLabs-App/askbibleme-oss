#!/bin/bash
# 批量写场景文案：断点续跑，scenes.jsonl 追加
cd /Users/joshua/Desktop/APP/TEMP/AskBible-TEMP/batchall
while true; do
  node gen-scenes.mjs >> run-scenes.log 2>&1
  # 跑完一轮（全部成功或无待办）就退出
  remaining=$(node -e "
    const fs=require('fs');
    const rows=require('./chapters.json');
    const done=new Set();
    if(fs.existsSync('scenes.jsonl')) for(const l of fs.readFileSync('scenes.jsonl','utf8').split('\n')){if(!l.trim())continue;try{const r=JSON.parse(l);done.add(r.book+':'+r.chapter);}catch{}}
    console.log(rows.filter(r=>r.book!=='GEN'&&!done.has(r.book+':'+r.chapter)).length);
  ")
  echo "[$(date '+%H:%M:%S')] 本轮结束，剩余 $remaining 章" >> run-scenes.log
  [ "$remaining" = "0" ] && { echo "[$(date '+%H:%M:%S')] 全部完成" >> run-scenes.log; break; }
  # 失败章重试一轮，最多 3 轮
  n=$(grep -c "^✗" run-scenes.log 2>/dev/null || echo 0)
  [ "$n" -ge 3 ] && { echo "失败过多，停止" >> run-scenes.log; break; }
done
