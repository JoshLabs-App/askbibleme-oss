/**
 * 把互审意见落到源文件（说明见 docs/CHAPTER-CONTEXT-PLAN.md）。
 * 用法：node tools/apply-chapter-context-review.mjs 1   采纳第 1 轮意见：fix 改成审校给的全文，drop 删除
 *       node tools/apply-chapter-context-review.mjs 2   第 2 轮（改稿复核）：仍不过关的删除（fix 的再改一次，只允许一次）
 * 采纳的键写进 data/chapter-context/review/changed-keys.json，供第 2 轮只复核被改过的条目；
 * 汇总写 data/chapter-context/review-log.json（每条原稿、第 1 轮、第 2 轮意见与处置）。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(ROOT, "data/chapter-context/review");
const round = process.argv[2] ?? "1";
const files = fs.readdirSync(DIR).filter((f) => f.startsWith(`r${round}-`));
const reviews = {};
for (const f of files) Object.assign(reviews, JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")));

const ckey = path.join(DIR, "changed-keys.json");
const changed = fs.existsSync(ckey) ? JSON.parse(fs.readFileSync(ckey, "utf8")) : {};
const summary = { ok: 0, fix: 0, drop: 0, skip: 0 };
const dropped = [];

const byBook = {};
for (const [key, r] of Object.entries(reviews)) {
  const [book, part] = key.split(".");
  (byBook[book] ??= []).push([part, r]);
}

for (const [book, list] of Object.entries(byBook)) {
  const cf = path.join(ROOT, `data/chapter-context/chapters/${book}.txt`);
  const inf = path.join(ROOT, `data/chapter-context/intros/${book}.json`);
  const lines = fs.existsSync(cf) ? fs.readFileSync(cf, "utf8").split("\n").filter(Boolean) : [];
  const idx = new Map(lines.map((l, i) => [l.split("|")[0], i]));
  let introDropped = false;
  for (const [part, r] of list) {
    const key = `${book}.${part}`;
    if (r.verdict === "ok") {
      summary.ok += 1;
      continue;
    }
    if (part === "intro") {
      if (r.verdict === "drop") {
        introDropped = true;
        dropped.push(key);
        summary.drop += 1;
        continue;
      }
      let fixed = r.fixed;
      if (typeof fixed === "string") {
        try { fixed = JSON.parse(fixed); } catch { fixed = null; }
      }
      if (!fixed || typeof fixed !== "object") { summary.skip += 1; continue; }
      const cur = JSON.parse(fs.readFileSync(inf, "utf8"));
      const next = { ...cur, ...fixed };
      for (const k of ["links"]) delete next[k];
      if (r.conf && "ABC".includes(r.conf) && fixed.conf == null) next.conf = r.conf;
      fs.writeFileSync(inf, JSON.stringify(next));
      changed[key] = true;
      summary.fix += 1;
      continue;
    }
    const i = idx.get(part);
    if (i == null) { summary.skip += 1; continue; }
    const [ch, conf] = lines[i].split("|");
    if (r.verdict === "drop") {
      lines[i] = null;
      dropped.push(key);
      summary.drop += 1;
    } else if (r.verdict === "fix" && typeof r.fixed === "string" && r.fixed.trim().length >= 8 && r.fixed.trim().length <= 100) {
      const nc = r.conf && "ABC".includes(r.conf) ? r.conf : conf;
      lines[i] = `${ch}|${nc}|${r.fixed.trim().replace(/\|/g, "，")}`;
      changed[key] = true;
      summary.fix += 1;
    } else {
      // fix 但没给出合格全文（空、超长）：按 drop 处理，让它不带着错误上线
      lines[i] = null;
      dropped.push(key);
      summary.drop += 1;
    }
  }
  if (lines.length) fs.writeFileSync(cf, lines.filter(Boolean).join("\n") + "\n");
  if (introDropped && fs.existsSync(inf)) fs.rmSync(inf);
}

fs.writeFileSync(ckey, JSON.stringify(changed, null, 1));
const logf = path.join(ROOT, "data/chapter-context/review-log.json");
const log = fs.existsSync(logf) ? JSON.parse(fs.readFileSync(logf, "utf8")) : { dropped: {}, records: {} };
for (const [key, r] of Object.entries(reviews)) {
  const rec = (log.records[key] ??= {});
  rec[`第${round}轮`] = { reviewer: r.reviewer, verdict: r.verdict, issue: r.issue, fixed: r.fixed, conf: r.conf, 审的稿: r.reviewed };
}
for (const k of dropped) log.dropped[k] = `第${round}轮`;
log.summary = { ...(log.summary ?? {}), [`第${round}轮`]: summary };
fs.writeFileSync(logf, JSON.stringify(log, null, 1));
console.log(`第${round}轮采纳：`, summary);
