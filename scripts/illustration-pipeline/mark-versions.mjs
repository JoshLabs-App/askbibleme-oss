#!/usr/bin/env node
/**
 * 重画图要换 R2 文件名：同名覆盖会被 CDN 缓存住，线上还是旧图。
 * 这个脚本把「需要换名的图」记进 r2-versions.json：{ 本地id: "-v2" }。
 *
 * 判定：某章的文案在旧稿（.bak）与最终稿之间变过 → 旧图作废 → 重画并换名。
 * 换名后的 key：read/illust/gen-<id>-v2.webp
 */
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
const VERS = join(DIR, "r2-versions.json");

/* 读旧稿与最终稿 */
function load(pred) {
  const m = new Map();
  for (const f of readdirSync(DIR).filter(pred)) {
    for (const line of readFileSync(join(DIR, f), "utf8").split("\n")) {
      if (!line.trim()) continue;
      try {
        const o = JSON.parse(line);
        if (o?.scene && o?.book && o?.chapter) m.set(`${o.book}:${o.chapter}`, o.scene);
      } catch {}
    }
  }
  return m;
}
const final = load((n) => /^scenes.*\.jsonl$/.test(n));
const bak = load((n) => /^scenes.*\.jsonl\.bak$/.test(n));

/* 已有的版本表 */
const vers = existsSync(VERS) ? JSON.parse(readFileSync(VERS, "utf8")) : {};

/* 哪些章的文案变过 → 需要换名重画 */
const changed = [];
for (const [k, scene] of final) {
  const old = bak.get(k);
  if (old !== undefined && old !== scene) changed.push(k);
}

/* 找出这些章里已经画过图的（png 存在但已被删的也要算） */
/* 保留原 key（book:chapter），别从 id 反解：书卷号自带数字（1CH、2TI…），反解会把 1CH01 当成第 101 章 */
const ids = [];
for (const k of changed) {
  const [book, ch] = k.split(":");
  ids.push({ id: `${book}${String(ch).padStart(2, "0")}`, key: k });
}

/* 已经画过旧版 → 版本号 +1 */
for (const { id, key } of ids) {
  if (vers[id]) continue;
  // 该章画过旧图吗？旧稿存在即说明画过（或将要画）
  if (!bak.has(key)) continue;
  vers[id] = "-v2";
}

writeFileSync(VERS, JSON.stringify(vers, null, 0));
console.log(`文案变过的章 ${changed.length} · 需要换名重画 ${Object.keys(vers).length}`);
