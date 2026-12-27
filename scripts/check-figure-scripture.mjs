#!/usr/bin/env node
/**
 * 圣经人物生平的经文核对（D-532）：
 * 1. 核心经文索引里的每个出处都真实存在；2. 引号里的话（4 字以上）与和合本一字不差；3. 中文索引有几条，英文就有几条、出处相同。
 * 数据：data/legacy-figures-mobile.json（scripts/sync-legacy-figures-bundles.ts 生成）；经文：data/bible/sqlite/cuv-simp.sqlite
 */
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const db = new DatabaseSync(join(root, "data/bible/sqlite/cuv-simp.sqlite"), { readOnly: true });
const verses = db.prepare(
  "SELECT chapter c, verse v, text t FROM verse WHERE book_id = ? AND (chapter * 1000 + verse) BETWEEN ? AND ? ORDER BY chapter, verse",
);
const bookIds = new Map([...read("lib/bible/scripture-books.ts").matchAll(/bookId: "(\w+)", bookName: "([^"]+)"/g)].map((m) => [m[2], m[1]]));
// 只比汉字；和合本旧字形「甚么 / 么 / 那里」与今体视为相同
const norm = (t) =>
  t.replace(/〔[^〕]*〕/g, "").replace(/[^一-鿿]/g, "").replaceAll("甚么", "什么").replace(/(?<!什)么/g, "吗").replaceAll("那里", "哪里");
const refsOf = (body) => [...body.matchAll(/^- ([^\n]+?) (\d+):(\d+)(?:-(?:(\d+):)?(\d+))?/gm)];
const bad = [];
let refCount = 0;

for (const p of JSON.parse(read("data/legacy-figures-mobile.json")).profiles) {
  const body = p.article?.body ?? "";
  const refs = refsOf(body);
  let text = "";
  for (const [label, book, c, v, c2, v2] of refs) {
    refCount += 1;
    const from = Number(c) * 1000 + Number(v);
    const to = Number(c2 ?? c) * 1000 + Number(v2 ?? v);
    const rows = verses.all(bookIds.get(book.trim()) ?? "", from, to);
    const has = (n) => rows.some((r) => r.c * 1000 + r.v === n);
    if (!has(from) || !has(to)) bad.push(`${p.displayNameZh}：出处不存在「${label.slice(2)}」`);
    text += rows.map((r) => r.t).join("");
  }
  for (const [, quote] of body.matchAll(/“([^”]{4,})”/g)) {
    if (!norm(text).includes(norm(quote))) bad.push(`${p.displayNameZh}：引文与和合本不一致「${quote}」`);
  }
  const key = (list) => list.map((m) => m.slice(2).join(":")).join("|");
  if (p.en?.article?.body && key(refsOf(p.en.article.body)) !== key(refs)) bad.push(`${p.displayNameZh}：中英文经文出处不一致`);
}

if (bad.length) {
  console.error(`❌ 圣经人物经文核对未通过（${bad.length} 处）：\n  ${bad.join("\n  ")}`);
  process.exit(1);
}
console.log(`✅ 圣经人物经文核对通过（${refCount} 条出处、引文逐字对过和合本）`);
