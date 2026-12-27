#!/usr/bin/env node
/**
 * 把生成的插图上传到 R2（askbible-media / read/illust/）。
 * 走 wrangler r2 object put --remote，跳过线上已存在的 key（断点续传）。
 *
 * 上传成功的 id 记进 uploaded.json —— 只有这份清单里的图才算「线上真的有」，
 * 接入数据（build-extra）与审阅页都只认它，避免出现数据指向 404 的图。
 *
 *   node upload-r2.mjs            # 传全部 webp + thumbs
 *   node upload-r2.mjs --limit 20
 */
import { spawnSync } from "node:child_process";
import { readdirSync, existsSync, statSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
const REPO = "/Users/joshua/Desktop/APP/圣经项目/01AskBible";
const BUCKET = "askbible-media";
const PREFIX = "read/illust";
const PUBLIC = "https://media.askbible.me";
const MANIFEST = join(DIR, "uploaded.json");

const arg = (k, d) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1] : d;
};
const LIMIT = Number(arg("--limit", "0"));

/* ── 让路闸门（PAUSE.images / PAUSE.hold）──────────────────────────────
 * 为什么批内也要查：一轮上传要跑 ~8 分钟（2274 个文件各发一次 HEAD），
 * 闸门只在 run-upload.sh 的循环顶层查 → 闸门落下来最坏要 8 分钟才生效，
 * 期间发布测速照样被压着。所以这里每上传 20 个查一次，闸门一落就收工退出。
 * 口径跟 run-images.sh / run-upload.sh 同一套：
 *   第一行 "#created <unix>"、第二行 "#max_age N"（分钟）；没写 #created 的
 *   用文件 mtime 当起点；超过 max_age 自动删文件解锁（防闸门残留永久停摆）。
 */
const GATE_FILES = [join(DIR, "PAUSE.images"), join(DIR, "PAUSE.hold")];
const gateMaxAge = (f) => (f.endsWith("PAUSE.hold") ? 2880 : 90);

