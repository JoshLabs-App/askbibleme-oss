#!/usr/bin/env node
// 事项 141 独立审查：每人一个全新 claude 会话（不同模型、不同提示词、看不到起草稿的任何推理），只给「人物名 + 所引和合本原文 + 段落」，逐段重判。
// 与起草方不一致（任何一段有问题）→ 整人进待复核，不收。输出 /tmp/figure-ext/audit/<id>.json。
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const MODEL = process.env.AUDIT_MODEL ?? "opus", CONC = Number(process.env.CONC ?? 5);
const skel = new Map(JSON.parse(readFileSync(join(root, "data/figure-cards-skeleton.json"), "utf8")).cards.map((c) => [c.id, c]));
const db = new DatabaseSync(join(root, "data/bible/sqlite/cuv-simp.sqlite"), { readOnly: true });
const ids = new Map([...readFileSync(join(root, "lib/bible/scripture-books.ts"), "utf8").matchAll(/bookId: "(\w+)", bookName: "([^"]+)"/g)].map((m) => [m[2], m[1]]));
const q = db.prepare("SELECT chapter c, verse v, text t FROM verse WHERE book_id=? AND (chapter*1000+verse) BETWEEN ? AND ? ORDER BY chapter,verse");
const scr = (r) => { const m = r.match(/^(.+?) (\d+):(\d+)(?:-(?:(\d+):)?(\d+))?$/); return q.all(ids.get(m[1]), +m[2] * 1000 + +m[3], +(m[4] ?? m[2]) * 1000 + +(m[5] ?? m[3])).map((x) => `${x.c}:${x.v} ${x.t.replace(/〔[^〕]*〕/g, "")}`).join(" "); };
const src = process.env.SRC ?? "/tmp/figure-ext/ok", out = process.env.OUT ?? "/tmp/figure-ext/audit"; mkdirSync(out, { recursive: true });
const files = readdirSync(src).filter((f) => f.endsWith(".json") && !existsSync(join(out, f)));
const call = (pr) => new Promise((res) => { const p = spawn("claude", ["-p", "--model", MODEL, "--tools", ""], { cwd: "/tmp", stdio: ["pipe", "pipe", "pipe"] }); let o = ""; p.stdout.on("data", (d) => (o += d)); p.on("close", () => res(o)); p.on("error", () => res("")); p.stdin.end(pr); });
let n = 0;
const worker = async () => { while (n < files.length) { const f = files[n++]; const life = JSON.parse(readFileSync(join(src, f), "utf8")); const c = skel.get(life.id);
  const pr = `你是独立的圣经校对员，只能依据下面给出的和合本原文判断，不凭记忆、不凭神学常识。人物：「${c.nameZh}」${c.distinguishZh ? `（${c.distinguishZh}，不要与同名者混淆）` : ""}。\n下面是为他写的生平，共 ${life.paras.length} 段，每段附所引经文。逐段判断：\nA 段中每件事是否都能在所引经文里直接读到（不得有经文没写的身份、年龄、结局、因果、动机）；\nB 经文里说的人是否确实是「${c.nameZh}」本人，而不是同名的别人、或只是被提及的人；\nC 引号里的话是否确是经文原话且没有断章取义；\nD 措辞有没有夸大、转折或改变原意。\n输出：每段一行「序号 OK」或「序号 问题：一句话」；最后一行写「总评 通过」或「总评 不通过」。拿不准就写问题，不要放过。\n\n` + life.paras.map((p, i) => `### 第${i + 1}段\n段落：${p.text}\n所引（${p.refs.join("、")}）：${p.refs.map(scr).join(" ")}`).join("\n\n");
  let t = await call(pr); if (!/总评/.test(t)) t = await call(pr);
  const bad = t.split("\n").filter((l) => /^\s*\d+\s+问题/.test(l)); const pass = /总评\s*通过/.test(t) && !bad.length;
  writeFileSync(join(out, f), JSON.stringify({ id: life.id, name: life.nameZh, pass, issues: bad, raw: t })); console.log(n, "/", files.length, life.nameZh, pass ? "通过" : "待复核"); } };
await Promise.all(Array.from({ length: CONC }, worker));
