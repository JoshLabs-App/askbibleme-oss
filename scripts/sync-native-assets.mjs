#!/usr/bin/env node
/**
 * 把仓库内真源复制到 iOS / Android 的资源目录（构建时同步，不进 Git）。
 *
 * 背景（仓库瘦身第三批，2026-12-25）：双端各存一份的复制件已从 Git 移除，
 * .gitignore 忽略复制结果；真源只留一份，构建前跑本脚本落回原路径，
 * Xcode（文件系统同步组）/ Gradle（assets 目录）照常打包，离线读经不受影响。
 *
 * 真源 → 双端目标：
 *   data/bible/sqlite/{web-en,cuv-simp,cuv-trad,scripture-xrefs}.sqlite
 *   （本体存 R2，native:sync 先 fetch bible-sqlite 拉回）
 *   data/companion/companion-index.json（本体存 R2，native:sync 先 fetch data-json 拉回）
 *   data/bible-reading-plans/built/*.json → reading-plans/（大文件同上存 R2）
 * home-verse-manifest.json 仓库内无真源，存 R2（batch apps-copies），
 * 由 fetch-assets 拉回，见 docs/assets-r2.md；app-pack 由
 * tools/build-app-pack.mjs --sync-native 生成（npm run build:kernel）。
 *
 * 用法：node scripts/sync-native-assets.mjs [--check]
 *   --check 只校验双端复制件与真源哈希一致，不写文件。
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const checkOnly = process.argv.includes("--check");
const TARGET_DIRS = [
  "apps/askbible-ios/AskBible/Resources",
  "apps/askbible-android/app/src/main/assets",
];

const COPIES = [
  ...["web-en.sqlite", "cuv-simp.sqlite", "cuv-trad.sqlite", "scripture-xrefs.sqlite"].map(
    (name) => ({ src: `data/bible/sqlite/${name}`, destName: name }),
  ),
  { src: "data/companion/companion-index.json", destName: "companion-index.json" },
];
const plansDir = path.join(root, "data/bible-reading-plans/built");
for (const name of fs.readdirSync(plansDir).filter((n) => n.endsWith(".json")).sort()) {
  COPIES.push({ src: `data/bible-reading-plans/built/${name}`, destName: `reading-plans/${name}` });
}

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

let copied = 0;
let skipped = 0;
const failed = [];
for (const { src, destName } of COPIES) {
  const srcPath = path.join(root, src);
  if (!fs.existsSync(srcPath)) {
    failed.push(`${src}（真源缺失）`);
    continue;
  }
  const data = fs.readFileSync(srcPath);
  const hash = sha256(data);
  for (const dir of TARGET_DIRS) {
    const dest = path.join(root, dir, destName);
    if (fs.existsSync(dest) && sha256(fs.readFileSync(dest)) === hash) {
      skipped += 1;
      continue;
    }
    if (checkOnly) {
      failed.push(`${dir}/${destName}（缺失或与真源不一致，跑 npm run native:sync）`);
      continue;
    }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, data);
    copied += 1;
  }
}
console.log(
  `[sync-native-assets] 完成：复制 ${copied}，已一致跳过 ${skipped}，失败 ${failed.length}（真源 ${COPIES.length} 个 × 双端）`,
);
if (failed.length > 0) {
  for (const f of failed) console.error(`[sync-native-assets] ✗ ${f}`);
  process.exit(1);
}
