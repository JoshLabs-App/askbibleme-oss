/**
 * 读经页「词条注释」数据生成（说明见 docs/WORD-NOTES-PLAN.md）。
 * 源：data/word-notes/words.json（人工 + 模型互审后的词条，唯一来源，手改只改这里）
 * 产出（进热更包，改词条 = 重跑本脚本再发版）：
 *   data/read-word-notes.json        标记索引：书 → 章 → [节, 词条序号, 正文里的字, 第几次出现]
 *   data/read-word-note-cards.json   卡片内容，点开才取
 * 匹配规则：mode=all 全经匹配、scope 只在指定书卷、manual 只标 refs 里的节；
 * all / scope 每章每词只标第一次，出现在 40 章以上的高频词每卷只标前 2 章；同一节里两个词条重叠，留较长的。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = JSON.parse(fs.readFileSync(path.join(ROOT, "data/word-notes/words.json"), "utf8"));
const bible = JSON.parse(fs.readFileSync(path.join(ROOT, "data/bible/uploads/cuv-simp.json"), "utf8")).books;

const BASIS = {
  J: "经文自证",
  A: "考古或钱币实物",
  F: "约瑟夫著作",
  M: "米示拿等晚出犹太传统",
  D: "圣经词典和学界通说",
  G: "现代地理测量",
  N: "原文与和合本对照",
};
const entries = src.entries.filter((e) => e.status !== "dropped");
const cats = src.meta.cats;
const list = entries.map((e) => e.id);

function occurrenceOf(text, token, start) {
  let n = 0;
  for (let p = text.indexOf(token); p >= 0 && p < start; p = text.indexOf(token, p + 1)) n += 1;
  return n;
}

const candidates = new Map(); // `${book}.${chapter}.${verse}` -> [{w, token, start, end}]
function add(book, chapter, verse, w, m) {
  const key = `${book}.${chapter}.${verse}`;
  const arr = candidates.get(key) ?? [];
  arr.push({ w, token: m[0], start: m.index, end: m.index + m[0].length });
  candidates.set(key, arr);
}
const bookOrder = Object.keys(bible);
const HIGH_FREQ_CHAPTERS = 40;
const HIGH_FREQ_PER_BOOK = 2;
entries.forEach((e, w) => {
  const res = e.match.map((p) => new RegExp(p));
  const firstMatch = (text) => {
    let best = null;
    for (const re of res) {
      const m = re.exec(text);
      if (m && m[0] && (!best || m.index < best.index)) best = m;
    }
    return best;
  };
  if (e.mode === "manual") {
    for (const ref of e.refs) {
      const [b, c, v] = ref.split(".");
      const text = bible[b]?.[c]?.[v];
      const m = text ? firstMatch(text) : null;
      if (m) add(b, c, v, w, m);
    }
    return;
  }
  const found = [];
  for (const b of bookOrder) {
    if (e.scope && !e.scope.includes(b)) continue;
    for (const [c, verses] of Object.entries(bible[b])) {
      for (const v of Object.keys(verses).sort((x, y) => x - y)) {
        const m = firstMatch(verses[v]);
        if (m) {
          found.push([b, c, v, m]);
          break; // 每章每词只标第一次
        }
      }
    }
  }
  // 高频词（出现在 40 章以上）每卷只标前 2 章，免得满屏
  const perBook = new Map();
  for (const [b, c, v, m] of found) {
    const n = perBook.get(b) ?? 0;
    perBook.set(b, n + 1);
    if (found.length > HIGH_FREQ_CHAPTERS && n >= HIGH_FREQ_PER_BOOK) continue;
    add(b, c, v, w, m);
  }
});

const books = {};
let rows = 0;
for (const [key, arr] of candidates) {
  const [b, c, v] = key.split(".");
  const text = bible[b][c][v];
  arr.sort((x, y) => y.end - y.start - (x.end - x.start) || x.start - y.start);
  const kept = [];
  for (const cand of arr) if (!kept.some((k) => cand.start < k.end && cand.end > k.start)) kept.push(cand);
  kept.sort((x, y) => x.start - y.start);
  for (const k of kept) {
    ((books[b] ??= {})[c] ??= []).push([Number(v), k.w, k.token, occurrenceOf(text, k.token, k.start)]);
    rows += 1;
  }
}
for (const b of Object.keys(books)) for (const c of Object.keys(books[b])) books[b][c].sort((x, y) => x[0] - y[0] || x[1] - y[1]);

const cards = {};
for (const e of entries) {
  cards[e.id] = {
    t: e.term,
    c: cats[e.cat],
    ...(e.era ? { e: e.era } : {}),
    g: e.gist,
    m: e.modern,
    b: e.basis.map((k) => BASIS[k]),
    k: e.conf,
    r: e.refs,
    ...(e.see?.length ? { s: e.see } : {}),
    ...(e.img?.src ? { i: e.img } : {}),
  };
}
const credit =
  "词条由整理者起草，经 Gemini 与 GPT 两个独立模型逐条互审并修订，再按经文核对出处；数值只写到依据类别，未逐条核到文献页码，仅供查考参考。";
fs.writeFileSync(path.join(ROOT, "data/read-word-notes.json"), JSON.stringify({ v: 1, list, books }));
fs.writeFileSync(path.join(ROOT, "data/read-word-note-cards.json"), JSON.stringify({ v: 1, credit, cards }));
console.log(`词条 ${entries.length} 条，标记 ${rows} 处，覆盖 ${Object.values(books).reduce((n, b) => n + Object.keys(b).length, 0)} 章`);
