#!/usr/bin/env node
/**
 * 从 scenes.jsonl 生成提示词 + 生图 + 转 webp + 缩略图。
 *
 * 提示词 = 统一风格头 + scene（英文画面描述）。
 * 生图必须带 --base-model qwen-image-2.1-turbo（漏了会把 Turbo 当普通版跑，画面碎）。
 * 断点续跑：已存在的 png / webp 直接跳过。
 *
 *   node gen-images.mjs --limit 5
 *   node gen-images.mjs --book PSA
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
const SNAP =
  "/Users/joshua/Desktop/APP/00AIMODEL/huggingface-hub/models--mflux-community--qwen-image-2-1-turbo-mflux-q4/snapshots/84970354375db04f65d3cd23ee7890ca11956e37";
const MFLUX = `${process.env.HOME}/.local/bin/mflux-generate-qwen-2.1`;

const arg = (k, d) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1] : d;
};
const LIMIT = Number(arg("--limit", "0"));
const ONLY = arg("--book", "");

const PROMPTS = join(DIR, "prompts");
const PNG = join(DIR, "png");
const WEBP = join(DIR, "webp");
const THUMB = join(DIR, "webp", "thumbs");
for (const d of [PROMPTS, PNG, WEBP, THUMB]) mkdirSync(d, { recursive: true });

/* 统一风格头（与创世记 50 章定稿口径一致） */
const HEAD = `Widescreen 16:9 panoramic watercolor painting illustration, soft painterly washes, warm golden light, wide cinematic establishing shot with deep perspective. Bible story scene, historical storybook realism watercolor. Full scene visible, figures placed within a grand landscape or setting, the key moment clear but never a face close-up, no face close-up. No modern objects, no text, no captions, no watermark.`;

/* 反面词：不要文字、不要现代、不要脸部特写、不要神的人形 */
const NEG = "text, caption, watermark, signature, close-up, portrait, modern clothing, dress, skirt, suit, glasses, car, city skyline, gun, deformed, extra fingers, extra limbs, bad anatomy, blurry";

/* 读文案 */
const scenes = [];
for (const f of ["scenes.jsonl", "scenes-local.jsonl"]) {
  const p = join(DIR, f);
  if (!existsSync(p)) continue;
  for (const line of readFileSync(p, "utf8").split("\n")) {
    if (!line.trim()) continue;
    try {
      const r = JSON.parse(line);
      if (r?.scene && r?.book && r?.chapter) scenes.push(r);
    } catch {}
  }
}
/* 去重（后写的覆盖先写的） */
const map = new Map();
for (const s of scenes) map.set(`${s.book}:${s.chapter}`, s);
let todo = [...map.values()];
if (ONLY) todo = todo.filter((s) => s.book === ONLY);
todo.sort((a, b) => a.book.localeCompare(b.book) || a.chapter - b.chapter);
if (LIMIT) todo = todo.slice(0, LIMIT);

console.log(`待生图 ${todo.length} 张（共 ${map.size} 章有文案）`);

const t0 = Date.now();
let made = 0;
let skipped = 0;

for (const s of todo) {
  const id = `${s.book}${String(s.chapter).padStart(2, "0")}`;
  const png = join(PNG, `${id}.png`);
  const webp = join(WEBP, `${id}.webp`);
  const thumb = join(THUMB, `${id}.webp`);
  const promptFile = join(PROMPTS, `${id}.txt`);

  if (existsSync(webp) && existsSync(thumb)) {
    skipped++;
    continue;
  }

  writeFileSync(promptFile, `${HEAD}\n\n${s.scene}\n`);
  const seed = 1000 + (s.book.charCodeAt(0) * 31 + s.chapter * 7) % 9000;

  if (!existsSync(png)) {
    try {
      execFileSync(
        MFLUX,
        [
          "--base-model", "qwen-image-2.1-turbo",
          "--model", SNAP,
          "--prompt-file", promptFile,
          "--negative-prompt", NEG,
          "--seed", String(seed),
          "--steps", "8",
          "--width", "1280",
          "--height", "720",
          "--output", png,
        ],
        { stdio: "pipe", env: { ...process.env, HF_HUB_OFFLINE: "1" } },
      );
    } catch (e) {
      const msg = (e.stderr?.toString() ?? e.message ?? "").slice(-300);
      console.error(`✗ ${id} 生图失败：${msg}`);
      continue;
    }
  }

  try {
    execFileSync("cwebp", ["-q", "85", png, "-o", webp], { stdio: "pipe" });
    // 缩略图：先 sips 缩到 160×90，再转 webp（约 3KB）
    const tmp = png.replace(/\.png$/, "-thumb.png");
    execFileSync("sips", ["-Z", "160", png, "--out", tmp], { stdio: "pipe" });
    execFileSync("sips", ["-c", "90", "160", tmp], { stdio: "pipe" });
    execFileSync("cwebp", ["-q", "82", tmp, "-o", thumb], { stdio: "pipe" });
    execFileSync("rm", ["-f", tmp], { stdio: "pipe" });
  } catch (e) {
    console.error(`✗ ${id} 转 webp 失败：${e.message}`);
    continue;
  }

  made++;
  const el = ((Date.now() - t0) / 60000).toFixed(1);
  process.stdout.write(`✓ ${id} ${s.title} (${made} 新 / ${skipped} 跳过, ${el} 分钟)\n`);
}

console.log(`\n完成：新生成 ${made} 张，跳过 ${skipped} 张。用时 ${((Date.now() - t0) / 60000).toFixed(1)} 分钟`);
