#!/usr/bin/env node
/**
 * 删掉 R2 上被换名取代的旧图（文案改了重画，新图用 -v2 文件名）。
 * 旧名文件留着会让审阅时误看旧图，必须删。
 *
 *   node delete-old-r2.mjs --dry     # 只报告
 *   node delete-old-r2.mjs           # 真删
 */
import { spawnSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
const REPO = "/Users/joshua/Desktop/APP/圣经项目/01AskBible";
const BUCKET = "askbible-media";
const PREFIX = "read/illust";
const PUBLIC = "https://media.askbible.me";

const DRY = process.argv.includes("--dry");
const VERS = join(DIR, "r2-versions.json");
if (!existsSync(VERS)) {
  console.log("没有版本表，不用清");
  process.exit(0);
}
const versions = JSON.parse(readFileSync(VERS, "utf8"));
const ids = Object.keys(versions);
console.log(`版本表 ${ids.length} 条 · 清旧名文件`);

/* 数据还指着的旧名不能删：等重画的章，新图传好之前用的就是它 */
const inUse = readFileSync(join(REPO, "data/read-illustrations-extra.json"), "utf8");

let del = 0;
let skip = 0;
let fail = 0;
for (const id of ids) {
  const v = versions[id];
  if (v !== "-v2") continue; // 只清第一代
  for (const key of [`${PREFIX}/gen-${id}.webp`, `${PREFIX}/gen-${id}-thumb.webp`]) {
    if (inUse.includes(`/${key}"`)) {
      skip++;
      continue;
    }
    let online = false;
    try {
      const h = await fetch(`${PUBLIC}/${key}`, { method: "HEAD" });
      online = h.ok;
    } catch {}
    if (!online) {
      skip++;
      continue;
    }
    if (DRY) {
      console.log(`  [dry] ${key}`);
      del++;
      continue;
    }
    const r = spawnSync(
      "npx",
      ["wrangler", "r2", "object", "delete", `${BUCKET}/${key}`, "--remote"],
      { cwd: REPO, encoding: "utf8" },
    );
    if (r.status === 0) {
      del++;
      console.log(`  ✓ 删 ${key}`);
    } else {
      fail++;
      console.error(`  ✗ ${key}: ${(r.stderr || r.stdout || "").slice(0, 160)}`);
    }
  }
}
console.log(`完成：删 ${del} 个（线上没有的跳过 ${skip}）· 失败 ${fail}`);
process.exit(fail ? 1 : 0);
