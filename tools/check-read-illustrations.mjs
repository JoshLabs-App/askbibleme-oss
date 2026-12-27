#!/usr/bin/env node
/**
 * 读经插图机器反审：只查 data/read-illustrations-extra.json 里 gen:true 的生成图条目。
 * 机器能查的查程序：经文存在性、人名地名对位、禁用词、图片地址、章节重复、图幅尺寸。
 * 每项失败打一行 WARN，退出码 0（警告不阻断）；--strict 时有 WARN 就 exit 1。
 *
 *   node tools/check-read-illustrations.mjs [--strict]
 *
 * 线上核验模式（查图片在 CDN 上是否真的存在，会发网络请求）：
 *   node tools/check-read-illustrations.mjs --online [--strict]
 *   对每条生成图的 img / thumb 各发一次 HEAD，要求：域名必须是 media.askbible.me、
 *   状态码 200、content-type 是 image/webp。**必须判 content-type** ——
 *   td.askbible.me 对任何图片路径都回 200 + text/html 兜底页，只看 200 会被骗过去
 *   （2026-12-22 实测：td 域名上不存在的图也回 200，195,945 字节 HTML）。
 *   线上核验失败一律退出 1（图片 404 是真实破损，不看 --strict）。
 *
 * 预检模式（还没进 extra.json 的章也提前查）：
 *   node tools/check-read-illustrations.mjs --scenes-dir <目录> [--strict]
 *   <目录> 里要有 scenes*.jsonl 与 chapters.json（批量出图的工作目录）。
 *   这一模式按 build-extra.mjs 的同一套字段合成条目（title/caption/note/refs/credit/basis），
 *   跑同一套检查规则，用来在「整本圣经」上提前找出潜在 WARN，避免将来上架时被 --strict 挡住。
 *
 * 人名/地名对位是提示性的：只对已知名单（人物库 + 常见人名 + tools/read-illustration-places.mjs
 * 的地名规则）做「条目文案提到、本章经文没有」的对位，不保证抓全。
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PLACE_RULES } from "./read-illustration-places.mjs";
import { creditViolations } from "./read-illustration-credit.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const STRICT = process.argv.includes("--strict");
/** 线上核验模式：对每张图发 HEAD，查 CDN 上是否真的有这张图 */
const ONLINE = process.argv.includes("--online");
/** 图片的真实 CDN 域名。td.askbible.me 之类对任意路径都回 200 + HTML 兜底页，只判 200 会被骗 */
const MEDIA_HOST = "media.askbible.me";
/** 要查哪份数据文件（默认仓库里的正式数据；给别的路径是为了变异测试，别手改正式数据） */
const DATA_FILE = (() => {
  const i = process.argv.indexOf("--data");
  if (i < 0) return join(ROOT, "data/read-illustrations-extra.json");
  const p = process.argv[i + 1];
  return p.startsWith("/") ? p : join(ROOT, p);
})();
/** 只核验「相对上次发布有变化」的条目：--baseline <上次发布的那份 extra.json> */
const BASELINE = (() => {
  const i = process.argv.indexOf("--baseline");
  if (i < 0) return null;
  const p = process.argv[i + 1];
  return p.startsWith("/") ? p : join(ROOT, p);
})();
/** 预检模式：直接读批量出图目录里的 scenes*.jsonl，查还没上架的章 */
const SCENES_DIR = (() => {
  const i = process.argv.indexOf("--scenes-dir");
  return i >= 0 ? process.argv[i + 1] : null;
})();
/**
 * 署名口径要查哪几份已发布数据（逗号分隔）。默认查已发布的插图索引 + 地点卡片；
 * 给别的路径是为了变异测试（别手改正式数据）。
 * 口径的规则在 tools/read-illustration-credit.mjs（唯一真源），生成脚本也用它。
 */
const CREDIT_FILES = (() => {
  const i = process.argv.indexOf("--credit-files");
  if (i < 0) return [join(ROOT, "data/read-illustrations.json"), join(ROOT, "data/read-illustration-places.json")];
  return process.argv[i + 1].split(",").map((p) => (p.startsWith("/") ? p : join(ROOT, p)));
})();

