/**
 * 章前背景条 + 全书导读 数据生成（说明见 docs/CHAPTER-CONTEXT-PLAN.md）。
 * 源（唯一来源，手改只改这里，审查后的定稿）：
 *   data/chapter-context/chapters/<书>.txt   每行 章|把握(A/B/C)|背景（≤100 字）；
 *     把握后加「-」（如 1|A-|…）= 这一章除了「标题怎么写、经文没写明、接上章」没有别的可说，不进产出，页面不显示背景条
 *   data/chapter-context/intros/<书>.json    作者 / 写给谁 / 背景 / 主旨 / 年代 / 把握
 * 产出：data/read-chapter-context.json（章前条，含可点词）、data/read-book-intros.json（全书导读）
 * 可点词：人物卡、地点卡取自 data/read-illustrations.json 的图例，词条卡取自 data/read-word-note-cards.json，
 * 只给「本章 / 本卷确有这张卡」的词建链接；卡是否存在运行时再核一遍。
 * 用法：node tools/gen-chapter-context.mjs [--check]   （--check：只校验 + 核对产出是否最新）
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const D = (p) => path.join(ROOT, p);
const check = process.argv.includes("--check");

const COUNTS = {
  GEN: 50, EXO: 40, LEV: 27, NUM: 36, DEU: 34, JOS: 24, JDG: 21, RUT: 4, "1SA": 31, "2SA": 24, "1KI": 22, "2KI": 25,
  "1CH": 29, "2CH": 36, EZR: 10, NEH: 13, EST: 10, JOB: 42, PSA: 150, PRO: 31, ECC: 12, SNG: 8, ISA: 66, JER: 52,
  LAM: 5, EZK: 48, DAN: 12, HOS: 14, JOL: 3, AMO: 9, OBA: 1, JON: 4, MIC: 7, NAM: 3, HAB: 3, ZEP: 3, HAG: 2, ZEC: 14,
  MAL: 4, MAT: 28, MRK: 16, LUK: 24, JHN: 21, ACT: 28, ROM: 16, "1CO": 16, "2CO": 13, GAL: 6, EPH: 6, PHP: 4, COL: 4,
  "1TH": 5, "2TH": 3, "1TI": 6, "2TI": 4, TIT: 3, PHM: 1, HEB: 13, JAS: 5, "1PE": 5, "2PE": 3, "1JN": 5, "2JN": 1,
  "3JN": 1, JUD: 1, REV: 22,
};
const BOOKS = Object.keys(COUNTS);
const MOSES_BOOKS = new Set(["GEN", "EXO", "LEV", "NUM", "DEU"]);
const EMOJI = /\p{Extended_Pictographic}/u;
const BANNED = ["历来都说", "毫无疑问", "众所周知", "必然"];
const errors = [];
const warns = [];
const err = (m) => errors.push(m);

const illust = JSON.parse(fs.readFileSync(D("data/read-illustrations.json"), "utf8"));
const wnWords = JSON.parse(fs.readFileSync(D("data/word-notes/words.json"), "utf8")).entries.filter((e) => e.status !== "dropped");
const wnCards = JSON.parse(fs.readFileSync(D("data/read-word-note-cards.json"), "utf8")).cards;

function linkable(book, chapter) {
  /** [{id, re}] */
  const out = [];
  for (const raw of illust.peopleByBook[book] ?? []) {
    if (raw.endsWith("?")) continue; // 带问号的是「该卷只在个别章确认」的人，不在导读里自动认
    const id = raw;
    const p = illust.people[id];
    if (p?.pattern) out.push({ id, re: p.pattern });
  }
  for (const [id, pattern, chapters] of illust.placesByBook[book] ?? []) {
    if (chapter == null || chapters.includes(chapter)) out.push({ id, re: pattern });
  }
  for (const w of wnWords) {
    if (!wnCards[w.id]) continue;
    if (w.mode === "manual") continue;
    if (w.mode === "scope" && !(w.scope ?? []).includes(book)) continue;
    for (const m of w.match) out.push({ id: `wn:${w.id}`, re: m });
  }
  return out;
}

function linksFor(text, book, chapter) {
  const found = [];
  const taken = [];
  for (const { id, re } of linkable(book, chapter)) {
    let rx;
    try {
      rx = new RegExp(re, "u");
    } catch {
      try { rx = new RegExp(re); } catch { continue; }
    }
    const m = rx.exec(text);
    if (!m || !m[0]) continue;
    found.push({ id, token: m[0], start: m.index, end: m.index + m[0].length });
  }
  found.sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
  const out = [];
  for (const f of found) {
    if (out.some((o) => o.id === f.id)) continue;
    if (taken.some(([s, e]) => f.start < e && f.end > s)) continue;
    taken.push([f.start, f.end]);
    out.push(f);
  }
  out.sort((a, b) => a.start - b.start);
  return out.map((f) => [f.token, f.id]);
}