function gateBlocks() {
  for (const f of GATE_FILES) {
    if (!existsSync(f)) continue;
    let created = null;
    let max = null;
    try {
      const lines = readFileSync(f, "utf8").split("\n");
      const m = lines[0]?.match(/^#created\s+(\d+)$/);
      if (m) created = Number(m[1]);
      const mm = lines.find((l) => /^#max_age\s+\d+$/.test(l));
      if (mm) max = Number(mm.match(/(\d+)$/)[1]);
    } catch {}
    if (max == null) max = gateMaxAge(f);
    if (created == null) {
      try {
        created = Math.floor(statSync(f).mtimeMs / 1000);
      } catch {}
    }
    if (created != null) {
      const age = Math.floor((Date.now() / 1000 - created) / 60);
      if (age > max) {
        console.log(`[${new Date().toLocaleTimeString("zh-CN")}] 闸门 ${f} 已存在 ${age} 分钟（超过 ${max} 分钟），自动解锁`);
        try {
          unlinkSync(f);
        } catch {}
        continue;
      }
    }
    return f;
  }
  return null;
}

const webpDir = join(DIR, "webp");
const thumbDir = join(DIR, "webp", "thumbs");
if (!existsSync(webpDir)) {
  console.error("没有 webp 目录，先跑 gen-images.mjs");
  process.exit(1);
}

/* 已上传清单（id → 1）：只有这里的图才算线上真的有 */
const uploaded = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : {};

/* 换名表：文案改过要重画的图换文件名（同名覆盖会被 CDN 缓存住） */
const VERS = join(DIR, "r2-versions.json");
const versions = existsSync(VERS) ? JSON.parse(readFileSync(VERS, "utf8")) : {};

/* 被隔离的图（重画 2 次仍是废图）不再上传，也不写进清单，免得它又被塞回线上数据 */
const RETRIES = join(DIR, "bad-retries.json");
const MAX_BAD_RETRIES = 2;
let quarantined = new Set();
if (existsSync(RETRIES)) {
  try {
    const retries = JSON.parse(readFileSync(RETRIES, "utf8"));
    quarantined = new Set(Object.keys(retries).filter((k) => Number(retries[k]) >= MAX_BAD_RETRIES));
  } catch {}
}

/* 文件名规范：gen-<BOOK><ch>.webp / gen-<BOOK><ch>-thumb.webp（重画的带 -v2） */
function keyFor(file, isThumb) {
  const base = file.replace(/\.webp$/, "");
  const v = versions[base] ?? "";
  return isThumb ? `${PREFIX}/gen-${base}${v}-thumb.webp` : `${PREFIX}/gen-${base}${v}.webp`;
}

/* 重画新图必须人工复审通过才上线（2026-12-22 JOSHUA 定）：takedown.json 里的章，新图停在本地「待复审」，不上传、不进 uploaded.json。
   复审通过 = 从 takedown.json 里删掉这一章（review-approve.py）。 */
const heldTakedown = existsSync(join(DIR, "takedown.json")) ? JSON.parse(readFileSync(join(DIR, "takedown.json"), "utf8")) : {};
const held = (id) => Boolean(heldTakedown[id]);
const jobs = [];
for (const f of readdirSync(webpDir).filter((n) => /^[A-Z0-9]+\d+\.webp$/.test(n)).sort()) {
  const id = f.replace(/\.webp$/, "");
  if (quarantined.has(id) || held(id)) continue; // 隔离的废图 / 待复审的重画图：不上传、不进清单
  jobs.push({ id, file: join(webpDir, f), key: keyFor(f, false), size: statSync(join(webpDir, f)).size });
}
for (const f of readdirSync(thumbDir).filter((n) => /^[A-Z0-9]+\d+\.webp$/.test(n)).sort()) {
  const id = f.replace(/\.webp$/, "");
  if (quarantined.has(id) || held(id)) continue;
  jobs.push({ id, file: join(thumbDir, f), key: keyFor(f, true), size: statSync(join(thumbDir, f)).size });
}
const manifestMtime = existsSync(MANIFEST) ? statSync(MANIFEST).mtimeMs : 0;
let todo = process.env.FAST_UPLOAD ? jobs.filter((j) => !(uploaded[j.id] && statSync(j.file).mtimeMs < manifestMtime)) : jobs;
if (LIMIT) todo = todo.slice(0, LIMIT);
console.log(`待上传 ${todo.length} 个文件（共 ${jobs.length}）`);

let ok = 0;
let skip = 0;
let fail = 0;
const t0 = Date.now();
let dirty = false;
let pausedByGate = null;

for (const j of todo) {
  /* 批内查闸门：发布测速落闸门后要尽快收手，不能让这一轮跑满 8 分钟 */
  if (ok + skip + fail > 0 && (ok + skip + fail) % 20 === 0) {
    pausedByGate = gateBlocks();
    if (pausedByGate) {
      console.log(`已暂停上传（${pausedByGate}）—— 本轮提前收手，剩下的下次继续`);
      break;
    }
  }

  /* 线上已有就跳过 */
  try {
    const head = await fetch(`${PUBLIC}/${j.key}`, { method: "HEAD" });
    if (head.ok) {
      skip++;
      uploaded[j.id] = 1;
      dirty = true;
      continue;
    }
  } catch {}

  let okThis = false;
  for (let attempt = 1; attempt <= 3 && !okThis; attempt++) {
    const r = spawnSync(
      "npx",
      ["wrangler", "r2", "object", "put", `${BUCKET}/${j.key}`, `--file=${j.file}`, "--content-type=image/webp", "--remote"],
      { cwd: REPO, encoding: "utf8" },
    );
    if (r.status === 0) {
      okThis = true;
    } else {
      if (attempt < 3) await new Promise((s) => setTimeout(s, 2000 * attempt));
      else {
        fail++;
        console.error(`✗ ${j.key}: ${(r.stderr || r.stdout || "").slice(0, 200)}`);
      }
    }
  }
  if (!okThis) continue;
  ok++;
  uploaded[j.id] = 1;
  dirty = true;
  if (ok % 20 === 0 || ok === todo.length) {
    const el = ((Date.now() - t0) / 1000).toFixed(0);
    process.stdout.write(`  ${ok} 上传 / ${skip} 已存在 / ${fail} 失败（${el}s）\n`);
  }
}

if (dirty) writeFileSync(MANIFEST, JSON.stringify(uploaded, null, 0));
console.log(`\n完成：上传 ${ok}，已存在跳过 ${skip}，失败 ${fail}；清单共 ${Object.keys(uploaded).length} 张`);
if (pausedByGate) {
  // 闸门让路不是失败：退出码 0，让 run-upload.sh 的循环下一轮再判断
  console.log(`（因闸门 ${pausedByGate} 提前结束本轮）`);
  process.exit(0);
}
process.exit(fail ? 1 : 0);
