#!/usr/bin/env node
// 合并 Claude 两遍独立判读：只收 A、B 一致且都不是「无法确定」的；其余留在待复核。
// 输出 data/figure-claude-review.json（两遍原始答案，供日后抽查）与 data/figure-adjudication-claude.json（并入待复核扣除）。
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const rd = (f) => Object.fromEntries(readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => { const o = JSON.parse(l); return [o.key, o.ans]; }));
const A = rd("/tmp/figure-claude-A.jsonl"), B = rd("/tmp/figure-claude-B.jsonl");
const tasks = JSON.parse(readFileSync("/tmp/figure-claude-tasks.json", "utf8"));
const Y = [], N = []; const st = { tasks: tasks.length, agree: 0, disagree: 0, bothU: 0, oneU: 0, missing: 0 };
const dis = [];
for (const t of tasks) {
  const a = A[t.key], b = B[t.key];
  if (!a || !b) { st.missing++; continue; }
  if (a === "U" && b === "U") { st.bothU++; continue; }
  if (a === "U" || b === "U") { st.oneU++; continue; }
  if (a !== b) { st.disagree++; dis.push(t.key); continue; }
  st.agree++;
  for (const e of t.entries) { const id = e.split(":")[1]; (a === id ? Y : N).push(e); }
}
writeFileSync(join(root, "data/figure-claude-review.json"), JSON.stringify({ schema: "figure-claude-review-v1", noteZh: "待复核逐处判读：两个互不相通的新开 Claude 会话（模型 sonnet，不带工具，只读和合本经文及上下文）各判一遍；A、B 提示词、上下文宽度、批次、候选顺序都不同。答案：候选编号 / Z=集体或其他用法 / U=无法确定。只有两遍一致的才并入 figure-adjudication-claude.json。两遍用同一个模型，相同的盲点不会被互相发现；不是人工复核。", stats: st, A, B }));
writeFileSync(join(root, "data/figure-adjudication-claude.json"), JSON.stringify({ schema: "figure-adjudication-claude-v1", noteZh: "Claude 两遍独立判读一致的条目。Y=这处的名字就是该条目的个人；N=不是（集体/地区/另一个同名者）。不是人工复核。", stats: st, groups: { "claude-AB": { r: 2, Y, N } } }));
console.log(st, "Y", Y.length, "N", N.length);
