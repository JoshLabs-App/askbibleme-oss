#!/usr/bin/env node
// 反审结果落地（事项 141）：把反审判「错」的段落从 data/figure-ext-lives.json 删掉，删后不足 3 段的人整人转 pending。
// 用法：node scripts/figure-ext/apply-reaudit.mjs <反审 jsonl>...
import { readFileSync, writeFileSync } from "node:fs";
const f = "data/figure-ext-lives.json", d = JSON.parse(readFileSync(f, "utf8"));
const flag = new Map();
for (const file of process.argv.slice(2)) for (const l of readFileSync(file, "utf8").split("\n").filter(Boolean)) {
  const b = JSON.parse(l);
  for (const m of b.raw.matchAll(/^\**\s*(\d+)\s*错/gm)) (flag.get(b.key) ?? flag.set(b.key, new Set()).get(b.key)).add(+m[1] - 1);
}
let cut = 0, moved = 0;
for (const [id, idx] of flag) {
  const i = d.lives.findIndex((x) => x.id === id); if (i < 0) continue;
  const life = d.lives[i], keep = life.paras.filter((_, k) => !idx.has(k)); cut += life.paras.length - keep.length;
  if (keep.length >= 3) life.paras = keep;
  else { d.lives.splice(i, 1); d.pending.push({ id, nameZh: life.nameZh, noteZh: "反审删去有误段落后不足 3 段，待人工复核；不上线", issues: [...idx].map((k) => `第${k + 1}段`), draftParas: life.paras }); moved++; }
}
writeFileSync(f, JSON.stringify(d, null, 1));
console.log(`删 ${cut} 段，转 pending ${moved} 位，剩 ${d.lives.length} 位 / ${d.lives.reduce((n, l) => n + l.paras.length, 0)} 段`);
