/**
 * 章前背景 / 全书导读 的独立模型互审（说明见 docs/CHAPTER-CONTEXT-PLAN.md）。
 * 用法：node tools/review-chapter-context.mjs <书卷代码[:起-止]> [--round 1|2] [--model grok-4.7] [--only-changed]
 * 把源文件里的条目按批交给另一个模型（本机 grok），逐条给 ok / fix / drop 与理由。
 * 每次运行只写自己的记录文件 data/chapter-context/review/r<轮>-<范围>.json（键 = 书.章 / 书.intro），可多进程并行；
 * 不改源文件，采纳由 tools/apply-chapter-context-review.mjs 做。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(ROOT, "data/chapter-context/review");
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : def;
};
const model = opt("--model", "grok-4.7");
const round = opt("--round", "1");
const spec = args[0];
const [book, range] = spec.split(":");
const introOnly = range === "intro";
const [lo, hi] = introOnly ? [0, 0] : range ? range.split("-").map(Number) : [1, 9999];
const reviewer = `grok(${model})`;
const BATCH = Number(opt("--batch", "25"));
fs.mkdirSync(DIR, { recursive: true });
const LOG = path.join(DIR, `r${round}-${book}${range ? `_${range}` : ""}.json`);
const log = fs.existsSync(LOG) ? JSON.parse(fs.readFileSync(LOG, "utf8")) : {};

const RULES = `你是圣经历史背景的严格审校。下面每条是读经 App 里某一章开头的「背景条」或某卷的「全书导读」，要给普通读者看。规则：
1. 背景条只讲时代、地点、政治与历史处境、与前后章的连接，≤100 字；不是内容摘要，也不讲神学教训，不替经文作神学评判。
2. 事实必须准确（人物、地名、官衔、王、年代、地理、和合本译名与里数）。年代有争议的必须写「通说」之类字样；把握不大的不能写精确年份；不得编造数字；经文没写明的不可说成事实。
3. 作者一律「教会普遍认为，这一卷书是某某写的」，不能写「历来都说」；书中自署作者的可直说。
4. 圣经里明说的才能说成事实；传统说法要标明是传统/通说。
5. 把握度 A=有直接证据 B=通说 C=有争议或待查（读者会看到「仅供参考」）。检查标的把握度是否合适。
6. 用和合本的人名地名官衔（如彼拉多称巡抚/总督按和合本该处用词，不确定就不要写官衔）。
逐条给出判定：ok（可用）/ fix（有错或不当，给出改后全文，且 ≤100 字）/ drop（无法改对，应删除）。全书导读条目的 fixed 给整个 JSON 对象。
只输出一个 JSON 数组，不要其他文字：[{"key":"..","verdict":"ok|fix|drop","issue":"问题，ok 可写空","fixed":"改后文本，仅 fix 时","conf":"建议把握度 A/B/C"}]`;

function items() {
  const out = [];
  const cf = path.join(ROOT, `data/chapter-context/chapters/${book}.txt`);
  if (fs.existsSync(cf)) {
    for (const line of fs.readFileSync(cf, "utf8").split("\n")) {
      if (!line.trim()) continue;
      const [ch, conf, ...r] = line.split("|");
      if (Number(ch) < lo || Number(ch) > hi) continue;
      out.push({ key: `${book}.${ch}`, kind: "章前背景条（≤100字）", conf, text: r.join("|").trim() });
    }
  }
  const inf = path.join(ROOT, `data/chapter-context/intros/${book}.json`);
  if ((!range || introOnly) && fs.existsSync(inf)) {
    const j = JSON.parse(fs.readFileSync(inf, "utf8"));
    out.push({ key: `${book}.intro`, kind: "全书导读（作者/写给谁/背景/主旨/年代）", conf: j.conf, text: JSON.stringify(j) });
  }
  return out;
}

function ask(prompt) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const pf = path.join(os.tmpdir(), `ccr-${process.pid}.txt`);
    fs.writeFileSync(pf, prompt);
    const r = spawnSync(
      "grok",
      ["--model", model, "--disable-web-search", "--no-subagents", "--no-memory", "--max-turns", "3", "--system-prompt", "你是文本审校员。不要使用任何工具，不要读文件，直接在回答里输出最终结果。", "--prompt-file", pf],
      { encoding: "utf8", timeout: 1500000, maxBuffer: 20 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] },
    );
    const m = (r.stdout ?? "").match(/\[\s*\{[\s\S]*\}\s*\]/);
    if (m) {
      try {
        return JSON.parse(m[0]);
      } catch {
        /* 重试 */
      }
    }
    console.error(`  解析失败，重试 ${attempt + 1}`, (r.stderr || "").slice(0, 200));
  }
  return null;
}

const changedOnly = args.includes("--changed-only");
const changedKeys = changedOnly ? JSON.parse(fs.readFileSync(path.join(DIR, "changed-keys.json"), "utf8")) : null;
const all = items().filter((it) => (!changedKeys || changedKeys[it.key]) && (!log[it.key] || log[it.key].reviewed !== it.text));
for (let i = 0; i < all.length; i += BATCH) {
  const batch = all.slice(i, i + BATCH);
  const body = batch.map((it) => `【${it.key}】${it.kind}，标的把握度 ${it.conf}\n${it.text}`).join("\n\n");
  const res = ask(`${RULES}\n\n${body}`);
  if (!res) {
    console.error(`${spec} 批 ${i} 失败`);
    continue;
  }
  for (const r of res) {
    const it = batch.find((b) => b.key === r.key);
    if (!it) continue;
    log[r.key] = { reviewed: it.text, reviewer, verdict: r.verdict, issue: r.issue ?? "", fixed: r.fixed ?? null, conf: r.conf ?? null };
  }
  fs.writeFileSync(LOG, JSON.stringify(log, null, 1));
  console.log(`${spec} ${Math.min(i + BATCH, all.length)}/${all.length}`);
}
const vs = Object.values(log).map((x) => x.verdict);
console.log(spec, "累计：", ["ok", "fix", "drop"].map((v) => `${v} ${vs.filter((x) => x === v).length}`).join("，"));
