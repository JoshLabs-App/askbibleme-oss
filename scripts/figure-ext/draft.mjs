#!/usr/bin/env node
// 事项 141「有叙事的人」起草：对骨架里「可上线」、非主要人物、出现 ≥MIN 节的人，让新开 claude 会话只凭他本人出现的经文起草生平，
// 当场过 check-figure-ext-lives 门禁（不过则带错误重写最多 2 次）。输出 /tmp/figure-ext/ok/<id>.json 与 /tmp/figure-ext/fail/<id>.txt。
import { spawn, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const R = (p) => JSON.parse(readFileSync(join(root, p), "utf8"));
const MIN = Number(process.env.MIN ?? 4), MAX = Number(process.env.MAX ?? 9999), CONC = Number(process.env.CONC ?? 5), ONLY = process.env.ONLY?.split(",");
const map = R("data/figure-name-map.json"), skel = R("data/figure-cards-skeleton.json").cards;
const mainIds = new Set(R("data/figure-lives.json").lives.map((l) => l.id));
const db = new DatabaseSync(join(root, "data/bible/sqlite/cuv-simp.sqlite"), { readOnly: true });
const names = [...readFileSync(join(root, "lib/bible/scripture-books.ts"), "utf8").matchAll(/bookId: "(\w+)", bookName: "([^"]+)"/g)].map((m) => [m[1], m[2]]);
const idMap = new Map(names.map(([id]) => [id.toUpperCase().slice(0, 3), id])), bn = new Map(names);
const q = db.prepare("SELECT text t FROM verse WHERE book_id=? AND chapter=? AND verse=?");
const per = new Map();
for (const [vk, ids] of Object.entries(map.verses)) for (const id of ids) { if (!per.has(id)) per.set(id, []); per.get(id).push(vk); }
const order = names.map(([id]) => id.toUpperCase().slice(0, 3));
const vkSort = (a, b) => { const [x, c1, v1] = a.split("."), [y, c2, v2] = b.split("."); return order.indexOf(x) - order.indexOf(y) || c1 - c2 || v1 - v2; };
const cands = skel.filter((c) => c.publishable && !mainIds.has(c.id) && c.verseCount >= MIN && c.verseCount <= MAX && (!ONLY || ONLY.includes(c.id)));
const out = "/tmp/figure-ext"; for (const d of ["ok", "fail", "tmp"]) mkdirSync(join(out, d), { recursive: true });
const call = (pr) => new Promise((res) => { const p = spawn("claude", ["-p", "--model", "sonnet", "--tools", ""], { cwd: "/tmp", stdio: ["pipe", "pipe", "pipe"] }); let o = ""; p.stdout.on("data", (d) => (o += d)); p.on("close", () => res(o)); p.on("error", () => res("")); p.stdin.end(pr); });
const gate = (id, life) => { const f = join(out, "tmp", id + ".json"); writeFileSync(f, JSON.stringify({ lives: [life] })); const r = spawnSync("node", [join(root, "scripts/check-figure-ext-lives.mjs")], { env: { ...process.env, EXT_FILE: f }, encoding: "utf8" }); return r.status === 0 ? [] : r.stderr.split("\n").slice(1).map((s) => s.trim()).filter(Boolean); };
const RULES = `写作规则（程序会逐条核对，违反即被退回）：
1 只写下面经文明确写到的事；经文没说的（身份、年龄、结局、关系、动机）一概不写，也不要用「大概、可能、据传」。
2 每段 1–2 句，简体中文，客观转述，不加评论和灵修。每段 refs 是 1–2 个出处（和合本章节，如「创世记 4:21」或「创世记 4:19-22」），段落只能说这些出处里写到的事。
3 段落按经文先后排列。
4 引用经文原话时用中文弯引号“”，且 4 字以上的引文必须和下面和合本一字不差（可只引片段）；引文外的句子用自己的话转述，用词尽量贴近经文。
5 段落里出现的数字、其他人名，必须在该段所引经文里出现；不要写所引节里没有的人名（本人除外）。
6 至少 3 段、最多 8 段；经文对他的交代不足 3 段叙事（只有家谱、名单、地名、单句提及）就只输出 SKIP。
7 同名的人只写属于「本人」那几节的事；若某节显然是在说别人，不要用那一节。`;
const draft = async (c, extra = "") => {
  const vks = (per.get(c.id) ?? []).filter((v) => !c.excludedVerses?.includes(v)).sort(vkSort).slice(0, 80);
  const lines = vks.map((vk) => { const [b3, ch, v] = vk.split("."); const b = idMap.get(b3); return `${bn.get(b)} ${ch}:${v}　${(q.get(b, +ch, +v)?.t ?? "").replace(/〔[^〕]*〕/g, "")}`; });
  const pr = `你是严谨的圣经编辑，为圣经人物「${c.nameZh}」${c.distinguishZh ? `（${c.distinguishZh}）` : ""}写简短生平。以下是和合本里他本人出现的全部经文：\n\n${lines.join("\n")}\n\n${RULES}\n\n只输出 JSON，不要别的文字：{"paras":[{"refs":["书卷 章:节"],"text":"…"}]}，或 SKIP。${extra}`;
  return call(pr);
};
const parse = (t) => { if (/^\s*SKIP/.test(t)) return "SKIP"; const m = t.match(/\{[\s\S]*\}/); if (!m) return null; try { return JSON.parse(m[0]); } catch { return null; } };
let i = 0, ok = 0, skip = 0, fail = 0;
const worker = async () => { while (i < cands.length) { const c = cands[i++];
  if (existsSync(join(out, "ok", c.id + ".json")) || existsSync(join(out, "fail", c.id + ".txt"))) continue;
  let extra = "", last = "";
  for (let t = 0; t < 3; t++) {
    const r = parse(await draft(c, extra));
    if (r === "SKIP") { writeFileSync(join(out, "fail", c.id + ".txt"), "SKIP"); skip++; last = null; break; }
    if (!r?.paras?.length) { last = "输出不是合法 JSON"; extra = "\n上次输出不合格，请只输出 JSON。"; continue; }
    const life = { id: c.id, slug: c.id.toLowerCase(), nameZh: c.nameZh, group: "ext-narrative", paras: r.paras.map((p) => ({ refs: p.refs, text: p.text })) };
    const errs = gate(c.id, life);
    if (!errs.length) { writeFileSync(join(out, "ok", c.id + ".json"), JSON.stringify(life)); ok++; last = null; break; }
    last = errs.join("\n"); extra = `\n你上一次的稿子被程序退回，问题如下，请改正后重新输出完整 JSON（改不了的段落直接删掉，剩不足 3 段就输出 SKIP）：\n${errs.join("\n")}\n上次稿子：${JSON.stringify(r)}`;
  }
  if (last) { writeFileSync(join(out, "fail", c.id + ".txt"), last); fail++; }
  console.log(`${i}/${cands.length} ok${ok} skip${skip} fail${fail}`); } };
await Promise.all(Array.from({ length: CONC }, worker));