/* 书卷中文缩写 → 卷号，与 tools/gen-read-illustrations.mjs 同一份清单 */
const ZH_BOOK = Object.fromEntries(
  ("创 GEN|创世记 GEN|出 EXO|出埃及记 EXO|利 LEV|利未记 LEV|民 NUM|民数记 NUM|申 DEU|申命记 DEU|书 JOS|约书亚记 JOS|士 JDG|士师记 JDG|得 RUT|路得记 RUT|撒上 1SA|撒母耳记上 1SA|撒下 2SA|撒母耳记下 2SA|王上 1KI|列王纪上 1KI|王下 2KI|列王纪下 2KI|代上 1CH|历代志上 1CH|代下 2CH|历代志下 2CH|拉 EZR|以斯拉记 EZR|尼 NEH|尼希米记 NEH|斯 EST|以斯帖记 EST|伯 JOB|约伯记 JOB|诗 PSA|诗篇 PSA|箴 PRO|箴言 PRO|传 ECC|传道书 ECC|歌 SNG|雅歌 SNG|赛 ISA|以赛亚书 ISA|耶 JER|耶利米书 JER|哀 LAM|耶利米哀歌 LAM|结 EZK|以西结书 EZK|但 DAN|但以理书 DAN|何 HOS|何西阿书 HOS|珥 JOL|约珥书 JOL|摩 AMO|阿摩司书 AMO|俄 OBA|俄巴底亚书 OBA|拿 JON|约拿书 JON|弥 MIC|弥迦书 MIC|鸿 NAM|那鸿书 NAM|哈 HAB|哈巴谷书 HAB|番 ZEP|西番雅书 ZEP|该 HAG|哈该书 HAG|亚 ZEC|撒迦利亚书 ZEC|玛 MAL|玛拉基书 MAL|太 MAT|马太福音 MAT|可 MRK|马可福音 MRK|路 LUK|路加福音 LUK|约 JHN|约翰福音 JHN|徒 ACT|使徒行传 ACT|罗 ROM|罗马书 ROM|林前 1CO|哥林多前书 1CO|林后 2CO|哥林多后书 2CO|加 GAL|加拉太书 GAL|弗 EPH|以弗所书 EPH|腓 PHP|腓立比书 PHP|西 COL|歌罗西书 COL|帖前 1TH|帖撒罗尼迦前书 1TH|帖后 2TH|帖撒罗尼迦后书 2TH|提前 1TI|提摩太前书 1TI|提后 2TI|提摩太后书 2TI|多 TIT|提多书 TIT|门 PHM|腓利门书 PHM|来 HEB|希伯来书 HEB|雅 JAS|雅各书 JAS|彼前 1PE|彼得前书 1PE|彼后 2PE|彼得后书 2PE|约一 1JN|约翰一书 1JN|约二 2JN|约翰二书 2JN|约三 3JN|约翰三书 3JN|犹 JUD|犹大书 JUD|启 REV|启示录 REV")
    .split("|").map((p) => p.split(" ")),
);

/* 常见圣经人名（人物库 data/legacy-figure-preview.json 之外的补充，2 字以上才查；子串陷阱尽量避开） */
const EXTRA_PERSONS = [
  "亚当", "夏娃", "该隐", "亚伯", "塞特", "以诺", "玛土撒拉", "拉麦", "挪亚", "闪", "雅弗",
  "亚伯兰", "亚伯拉罕", "撒莱", "撒拉", "以实玛利", "以撒", "利百加", "以扫", "雅各",
  "利亚", "拉结", "流便", "西缅", "利未", "犹大", "拿弗他利", "迦得", "亚设", "以萨迦", "西布伦",
  "底拿", "约瑟", "便雅悯", "罗得", "拿鹤", "哈兰", "麦基洗德", "以利以谢", "夏甲", "亚比米勒", "非各",
  "他玛", "法勒斯", "谢拉", "以法莲", "玛拿西", "米甸", "波提乏", "法老",
  "摩西", "亚伦", "米利暗", "叶忒罗", "约书亚", "迦勒", "扫罗", "大卫", "所罗门", "撒母耳",
  "以利亚", "以利沙", "以赛亚", "耶利米", "以西结", "但以理", "何西阿", "约珥", "阿摩司", "俄巴底亚",
  "约拿", "弥迦", "那鸿", "哈巴谷", "西番雅", "哈该", "撒迦利亚", "玛拉基",
  "以斯拉", "尼希米", "以斯帖", "末底改", "哈曼", "约伯",
  "彼得", "安得烈", "腓力", "巴多罗买", "多马", "马太", "达太", "西门", "保罗", "巴拿巴",
  "提摩太", "提多", "路加", "马可", "亚居拉", "百基拉", "吕底亚", "司提反", "巴拉巴", "该亚法", "彼拉多",
];
/** 名字子串陷阱：按正则查，不按 includes 查（与 gen-read-illustrations.mjs 的 NAME_GUARD 同一思路） */
const PERSON_GUARD = { 利未: "利未(?!记)", 亚伯: "亚伯(?!兰|拉罕|伦)", 拿鹤: "拿鹤", 哈兰: "(?<![到往在从出开离进])哈兰", 米甸: "米甸(?!人|地|的)" };

