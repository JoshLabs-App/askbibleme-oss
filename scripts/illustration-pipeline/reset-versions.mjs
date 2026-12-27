#!/usr/bin/env node
/**
 * 一次性清理：文案改过的章，强制用最终文案重画一次，并统一换名版本。
 *
 * 背景：文案（scenes*.jsonl）被多轮改写，已出的图可能画的是旧版描述。
 * 这里把「最终稿与旧稿不同」的章全部标成 -v2、删掉本地旧图与上传记录，
 * 让流水线按最终文案重新出图；R2 上旧名文件由 delete-old-r2.mjs 在发布成功后清理。
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));

/* 读最终稿（每章取 mtime 最新的）与旧稿（.bak） */
function load(pred) {
  const m = new Map();
  for (const f of readdirSync(DIR).filter(pred)) {
    for (const line of readFileSync(join(DIR, f), "utf8").split("\n")) {
      if (!line.trim()) continue;
      try {
        const r = JSON.parse(line);
        if (r?.scene && r?.book && r?.chapter) m.set(`${r.book}:${r.chapter}`, r.scene);
      } catch {}
    }
  }
  return m;
}
const final = load((n) => /^scenes.*\.jsonl$/.test(n));
const bak = load((n) => /^scenes.*\.jsonl\.bak$/.test(n));

const changed = [];
for (const [k, scene] of final) {
  const old = bak.get(k);
  if (old !== undefined && old !== scene) changed.push(k);
}

/* 统一用 -v2（v1 = 旧文案画的那些） */
const versions = {};
for (const k of changed) {
  const [book, ch] = k.split(":");
  versions[`${book}${String(ch).padStart(2, "0")}`] = "-v2";
}
writeFileSync(join(DIR, "r2-versions.json"), JSON.stringify(versions, null, 0));

/* 删这些章的本地图 + 上传记录，让它们按最终文案重画 */
const upPath = join(DIR, "uploaded.json");
const up = existsSync(upPath) ? JSON.parse(readFileSync(upPath, "utf8")) : {};
let removed = 0;
for (const id of Object.keys(versions)) {
  for (const p of [`png/${id}.png`, `png/${id}.png.hash`, `webp/${id}.webp`, `webp/thumbs/${id}.webp`]) {
    const full = join(DIR, p);
    if (existsSync(full)) {
      rmSync(full);
      removed++;
    }
  }
  delete up[id];
}
writeFileSync(upPath, JSON.stringify(up, null, 0));

console.log(`文案改过的章 ${changed.length} · 标记 -v2 ${Object.keys(versions).length} · 删本地文件 ${removed}`);
