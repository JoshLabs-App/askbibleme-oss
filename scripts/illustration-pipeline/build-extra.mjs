#!/usr/bin/env node
/**
 * 把批量生成的插图接入 AskBible 数据。
 *
 * 读 scenes*.jsonl（文案）+ webp/（图片），产出 data/read-illustrations-extra.json 的 gen:true 条目。
 * 图片地址存 R2 线上完整地址（安卓 WebView 取不到站内相对路径）。
 *
 *   node build-extra.mjs --out /path/to/extra.json
 *   node build-extra.mjs --dry            # 只报告，不写文件
 */
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
const REPO = "/Users/joshua/Desktop/APP/圣经项目/01AskBible";
const MEDIA = "https://media.askbible.me/read/illust";
const EXTRA = process.argv.includes("--out") ? process.argv[process.argv.indexOf("--out") + 1] : join(REPO, "data/read-illustrations-extra.json");

const arg = (k, d) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1] : d;
};
const DRY = process.argv.includes("--dry");

/* ---------- 读文案 ---------- */
const map = new Map();
for (const f of readdirSync(DIR).filter((n) => /^scenes.*\.jsonl$/.test(n))) {
  for (const line of readFileSync(join(DIR, f), "utf8").split("\n")) {
    if (!line.trim()) continue;
    try {
      const r = JSON.parse(line);
      if (r?.scene && r?.book && r?.chapter) map.set(`${r.book}:${r.chapter}`, r);
    } catch {}
  }
}

/* ---------- 读已有 extra（保留手工条目：实拍/考古/模型/创世记 50 章） ---------- */
const extra = JSON.parse(readFileSync(EXTRA, "utf8"));
const items = extra.items ?? [];
const manualAll = items.filter((e) => !e.gen || /^gen_ch\d+$/.test(e.id));
/* 上一版的生成图条目：等重画的章先留着旧图，新图传好了再换，免得网站上空一块 */
const previous = new Map(items.filter((e) => e.gen && e.id.startsWith("gen-")).map((e) => [e.id, e]));
const readMap = (f) => (existsSync(join(DIR, f)) ? JSON.parse(readFileSync(join(DIR, f), "utf8")) : {});
const dropped = readMap("dropped.json");
/* 先下架、等重画（2026-12-22 JOSHUA 定）：在 takedown.json 里的章，新图没传好之前不留旧图 */
const takedown = readMap("takedown.json");
/* keepOld：只是「新图要复审才上线」，旧图照旧留在线上（过期文案被 check-stale 删图重画的章）；不带 keepOld 的才是真下架 */
const isDown = (id) => Boolean(takedown[id]) && !takedown[id].keepOld;
const badRetries = readMap("bad-retries.json");

/* ---------- refs 从脉络重新计算（不信任子代理写的 refs） ---------- */
const chapters = JSON.parse(readFileSync(join(DIR, "chapters.json"), "utf8"));
const lmMap = new Map();
for (const c of chapters) lmMap.set(`${c.book}:${c.chapter}`, c.lm ?? "");