/* 现代物品词（用户可见文案不得出现） */
const MODERN_WORDS = [
  "枪", "炮", "火药", "汽车", "火车", "电车", "摩托车", "自行车", "飞机", "轮船", "潜艇",
  "眼镜", "望远镜", "显微镜", "马路", "柏油", "水泥", "电灯", "路灯", "电线", "电话", "手机",
  "电视", "电脑", "机器人", "教堂", "尖塔", "钟楼", "烟囱", "自来水", "水龙头", "手表",
  "时钟", "日历", "报纸", "相机", "照片机", "螺丝", "玻璃窗", "霓虹", "标语牌", "广告牌",
];
/** 用户可见处不出现 AI（JOSHUA 界面文案规矩，同 gen-read-illustrations.mjs 的署名规矩） */
const AI_RE = /AI|AIGC|人工智能|生成式|大模型/;
/** 不得把神画成人形 */
const HUMAN_GOD_RE = /人形神|神的人形|上帝像人|神像人一样|神以人形|拟人化的神/;

/** 同一个人的不同称呼：本章经文用了其中任一称呼就算对位（亚伯兰=亚伯拉罕，夏娃=女人=那人……） */
const PERSON_ALIASES = [
  ["亚当", "那人", "男人"],
  ["夏娃", "女人", "她"],
  ["亚伯兰", "亚伯拉罕"],
  ["撒莱", "撒拉"],
  ["雅各", "以色列"],
  ["以撒", "以扫"],
  ["挪亚", "挪亚"],
  ["摩西", "摩西"],
  ["大卫", "大卫"],
  ["约瑟", "约瑟"],
  ["以斯拉", "以斯拉"],
  ["尼希米", "尼希米"],
  ["以斯帖", "以斯帖"],
  ["但以理", "但以理"],
  ["哥尼流", "哥尼流"],
  ["以赛亚", "以赛亚"],
  ["耶利米", "耶利米"],
  ["以西结", "以西结"],
];

/** 名字在本章经文里（或它的任一别称）出现，就算对位 */
function nameInChapter(name, chapter) {
  if (chapter.includes(name)) return true;
  const group = PERSON_ALIASES.find((g) => g.includes(name));
  if (!group) return false;
  return group.some((alias) => alias !== name && chapter.includes(alias));
}

/** 文案里先挖掉书卷名，剩下的才算人名候选（彼得后书、以斯帖记、以赛亚书 里不是人名） */
function stripBookNames(text) {
  let out = text;
  // ZH_BOOK 的键是中文书卷名（值是卷号），这里挖键
  for (const zh of Object.keys(ZH_BOOK)) {
    if (zh.length >= 2) out = out.split(zh).join(" ");
  }
  // 书卷简称（单字）：紧跟数字/节号时才是书卷名（如「赛 36-37」）
  out = out.replace(/([创出利民书士得撒王代拉尼斯约伯诗箴传歌赛耶哀结但何珥摩俄拿弥鸿哈番该亚玛太可路约徒罗加弗腓西帖提前多门来雅彼约犹启])(?=\s*\d)/g, "$1 ");
  return out;
}

const extra = JSON.parse(readFileSync(DATA_FILE, "utf8"));
const cuv = JSON.parse(readFileSync(join(ROOT, "data/bible/uploads/cuv-simp.json"), "utf8")).books;/* ---------- 预检模式：从 scenes*.jsonl 合成条目，查还没上架的章 ---------- */
/* 卷号 → 中文全名：从 ZH_BOOK 里每个卷号取最长的那个键（= 批量工作目录 build-extra.mjs 的 ZH 那一份） */
const ZH_FULL = (() => {
  const out = {};
  for (const [zh, code] of Object.entries(ZH_BOOK)) {
    if (!out[code] || zh.length > out[code].length) out[code] = zh;
  }
  return out;
})();

/** 从脉络里取节范围：格式是「**5:1-2 · 标题**」（与 build-extra.mjs 的 refsFromLm 同一套） */
function refsFromLm(book, chapter, lmMap) {
  const zh = ZH_FULL[book] ?? book;
  const lm = lmMap.get(`${book}:${chapter}`) ?? "";
  const ranges = [];
  for (const line of lm.split("\n")) {
    const m = line.match(/\*\*(\d+):(\d+)(?:\s*[–\-—]\s*(\d+))?/);
    if (m) {
      ranges.push({ chapter: Number(m[1]), from: Number(m[2]), to: m[3] ? Number(m[3]) : Number(m[2]) });
    }
  }
  if (!ranges.length) return zh;
  ranges.sort((a, b) => (b.to - b.from) - (a.to - a.from));
  const r = ranges[0];
  return `${zh} ${r.chapter}:${r.from}-${r.to}`;
}

