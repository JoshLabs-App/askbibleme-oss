#!/usr/bin/env node
// 反审判有错的人名卡 → data/figure-ext-cards-reaudit-drop.json（不改 figure-ext-cards.json 源文件，公开数据生成时剔除）。
// 用法：node scripts/figure-ext/apply-reaudit-cards.mjs <反审 jsonl>
import { readFileSync, writeFileSync } from "node:fs";
const dropped = [];
for (const l of readFileSync(process.argv[2], "utf8").split("\n").filter(Boolean)) {
  const b = JSON.parse(l); const hit = b.raw.split("\n").filter((x) => /^\**\s*(甲|乙|亲\d+)\s*错/.test(x));
  if (hit.length) dropped.push({ id: b.key, nameZh: b.name, issues: hit.map((x) => x.slice(0, 200)) });
}
writeFileSync("data/figure-ext-cards-reaudit-drop.json", JSON.stringify({ schema: "figure-ext-cards-reaudit-drop-v1", noteZh: "上线前全量反审（新开 opus 会话只读经文）判有错的人名卡，不上线", dropped }, null, 1) + "\n");
console.log(`剔除 ${dropped.length} 张`);
