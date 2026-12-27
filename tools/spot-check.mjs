#!/usr/bin/env node
/**
 * 抽查：词条 + 章前背景 + 全书导读，由独立 claude 会话（不看原审记录）对照经文复核。
 *   node tools/spot-check.mjs sample          出抽样清单 data/spot-check/sample.json
 *   node tools/spot-check.mjs run [词|章|导] [并行数]  复核，结果写 data/spot-check/results-*.json
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const D = path.join(ROOT, "data/spot-check");
const bible = JSON.parse(fs.readFileSync(path.join(ROOT, "data/bible/uploads/cuv-simp.json"), "utf8")).books;
const words = JSON.parse(fs.readFileSync(path.join(ROOT, "data/word-notes/words.json"), "utf8")).entries.filter((e) => e.status !== "dropped");
const rlog = JSON.parse(fs.readFileSync(path.join(ROOT, "data/word-notes/review-log.json"), "utf8")).记录;
const grokIds = new Set(rlog.filter((r) => r.grok).map((r) => r.id));
let seed = Number(process.env.SEED || 20261223);
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const books = fs.readdirSync(path.join(ROOT, "data/chapter-context/chapters")).map((f) => f.replace(".txt", ""));
const chapters = (b) => fs.readFileSync(path.join(ROOT, `data/chapter-context/chapters/${b}.txt`), "utf8").split("\n").filter(Boolean).map((l) => { const [ch, conf, ...r] = l.split("|"); return { key: `${b}.${ch}`, book: b, ch: +ch, conf, text: r.join("|").trim() }; });
const verse = (ref) => { const [b, c, v] = ref.split("."); return bible[b]?.[c]?.[v] ?? ""; };
const chapText = (b, c) => Object.entries(bible[b]?.[c] ?? {}).map(([v, t]) => `${v} ${t}`).join(" ");

const mode = process.argv[2];
if (mode === "sample") {
  const noGrok = words.filter((w) => !grokIds.has(w.id));
  const withGrok = words.filter((w) => grokIds.has(w.id));
  const w = [...noGrok, ...shuffle(withGrok).slice(0, 30)].map((e) => e.id);
  const HARD = /通说|作者|写于|成书|世纪|公元前|年代|河|山|海|湖|城|位置|地点|约旦|耶路撒冷|巴比伦|亚述|波斯|希腊|罗马/;
  const ch = [];
  for (const b of books) {
    const all = chapters(b);
    const hard = all.filter((c) => c.conf === "C" || (c.conf === "B" && HARD.test(c.text)));
    const pick = new Map();
    const hardPick = shuffle(hard).slice(0, Math.max(2, Math.min(4, Math.ceil(all.length / 12))));
    hardPick.forEach((c) => pick.set(c.key, { ...c, why: "争议/地理/年代" }));
    const extra = Math.max(2, Math.round((200 * all.length) / 1189)) - pick.size;
    shuffle(all.filter((c) => !pick.has(c.key))).slice(0, Math.max(0, extra)).forEach((c) => pick.set(c.key, { ...c, why: "分层随机" }));
    ch.push(...pick.values());
  }
  fs.mkdirSync(D, { recursive: true });
  fs.writeFileSync(path.join(D, "sample.json"), JSON.stringify({ seed: process.env.SEED || 20261223, words: w, chapters: ch.map(({ key, why }) => ({ key, why })), intros: books }, null, 1));
  console.log("词条", w.length, "（无Grok", noGrok.length, "）章", ch.length, "导读", books.length);
  process.exit(0);
}

const SYS = "你是独立的圣经事实核查员，没有看过任何前序审查。只凭你自己对经文和可靠学术来源（圣经词典、考古、约瑟夫、学界通说）的知识，以及我给你的和合本原文来核对。不用任何工具，直接输出结果。宁可指出疑点，也不要放过；但不要无依据挑刺。";
const FMT = `逐条判定 verdict：ok（无误）/ fix（有错或表述站不住，给出改后文本 fixed）/ downgrade（内容大体可用但把握不够，应降把握度标「仅供参考」）/ drop（无法改对）。error_type 用：数值 / 出处不含词 / 年代 / 作者 / 地理 / 和合本与原文 / 过度断言 / 其他。不得编造精确数字。只输出一个 JSON 数组：[{"key":"","verdict":"","error_type":"","issue":"一句话说错在哪、依据什么","fixed":""}]`;
const AUTH = "口径：作者句必须是「教会普遍认为，这一卷书是某某写的」；无共识写「作者没有定论」；年代有争议要写「通说」，不确定年份只写世纪；背景条≤100字，只讲时代地点政治处境与前后章连接。";
const LOGF = (k) => path.join(D, `results-${k}.json`);

function prompts(kind) {
  const s = JSON.parse(fs.readFileSync(path.join(D, "sample.json"), "utf8"));
  if (kind === "词") {
    const items = s.words.map((id) => words.find((w) => w.id === id)).map((e) => `【${e.id}】${e.term}${e.era ? `（${e.era}）` : ""} 类别${e.cat}\n一句话：${e.gist}\n现代理解：${e.modern}\n依据类别${e.basis.join("")} 把握度${e.conf}\n出处经文（和合本）：\n${e.refs.map((r) => `  ${r} ${verse(r)}`).join("\n")}`);
    return chunk(items, 12).map((b) => ({ keys: b.map((x) => x.match(/【(.+?)】/)[1]), prompt: `核查读经App里的「词条注释卡」。逐条查：1数值与依据是否站得住（没有文献依据的精确换算要降或改）；2出处经文是否真含该词、是否支持说法；3年代/地理/人物所指；4和合本译词与原文对不上处是否交代准确。\n${FMT}\n\n${b.join("\n\n")}` }));
  }
  if (kind === "章") {
    const items = s.chapters.map(({ key, why }) => { const [b, c] = key.split("."); const t = chapters(b).find((x) => x.key === key); return `【${key}】标的把握度${t.conf}（抽样原因：${why}）\n背景条：${t.text}\n本章和合本原文：${chapText(b, c).slice(0, 2500)}`; });
    return chunk(items, 8).map((b) => ({ keys: b.map((x) => x.match(/【(.+?)】/)[1]), prompt: `核查读经App「章前背景条」。逐条查：年代、作者口径、地理、人物官衔王名、与经文本章内容是否相符（经文没写明的不能当事实）、与前后章连接是否正确、把握度标得是否合适。${AUTH}\n${FMT}\n\n${b.join("\n\n")}` }));
  }
  const items = s.intros.map((b) => `【${b}.intro】\n${fs.readFileSync(path.join(ROOT, `data/chapter-context/intros/${b}.json`), "utf8")}\n本卷第1章和合本：${chapText(b, "1").slice(0, 600)}`);
  return chunk(items, 6).map((b) => ({ keys: b.map((x) => x.match(/【(.+?)】/)[1]), prompt: `核查读经App「全书导读」（字段 author/to/bg/theme/date/conf），逐字段查：作者句口径、写给谁、背景、年代（有争议须写通说）、主旨是否准确。fixed 给整个修正后的 JSON 对象字符串。${AUTH}\n${FMT}\n\n${b.join("\n\n")}` }));
}
function chunk(a, n) { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; }

if (mode === "run") {
  const kind = process.argv[3]; const par = Number(process.argv[4] || 4);
  const k = { 词: "words", 章: "chapters", 导: "intros" }[kind];
  const out = fs.existsSync(LOGF(k)) ? JSON.parse(fs.readFileSync(LOGF(k), "utf8")) : {};
  const jobs = prompts(kind).filter((j) => j.keys.some((x) => !out[x]));
  let i = 0, done = 0;
  const one = () => new Promise((res) => {
    const j = jobs[i++]; if (!j) return res(false);
    const pf = path.join(os.tmpdir(), `sc-${process.pid}-${i}.txt`); fs.writeFileSync(pf, j.prompt);
    const go = (attempt) => {
      const p = spawn("claude", ["-p", "--model", process.env.SC_MODEL || "opus", "--tools", "", "--system-prompt", SYS, "--no-session-persistence"], { stdio: ["pipe", "pipe", "pipe"] });
      let so = ""; p.stdout.on("data", (d) => (so += d)); p.stderr.on("data", () => {});
      p.stdin.end(j.prompt);
      p.on("close", () => {
        const m = so.match(/\[\s*\{[\s\S]*\}\s*\]/); let arr = null;
        try { arr = m && JSON.parse(m[0]); } catch {}
        if (!arr && attempt < 2) return go(attempt + 1);
        if (arr) { for (const r of arr) if (j.keys.includes(r.key)) out[r.key] = r; fs.writeFileSync(LOGF(k), JSON.stringify(out, null, 1)); }
        console.log(kind, ++done, "/", jobs.length, arr ? "ok" : "失败"); res(true);
      });
    };
    go(0);
  }).then((more) => (more ? one() : null));
  await Promise.all(Array.from({ length: par }, one));
  console.log("完成", Object.keys(out).length);
}
