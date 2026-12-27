#!/usr/bin/env node
/**
 * 异端辨识对比卡：读 data/heresy-cards.json，从本地和合本（简/繁）与 WEB 取经文原文，
 * 写 data/heresy-card-verses.json（卡片懒加载）与读经页索引 data/heresy-card-index.json（章 → [起节, 止节, 卡 id]）。不手打经文。
 * 用法：node tools/gen-heresy-cards.mjs          生成
 *       node tools/gen-heresy-cards.mjs --check  核对已提交的文件与卡片内容一致
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const src = JSON.parse(readFileSync(join(root, "data/heresy-cards.json"), "utf8"));
const REF = /^(\w{3}) (\d+):(\d+)(?:-(\d+))?$/;
const open = (n) => new DatabaseSync(join(root, `data/bible/sqlite/${n}.sqlite`), { readOnly: true });
const dbs = { cn: open("cuv-simp"), tw: open("cuv-trad"), en: open("web-en") };

const keys = new Set();
for (const c of src.cards) {
  if (c.verses.length < 2 || c.verses.length > 4) throw new Error(`${c.id}：经文须 2 到 4 节`);
  for (const v of c.verses) keys.add(v.ref);
  for (const a of c.answers) keys.add(a.ref);
}
const verses = {};
for (const k of keys) {
  const m = REF.exec(k);
  if (!m) throw new Error(`出处格式不对：${k}`);
  const [b, c, v1, v2] = [m[1], +m[2], +m[3], +(m[4] ?? m[3])];
  verses[k] = {};
  for (const [lang, db] of Object.entries(dbs)) {
    const rows = db
      .prepare("SELECT verse v, text t FROM verse WHERE book_id = ? AND chapter = ? AND verse BETWEEN ? AND ? ORDER BY verse")
      .all(b, c, v1, v2);
    if (rows.length !== v2 - v1 + 1) throw new Error(`${lang} 缺经文：${k}`);
    const sep = lang === "en" ? " " : "";
    verses[k][lang] = rows.map((x) => (rows.length > 1 ? `${x.v} ` : "") + x.t.replace(/〔[^〕]*〕/g, "").trim()).join(sep);
  }
}

// 读经页索引：每张卡的每处经文记到它的章；范围经文整段覆盖，小图标只放在第一节
const index = {};
for (const c of src.cards) {
  for (const v of c.verses) {
    const m = REF.exec(v.ref);
    (index[`${m[1]}.${m[2]}`] ??= []).push([+m[3], +(m[4] ?? m[3]), c.id]);
  }
}
const sorted = Object.fromEntries(Object.entries(index).sort(([a], [b]) => a.localeCompare(b)));
const files = [
  [join(root, "data/heresy-card-verses.json"), JSON.stringify(verses, null, 1) + "\n"],
  [join(root, "data/heresy-card-index.json"), JSON.stringify(sorted) + "\n"],
];
if (process.argv.includes("--check")) {
  for (const [file, text] of files) {
    let cur = "";
    try { cur = readFileSync(file, "utf8"); } catch {}
    if (cur !== text) { console.error(`${file} 与卡片内容不一致，请运行 node tools/gen-heresy-cards.mjs`); process.exit(1); }
  }
  console.log(`异端辨识对比卡核对通过（${src.cards.length} 张，${keys.size} 处经文，${Object.keys(sorted).length} 章）`);
} else {
  for (const [file, text] of files) writeFileSync(file, text);
  console.log(`已生成 ${src.cards.length} 张卡、${keys.size} 处经文、${Object.keys(sorted).length} 章索引`);
}