const ZH = {
  GEN: "创世记", EXO: "出埃及记", LEV: "利未记", NUM: "民数记", DEU: "申命记", JOS: "约书亚记",
  JDG: "士师记", RUT: "路得记", "1SA": "撒母耳记上", "2SA": "撒母耳记下", "1KI": "列王纪上",
  "2KI": "列王纪下", "1CH": "历代志上", "2CH": "历代志下", EZR: "以斯拉记", NEH: "尼希米记",
  EST: "以斯帖记", JOB: "约伯记", PSA: "诗篇", PRO: "箴言", ECC: "传道书", SNG: "雅歌",
  ISA: "以赛亚书", JER: "耶利米书", LAM: "耶利米哀歌", EZK: "以西结书", DAN: "但以理书",
  HOS: "何西阿书", JOL: "约珥书", AMO: "阿摩司书", OBA: "俄巴底亚书", JON: "约拿书",
  MIC: "弥迦书", NAM: "那鸿书", HAB: "哈巴谷书", ZEP: "西番雅书", HAG: "哈该书",
  ZEC: "撒迦利亚书", MAL: "玛拉基书", MAT: "马太福音", MRK: "马可福音", LUK: "路加福音",
  JHN: "约翰福音", ACT: "使徒行传", ROM: "罗马书", "1CO": "哥林多前书", "2CO": "哥林多后书",
  GAL: "加拉太书", EPH: "以弗所书", PHP: "腓立比书", COL: "歌罗西书", "1TH": "帖撒罗尼迦前书",
  "2TH": "帖撒罗尼迦后书", "1TI": "提摩太前书", "2TI": "提摩太后书", TIT: "提多书",
  PHM: "腓利门书", HEB: "希伯来书", JAS: "雅各书", "1PE": "彼得前书", "2PE": "彼得后书",
  "1JN": "约翰一书", "2JN": "约翰二书", "3JN": "约翰三书", JUD: "犹大书", REV: "启示录",
};

/** 从脉络里取节范围：格式是「**5:1-2 · 标题**」「**1:35-54 · 标题**」 */
function refsFromLm(book, chapter) {
  const zh = ZH[book] ?? book;
  const lm = lmMap.get(`${book}:${chapter}`) ?? "";
  const ranges = [];
  for (const line of lm.split("\n")) {
    // 脉络格式：**10:1-7 · 标题** → 章 10，节 1-7
    const m = line.match(/\*\*(\d+):(\d+)(?:\s*[–\-—]\s*(\d+))?/);
    if (m) {
      ranges.push({ chapter: Number(m[1]), from: Number(m[2]), to: m[3] ? Number(m[3]) : Number(m[2]) });
    }
  }
  if (!ranges.length) return zh;
  // 取覆盖节数最多的那段（本章主场景所在）
  ranges.sort((a, b) => (b.to - b.from) - (a.to - a.from));
  const r = ranges[0];
  return `${zh} ${r.chapter}:${r.from}-${r.to}`;
}

/** 和仓库 check-read-illustrations.mjs 的 parseRefs 同一套正则：能不能解析到本章 */
function refsHitsChapter(refs, chapter) {
  const seg = String(refs ?? "").replace(/（[^）]*）|\([^)]*\)/g, "").trim();
  const m = seg.match(/^([^\d\s]+)?\s*(\d+)(?:\s*[–—-]\s*(\d+))?(?::(\d+))?/);
  if (!m || !m[1]) return false;
  const chapters = m[3]
    ? Array.from({ length: Number(m[3]) - Number(m[2]) + 1 }, (_, i) => Number(m[2]) + i)
    : [Number(m[2])];
  return chapters.includes(Number(chapter));
}

/** 优先用文案自己写的 refs：那是实际画的那一幕的节范围；落不到本章才退回脉络重算 */
function pickRefs(book, chapter, own) {
  /* 先信文案自己写的 refs：它对着实际画的那一幕；落不到本章才退回脉络重算 */
  if (refsHitsChapter(own, chapter)) return String(own).trim();
  const auto = refsFromLm(book, chapter);
  if (refsHitsChapter(auto, chapter)) return auto;
  return auto;
}

/* ---------- 有图且已上传 R2 的才接入 ---------- */
const webpDir = join(DIR, "webp");
const thumbDir = join(webpDir, "thumbs");
const has = (p) => existsSync(p);

/* 上传成功清单：只有这里的图才算线上真的有，避免数据指向 404 */
const MANIFEST = join(DIR, "uploaded.json");
const uploaded = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : {};

/* 换名表：文案改过要重画的图换了文件名 */
const VERS = join(DIR, "r2-versions.json");
const versions = existsSync(VERS) ? JSON.parse(readFileSync(VERS, "utf8")) : {};

