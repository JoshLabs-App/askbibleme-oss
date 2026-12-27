#!/usr/bin/env node
// 亲属核对：每批开全新 `claude -p` 会话（无工具，只给经文）。用法：node run.mjs A|B [并发]
// A、B 提示词、上下文宽度、批次划分、顺序、问法（A 问「是否成立」，B 问「经文怎么说这两人关系」再对比）都不同。
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
const pass = process.argv[2], conc = Number(process.argv[3] ?? 4), BATCH = pass === "A" ? 20 : 15;
if (!["A", "B", "C"].includes(pass)) throw new Error("A|B|C");
const out = `/tmp/figext/${pass}.jsonl`;
let tasks = JSON.parse(readFileSync(pass === "C" ? "/tmp/figext/tasksC.json" : "/tmp/figext/tasks.json", "utf8"));
if (pass === "B") tasks.reverse();
const done = new Set(existsSync(out) ? readFileSync(out, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l).key) : []);
tasks = tasks.filter((t) => !done.has(t.key));
const batches = []; for (let i = 0; i < tasks.length; i += BATCH) batches.push(tasks.slice(i, i + BATCH));
const relSent = (t) => `「${t.rName}」是「${t.pName}」的${t.word}`;
const head = pass === "C"
  ? "你是终审。逐条核对一个亲属断言是否被所给和合本经文（前后各两节）直接写明。要求严格：必须是经文字面写出这两人的这种关系（如「甲生乙」「乙是甲的儿子」「甲娶乙为妻」），人名须确指同一个人；仅靠推测、或经文里同名的是别人、或辈分/性别不符，一律不是。写明=Y；没写明或不符=N；无法确定=U。\n输出：每条一行「序号 Y|N|U 理由（15 字内）」，不要别的。"
  : pass === "A"
  ? "你是圣经审查者。只依据下面的和合本经文（含前后一节）判断，不要用经文以外的记忆或传统补内容。\n每条给一个断言，问：这几节经文本身是否明确写出该亲属关系？明确写出=Y；经文没有写、写的是别的关系、或人名可能指别人=N；读不准=U。宁可 N/U，不要猜。\n输出：每条一行「序号 Y|N|U 理由（15 字内）」，不要输出别的。"
  : "任务：核对亲属关系断言。只凭给出的和合本经文，不引用外部名册。先在心里找出经文里这两个名字之间写明的关系，再与断言比对：完全相符答 Y；经文没写明或关系不同（如把父亲写成祖父、把兄弟写成父子、性别或辈分不符）答 N；无法确定答 U。拿不准一律 U。\n只输出若干行：「序号 Y|N|U 依据」。";
const build = (b) => head + "\n\n" + b.map((t, i) => {
  const ctx = pass === "C" ? [t.ctx.m2, t.ctx.m1, "【本节】" + t.ctx.cur, t.ctx.p1, t.ctx.p2] : pass === "A" ? [t.ctx.m1, "【本节】" + t.ctx.cur, t.ctx.p1] : ["【本节】" + t.ctx.cur];
  return `### ${i + 1}  ${t.ref}\n经文：${ctx.filter(Boolean).join(" ")}\n断言：${relSent(t)}`;
}).join("\n\n");
const parse = (b, txt) => {
  const got = new Map();
  for (const line of txt.split("\n")) { const m = line.match(/^\s*#*\s*(\d+)[\s、.:：]+([YNU])\b\s*(.*)$/i); if (m) got.set(+m[1], [m[2].toUpperCase(), m[3].trim()]); }
  return b.flatMap((t, i) => (got.has(i + 1) ? [{ key: t.key, ans: got.get(i + 1)[0], why: got.get(i + 1)[1].slice(0, 40) }] : []));
};
const call = (prompt) => new Promise((res) => {
  const p = spawn("claude", ["-p", "--model", "sonnet", "--tools", ""], { cwd: "/tmp", stdio: ["pipe", "pipe", "pipe"] });
  let o = ""; p.stdout.on("data", (d) => (o += d)); p.on("close", () => res(o)); p.on("error", () => res(""));
  p.stdin.end(prompt);
});
let next = 0, ok = 0, fail = 0;
const worker = async () => {
  while (next < batches.length) {
    const b = batches[next++];
    let r = parse(b, await call(build(b)));
    if (r.length < b.length) { const miss = b.filter((t) => !r.find((x) => x.key === t.key)); r = r.concat(parse(miss, await call(build(miss)))); }
    for (const x of r) appendFileSync(out, JSON.stringify(x) + "\n");
    ok += r.length; fail += b.length - r.length;
    console.log(`${pass} 批 ${next}/${batches.length} 判出 ${ok} 缺 ${fail}`);
  }
};
await Promise.all(Array.from({ length: conc }, worker));
