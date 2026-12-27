#!/usr/bin/env node
// 事项 141 反审（上线前抽样复判）：从生平 97 位、人名卡 2096 张各按固定种子抽约 10%，每个样本开全新 `claude -p` 会话（无工具，只给经文），
// 与起草、审查用的会话、提示词都不同。任何一个样本判「有问题」→ 整批回炉。用法：node scripts/figure-ext/reaudit.mjs lives|cards [并发]
// 结果 /tmp/figure-ext/reaudit/<kind>.jsonl，汇总 docs/verification/2026-12-23-figure-ext-reaudit.md 由人写。
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const kind = process.argv[2], conc = Number(process.argv[3] ?? 5);
if (!["lives", "cards"].includes(kind)) throw new Error("lives|cards");
const MODEL = process.env.REAUDIT_MODEL ?? (kind === "lives" ? "sonnet" : "opus");
const FULL = !!process.env.FULL; // 抽样出错整批回炉时：全量再判一遍
const out = `/tmp/figure-ext/reaudit/${kind}${FULL ? "-full" : ""}.jsonl`; mkdirSync(dirname(out), { recursive: true });
const db = new DatabaseSync(join(root, "data/bible/sqlite/cuv-simp.sqlite"), { readOnly: true });
const ids = new Map([...readFileSync(join(root, "lib/bible/scripture-books.ts"), "utf8").matchAll(/bookId: "(\w+)", bookName: "([^"]+)"/g)].map((m) => [m[2], m[1]]));
const q = db.prepare("SELECT verse v, text t FROM verse WHERE book_id=? AND chapter=? AND verse BETWEEN ? AND ? ORDER BY verse");
const strip = (s) => s.replace(/〔[^〕]*〕/g, "");
// 展开「书 章:节[-节]」「书 章:节,章:节-节」为带节号的和合本原文，pad=前后各多给几节
const scr = (ref, pad = 0) => { const rows = [];
  for (const seg of ref.split("；")) { const m = seg.trim().match(/^(.+?) (.+)$/); const b = ids.get(m[1]); if (!b) continue;
    for (const part of m[2].split(",")) { const r = part.match(/^(\d+):(\d+)(?:-(?:(\d+):)?(\d+))?$/); if (!r) continue; const ch = +r[1], v1 = +r[2], v2 = +(r[4] ?? r[2]);
      rows.push(...q.all(b, ch, Math.max(1, v1 - pad), v2 + pad).map((x) => `【${m[1]}${ch}:${x.v}】${strip(x.t)}`)); } }
  return rows.join(" "); };
let seed = 141141; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const sample = (arr, n) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
let items;
if (kind === "lives") {
  const d = JSON.parse(readFileSync(join(root, "data/figure-ext-lives.json"), "utf8")).lives;
  items = sample(d, FULL ? d.length : Math.ceil(d.length / 10)).map((l) => ({ key: l.id, name: l.nameZh, prompt:
`你是全新的圣经校对员，没有看过任何起草或审查记录。只依据下面的和合本原文，不凭记忆、不凭神学常识。
下面是为「${l.nameZh}」写的生平，共 ${l.paras.length} 段，每段附所引经文原文。逐段严格判断：
1 这段话里每一个事实（谁做了什么、数字、先后、因果、身份）能否在所引经文里直接读到？多出来的任何一点都算错。
2 经文里的人确是「${l.nameZh}」本人吗？有没有把同名的另一个人、或只是被提到的人当成他？
3 引号里的话是否与经文一字不差？
输出：每段一行「序号 OK」或「序号 错：一句话」，最后一行「总评 通过」或「总评 有错」。拿不准按错写。

` + l.paras.map((p, i) => `### 第${i + 1}段\n段落：${p.text}\n所引（${p.refs.join("、")}）：${p.refs.map((r) => scr(r)).join(" ")}`).join("\n\n") }));
} else {
  const d = JSON.parse(readFileSync(join(root, "data/figure-ext-cards.json"), "utf8")).cards;
  const nmap = JSON.parse(readFileSync(join(root, "data/figure-name-map.json"), "utf8")).people;
  const half = (t) => sample(d.filter((c) => c.tier === t), FULL ? d.length : Math.ceil(d.filter((c) => c.tier === t).length / 10));
  items = [...half("same-name"), ...half("genealogy")].map((c) => ({ key: c.id, name: c.nameZh, prompt:
`你是全新的圣经校对员，没有看过任何起草或审查记录。只依据下面的和合本原文，不凭记忆、不引用外部名册。
下面是一张人名卡，要核对三件事：
甲 名字「${c.nameZh}」在「出处节」里每一处，指的是同一个人吗？（同名的另一个人在下面列出；若某节明显是在说另一个人，写错）
乙 「同名区分」那句话（只有「其父亲是…」「其妻子是…」这类）是否被经文直接支持？若区分句是「仅能以出处区分」或为空，那只是说明本卡没有可写的区分，不是事实断言，一律写「乙 跳过」，不要因为经文里另有身份线索就判错。
丙 每条「亲属」断言，对应证据节（含前后两节）是否明确写出这两人的这种关系？人名须确指同一人；只靠推测、辈分或性别不符都算错。
卡：名字「${c.nameZh}」${c.nameEn ? `（${c.nameEn}）` : ""}；类型：${c.tier === "same-name" ? "与别人同名" : "只在家谱/名单里出现"}
同名区分：${c.distinguish || "（无）"}
${c.sameName.length ? "同名的另一些人：" + c.sameName.map((s) => `${s.nameZh}（${s.note}）`).join("；") : ""}
名字在经文里可能写作：${[...new Set([nmap[c.id].cuvName, nmap[c.id].nameZh, ...(nmap[c.id].altZh ?? [])].filter((x) => x && x.length >= 2))].join("、")}
出处节（共 ${c.verseCount} 节，下列至多前 12 节，每节前【】内是书章节）：${scr(c.refs).split(/ (?=【)/).slice(0, 12).join(" ")}
${c.relatives.length ? "亲属断言：\n" + c.relatives.map((r, i) => `  亲${i + 1} 「${r.nameZh}」是「${c.nameZh}」的${r.relZh}；证据 ${r.ref}：${scr(r.ref, 2)}`).join("\n") : "（无亲属断言）"}
输出：先一行「甲 OK」或「甲 错：一句话」，再「乙 OK/错/跳过」，再每条亲属一行「亲序号 OK」或「亲序号 错：一句话」，最后一行「总评 通过」或「总评 有错」。拿不准按错写。` }));
}
const done = new Set(existsSync(out) ? readFileSync(out, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l).key) : []);
const todo = items.filter((i) => !done.has(i.key));
console.log(`${kind}：抽样 ${items.length}，待判 ${todo.length}，模型 ${MODEL}`);
const call = (pr) => new Promise((res) => { const p = spawn("claude", ["-p", "--model", MODEL, "--tools", ""], { cwd: "/tmp", stdio: ["pipe", "pipe", "pipe"] }); let o = ""; p.stdout.on("data", (x) => (o += x)); p.on("close", () => res(o)); p.on("error", () => res("")); p.stdin.end(pr); });
let n = 0, bad = 0;
const worker = async () => { while (n < todo.length) { const it = todo[n++]; let t = await call(it.prompt); if (!/总评/.test(t)) t = await call(it.prompt);
  const issues = t.split("\n").filter((l) => /[错]\s*[：:]/.test(l) && !/总评/.test(l)); const pass = /总评\s*通过/.test(t) && !issues.length; if (!pass) bad++;
  appendFileSync(out, JSON.stringify({ key: it.key, name: it.name, pass, issues, raw: t }) + "\n"); console.log(n, "/", todo.length, it.name, pass ? "通过" : "有错"); } };
await Promise.all(Array.from({ length: conc }, worker));
console.log(`完成：本轮有错 ${bad}`);
