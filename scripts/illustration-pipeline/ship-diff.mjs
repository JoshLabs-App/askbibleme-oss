#!/usr/bin/env node
/**
 * 算「距上次成功发布，本轮新增了多少张图」。
 *
 * 之前用 .ship-last-count 单文件记数，坏在两处：
 *   1. 那个文件里存的是章节总数（1139），跟图片数不是一个量纲 → 差值永远是负数；
 *   2. 计数口径只数 /^gen-[A-Z]/ 一种 id 形态，跟数据里的实际条目对不上。
 * 改成拿「上次发布时的那份 extra.json」跟当前工作区的逐条比对，口径自洽、不依赖外部记忆。
 *
 * 判定「变了」：同一条目 id 下，img / caption / title 任一不同算变了；
 * 工作区有、发布版没有的，算新增。发布版有、工作区没有的，算减少（单独报出来）。
 *
 *   node ship-diff.mjs                 # 打印新增数
 *   node ship-diff.mjs --verbose       # 附带明细
 */
import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const DIR = dirname(fileURLToPath(import.meta.url));
const REPO = "/Users/joshua/Desktop/APP/圣经项目/01AskBible";
const EXTRA = join(REPO, "data/read-illustrations-extra.json");
const PUBLISHED = join(DIR, ".ship-published.json");
const VERBOSE = process.argv.includes("--verbose");

/** 取上次发布时的 extra.json：优先用快照，没有就用 git HEAD 那份（线上正在服务的那版） */
function publishedExtra() {
  if (existsSync(PUBLISHED)) {
    try {
      return JSON.parse(readFileSync(PUBLISHED, "utf8"));
    } catch {}
  }
  const r = spawnSync("git", ["show", "HEAD:data/read-illustrations-extra.json"], {
    cwd: REPO,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.status === 0 && r.stdout) {
    try {
      return JSON.parse(r.stdout);
    } catch {}
  }
  return { items: [] };
}

/** 发布后调用：把当前这份记成「已发布」，下次比对就以它为基准 */
export function snapshotPublished() {
  copyFileSync(EXTRA, PUBLISHED);
  return PUBLISHED;
}

function genMap(doc) {
  const m = new Map();
  for (const e of doc.items ?? []) {
    if (!e.gen) continue;
    m.set(e.id, e);
  }
  return m;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes("--snapshot")) {
    console.log(`已记录发布基准：${snapshotPublished()}`);
    process.exit(0);
  }
  const cur = JSON.parse(readFileSync(EXTRA, "utf8"));
  const prev = publishedExtra();
  const cm = genMap(cur);
  const pm = genMap(prev);

  let changed = 0;
  const addedIds = [];
  const changedIds = [];
  for (const [id, e] of cm) {
    const p = pm.get(id);
    if (!p) {
      changed++;
      addedIds.push(id);
      continue;
    }
    if (p.img !== e.img || p.caption !== e.caption || p.title !== e.title) {
      changed++;
      changedIds.push(id);
    }
  }
  const droppedIds = [...pm.keys()].filter((id) => !cm.has(id));
  // 下架也要发布，否则网站上永远还是那张图（等重画的章由 build-extra 留着旧图，不会算进来）
  changed += droppedIds.length;

  console.log(
    `生成图：发布版 ${pm.size} 条 · 本轮 ${cm.size} 条 · ` +
      `新增 ${addedIds.length} · 换图/改文 ${changedIds.length} · 合计可发布 ${changed} · 少了 ${droppedIds.length}`,
  );
  if (VERBOSE) {
    if (addedIds.length) console.log("  新增：", addedIds.slice(0, 30).join(" "));
    if (changedIds.length) console.log("  换图：", changedIds.slice(0, 30).join(" "));
    if (droppedIds.length) console.log("  减少：", droppedIds.slice(0, 30).join(" "));
  }
  console.log(changed);
}
