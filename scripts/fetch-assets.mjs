#!/usr/bin/env node
/**
 * 按 assets-manifest.json 从 R2 拉回大文件到原路径，并校验 SHA-256。
 * 大文件不进 Git（见 docs/assets-r2.md），本地需要时跑这个脚本还原。
 *
 * 用法：
 *   node scripts/fetch-assets.mjs                  拉全部（本地已有且哈希一致则跳过）
 *   node scripts/fetch-assets.mjs --batch docs-images-pilot
 *   node scripts/fetch-assets.mjs --check          只校验本地文件，不下载
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifestPath = path.join(root, "assets-manifest.json");
const args = process.argv.slice(2);
const checkOnly = args.includes("--check");
const batchIdx = args.indexOf("--batch");
const batch = batchIdx >= 0 ? args[batchIdx + 1] : null;

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const publicBase = String(manifest.publicBase || "").replace(/\/+$/, "");
let assets = manifest.assets || [];
if (batch) assets = assets.filter((a) => a.batch === batch);
if (assets.length === 0) {
  console.error(`[fetch-assets] 没有匹配的资产（batch=${batch || "全部"}）`);
  process.exit(1);
}

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

let ok = 0;
let skipped = 0;
const failed = [];
for (const asset of assets) {
  const dest = path.join(root, asset.path);
  if (fs.existsSync(dest) && sha256(fs.readFileSync(dest)) === asset.sha256) {
    skipped += 1;
    continue;
  }
  if (checkOnly) {
    failed.push(`${asset.path}（本地缺失或哈希不一致）`);
    continue;
  }
  const url = `${publicBase}/${asset.r2Key.split("/").map(encodeURIComponent).join("/")}`;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length !== asset.size) throw new Error(`大小不一致 ${buf.length} != ${asset.size}`);
    if (sha256(buf) !== asset.sha256) throw new Error("SHA-256 不一致");
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, buf);
    ok += 1;
    console.log(`[fetch-assets] ✓ ${asset.path}`);
  } catch (err) {
    failed.push(`${asset.path}（${err.message}）`);
  }
}
console.log(`[fetch-assets] 完成：拉取 ${ok}，本地已一致跳过 ${skipped}，失败 ${failed.length}，共 ${assets.length}`);
if (failed.length > 0) {
  for (const f of failed) console.error(`[fetch-assets] ✗ ${f}`);
  process.exit(1);
}