function lintText(where, text, max) {
  if (!text || text.length < 8) err(`${where} 太短`);
  if (/[，、；：]$/.test(text)) err(`${where} 末尾断在半句`);
  if (text.length > max) err(`${where} 超长 ${text.length}>${max}`);
  if (EMOJI.test(text)) err(`${where} 含 Emoji`);
  for (const b of BANNED) if (text.includes(b)) err(`${where} 含禁用词「${b}」`);
  if (/\d{3,4}\s*年/.test(text)) warns.push(`${where} 有精确年份，需确认有依据：${text.match(/.{0,6}\d{3,4}\s*年/)?.[0]}`);
}

const chapters = {};
let chapterTotal = 0;
let hiddenTotal = 0;
for (const book of BOOKS) {
  const f = D(`data/chapter-context/chapters/${book}.txt`);
  if (!fs.existsSync(f)) { warns.push(`缺 ${book} 章前背景`); continue; }
  const rows = {};
  const hidden = new Set();
  for (const line of fs.readFileSync(f, "utf8").split("\n")) {
    if (!line.trim()) continue;
    const [chStr, mark, ...rest] = line.split("|");
    const hide = mark.endsWith("-");
    const conf = hide ? mark.slice(0, -1) : mark;
    const text = rest.join("|").trim();
    const ch = Number(chStr);
    const where = `${book}.${chStr}`;
    if (!Number.isInteger(ch) || ch < 1 || ch > COUNTS[book]) { err(`${where} 章号不对`); continue; }
    if (!"ABC".includes(conf) || conf.length !== 1) err(`${where} 把握须为 A/B/C`);
    if (rows[ch] || hidden.has(ch)) err(`${where} 重复`);
    lintText(where, text, 100);
    if (hide) {
      // 第 1 章的背景条带着「全书导读」入口；只有摩西五经的入口在章首卡上，别的卷不能收掉
      if (ch === 1 && !MOSES_BOOKS.has(book)) err(`${where} 不能不显示：全书导读的入口在这一条里`);
      hidden.add(ch);
      hiddenTotal += 1;
      continue;
    }
    rows[ch] = [text, conf, linksFor(text, book, ch)];
    chapterTotal += 1;
  }
  for (let c = 1; c <= COUNTS[book]; c++) if (!rows[c] && !hidden.has(c)) warns.push(`${book}.${c} 缺`);
  chapters[book] = rows;
}

const intros = {};
for (const book of BOOKS) {
  const f = D(`data/chapter-context/intros/${book}.json`);
  if (!fs.existsSync(f)) continue;
  const j = JSON.parse(fs.readFileSync(f, "utf8"));
  for (const k of ["author", "to", "bg", "theme", "date", "conf"]) if (!j[k]) err(`${book} 导读缺 ${k}`);
  if (!"ABC".includes(j.conf)) err(`${book} 导读把握须为 A/B/C`);
  for (const k of ["author", "to", "bg", "theme"]) lintText(`${book}.intro.${k}`, j[k], 160);
  if (/教会普遍认为|一般认为|历来认为|传统认为|传统上认为|据说|相传|有人认为/.test(j.author + j.date + j.to)) err(`${book} 作者/背景用了模糊说法；作者与背景以 data/book-authorship.json 为准（JOSHUA 2026-12-24）`);
  const all = `${j.author}${j.to}${j.bg}${j.theme}`;
  intros[book] = { ...j, links: linksFor(all, book, null) };
}

for (const w of warns) console.log("提示：", w);
if (errors.length) {
  for (const e of errors) console.error("错误：", e);
  process.exit(1);
}

const out1 = JSON.stringify({ v: 1, books: chapters });
const out2 = JSON.stringify({ v: 1, books: intros });
const f1 = D("data/read-chapter-context.json");
const f2 = D("data/read-book-intros.json");
if (check) {
  const same = fs.existsSync(f1) && fs.existsSync(f2) && fs.readFileSync(f1, "utf8") === out1 && fs.readFileSync(f2, "utf8") === out2;
  if (!same) { console.error("产出不是最新，请先跑 node tools/gen-chapter-context.mjs"); process.exit(1); }
} else {
  fs.writeFileSync(f1, out1);
  fs.writeFileSync(f2, out2);
}
console.log(`章前背景 ${chapterTotal} 章（另有 ${hiddenTotal} 章没有可说的，不显示），全书导读 ${Object.keys(intros).length} 卷`);
