#!/usr/bin/env node
// 生平段落独立审读：每批一个新开 Claude 会话（不带工具），只给「段落 + 所引和合本原文」，问段落有没有经文里没有的内容、人物是否对得上。
// 输出 /tmp/figure-lives-audit.jsonl：每段 OK 或 问题说明。只作审查线索，改不改由人看。
import { spawn } from "node:child_process";
import { appendFileSync, readFileSync, existsSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const lives = JSON.parse(readFileSync(join(root, "data/figure-lives.json"), "utf8")).lives;
const db = new DatabaseSync(join(root, "data/bible/sqlite/cuv-simp.sqlite"), { readOnly: true });
const ids = new Map([...readFileSync(join(root, "lib/bible/scripture-books.ts"), "utf8").matchAll(/bookId: "(\w+)", bookName: "([^"]+)"/g)].map((m) => [m[2], m[1]]));
const q = db.prepare("SELECT verse v, text t FROM verse WHERE book_id=? AND (chapter*1000+verse) BETWEEN ? AND ? ORDER BY chapter,verse");
const verseText = (r) => { const m = r.match(/^(.+?) (\d+):(\d+)(?:-(?:(\d+):)?(\d+))?$/); return q.all(ids.get(m[1]), +m[2] * 1000 + +m[3], +(m[4] ?? m[2]) * 1000 + +(m[5] ?? m[3])).map((x) => x.t.replace(/〔[^〕]*〕/g, "")).join(""); };
const out = "/tmp/figure-lives-audit.jsonl"; if (!existsSync(out)) writeFileSync(out, "");
const done = new Set(readFileSync(out, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l).k));
const items = lives.flatMap((l) => l.paras.map((p, i) => ({ k: `${l.id}#${i + 1}`, name: l.nameZh, refs: p.refs, text: p.text, scr: p.refs.map((r) => `${r}：${verseText(r)}`).join(" ") }))).filter((x) => !done.has(x.k));
const B = 14, batches = []; for (let i = 0; i < items.length; i += B) batches.push(items.slice(i, i + B));
import { callModel } from "./llm.mjs";
const call = (pr) => callModel(pr, "sonnet");
let n = 0;
const worker = async () => { while (n < batches.length) { const b = batches[n++];
  const pr = `你是严格的圣经校对员。下面每条是某人物「生平」里的一段话，以及它所引的和合本原文。逐条检查：1 这段话说的每件事是否都有原文依据；2 这段话说的人物是否确实就是「人物」本人（有没有把别人的事安到他身上）；3 有没有夸大、改变意思或补充原文没有的内容。\n输出：每条一行「序号 OK」或「序号 问题：一句话说明」，只在确有问题时才写问题，不要为挑错而挑错。\n\n` + b.map((x, i) => `### ${i + 1}  人物：${x.name}\n段落：${x.text}\n原文：${x.scr}`).join("\n\n");
  const t = await call(pr); const got = new Map();
  for (const l of t.split("\n")) { const m = l.match(/^\s*(\d+)\s+(OK|问题[:：]?\s*(.*))/); if (m) got.set(+m[1], m[3] ?? "OK"); }
  b.forEach((x, i) => appendFileSync(out, JSON.stringify({ k: x.k, name: x.name, text: x.text, v: got.has(i + 1) ? (got.get(i + 1) === "OK" ? "OK" : got.get(i + 1)) : "未返回" }) + "\n"));
  console.log("批", n, "/", batches.length); } };
await Promise.all(Array.from({ length: 4 }, worker));
