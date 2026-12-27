#!/usr/bin/env node
/**
 * 把审阅页整目录上传到 R2，JOSHUA 用网址就能打开（手机也能看），不用传本地文件。
 *
 *   node upload-review.mjs                 # 上传 review/ 全部文件
 *   node upload-review.mjs --src <目录>
 */
import { spawnSync } from "node:child_process";
import { readdirSync, statSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
const REPO = "/Users/joshua/Desktop/APP/圣经项目/01AskBible";
const BUCKET = "askbible-media";
const KEY_PREFIX = "read/review";
const PUBLIC = "https://media.askbible.me";
const MANIFEST = join(DIR, "review-uploaded.json");

const arg = (k, d) => {
  const i = process.argv.indexOf(k);
  return i >= 1 ? process.argv[i + 1] : d;
};
const SRC = arg("--src", join(DIR, "review"));

if (!existsSync(SRC)) {
  console.error(`没有 ${SRC}，先跑 node make-review.mjs`);
  process.exit(1);
}

function walk(d) {
  const out = [];
  for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.isFile()) out.push(p);
  }
  return out;
}

const files = walk(SRC);
let ok = 0;
let skip = 0;
let fail = 0;

/* 只传变动的（大小变了才算变）：全量重传 130 个文件要 3 分半 */
const prev = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : {};
const now = {};

for (const f of files) {
  const rel = relative(SRC, f).replaceAll("\\", "/");
  const key = `${KEY_PREFIX}/${rel}`;
  /* 用内容哈希判重：大小相同但内容变了（加了一张图）也要重传 */
  const hash = createHash("sha1").update(readFileSync(f)).digest("hex").slice(0, 12);
  now[rel] = hash;
  if (prev[rel] === hash) {
    skip++;
    continue;
  }
  const ct = rel.endsWith(".html")
    ? "text/html; charset=utf-8"
    : rel.endsWith(".json")
      ? "application/json; charset=utf-8"
      : "application/octet-stream";
  const r = spawnSync(
    "npx",
    ["wrangler", "r2", "object", "put", `${BUCKET}/${key}`, `--file=${f}`, `--content-type=${ct}`, "--remote"],
    { cwd: REPO, encoding: "utf8" },
  );
  if (r.status === 0) ok++;
  else {
    fail++;
    console.error(`✗ ${key}: ${(r.stderr || r.stdout || "").slice(0, 200)}`);
  }
}
writeFileSync(MANIFEST, JSON.stringify(now));
console.log(`✅ 上传 ${ok} 个文件，未变跳过 ${skip}，失败 ${fail} → ${PUBLIC}/${KEY_PREFIX}/index.html`);
process.exit(fail ? 1 : 0);
