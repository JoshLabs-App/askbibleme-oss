#!/usr/bin/env node
/**
 * PNG → webp（1280×720 q85）+ 缩略图（160×90，约 3KB）。
 * 小圆标记必须用缩略图，否则每个标记都会下整张图。
 *
 * 转 webp 之前先过一遍图片质量门禁（detect-bad-images.py）：
 * 新出的 PNG 要是废图（纯色/空白/块状崩坏/文件损坏/尺寸不对），就地删掉让流水线重画。
 * 不先拦的话，废图会被转成 webp、传到 R2、最后进到线上数据里。
 *
 * 转完再打印 png / webp / 缩略图的对齐情况（只打印，不删）。
 */
import { readdirSync, existsSync, statSync, unlinkSync, mkdirSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
const PNG = join(DIR, "png");
const WEBP = join(DIR, "webp");
const THUMB = join(DIR, "webp", "thumbs");
const GATE = join(DIR, "detect-bad-images.py");
const FRESH_SEC = 90; // 刚写完的文件先不判（可能正写到一半）

mkdirSync(WEBP, { recursive: true });
mkdirSync(THUMB, { recursive: true });

if (!existsSync(PNG)) {
  console.log("没有 png 目录");
  process.exit(0);
}

const pngFiles = () =>
  readdirSync(PNG).filter((n) => n.endsWith(".png") && !n.endsWith("-thumb.png"));

/* ── 图片质量门禁：只查「还没转 webp 的新图」，坏图就地删掉重画 ───────────── */
function qualityGate(candidates) {
  if (!candidates.length) return [];
  try {
    const r = spawnSync("python3", [GATE, "--delete", "--ids", candidates.join(",")], {
      cwd: DIR,
      encoding: "utf8",
    });
    const out = `${r.stdout || ""}${r.stderr || ""}`;
    const lines = out.split("\n").map((l) => l.trim()).filter((l) => /已删除|已隔离|已清理/.test(l));
    for (const l of lines) console.log(`质量门禁：${l}`);
    if (r.status !== 0 && r.status !== 1) {
      console.error(`⚠ 质量门禁异常退出 ${r.status}：${(r.stderr || "").slice(0, 200)}`);
    }
    return lines;
  } catch (e) {
    console.error(`⚠ 质量门禁执行失败（不影响本次转换）：${e.message}`);
    return [];
  }
}

const now = Date.now();
const pending = pngFiles().map((f) => ({
  f,
  id: f.replace(/\.png$/, ""),
  age: (now - statSync(join(PNG, f)).mtimeMs) / 1000,
}));
/* 刚写完的先不碰（可能正写到一半，读到半张图会误判）：等下一轮再验、才转 */
const fresh = pending.filter((p) => p.age < FRESH_SEC);
const toCheck = pending.filter((p) => p.age >= FRESH_SEC && !existsSync(join(WEBP, `${p.id}.webp`)));

/* 先过质量门禁，废图就地删掉（不转 webp、不上传、不进线上数据） */
qualityGate(toCheck.map((p) => p.id));

const freshIds = new Set(fresh.map((p) => p.id));
let made = 0;
let skipped = 0;
let deferred = 0;
for (const f of pngFiles()) {
  const id = f.replace(/\.png$/, "");
  const webp = join(WEBP, `${id}.webp`);
  const thumb = join(THUMB, `${id}.webp`);
  if (existsSync(webp) && existsSync(thumb)) {
    skipped++;
    continue;
  }
  if (freshIds.has(id)) {
    deferred++;
    continue;
  }
  try {
    if (!existsSync(webp)) execFileSync("cwebp", ["-q", "85", join(PNG, f), "-o", webp], { stdio: "pipe" });
    if (!existsSync(thumb)) {
      const tmp = join(PNG, `${id}-thumb.png`);
      execFileSync("sips", ["-Z", "160", join(PNG, f), "--out", tmp], { stdio: "pipe" });
      execFileSync("sips", ["-c", "90", "160", tmp], { stdio: "pipe" });
      execFileSync("cwebp", ["-q", "82", tmp, "-o", thumb], { stdio: "pipe" });
      unlinkSync(tmp);
    }
    made++;
  } catch (e) {
    console.error(`✗ ${id}: ${e.message}`);
  }
}
console.log(`webp 转换：新 ${made}，已存在 ${skipped}${deferred ? `，刚出图待下一轮 ${deferred}` : ""}`);

/* ── png / webp / 缩略图 对齐检查（只打印，不删）──────────────────────────── */
const pngIds = new Set(pngFiles().map((n) => n.replace(/\.png$/, "")));
const webpIds = new Set(readdirSync(WEBP).filter((n) => n.endsWith(".webp")).map((n) => n.replace(/\.webp$/, "")));
const thumbIds = new Set(readdirSync(THUMB).filter((n) => n.endsWith(".webp")).map((n) => n.replace(/\.webp$/, "")));
const noWebp = [...pngIds].filter((id) => !webpIds.has(id));
const noThumb = [...webpIds].filter((id) => !thumbIds.has(id));
const orphanWebp = [...webpIds].filter((id) => !pngIds.has(id));
console.log(`对齐检查：png ${pngIds.size} · webp ${webpIds.size} · 缩略图 ${thumbIds.size}`);
if (noWebp.length) console.log(`  有 png 没转 webp（${noWebp.length}）：${noWebp.slice(0, 20).join(" ")}${noWebp.length > 20 ? " …" : ""}`);
if (noThumb.length) console.log(`  有 webp 没缩略图（${noThumb.length}）：${noThumb.slice(0, 20).join(" ")}${noThumb.length > 20 ? " …" : ""}`);
if (orphanWebp.length) console.log(`  有 webp 没有对应 png（${orphanWebp.length}）：${orphanWebp.slice(0, 20).join(" ")}${orphanWebp.length > 20 ? " …" : ""}`);
if (!noWebp.length && !noThumb.length && !orphanWebp.length) console.log("  ✓ png / webp / 缩略图一一对应");