/** 和本文件 parseRefs 同一套正则：refs 里含不含本章 */
function refsHitsChapter(refs, chapter) {
  const seg = String(refs ?? "").replace(/（[^）]*）|\([^)]*\)/g, "").trim();
  const m = seg.match(/^([^\d\s]+)?\s*(\d+)(?:\s*[–—-]\s*(\d+))?(?::(\d+))?/);
  if (!m || !m[1]) return false;
  const chapters = m[3]
    ? Array.from({ length: Number(m[3]) - Number(m[2]) + 1 }, (_, i) => Number(m[2]) + i)
    : [Number(m[2])];
  return chapters.includes(Number(chapter));
}

/** 脉络里没有「章:节」段落时退化成只有书名，这时用本行自己写的 refs（与 build-extra.mjs 的 pickRefs 同一套） */
function pickRefs(book, chapter, own, lmMap) {
  const auto = refsFromLm(book, chapter, lmMap);
  if (refsHitsChapter(auto, chapter)) return auto;
  if (refsHitsChapter(own, chapter)) return String(own).trim();
  return auto;
}

/**
 * 预检：读批量工作目录里的 scenes*.jsonl + chapters.json，按 build-extra.mjs 的同一套字段
 * 合成条目（title/caption/note/refs/credit/basis/img/thumb/size），跑同一套检查规则。
 * 目的是在整本圣经上提前找出潜在 WARN，不等上架被 --strict 挡住。
 */
