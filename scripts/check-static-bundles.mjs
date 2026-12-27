/**
 * 门禁：发布产物里的人物 / 文章数据必须和本次提交里的一致（D-532）。
 * 起因：发布快速通道曾直接拷主目录里几周前的 public/data/static-bundles，把刚上线的 30 位人物冲掉。
 * 用法：node scripts/check-static-bundles.mjs <产物目录>
 */
import fs from "node:fs";
import path from "node:path";

const out = process.argv[2] || "public";
const PAIRS = [
  ["data/legacy-figure-preview.json", "legacy-figure-preview.json"],
  ["data/legacy-figures-timeline.json", "legacy-figures-timeline.json"],
  ["data/legacy-figures-mobile.json", "legacy-figures-mobile.json"],
  ["data/legacy-community-articles.json", "legacy-community-articles.json"],
  ["data/explore-featured-articles/bundle.json", "explore-featured-articles.json"],
];
const bad = PAIRS.filter(([src, name]) => {
  const dst = path.join(out, "data", "static-bundles", name);
  return !fs.existsSync(dst) || !fs.readFileSync(src).equals(fs.readFileSync(dst));
}).map(([, name]) => name);
if (bad.length) {
  console.error(`❌ [static-bundles] ${out} 里的数据和本次提交不一致：${bad.join("、")}`);
  process.exit(1);
}
console.log(`[static-bundles] ✅ ${PAIRS.length} 份数据与本次提交一致`);
