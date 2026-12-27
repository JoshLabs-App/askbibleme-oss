#!/usr/bin/env node
/**
 * 从 scenes*.jsonl 生成 jobs.jsonl（生图任务清单）。
 *
 * 读的是**最终稿**（scenes*.jsonl，不含 .bak 旧稿），所以文案改过之后，
 * 重新跑这个脚本会拿到新描述；已经出图但文案变了的章，由 check-stale.py 删掉重画，
 * 并由 mark-versions.mjs 给它们换 R2 文件名（同名覆盖会被 CDN 缓存住）。
 *
 * 两处额外逻辑：
 *  1. **重画换 seed**（reseed.json）：同一份文案 + 同一个 seed 会重画出**同一张坏图**，
 *     所以人工标记「需重画」的章要换一个 seed。apply-review-marks.py 把累计偏移记在
 *     reseed.json 里（第一次 +100000、第二次 +200000……），这里只负责把它加到 seed 上。
 *     偏移只在 apply-review-marks.py 处理人工标记时才会变，**别的 id 的 seed 一个字节都不变**。
 *  2. **下架不再画**（dropped.json）：JOSHUA 标「下架」的章不重画、不上传、不上线。
 */
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
const HEAD = `Widescreen 16:9 panoramic watercolor painting illustration, soft painterly washes, warm golden light, wide cinematic establishing shot with deep perspective. Bible story scene, historical storybook realism watercolor. Full scene visible, figures placed within a grand landscape or setting, the key moment clear but never a face close-up, no face close-up. No modern objects, no text, no captions, no watermark.`;
const NEG = "text, caption, watermark, signature, close-up, portrait, modern clothing, dress, skirt, suit, glasses, car, city skyline, gun, deformed, extra fingers, extra limbs, bad anatomy, blurry";

const map = new Map();
for (const f of readdirSync(DIR).filter((n) => /^scenes.*\.jsonl$/.test(n))) {
  for (let line of readFileSync(join(DIR, f), "utf8").split("\n")) {
    line = line.trim();
    if (!line) continue;
    try {
      const r = JSON.parse(line);
      if (r?.scene && r?.book && r?.chapter) map.set(`${r.book}:${r.chapter}`, r);
    } catch {}
  }
}

/* ── 重画偏移：人工标记「需重画」的章换一个 seed ─────────────────────────
   reseed.json: { "<本地id>": { "offset": 100000, "sha": "...", "at": "..." } }
   offset 是累计偏移（第一次 100000、第二次 200000……），只在 apply-review-marks.py
   里变；没被标记的 id 查不到 → offset = 0 → seed 与以前逐字节相同。 */
const RESEED = join(DIR, "reseed.json");
let reseed = {};
if (existsSync(RESEED)) {
  try {
    const raw = JSON.parse(readFileSync(RESEED, "utf8"));
    reseed = raw && typeof raw === "object" ? raw : {};
  } catch {}
}
const offsetOf = (id) => {
  const v = reseed[id]?.offset;
  return Number.isFinite(Number(v)) ? Number(v) : 0;
};

/* ── 下架的章不再画 ──────────────────────────────────────────────────────────
   dropped.json: { "<本地id>": { "at": "...", ... } }（apply-review-marks.py 写的） */
const DROPPED = join(DIR, "dropped.json");
let droppedIds = [];
if (existsSync(DROPPED)) {
  try {
    const raw = JSON.parse(readFileSync(DROPPED, "utf8"));
    droppedIds = Object.keys(raw && typeof raw === "object" ? raw : {});
  } catch {}
}

const jobs = [...map.values()].map((s) => {
  const id = s.book + String(s.chapter).padStart(2, "0");
  return {
    id,
    prompt: `${HEAD}\n\n${s.scene}\n`,
    negative: NEG,
    seed: 1000 + (s.book.charCodeAt(0) * 31 + s.chapter * 7) % 9000 + offsetOf(id),
    out: `png/${s.book}${String(s.chapter).padStart(2, "0")}.png`,
    /* 文案指纹：出图时写进 png/<id>.hash，之后用来判断「这张图是不是用现在这版文案画的」 */
    sceneHash: createHash("sha1").update(s.scene).digest("hex").slice(0, 12),
  };
});
/* ── 被隔离的 id 不再重画 ──────────────────────────────────────────────────
   detect-bad-images.py --delete 判定同一张图连续 2 次都是废图，就把它挪到
   png-rejected/ 并从 uploaded.json 移除（这一章不进线上数据）。
   这里再排掉它，免得下一轮又去生成一张一样的废图。 */
const RETRIES = join(DIR, "bad-retries.json");
const MAX_BAD_RETRIES = 2;
let quarantined = [];
if (existsSync(RETRIES)) {
  try {
    const retries = JSON.parse(readFileSync(RETRIES, "utf8"));
    quarantined = Object.keys(retries).filter((k) => Number(retries[k]) >= MAX_BAD_RETRIES);
  } catch {}
}
const skip = new Set([...quarantined, ...droppedIds]);
const finalJobs = skip.size ? jobs.filter((j) => !skip.has(j.id)) : jobs;

writeFileSync(join(DIR, "jobs.jsonl"), finalJobs.map((j) => JSON.stringify(j)).join("\n") + "\n");
console.log(`[${new Date().toLocaleTimeString("zh-CN", { hour12: false })}] jobs ${finalJobs.length}` + (quarantined.length ? `（隔离不画 ${quarantined.length} 张：${quarantined.join(" ")}）` : "") + (droppedIds.length ? `（下架不画 ${droppedIds.length} 张）` : ""));
