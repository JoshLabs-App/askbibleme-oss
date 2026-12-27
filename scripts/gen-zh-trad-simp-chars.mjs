#!/usr/bin/env node
/**
 * 生成 lib/bible/zh-trad-simp-chars.ts：繁体字 → 简体字的逐字对照，供经文模糊搜索把繁简统一后再比。
 *
 * 来源就是库里已有的两对平行译本（和合本简 / 繁、OTB 简 / 繁）：同一节字数相同时逐字对齐，
 * 只收这本圣经里真的出现过的字，所以表很小（约 1300 字），不用另装繁简转换库。
 *
 *   node scripts/gen-zh-trad-simp-chars.mjs          # 重新生成
 *   node scripts/gen-zh-trad-simp-chars.mjs --check  # 只核对已提交的表是否和数据一致
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(root, "lib/bible/zh-trad-simp-chars.ts");
const PAIRS = [
  ["cuv-simp", "cuv-trad"],
  ["otb-zh-hans", "otb-zh-hant"],
];
const isHan = (c) => /\p{Script=Han}/u.test(c);

function load(id) {
  const db = new DatabaseSync(path.join(root, "data/bible/sqlite", `${id}.sqlite`), { readOnly: true });
  const map = new Map();
  for (const r of db.prepare("SELECT book_id, chapter, verse, text FROM verse").all()) {
    map.set(`${r.book_id}.${r.chapter}.${r.verse}`, String(r.text ?? ""));
  }
  db.close();
  return map;
}

const counts = new Map();
for (const [simpId, tradId] of PAIRS) {
  const simp = load(simpId);
  for (const [key, trad] of load(tradId)) {
    const s = simp.get(key);
    if (!s) continue;
    const a = Array.from(trad);
    const b = Array.from(s);
    if (a.length !== b.length) continue;
    for (let i = 0; i < a.length; i += 1) {
      if (a[i] === b[i] || !isHan(a[i]) || !isHan(b[i])) continue;
      let c = counts.get(a[i]);
      if (!c) counts.set(a[i], (c = new Map()));
      c.set(b[i], (c.get(b[i]) ?? 0) + 1);
    }
  }
}

const pairs = [];
for (const [t, c] of counts) {
  const sorted = [...c.entries()].sort((x, y) => y[1] - x[1]);
  const total = sorted.reduce((n, [, k]) => n + k, 0);
  if (sorted[0][1] / total < 0.8) continue;
  pairs.push([t, sorted[0][0]]);
}
/** 两边都当繁体出现的字（如「才 / 纔」）只留一个方向，免得互相来回映射。 */
const tradSet = new Set(pairs.map(([t]) => t));
const clean = pairs
  .filter(([t, s]) => !(tradSet.has(s) && pairs.some(([t2, s2]) => t2 === s && s2 === t) && t < s))
  .sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0));

const trad = clean.map(([t]) => t).join("");
const simp = clean.map(([, s]) => s).join("");
const body = `/**
 * 繁体字 → 简体字逐字对照（${clean.length} 字），供经文模糊搜索繁简统一用。
 * 由 scripts/gen-zh-trad-simp-chars.mjs 从库内平行译本对齐生成，不要手改。
 */
export const ZH_TRAD_CHARS =
  "${trad}";
export const ZH_SIMP_CHARS =
  "${simp}";
`;

if (process.argv.includes("--check")) {
  const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, "utf8") : "";
  if (cur !== body) {
    console.error("lib/bible/zh-trad-simp-chars.ts 与数据不一致，请运行 node scripts/gen-zh-trad-simp-chars.mjs");
    process.exit(1);
  }
  console.log(`zh-trad-simp-chars 一致（${clean.length} 字）`);
} else {
  fs.writeFileSync(OUT, body);
  console.log(`写入 ${path.relative(root, OUT)}（${clean.length} 字）`);
}