const added = [];
const kept = [];
function notReady(s, id, localId, why) {
  const old = previous.get(id);
  if (old && !isDown(localId) && !(Number(badRetries[localId]) >= 2)) {
    added.push(old);
    kept.push(localId);
  } else missing.push(`${s.book} ${s.chapter}${why}`);
}
const missing = [];
for (const [k, s] of map) {
  const id = `gen-${s.book}${String(s.chapter).padStart(2, "0")}`;
  const localId = `${s.book}${String(s.chapter).padStart(2, "0")}`;
  if (dropped[localId]) continue;
  const webp = join(webpDir, `${localId}.webp`);
  const thumb = join(thumbDir, `${localId}.webp`);
  if (!has(webp) || !has(thumb)) {
    notReady(s, id, localId, "");
    continue;
  }
  if (!uploaded[localId]) {
    notReady(s, id, localId, "（图已出但还没传到 R2）");
    continue;
  }
  const zh = ZH[s.book] ?? s.book;
  const refs = pickRefs(s.book, s.chapter, s.refs);
  const v = versions[localId] ?? "";
  added.push({
    id,
    book: s.book,
    chapter: s.chapter,
    verse: s.verse ?? 1,
    kind: "recon",
    title: s.title,
    caption: s.caption ?? `${s.title}（${refs}）`,
    note: s.note ?? `水彩复原示意图，画${zh} ${s.chapter} 章 ${refs} 的场景，按文字描述绘制。`,
    refs,
    credit: "示意图",
    gen: true,
    /* 重画时审阅页服务写进 scenes 行的 basis（含建筑的考古依据）优先；没有 basis 的保持原来那句 */
    basis: typeof s.basis === "string" && s.basis.trim().length >= 6 ? s.basis.trim().slice(0, 300) : `按${zh} ${s.chapter} 章经文和查到的讲义脉络，按文字描述绘制的水彩插画；没有参考遗址照片或考古图。`,
    img: `${MEDIA}/gen-${localId}${v}.webp`,
    thumb: `${MEDIA}/gen-${localId}${v}-thumb.webp`,
    size: [1280, 720],
  });
}

added.sort((a, b) => a.book.localeCompare(b.book) || a.chapter - b.chapter);
console.log(`文案 ${map.size} 章 · 可接入（已出图）${added.length} 条 · 缺图 ${missing.length} 章`);
if (missing.length) console.log(`缺图：${missing.slice(0, 20).join(" ")}${missing.length > 20 ? " …" : ""}`);

/* 创世记老图（gen_chNN）：重画好了用新图顶替，下架了就拿掉 */
const addedIds = new Set(added.map((e) => e.id));
const manual = manualAll.filter((e) => {
  const m = /^gen_ch(\d+)$/.exec(e.id);
  if (!m) return true;
  const localId = `GEN${m[1].padStart(2, "0")}`;
  return !addedIds.has(`gen-${localId}`) && !dropped[localId] && !isDown(localId);
});
if (kept.length) console.log(`等重画、先留旧图 ${kept.length} 章：${kept.join(" ")}`);

/* 与手工条目冲突检查（同一 book+chapter 已有别的图） */
const manualByCh = new Map();
for (const e of manual) manualByCh.set(`${e.book}:${e.chapter}`, e);
const dup = added.filter((a) => manualByCh.has(`${a.book}:${a.chapter}`));
if (dup.length) {
  console.log(`\n⚠ 与已有非生成图同章 ${dup.length} 处（生成图会一起显示，位置由排版决定）：`);
  for (const d of dup) console.log(`  ${d.book} ${d.chapter} ${d.title}  vs 已有 ${manualByCh.get(`${d.book}:${d.chapter}`).id}`);
}

if (DRY) {
  console.log("\n（--dry，未写文件）");
  process.exit(0);
}

const out = { ...extra, items: [...manual, ...added] };
writeFileSync(EXTRA, JSON.stringify(out, null, 1));
console.log(`\n已写入 ${EXTRA}（共 ${out.items.length} 条）`);
