#!/usr/bin/env node
/**
 * 神学辨正页的经文原文：扫 lib/bible/book-guide/doctrine.ts 里写的出处（"2TI 3:16" 这种），
 * 从本地和合本（简/繁）与 WEB 取出，写 data/doctrine-verses.json（页面懒加载）与读经页索引 data/doctrine-verse-index.json。不手打经文。
 * 用法：node tools/gen-doctrine-verses.mjs          生成
 *       node tools/gen-doctrine-verses.mjs --check  核对已提交的文件与出处一致
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const src = readFileSync(join(root, "lib/bible/book-guide/doctrine.ts"), "utf8");
const keys = [...new Set([...src.matchAll(/"([1-3A-Z]{3} \d+:\d+(?:-\d+)?)"/g)].map((m) => m[1]))];
const open = (n) => new DatabaseSync(join(root, `data/bible/sqlite/${n}.sqlite`), { readOnly: true });
const dbs = { cn: open("cuv-simp"), tw: open("cuv-trad"), en: open("web-en") };
const out = {};
for (const k of keys) {
  const m = /^(\w{3}) (\d+):(\d+)(?:-(\d+))?$/.exec(k);
  const [b, c, v1, v2] = [m[1], +m[2], +m[3], +(m[4] ?? m[3])];
  out[k] = {};
  for (const [lang, db] of Object.entries(dbs)) {
    const rows = db
      .prepare("SELECT verse v, text t FROM verse WHERE book_id = ? AND chapter = ? AND verse BETWEEN ? AND ? ORDER BY verse")
      .all(b, c, v1, v2);
    if (rows.length !== v2 - v1 + 1) throw new Error(`${lang} 缺经文：${k}`);
    const sep = lang === "en" ? " " : "";
    out[k][lang] = rows.map((x) => (rows.length > 1 ? `${x.v} ` : "") + x.t.replace(/〔[^〕]*〕/g, "").trim()).join(sep);
  }
}
// 经文 → 辨正条目（读经页在这些节旁放小图标）：每条目（问题或偏差，以 `id: "xxx",` 开头的块）里 refs 的每个出处
// 记成 章 → [起节, 止节, 条目 id]；范围经文整段都算覆盖
const index = {};
for (const block of src.split(/\n  \{\n    id: "/).slice(1)) {
  const id = block.slice(0, block.indexOf('"'));
  const refs = /refs: \[([^\]]*)\]/.exec(block);
  if (!refs) continue;
  for (const [, k] of refs[1].matchAll(/"([1-3A-Z]{3} \d+:\d+(?:-\d+)?)"/g)) {
    const m = /^(\w{3}) (\d+):(\d+)(?:-(\d+))?$/.exec(k);
    (index[`${m[1]}.${m[2]}`] ??= []).push([+m[3], +(m[4] ?? m[3]), id]);
  }
}
const sorted = Object.fromEntries(Object.entries(index).sort(([a], [b]) => a.localeCompare(b)));
const files = [
  [join(root, "data/doctrine-verses.json"), JSON.stringify(out, null, 1) + "\n"],
  [join(root, "data/doctrine-verse-index.json"), JSON.stringify(sorted) + "\n"],
];
if (process.argv.includes("--check")) {
  for (const [file, text] of files) {
    let cur = "";
    try { cur = readFileSync(file, "utf8"); } catch {}
    if (cur !== text) { console.error(`${file} 与出处不一致，请运行 node tools/gen-doctrine-verses.mjs`); process.exit(1); }
  }
  console.log(`神学辨正经文与读经页索引核对通过（${keys.length} 处，${Object.keys(sorted).length} 章）`);
} else { for (const [file, text] of files) writeFileSync(file, text); console.log(`已生成 ${keys.length} 处经文、${Object.keys(sorted).length} 章索引`); }
