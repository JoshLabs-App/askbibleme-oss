#!/usr/bin/env node
/**
 * 看电视端最近的上报（D-391）：电视自带浏览器的 UA、屏幕尺寸、播放错误码都在这里。
 *
 * 用法：
 *   node scripts/tv-reports.mjs            最近 40 条
 *   node scripts/tv-reports.mjs 100        最近 100 条
 *   node scripts/tv-reports.mjs 40 hello   只看某类（hello / verse-audio-error / media-error …）
 */
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const workerDir = join(repoRoot, "workers", "askbible-sync");

const limit = Math.max(1, Math.min(500, Number.parseInt(process.argv[2] || "40", 10) || 40));
const kindFilter = String(process.argv[3] || "").trim();

const sql = kindFilter
  ? `SELECT id, created_at, kind, ua, path, payload_json FROM tv_reports WHERE kind = '${kindFilter.replace(/'/g, "''")}' ORDER BY id DESC LIMIT ${limit}`
  : `SELECT id, created_at, kind, ua, path, payload_json FROM tv_reports ORDER BY id DESC LIMIT ${limit}`;

let out = "";
try {
  out = execFileSync(
    "npx",
    ["wrangler", "d1", "execute", "askbible-sync", "--remote", "--command", sql],
    { cwd: workerDir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
} catch (err) {
  console.error("读取失败：", String(err.stderr || err.message || err).slice(0, 800));
  process.exit(1);
}

const rows = [];
try {
  // wrangler 输出是一段 pretty-print 的 JSON 数组，前面还有几行说明文字
  const start = String(out).indexOf("[");
  const parsed = start >= 0 ? JSON.parse(String(out).slice(start)) : [];
  for (const item of parsed) {
    if (Array.isArray(item?.results)) rows.push(...item.results);
    else if (item?.result) rows.push(item.result);
  }
} catch (e) {
  console.error("解析 wrangler 输出失败：", String(e.message).slice(0, 200));
  console.error(String(out).slice(0, 500));
  process.exit(1);
}

if (!rows.length) {
  console.log("没有电视上报记录。");
  console.log("提示：电视浏览器打开 https://xd.askbible.me/tv 会自动上报一条 hello。");
  process.exit(0);
}

for (const r of rows) {
  const at = new Date(Number(r.created_at)).toLocaleString("sv-SE");
  let payload = r.payload_json;
  try {
    payload = JSON.stringify(JSON.parse(r.payload_json));
  } catch {
    /* 原样 */
  }
  if (payload.length > 320) payload = `${payload.slice(0, 320)}…`;
  console.log(`#${r.id} ${at} [${r.kind}]${r.path ? ` ${r.path}` : ""}`);
  if (r.ua) console.log(`   UA: ${r.ua}`);
  console.log(`   ${payload}`);
}
console.log(`\n共 ${rows.length} 条。`);
