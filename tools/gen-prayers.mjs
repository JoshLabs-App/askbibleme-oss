#!/usr/bin/env node
/**
 * 祷告库线上包生成（docs/PRAYER-PLAN.md 第八节）：
 *   源数据 data/prayers/themes.json + prayers.json（手写，进 git）
 *   → data/prayers/prayer-pack.json + prayer-index.json（页面动态加载；只收复核状态达标的条目；带主题经文简繁正文）
 * 用法：node tools/gen-prayers.mjs           生成
 *       node tools/gen-prayers.mjs --check   核对已提交的包与源数据一致（进 npm run check）
 * 上线只收 second-ok；本机预览可 PRAYER_MIN_REVIEW=draft 临时放宽（不要提交这样生成的包，--check 会拦）。
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const RANK = { draft: 0, "machine-ok": 1, "second-ok": 2 };
const min = process.env.PRAYER_MIN_REVIEW ?? "second-ok";
const themes = JSON.parse(read("data/prayers/themes.json"));
const prayers = JSON.parse(read("data/prayers/prayers.json"));

const open = (name) => new DatabaseSync(join(root, `data/bible/sqlite/${name}.sqlite`), { readOnly: true });
const cn = open("cuv-simp");
const tw = open("cuv-trad");
const verses = (db, r) =>
  db
    .prepare("SELECT verse v, text t FROM verse WHERE book_id = ? AND chapter = ? AND verse BETWEEN ? AND ? ORDER BY verse")
    .all(r.bookId, r.chapter, r.verseStart, r.verseEnd);
// 页面显示的经文：去掉和合本的〔…〕小注；多节前面带节号
const clean = (rows) =>
  rows.map((x) => (rows.length > 1 ? `${x.v} ` : "") + x.t.replace(/〔[^〕]*〕/g, "")).join("");

// 「怎么祷告」页：只引圣经，原样显示（连和合本小注），出处逐条核对
const howSrc = JSON.parse(read("data/prayers/how-to-pray.json"));
const parseRef = (s) => {
  const m = /^(\w{3}) (\d+):(\d+)(?:-(\d+))?$/.exec(s);
  if (!m) throw new Error(`how-to-pray 出处写法不对：${s}`);
  return { bookId: m[1], chapter: +m[2], verseStart: +m[3], verseEnd: +(m[4] ?? m[3]) };
};
const quote = (s) => {
  const r = parseRef(s);
  const rows = (db) => verses(db, r).map((x) => (r.verseEnd > r.verseStart ? `${x.v} ` : "") + x.t).join("");
  if (!verses(cn, r).length) throw new Error(`how-to-pray 出处不存在：${s}`);
  return { ref: [r.bookId, r.chapter, r.verseStart, r.verseEnd], cn: rows(cn), tw: rows(tw) };
};
const how = {
  lead: quote(howSrc.lead),
  lord: { ...quote(howSrc.lord.ref), points: howSrc.lord.points.map(([hint, ref]) => ({ hint, ref: parseRef(ref) && [parseRef(ref).bookId, parseRef(ref).chapter, parseRef(ref).verseStart, parseRef(ref).verseEnd] })) },
  steps: howSrc.steps.map((st) => ({ name: st.name, hint: st.hint, quotes: st.refs.map(quote) })),
  free: howSrc.free.map(quote),
};

const live = prayers.filter((p) => RANK[p.review.status] >= RANK[min]);
// 圣经里的祷告原文：只取和合本；去掉〔…〕小注与诗篇的标题（括号里的「大卫的诗」之类），多节连成一段不带节号
const verseBody = (r) => (v) => (r.bookId === "PSA" && v.v === 1 ? v.t.replace(/^（[^）]*）/, "") : v.t).replace(/〔[^〕]*〕/g, "");
// omitTail：和合本这一节末尾夹着下一节的话（如徒 7:60 末尾的「扫罗也喜悦他被害」，属 8:1），只许从末尾去掉，不改其余
const bibleText = (db, r, omitTail) => {
  const t = verses(db, r).filter((v) => !/^并于[上下]节$/.test(v.t.trim())).map(verseBody(r)).join("");
  return omitTail && t.endsWith(omitTail) ? t.slice(0, -omitTail.length) : t;
};
const bible = live
  .filter((p) => p.kind === "bible-prayer")
  .map((p) => ({
    id: p.id,
    themeIds: p.themeIds,
    label: p.label,
    ref: [p.refs[0].bookId, p.refs[0].chapter, p.refs[0].verseStart, p.refs[0].verseEnd],
    text: { cn: bibleText(cn, p.refs[0], p.omitTail?.cn), tw: bibleText(tw, p.refs[0], p.omitTail?.tw) },
    ...(p.figureSlug ? { figureSlug: p.figureSlug } : {}),
  }));
// 反向索引（读经页「用这段经祷告」、人物页「他的祷告」用；体积很小，单独一份先取）
const verseIndex = {};
const figureIndex = {};
for (const p of live) {
  for (const r of p.refs) {
    (verseIndex[`${r.bookId} ${r.chapter}`] ??= []).push([r.verseStart, r.verseEnd, p.id]);
  }
  if (p.figureSlug && p.kind === "bible-prayer") (figureIndex[p.figureSlug] ??= []).push(p.id);
}
for (const k of Object.keys(verseIndex)) verseIndex[k].sort((a, b) => a[0] - b[0] || a[1] - b[1] || (a[2] < b[2] ? -1 : 1));
const pack = {
  v: 2,
  how,
  themes: themes
    .filter((t) => live.some((p) => p.themeIds.includes(t.id)))
    .map((t) => ({
      ...t,
      keyVerseText: { cn: clean(verses(cn, t.keyVerse)), tw: clean(verses(tw, t.keyVerse)) },
    })),
  bible,
  prayers: live.filter((p) => p.kind === "paraphrase").map((p) => ({
    id: p.id,
    themeIds: p.themeIds,
    text: p.textZh,
    refs: p.refs.map((r) => [r.bookId, r.chapter, r.verseStart, r.verseEnd]),
    ...(p.scopeNote ? { scopeNote: p.scopeNote } : {}),
    ...(p.figureSlug ? { figureSlug: p.figureSlug } : {}),
  })),
};
const out = `${JSON.stringify(pack)}\n`;
const index = `${JSON.stringify({ v: 1, verses: verseIndex, figures: figureIndex })}\n`;
const file = join(root, "data/prayers/prayer-pack.json");
const indexFile = join(root, "data/prayers/prayer-index.json");
if (process.argv.includes("--check")) {
  const cur = (f) => {
    try {
      return readFileSync(f, "utf8");
    } catch {
      return "";
    }
  };
  if (cur(file) !== out || cur(indexFile) !== index) {
    console.error("❌ data/prayers/prayer-pack.json 或 prayer-index.json 与源数据不一致，跑 node tools/gen-prayers.mjs 重新生成");
    process.exit(1);
  }
  console.log(`✅ 祷告线上包与源数据一致（${pack.themes.length} 个主题、${pack.prayers.length} 条改写、${bible.length} 条圣经里的祷告）`);
} else {
  writeFileSync(file, out);
  writeFileSync(indexFile, index);
  console.log(`已生成祷告线上包：${pack.themes.length} 个主题、${pack.prayers.length} 条改写、${bible.length} 条圣经里的祷告（门槛 ${min}）`);
}