function loadSceneItems(dir) {
  const files = readdirSync(dir).filter((n) => /^scenes.*\.jsonl$/.test(n)).sort();
  const lmMap = new Map();
  const chaptersPath = join(dir, "chapters.json");
  if (existsSync(chaptersPath)) {
    for (const c of JSON.parse(readFileSync(chaptersPath, "utf8"))) {
      lmMap.set(`${c.book}:${c.chapter}`, c.lm ?? "");
    }
  }
  const versionsPath = join(dir, "r2-versions.json");
  const versions = existsSync(versionsPath) ? JSON.parse(readFileSync(versionsPath, "utf8")) : {};
  const MEDIA = "https://media.askbible.me/read/illust";
  const items = [];
  const seen = new Set();
  for (const f of files) {
    for (const line of readFileSync(join(dir, f), "utf8").split("\n")) {
      if (!line.trim()) continue;
      let s;
      try {
        s = JSON.parse(line);
      } catch {
        continue;
      }
      if (!s?.scene || !s?.book || !s?.chapter) continue;
      const key = `${s.book}:${s.chapter}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const zh = ZH_FULL[s.book] ?? s.book;
      const localId = `${s.book}${String(s.chapter).padStart(2, "0")}`;
      const refs = pickRefs(s.book, s.chapter, s.refs, lmMap);
      const v = versions[localId] ?? "";
      items.push({
        id: `gen-${localId}`,
        book: s.book,
        chapter: s.chapter,
        verse: 1,
        kind: "recon",
        title: s.title,
        caption: `${s.title}（${refs}）`,
        note: `水彩复原示意图，画${zh} ${s.chapter} 章 ${refs} 的场景，按文字描述绘制。`,
        refs,
        credit: "示意图",
        gen: true,
        basis: `按${zh} ${s.chapter} 章经文和查到的讲义脉络，按文字描述绘制的水彩插画；没有参考遗址照片或考古图。`,
        img: `${MEDIA}/gen-${localId}${v}.webp`,
        thumb: `${MEDIA}/gen-${localId}${v}-thumb.webp`,
        size: [1280, 720],
        /* 预检附加信息（真实数据里没有，只给报告用） */
        __scene: s.scene,
        __chk: s.chk,
        __src: f,
      });
    }
  }
  items.sort((a, b) => a.book.localeCompare(b.book) || a.chapter - b.chapter);
  return items;
}

/* 人物库人名 + 别名 */
const figureDoc = JSON.parse(readFileSync(join(ROOT, "data/legacy-figure-preview.json"), "utf8"));
const PERSON_PATTERNS = [];
for (const f of figureDoc.profiles) {
  for (const name of [f.displayNameZh, ...(f.aliasesZh ?? [])]) {
    if (name && /[\u4e00-\u9fff]{2,}/.test(name) && !PERSON_PATTERNS.some((p) => p.name === name)) {
      PERSON_PATTERNS.push({ name, re: new RegExp(name) });
    }
  }
}
for (const name of EXTRA_PERSONS) {
  if (PERSON_PATTERNS.some((p) => p.name === name)) continue;
  const re = PERSON_GUARD[name] ?? name;
  PERSON_PATTERNS.push({ name, re: new RegExp(re) });
}
/* 地名：复用 tools/read-illustration-places.mjs 的正则和适用范围 */
function ruleApplies(rule, book, chapter) {
  /* PLACE_RULES 每条是 [id, 正则, 选项] —— 选项在 rule[2]，不是 rule.books */
  const opt = rule[2] ?? {};
  const key = `${book}.${chapter}`;
  if (opt.books && !opt.books.includes(book)) return false;
  if (opt.only && !opt.only.includes(key)) return false;
  if (opt.except && opt.except.includes(key)) return false;
  return true;
}

const genItems = SCENES_DIR ? loadSceneItems(SCENES_DIR) : extra.items.filter((e) => e.gen);
/* 调试用：把合成的条目导出，可与 build-extra.mjs 的真实产物逐条比对 */
const DUMP_ITEMS = (() => {
  const i = process.argv.indexOf("--dump-items");
  return i >= 0 ? process.argv[i + 1] : null;
})();
if (DUMP_ITEMS) {
  const { writeFileSync } = await import("node:fs");
  writeFileSync(DUMP_ITEMS, JSON.stringify(genItems.map(({ __scene, __chk, __src, ...rest }) => rest), null, 1));
  console.log(`已导出 ${genItems.length} 条到 ${DUMP_ITEMS}`);
}
const warns = [];
/**
 * 记一条警告。id 里可能带冒号（条目 id 形如 c:xxx），所以 id 单独存一份，
 * 末尾统计「通过几条」时按这份算，别用 split(":") 切字符串。
 */
const warnIds = new Set();
/**
 * 记一条「不属于生成图条目本身」的警告（如署名口径查的是已发布索引和地点卡片）。
 * 这类问题同样要让 --strict 失败，但不该扣生成图条目的通过数 ——
 * 两件事分开算，数字才不作假。
 */
let creditWarns = 0;
const warn = (id, msg) => {
  warns.push(`${id}: ${msg}`);
  warnIds.add(id);
};
const warnCredit = (id, msg) => {
  warns.push(`${id}: ${msg}`);
  creditWarns++;
};

function chapterText(book, chapter) {
  const verses = cuv[book]?.[chapter] ?? {};
  return Object.keys(verses).map((v) => verses[v]).join("");
}

/** "创 1:26–31；创 2:8–25" → [{book,chapter}]；解析不了的记 null */
function parseRefs(text) {
  const out = [];
  let book = null;
  for (const raw of String(text).split(/[；;]/)) {
    const seg = raw.replace(/（[^）]*）|\([^)]*\)/g, "").trim();
    const m = seg.match(/^([^\d\s]+)?\s*(\d+)(?:\s*[–—-]\s*(\d+))?(?::(\d+))?/);
    if (!m) { out.push({ raw, ref: null }); continue; }
    if (m[1]) book = ZH_BOOK[m[1]] ?? null;
    if (!book) { out.push({ raw, ref: null }); continue; }
    const chapters = m[3] ? Array.from({ length: Number(m[3]) - Number(m[2]) + 1 }, (_, i) => Number(m[2]) + i) : [Number(m[2])];
    for (const chapter of chapters) out.push({ raw, ref: { book, chapter } });
  }
  return out;
}

for (const e of genItems) {
  const id = e.id;
  const textFields = [e.title, e.caption, e.note, e.basis].filter(Boolean);
  const entryText = textFields.join("\n");
  /* 找人名用：先挖掉书卷名（彼得后书里的「彼得」不是人名） */
  const entryTextNoBook = stripBookNames(entryText);

  /* 1. 经文存在性：refs 解析出来的书卷+章必须在本章经文里存在 */
  const refs = parseRefs(e.refs ?? "");
  if (!refs.length || refs.every((r) => !r.ref)) {
    warn(id, `经文看不懂或为空：refs「${e.refs ?? ""}」`);
  }
  for (const { raw, ref } of refs) {
    if (!ref) continue;
    if (!cuv[ref.book]?.[ref.chapter]) warn(id, `经文不存在：${raw}`);
    else if (!e.also?.some((a) => a.book === ref.book && a.chapter === ref.chapter) && !(ref.book === e.book && ref.chapter === e.chapter)) {
      warn(id, `refs 与条目章不一致：refs「${raw}」但条目是 ${e.book} ${e.chapter} 章`);
    }
  }

  /* 2. 人名地名对位：文案提到、本章经文没有的已知名单名字 → WARN */
  const chapter = chapterText(e.book, e.chapter);
  if (!chapter) warn(id, `本章经文取不到：${e.book} ${e.chapter}`);
  for (const { name, re } of PERSON_PATTERNS) {
    const hit = entryTextNoBook.match(re);
    if (hit && !nameInChapter(hit[0], chapter)) warn(id, `提到人名「${hit[0]}」不在本章经文里`);
  }
  for (const rule of PLACE_RULES) {
    if (!ruleApplies(rule, e.book, e.chapter)) continue;
    const re = new RegExp(rule[1]);
    const hit = entryTextNoBook.match(re);
    if (hit && !chapter.match(re)) warn(id, `提到地名「${hit[0]}」不在本章经文里`);
  }

  /* 3. 禁用词：现代物品 / AI 字样 / 把神画成人形 */
  for (const word of MODERN_WORDS) {
    if (entryText.includes(word)) warn(id, `出现现代物品词「${word}」`);
  }
  const ai = entryText.match(AI_RE);
  if (ai) warn(id, `出现 AI 字样「${ai[0]}」（界面文案不出现 AI）`);
  const hg = entryText.match(HUMAN_GOD_RE);
  if (hg) warn(id, `出现把神画成人形的措辞「${hg[0]}」`);

  /* 4. 图片地址：https 绝对地址 + 指定前缀，thumb 必须有 */
  const PREFIX = "https://media.askbible.me/read/illust/";
  for (const field of ["img", "thumb"]) {
    const url = e[field];
    if (!url) { warn(id, `缺少 ${field}`); continue; }
    if (!url.startsWith(PREFIX)) warn(id, `${field} 不是 ${PREFIX} 前缀：${url}`);
    else if (!/^https:\/\/[^\s]+$/.test(url)) warn(id, `${field} 不是 https 绝对地址：${url}`);
  }

  /* 5. 章节重复：同一 book+chapter 只应 1 张生成图 */
  /* 在下面统一查 */

  /* 6. 尺寸：[1280, 720] */
  if (JSON.stringify(e.size) !== JSON.stringify([1280, 720])) {
    warn(id, `size 应为 [1280,720]，实为 ${JSON.stringify(e.size)}`);
  }
}

/* 5. 章节重复 */
const byChapter = {};
for (const e of genItems) {
  const key = `${e.book}.${e.chapter}`;
  (byChapter[key] ??= []).push(e.id);
}
for (const [key, ids] of Object.entries(byChapter)) {
  if (ids.length > 1) warn(ids.join("/"), `${key} 有 ${ids.length} 条生成图（每章只应 1 张）`);
}

/* 7. 署名口径：生成图的署名必须正好是「示意图」，非生成图不许出现出图工具名。
   规则在 tools/read-illustration-credit.mjs（唯一真源，生成脚本也用它）。
   查三处：流水线补图（extra.json）、已发布的插图索引、已发布的地点卡片。 */
for (const v of creditViolations((extra.items ?? []).map((e) => [`extra:${e.id}`, e]))) {
  warnCredit(v.id, `署名口径不对：${v.msg}`);
}
for (const file of CREDIT_FILES) {
  if (!existsSync(file)) {
    warnCredit(file, "署名口径要查的文件不存在");
    continue;
  }
  const doc = JSON.parse(readFileSync(file, "utf8"));
  /* 插图索引的条目在 items 下，地点卡片本身就是 {id: {...}} */
  const isIndex = doc.items && typeof doc.items === "object" && !Array.isArray(doc.items);
  const entries = isIndex ? Object.entries(doc.items) : Object.entries(doc);
  const where = file.includes("places") ? "地点卡片" : "插图索引";
  for (const v of creditViolations(entries)) {
    warnCredit(`${where}:${v.id}`, `署名口径不对：${v.msg}`);
  }
  /* 人物头像的来源也是一个生成图条目（portrait 字段），别漏 */
  if (isIndex && doc.portrait) {
    for (const v of creditViolations([["portrait", doc.portrait]])) {
      warnCredit(`${where}:${v.id}`, `署名口径不对：${v.msg}`);
    }
  }
}

/* ---------- 线上核验：图片在 CDN 上是否真的存在 ---------- */
/**
 * 探一个 URL，返回 {ok, reason, verdict}。
 * verdict 三种：
 *   "ok"       = 确定存在
 *   "missing"  = 确定不存在（HTTP 404/410，或 200 但 content-type 不是图片 → 兜底页）
 *   "unknown"  = 查不到（网络错误/超时），**不当成不存在** —— 边缘抖动不等于图没了
 * 判定要三条同时成立：域名对、状态码 200、content-type 是图片。
 * 少了 content-type 这条会被兜底页骗过去（td.askbible.me 对任意图片路径都回 200 + text/html）。
 */
async function probeUrl(url) {
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {
    return { ok: false, verdict: "missing", reason: "URL 解析不了" };
  }
  if (host !== MEDIA_HOST) {
    return { ok: false, verdict: "missing", reason: `域名不是 ${MEDIA_HOST}（是 ${host}）：该域名对任意路径都回 200 + HTML 兜底页，只看 200 会误判为存在` };
  }
  let last = "";
  let lastStatus = 0;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 20000);
      let res;
      try {
        res = await fetch(url, { method: "HEAD", signal: ctrl.signal, headers: { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36" } });
      } finally {
        clearTimeout(timer);
      }
      const ctype = res.headers.get("content-type") ?? "";
      if (res.status === 404 || res.status === 410) {
        /* 刚上传的图，CDN 边缘可能还没同步到（边缘会缓存 404）。重试几次再判缺失。 */
        lastStatus = res.status;
        last = `HTTP ${res.status}`;
        await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
        continue;
      }
      if (res.status !== 200) return { ok: false, verdict: "unknown", reason: `HTTP ${res.status}` };
      if (!ctype.toLowerCase().startsWith("image/")) return { ok: false, verdict: "missing", reason: `content-type 是 ${ctype || "(空)"}，不是图片（可能是兜底 HTML 页）` };
      return { ok: true, verdict: "ok", reason: "" };
    } catch (err) {
      last = String(err?.message ?? err).slice(0, 60);
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  if (lastStatus === 404 || lastStatus === 410) return { ok: false, verdict: "missing", reason: `${last}（重试 3 次都是这个）` };
  return { ok: false, verdict: "unknown", reason: `请求失败：${last}` };
}

/** 并发跑一批探针 */
async function probeAll(jobs, limit = 8) {
  const out = [];
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, jobs.length) }, async () => {
    while (cursor < jobs.length) {
      const job = jobs[cursor++];
      out.push({ ...job, ...(await probeUrl(job.url)) });
    }
  });
  await Promise.all(workers);
  return out;
}

/* 自检模式：证明这个检查自己真能报（不然「没输出」分不清是「没病」还是「检查没生效」） */
if (process.argv.includes("--self-test")) {
  const cases = [
    { name: "兜底页域名（td.askbible.me）必须判为坏", url: "https://td.askbible.me/read/illust/gen-NOPE99ZZ.webp", want: "missing" },
    { name: "media 域名上不存在的图必须判为坏", url: `https://${MEDIA_HOST}/read/illust/gen-NOPE99ZZ.webp`, want: "missing" },
    { name: "真实存在的图必须判为好", url: genItems[0]?.img ?? "", want: "ok" },
  ];
  let failed = 0;
  for (const c of cases) {
    if (!c.url) { console.log(`SELF-TEST 跳过（没有可用样本）：${c.name}`); failed++; continue; }
    const r = await probeUrl(c.url);
    const pass = r.verdict === c.want;
    if (!pass) failed++;
    console.log(`SELF-TEST ${pass ? "通过" : "失败"}：${c.name} → 判为 ${r.verdict}${r.reason ? `（${r.reason}）` : ""}`);
  }
  console.log(failed ? `--self-test：${failed} 项不符预期，退出 1。` : "--self-test：全部符合预期。");
  process.exit(failed ? 1 : 0);
}

if (ONLINE) {
  if (SCENES_DIR) {
    console.log("--online 不能与 --scenes-dir 同用：预检模式的图还没上架，本来就不在线。");
    process.exit(2);
  }
  /* 只查本轮要动的条目：相对基线新增的、或 img 地址变了（换图/换名）的。
     基线里没有的条目一律要查 —— 那正是「刚接入、还没验证过线上在不在」的那批。 */
  let changedIds = null;
  if (BASELINE) {
    const prev = JSON.parse(readFileSync(BASELINE, "utf8"));
    const prevImg = new Map();
    for (const e of prev.items ?? []) if (e.gen) prevImg.set(e.id, e.img);
    changedIds = new Set(
      genItems.filter((e) => prevImg.get(e.id) !== e.img).map((e) => e.id),
    );
    console.log(`基线比对：${genItems.length} 条里本轮要动的 ${changedIds.size} 条`);
  }
  const jobs = [];
  for (const e of genItems) {
    if (changedIds && !changedIds.has(e.id)) continue;
    for (const field of ["img", "thumb"]) {
      if (e[field]) jobs.push({ id: e.id, field, url: e[field] });
    }
  }
  const results = await probeAll(jobs);
  const missing = results.filter((r) => r.verdict === "missing");
  const unknown = results.filter((r) => r.verdict === "unknown");
  for (const r of missing) console.log(`ONLINE 缺失 ${r.id} ${r.field}：${r.url} → ${r.reason}`);
  for (const r of unknown) console.log(`ONLINE 查不到 ${r.id} ${r.field}：${r.url} → ${r.reason}`);
  console.log("");
  console.log(
    `线上核验 ${results.length} 个地址 · 存在 ${results.length - missing.length - unknown.length} 个 · 缺失 ${missing.length} 个 · 查不到 ${unknown.length} 个`,
  );
  if (missing.length) {
    console.log("图片缺失是真实破损，退出 1。");
    process.exit(1);
  }
  if (unknown.length) {
    /* 查不到 = 网络抖动/超时，不是「图没了」。
       按老规矩「核对失败先 curl 再回滚」：网络问题不阻断发布，但要喊清楚，让人重跑一次确认。 */
    console.log(`⚠ 有 ${unknown.length} 个地址这次没查到（网络问题，不算缺失）。重跑一次确认再下结论。`);
  }
}

/* 简介门禁（2026-12-25）：读经页每张生成图图下要有一句「画的是什么」。
   数据真源 data/read-illustrations-brief.json，并进 data/read-illustrations.json 的 brief 字段；缺了、太长、带表情符号都算 WARN */
if (!SCENES_DIR) {
  const mainPath = join(ROOT, "data/read-illustrations.json");
  const briefPath = join(ROOT, "data/read-illustrations-brief.json");
  if (existsSync(mainPath) && existsSync(briefPath)) {
    const main = JSON.parse(readFileSync(mainPath, "utf8"));
    for (const [id, it] of Object.entries(main.items ?? {})) {
      if (!it.gen) continue;
      if (!it.brief) warns.push(`${id}: 生成图缺简介（data/read-illustrations-brief.json）`);
      else if ([...it.brief].length > 40) warns.push(`${id}: 简介超过 40 字：${it.brief}`);
      else if (/\p{Extended_Pictographic}/u.test(it.brief)) warns.push(`${id}: 简介里有表情符号`);
    }
  }
}
/* 汇总 */
const badIds = warnIds;
const passed = genItems.length - [...badIds].filter((i) => !i.includes("/")).length;
for (const w of warns) console.log(`WARN ${w}`);
console.log("");
console.log(`检查生成图条目 ${genItems.length} 条 · 通过 ${passed} 条 · 警告 ${warns.length} 条${creditWarns ? `（其中署名口径 ${creditWarns} 条）` : ""}`);
/* 预检模式附带分组统计：按问题类型归类，方便批量修文案 */
if (SCENES_DIR && warns.length) {
  const groups = new Map();
  for (const w of warns) {
    const msg = w.slice(w.indexOf(": ") + 2);
    let kind = "其它";
    if (msg.startsWith("提到人名")) kind = "人名不在本章经文";
    else if (msg.startsWith("提到地名")) kind = "地名不在本章经文";
    else if (msg.startsWith("出现现代物品词")) kind = "现代物品词";
    else if (msg.startsWith("出现 AI 字样")) kind = "AI 字样";
    else if (msg.startsWith("出现把神画成人形")) kind = "把神画成人形";
    else if (msg.startsWith("经文看不懂或为空")) kind = "refs 解析不出";
    else if (msg.startsWith("经文不存在")) kind = "refs 章不存在";
    else if (msg.startsWith("refs 与条目章不一致")) kind = "refs 与条目章不一致";
    else if (msg.startsWith("本章经文取不到")) kind = "本章经文取不到";
    if (!groups.has(kind)) groups.set(kind, []);
    groups.get(kind).push(w);
  }
  console.log("按类型分组：");
  for (const [kind, list] of groups) {
    console.log(`  ${kind}（${list.length}）：${list.map((w) => w.split(":")[0]).join(" ")}`);
  }
  console.log("");
}
if (STRICT && warns.length) {
  console.log("--strict：有警告，退出 1。");
  process.exit(1);
}
process.exit(0);
