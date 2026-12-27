#!/usr/bin/env node
// 用 `claude -p`（每批一个全新会话、不带工具、只给经文）逐处判读。用法：node run.mjs A|B [并发数]
// 两遍各自独立：A 与 B 提示词、上下文宽度、批次划分、候选顺序都不同；B 的会话看不到 A 的任何结论。
import { callModel, via } from "./llm.mjs";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
const pass = process.argv[2]; const conc = Number(process.argv[3] ?? 4); const BATCH = 20;
if (!["A", "B"].includes(pass)) throw new Error("A|B");
const outFile = `/tmp/figure-claude-${pass}.jsonl`;
let tasks = JSON.parse(readFileSync("/tmp/figure-claude-tasks.json", "utf8"));
if (pass === "B") tasks = tasks.slice().reverse();
const done = new Set(existsSync(outFile) ? readFileSync(outFile, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l).key) : []);
tasks = tasks.filter((t) => !done.has(t.key));
const batches = []; for (let i = 0; i < tasks.length; i += BATCH) batches.push(tasks.slice(i, i + BATCH));
const L = "abcdefgh";
const head = pass === "A"
  ? "你是圣经人名审查者。只依据下面给出的和合本经文（含前后节）判断，不要用经文以外的名册、传统或记忆来替经文补内容。\n对每一条，判断经文这一处的「名字」指的是哪一个候选；若指支派、民族、国家、地区、城邑、泛指的子孙、或候选里都没有，选 z；若经文依据不足、确有两可，选 u——宁可选 u，也不要猜。\n输出：每条一行，格式「序号 字母 理由」，理由不超过 15 字，不要输出别的文字。"
  : "任务：给和合本经文里的人名定身份。你只能凭下列经文本身（含上下文）下判断，不要引用任何外部名册或旧有结论。\n每条给出一处经文、经文里出现的名字、几个候选（候选说明只是线索，经文与说明不符时以经文为准）。选出这个名字在此处指的候选字母；如果它是支派、民族、国家、地区、城邑或泛指后裔等集体用法，或候选都不对，答 z；如果读完上下文仍无法确定，答 u。拿不准就答 u。\n只输出若干行：「序号 字母 简短依据」。";
const build = (b) => head + "\n\n" + b.map((t, i) => {
  const cands = pass === "B" ? t.cands.slice().reverse() : t.cands;
  const ctx = pass === "A" ? [t.ctx.m2, t.ctx.m1, "【本节】" + t.ctx.cur, t.ctx.p1, t.ctx.p2] : [t.ctx.m1, "【本节】" + t.ctx.cur, t.ctx.p1];
  return `### ${i + 1}  ${t.ref}  名字：「${t.name}」\n经文：${ctx.filter(Boolean).join(" ")}\n候选：${cands.map((c, k) => `${L[k]}=${c.label}`).join("；")}；z=不是个人（集体/地区/其他）；u=无法确定`;
}).join("\n\n");
const parse = (b, text) => {
  const res = []; const got = new Map();
  for (const line of text.split("\n")) { const m = line.match(/^\s*(\d+)[\s、.:：]+([a-hzu])\b\s*(.*)$/i); if (m) got.set(+m[1], [m[2].toLowerCase(), m[3].trim()]); }
  b.forEach((t, i) => {
    const g = got.get(i + 1); if (!g) return;
    const cands = pass === "B" ? t.cands.slice().reverse() : t.cands;
    const k = L.indexOf(g[0]);
    const ans = g[0] === "z" ? "Z" : g[0] === "u" ? "U" : k >= 0 && cands[k] ? cands[k].id : null;
    if (ans) res.push({ key: t.key, ans, why: g[1].slice(0, 40) });
  });
  return res;
};
const call = (prompt) => callModel(prompt, "sonnet"); // Claude 不可用时自动回退并告警（llm.mjs）
let next = 0, ok = 0, fail = 0;
const worker = async () => {
  while (next < batches.length) {
    const b = batches[next++];
    let res = parse(b, await call(build(b)));
    if (res.length < b.length) { const miss = b.filter((t) => !res.find((r) => r.key === t.key)); res = res.concat(parse(miss, await call(build(miss)))); }
    for (const r of res) appendFileSync(outFile, JSON.stringify(r) + "\n");
    ok += res.length; fail += b.length - res.length;
    console.log(`${pass} 批 ${next}/${batches.length} 累计判出 ${ok} 缺 ${fail}`);
  }
};
await Promise.all(Array.from({ length: conc }, worker));
console.log(`判读来源 ${JSON.stringify(via)}；缺判 ${fail}${Object.keys(via).some((k) => k !== "claude") ? "（有批次不是 Claude 判的，复核报告里要写明）" : ""}`);
