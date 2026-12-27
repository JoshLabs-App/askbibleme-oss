#!/usr/bin/env node
/**
 * 读经插图索引（D-544）：把「看到」博物馆公开的文物、场景、人物按经文对到章节，生成 data/read-illustrations.json。
 * 图不存本仓，全部指向 kd.askbible.me；这里只存「哪一章哪一节配哪张图」和图注、出处、授权。
 * 用法：node tools/gen-read-illustrations.mjs [--report]   （--report 打印逐条对位清单，人工核对用）
 * 补图（博物馆没有的章）写在 data/read-illustrations-extra.json，本脚本合并进去。
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PLACE_RULES, PLACE_SKIPPED } from "./read-illustration-places.mjs";
import { CREDIT_GENERIC, GENERATOR_AUTHOR, normalizeCredit, normalizeBasis, creditViolations } from "./read-illustration-credit.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const KD = process.env.KD_ORIGIN || "https://kd.askbible.me";
const PACK = "/data/packs/archaeology";
const REPORT = process.argv.includes("--report");

const ZH_BOOK = Object.fromEntries(
  ("创 GEN|出 EXO|利 LEV|民 NUM|申 DEU|书 JOS|士 JDG|得 RUT|撒上 1SA|撒下 2SA|王上 1KI|王下 2KI|代上 1CH|代下 2CH|拉 EZR|尼 NEH|斯 EST|伯 JOB|诗 PSA|箴 PRO|传 ECC|歌 SNG|赛 ISA|耶 JER|哀 LAM|结 EZK|但 DAN|何 HOS|珥 JOL|摩 AMO|俄 OBA|拿 JON|弥 MIC|鸿 NAM|哈 HAB|番 ZEP|该 HAG|亚 ZEC|玛 MAL|太 MAT|可 MRK|路 LUK|约 JHN|徒 ACT|罗 ROM|林前 1CO|林后 2CO|加 GAL|弗 EPH|腓 PHP|西 COL|帖前 1TH|帖后 2TH|提前 1TI|提后 2TI|多 TIT|门 PHM|来 HEB|雅 JAS|彼前 1PE|彼后 2PE|约一 1JN|约二 2JN|约三 3JN|犹 JUD|启 REV")
    .split("|").map((p) => p.split(" ")),
);
const KD_BOOK = { EXOD: "EXO", JOSH: "JOS", JUDG: "JDG", RUTH: "RUT", "1SAM": "1SA", "2SAM": "2SA", "1KGS": "1KI", "2KGS": "2KI", "1CHR": "1CH", "2CHR": "2CH", EZRA: "EZR", ESTH: "EST", PS: "PSA", PROV: "PRO", ECCL: "ECC", SONG: "SNG", EZEK: "EZK", JOEL: "JOL", AMOS: "AMO", OBAD: "OBA", JONAH: "JON", NAH: "NAM", ZEPH: "ZEP", ZECH: "ZEC", MATT: "MAT", MARK: "MRK", LUKE: "LUK", JOHN: "JHN", ACTS: "ACT", PHIL: "PHP", "1COR": "1CO", "2COR": "2CO", "1THESS": "1TH", "2THESS": "2TH", "1TIM": "1TI", "2TIM": "2TI", TITUS: "TIT", PHLM: "PHM", "1JOHN": "1JN", "2JOHN": "2JN", "3JOHN": "3JN", "1PET": "1PE", "2PET": "2PE" };
/** 人物在经文里的叫法（博物馆名带说明语的，经文里找不到） */
const PERSON_TEXT_NAME = { joram_israel: "约兰", ahaziah_judah: "亚哈谢", pharaoh_oppression: "法老", pharaoh_exodus: "法老", jesus: "耶稣", mary_mother: "马利亚", joseph_nazareth: "约瑟", herod_great: "希律", herod_antipas: "希律", john_baptist: "约翰" };
/** 子串陷阱：名字前后不能跟这些字（耶罗波安 / 以利沙 / 亚哈斯…） */
const NAME_GUARD = { 罗波安: "(?<!耶)罗波安", 以利: "以利(?!加拿|户|沙|亚|以谢|米勒|法)", 亚哈: "亚哈(?!斯|谢|随鲁)", 约兰: "(?<!耶何)约兰", 米沙: "米沙(?!利)", 哈拿: "哈拿(?!尼)", 约瑟: "约瑟(?!法)", 希律: "希律(?!党)" };
/** 人工核对后剔掉的对位："人物或图 id@书.章"，原因写在 docs/read-illustrations.md */
const REVIEW = JSON.parse(readFileSync(join(ROOT, "data/read-illustrations-review.json"), "utf8"));
const DROP = new Set(REVIEW.drop.map((d) => d.key));
/** 人工核对后挪到同一章里更对的那一节 */
const MOVE = Object.fromEntries((REVIEW.move ?? []).map((m) => [m.key, m.verse]));
const moved = (id, ref) => { const v = MOVE[`${id}@${ref.book}.${ref.chapter}`]; return v ? { ...ref, verse: v } : ref; };
/** 博物馆编号 → 本仓人物页（与 lib/explore/figure-museum.ts 的 MUSEUM_FIGURE_SLUG 同一份，读源码取，免两处维护） */
const FIGURE_SLUG = Object.fromEntries(
  [...readFileSync(join(ROOT, "lib/explore/figure-museum.ts"), "utf8").split("MUSEUM_FIGURE_SLUG")[1].split("};")[0].matchAll(/([a-z_]+): "([^"]+)"/g)].map((m) => [m[1], m[2]]),
);

const cuv = JSON.parse(readFileSync(join(ROOT, "data/bible/uploads/cuv-simp.json"), "utf8")).books;
const figures = JSON.parse(readFileSync(join(ROOT, "data/legacy-figure-preview.json"), "utf8")).profiles;
const figureNote = Object.fromEntries(figures.map((f) => [f.slug, f.scripturePersonalityZh || ""]));

async function get(path) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const r = await fetch(KD + path);
      if (!r.ok) throw new Error(`${path} ${r.status}`);
      return await r.json();
    } catch (err) {
      if (attempt >= 4) throw err;
      await new Promise((ok) => setTimeout(ok, 1500 * attempt));
    }
  }
}

/** 四类固定叫法：photo 实拍照片 / arch 考古资料 / model 模型、复制品照片（拍的是实物模型、沙盘、复制品、实体复原）/ recon 复原示意图（画出来的） */
function photoKind(caption) {
  if (/线描|线图|拓片|摹本|测绘|平面图|平面示意|发掘|地图|卫星|航拍/.test(caption)) return "arch";
  if (/复原图|示意/.test(caption)) return "recon";
  if (/复原|模型|复制|重建|沙盘|仿/.test(caption)) return "model";
  return "photo";
}

const problems = [];
/** 署名口径的硬断言：生成图的署名必须正好是「示意图」，非生成图不许出现出图工具名。
 *  口径在 tools/read-illustration-credit.mjs（唯一真源），机器反审脚本也用它。
 *  不合规就报错退出 —— 别把第二种口径写进数据文件（上游措辞变过好几轮，
 *  「AI 生成」→「生成示意图」→「生成的示意图」，归一正则漏认一种就会长出第二个口径）。 */
function assertCredit(entries, where) {
  const bad = creditViolations(entries);
  if (!bad.length) return;
  console.log(`署名口径不对（${where}）：\n  ${bad.map((b) => `${b.id}: ${b.msg}`).join("\n  ")}`);
  process.exit(1);
}
/** "王下 18:13–16；赛 36–37" → [{book,chapter,verse}]；只有章没有节的 verse 记 1 */
function parseRefs(text) {
  const out = [];
  let book = null;
  for (const raw of String(text).split(/[；;]/)) {
    const seg = raw.replace(/（[^）]*）|\([^)]*\)/g, "").trim();
    const m = seg.match(/^([^\d\s]+)?\s*(\d+)(?:\s*[–—-]\s*(\d+))?(?::(\d+))?/);
    if (!m) { if (seg) problems.push(`经文看不懂：${raw}`); continue; }
    if (m[1]) book = ZH_BOOK[m[1]] ?? null;
    if (!book) { problems.push(`书卷认不出：${raw}`); continue; }
    const chapters = m[4] || !m[3] ? [Number(m[2])] : Array.from({ length: Number(m[3]) - Number(m[2]) + 1 }, (_, i) => Number(m[2]) + i);
    for (const chapter of chapters) {
      const verse = m[4] ? Number(m[4]) : 1;
      if (!cuv[book]?.[chapter]?.[verse]) { problems.push(`经文不存在：${raw}`); continue; }
      out.push({ book, chapter, verse });
    }
  }
  return out;
}

const [index, home, peopleDoc, landmarkDoc, journeyDoc] = await Promise.all([get(`${PACK}/index.json`), get(`${PACK}/home.json`), get(`${PACK}/people.json`), get("/data/packs/bible-landmarks-encyclopedia.json"), get("/data/packs/journey-transitions.json")]);
const packs = await Promise.all(index.cities.map((c) => get(c.packPath)));

const items = {};
const chapters = {};
function place(id, rawRef, text) {
  const ref = moved(id, rawRef);
  const key = `${ref.book}.${ref.chapter}`;
  if (DROP.has(`${id}@${key}`)) return;
  const list = (chapters[key] ??= []);
  const had = list.find((e) => e[0] === id);
  if (had) { if (ref.verse < had[1]) had[1] = ref.verse; return; }
  list.push(text ? [id, ref.verse, text] : [id, ref.verse]);
}

const cardRefs = {};
/* 地点横幅图的来源（「看到」D-546 回填的 banner 字段）：全部是 AI 文生图，按条目文字生成、没有参考图。
 * 读经页照它的 basisZh / creditZh 如实写；带 knownIssueZh 的图先不显示（地名仍可点，卡片没有图）。
 * 「看到」改了这些字段，重跑本脚本再发版就跟上；它没给 banner 的图不标来源，并在下面报出来。 */
/** 用户可见的署名一律不出现「AI」字样（JOSHUA 2026-12-21）：生成图一律写「示意图」。真实照片的作者署名照旧。
 *  口径与断言都在 tools/read-illustration-credit.mjs（唯一真源），机器反审脚本也用它 —— 别在这里另写一份。 */
const bannerOf = Object.fromEntries(landmarkDoc.landmarks.map((l) => [l.id, l.banner]));
const bannerHidden = new Set(landmarkDoc.landmarks.filter((l) => l.banner?.knownIssueZh).map((l) => l.id));
const bannerSource = (lid) => {
  const b = bannerOf[lid];
  if (!b || b.provenance === "source-unrecorded" || b.generated === undefined) { problems.push(`横幅图来源未记录：${lid}`); return { credit: "来源未记录" }; }
  if (!b.generated) return b.creditZh ? { credit: normalizeCredit(b.creditZh) } : {};
  return { gen: true, ...(b.provenance === "recorded" && b.basisZh ? { basis: normalizeBasis(b.basisZh) } : {}), credit: normalizeCredit(b.creditZh) || CREDIT_GENERIC };
};
/** 博物馆卡片里不是横幅图的复原示意图：没有照片来源的、作者写着出图工具的，都是生成图，「看到」没记依据 */

/** 非生成图的详细说明（2026-12-22）：只取博物馆卡片里已有的字，没有就不写，不编。
 *  at 藏处（nowAt）、link 与经文的关系（scriptureLink）、when 年代（只在卡片文字里明写了公元年代才取）、src 原图页面 */
const DATE_RE = /(?:约|约在|大约)?(?:公元前|公元)\s*[0-9一二三四五六七八九十百千世纪初中末前后半叶—–\-~至、和或\s／/年代]{1,24}(?:世纪|年代|年)/;
const SITE_CATEGORY = new Set(["site_outside", "wall_gate", "temple", "palace_quarter", "water"]);
const DETAIL = JSON.parse(readFileSync(join(ROOT, "data/read-illustrations-detail.json"), "utf8")).items;
function detailOf(c, p, pack) {
  const when = DATE_RE.exec(`${c.archaeologySummary ?? ""}${c.imageCaption ?? ""}`)?.[0]?.trim();
  /* 卡片没写明年代时，退到它所属时期的标签（「看到」era.periodLabel），界面写「所属时期」，不冒充器物年代 */
  const era = pack.eras?.find((e) => e.id === c.eraPhases?.[0])?.periodLabel;
  const at = c.nowAt || (SITE_CATEGORY.has(c.category) ? "原址遗址，不在博物馆" : "");
  return {
    ...(at ? { at } : {}),
    ...(!when && era ? { era } : {}),
    ...(c.scriptureLink ? { link: c.scriptureLink } : {}),
    ...(when ? { when } : {}),
    ...(p?.sourceUrl ? { src: p.sourceUrl } : {}),
    ...(DETAIL[`c:${c.id}`] ?? {}),
  };
}

for (const pack of packs) {
  for (const c of pack.cards) {
    const photos = (c.referencePhotos ?? []).map((p) => ({ ...p, size: pack.imageSizes?.[p.url] ?? [0, 0] }));
    const wide = photos.find((p) => p.size[0] >= p.size[1] * 1.2);
    const p = wide ?? photos[0];
    const id = `c:${c.id}`;
    const refs = c.scriptureRefs.flatMap(parseRefs);
    cardRefs[c.id] = refs;
    /* 生成图的署名统一写「示意图」：没有照片来源的（复原本就是画出来的）、
     * 作者写着出图工具的（那张图就是工具生成的），两种都不写真实作者署名，
     * 否则用户可见处会出现「ChatGPT · 公有领域」这种字样（实测漏过一条）。 */
    const cardIsGen = !p || GENERATOR_AUTHOR.test(p.author ?? "");
    items[id] = {
      type: "card",
      kind: p ? photoKind(p.captionZh) : "recon",
      title: c.nameZh,
      caption: p ? p.captionZh : c.imageCaption || c.nameZh,
      note: c.archaeologySummary,
      refs: c.scriptureRefs.join("；"),
      certainty: c.certainty,
      credit: cardIsGen ? CREDIT_GENERIC : `${p.author} · ${p.license}`,
      ...(cardIsGen ? { gen: true } : detailOf(c, p, pack)),
      img: p ? p.url : c.imageUrl,
      thumb: `/museum-thumbs/cards/${c.id}.webp`,
      ...(wide ? { plate: [wide.size[0], wide.size[1]] } : {}),
      open: `card:${pack.cityId}:${c.id}`,
      rel: [],
    };
    for (const ref of refs) place(id, ref);
  }
}

/* 生成图图下那一句「画的是什么」：单一数据源 data/read-illustrations-brief.json（chapters 按「书:章」，items 按图编号）；生成图缺了就报问题 */
const briefDoc = JSON.parse(readFileSync(join(ROOT, "data/read-illustrations-brief.json"), "utf8"));
const extraKey = {};
{
  const extra = existsSync(extraPath) ? JSON.parse(readFileSync(extraPath, "utf8")) : { items: [] };
  for (const e of extra.items ?? []) extraKey[`x:${e.id}`] = `${e.book}:${e.chapter}`;
}
for (const [id, it] of Object.entries(items)) {
  if (!it.gen) continue;
  const b = briefDoc.items?.[id] ?? briefDoc.chapters?.[extraKey[id]];
  if (b) it.brief = b;
  else problems.push(`生成图缺简介：${id}`);
}

for (const s of home.scenes) {
  const id = `s:${s.id}`;
  const refs = parseRefs(s.ref);
  if (!refs.length || bannerHidden.has(s.id)) continue;
  items[id] = {
    type: "scene", kind: "recon", title: s.nameZh, caption: s.nameZh, note: s.verse, refs: s.ref, ...bannerSource(s.id),
    img: `/banners/landmarks/${s.id}.webp`, thumb: `/museum-thumbs/scenes/${s.id}.webp`, plate: [1280, 720], open: `scene:${s.id}`, rel: [],
  };
  const ref = moved(id, refs[0]);
  const verseText = cuv[ref.book][ref.chapter][ref.verse];
  const anchor = [s.placeZh, s.nameZh].find((n) => n && verseText.includes(n));
  place(id, ref, anchor);
}

/* 人物头像的来源（2026-12-19 查「看到」仓库）：博物馆首页人物的 portrait 取自 public/sprites/persons/ 的人物立像，
 * 立像是按文字提示词（经文出处加时代服饰描述）出的 AI 图，没有用画像或文物作参考（docs/MISSING-PORTRAITS.md、docs/person-prompts-plan.json）。
 * 「看到」还没有像地点横幅图那样逐张回填字段，所以这里统一写一句；它回填后改成逐张读。 */
const PORTRAIT_SOURCE = { gen: true, basis: "想象的形象：按经文和时代背景的文字描述绘制，不是依据画像或文物。", credit: "示意图" };

for (const person of peopleDoc.people) {
  const id = `p:${person.id}`;
  const books = new Set(person.keys.map((k) => { const b = k.split(":")[0].toUpperCase(); return KD_BOOK[b] ?? b; }));
  const slug = FIGURE_SLUG[person.id];
  const name = PERSON_TEXT_NAME[person.id] ?? person.nameZh;
  const rel = person.cards.map((c) => `c:${c.cardId}`).filter((c) => items[c]);
  let used = false;
  for (const c of person.cards) {
    for (const ref of cardRefs[c.cardId] ?? []) {
      if (!books.has(ref.book)) continue;
      const verses = cuv[ref.book][ref.chapter];
      const pattern = NAME_GUARD[name] ?? name;
      const re = new RegExp(pattern);
      const verse = Object.keys(verses).map(Number).sort((a, b) => a - b).find((v) => re.test(verses[v]));
      if (!verse) continue;
      place(id, { ...ref, verse }, pattern);
      used = true;
    }
  }
  if (!used) continue;
  items[id] = {
    type: "person", kind: "recon", ...PORTRAIT_SOURCE, title: person.nameZh, caption: person.nameZh, note: (slug && figureNote[slug]) || "",
    thumb: `/museum-thumbs/people/${person.id}.webp`, img: `/museum-thumbs/people/${person.id}.webp`,
    open: slug ? `figure:${slug}` : `person:${person.keys[0]}`, rel,
  };
  for (const c of rel) if (!items[c].rel.includes(id)) items[c].rel.push(id);
}

/* ── 人物库：人名在经文里每次出现都能点开人物卡片（JOSHUA 2026-12-19）。同名、容易认错的只在核对过的章标，拿不准的不标 ── */
/** 按人物库的名字写规则：skip 不标；pattern 经文里的写法（正则）；books 整卷可标；only 只在这些章标 */
const PERSON_RULE = {
  犹大: { skip: "支派、地名、卖主的犹大、写信的犹大混在一起" },
  法老: { skip: "各时代的法老不是同一个人" },
  苦待以色列人的法老: { pattern: "法老", only: ["EXO.1", "EXO.2"] },
  出埃及时的法老: { pattern: "法老", only: ["EXO.5", "EXO.6", "EXO.7", "EXO.8", "EXO.9", "EXO.10", "EXO.11", "EXO.12", "EXO.14"] },
  耶稣: { pattern: "(?<!巴)耶稣" },
  约翰: { books: ["REV"] },
  施洗约翰: { pattern: "施洗的?约翰" },
  马利亚: { only: ["MAT.1", "MAT.2", "LUK.1", "LUK.2", "MRK.6", "ACT.1"] },
  耶稣的母亲马利亚: { pattern: "马利亚", only: ["MAT.1", "MAT.2", "LUK.1", "LUK.2", "MRK.6", "ACT.1"] },
  约瑟: { pattern: "约瑟(?!法)", books: ["GEN", "EXO"], only: ["ACT.7"] },
  拿撒勒人约瑟: { pattern: "约瑟", only: ["MAT.1", "MAT.2", "LUK.1", "LUK.2"] },
  雅各: { books: ["GEN"], only: ["ACT.7"] },
  大希律: { pattern: "希律(?!党)", only: ["MAT.2", "LUK.1"] },
  希律安提帕: { pattern: "希律(?!党)", only: ["MAT.14", "MRK.6", "LUK.3", "LUK.9", "LUK.13", "LUK.23"] },
  "约兰（以色列王）": { pattern: "(?<!耶何)约兰", only: ["2KI.3", "2KI.9"] },
  "亚哈谢（犹大王）": { pattern: "亚哈谢", only: ["2KI.8", "2KI.9", "2CH.22"] },
  撒迦利亚: { books: ["ZEC"] },
  腓利: { only: ["ACT.6", "ACT.8", "ACT.21"] },
  耶户: { books: ["2KI", "HOS"], only: ["1KI.19"] },
  约书亚大祭司: { pattern: "约书亚", books: ["HAG", "ZEC"] },
  马太: { pattern: "(?<!利)马太" },
  罗波安: { pattern: "(?<!耶)罗波安" },
  拿单: { pattern: "(?<!约)拿单(?!业)" },
  亚哈: { pattern: "亚哈(?!斯|谢|随鲁)" },
  亚撒: { pattern: "亚撒(?!利|黑|细)" },
  以利: { pattern: "以利(?!加拿|户|沙|亚|以谢|米勒|法|押)" },
  以利亚: { pattern: "以利亚(?!敬|撒|实|大|他|萨)" },
  以利沙: { pattern: "以利沙(?!伯|玛|法|巴)" },
  撒拉: { pattern: "(?<!土)撒拉(?!铁|弗)" },
  利亚: { pattern: "(?<!摩|以|马|乌|叙|玛|迦|拿|比)利亚" },
  以撒: { pattern: "以撒(?!迦|哈顿)" },
  以实玛利: { pattern: "以实玛利(?!人)" },
  迦勒: { pattern: "迦勒(?!底)" },
  巴兰: { pattern: "巴兰(?!的?旷野|山)" },
  米沙: { pattern: "米沙(?!利)" },
  哈拿: { pattern: "哈拿(?!尼)" },
  约雅斤: { pattern: "约雅斤|耶哥尼雅|(?<!耶)哥尼雅" },
  约拿: { pattern: "约拿(?!单|达)" },
};
const slugToMuseum = Object.fromEntries(Object.entries(FIGURE_SLUG).map(([id, slug]) => [slug, id]));
const museumPeople = Object.fromEntries(peopleDoc.people.map((p) => [p.id, p]));
const people = {};
const peopleDetails = {};
const peopleByBook = {};
const peopleStats = { persons: 0, chapters: new Set(), skipped: [] };
for (const f of figures) {
  const museumId = slugToMuseum[f.slug];
  const name = f.displayNameZh;
  const rule = PERSON_RULE[name] ?? (museumId && PERSON_RULE[museumPeople[museumId]?.nameZh]) ?? {};
  if (rule.skip) { peopleStats.skipped.push(`${name}（${rule.skip}）`); continue; }
  const pattern = rule.pattern ?? [name, ...(f.aliasesZh ?? [])].join("|");
  const re = new RegExp(pattern);
  const books = rule.books ?? (rule.only ? [] : f.bookIds);
  const hitChapters = [];
  const hitBooks = new Set();
  for (const book of books) {
    for (const [ch, verses] of Object.entries(cuv[book] ?? {})) {
      if (Object.values(verses).some((v) => re.test(v))) { hitChapters.push(`${book}.${ch}`); hitBooks.add(book); }
    }
  }
  const only = (rule.only ?? []).filter((key) => {
    const [book, ch] = key.split(".");
    return Object.values(cuv[book]?.[ch] ?? {}).some((v) => re.test(v));
  });
  if (!hitChapters.length && !only.length) continue;
  const id = museumId ? `p:${museumId}` : `f:${f.slug}`;
  const thumb = museumId ? `/museum-thumbs/people/${museumId}.webp` : "";
  people[id] = { title: museumId ? museumPeople[museumId].nameZh : name, pattern, ...(thumb ? { thumb } : {}), ...(only.length ? { only } : {}) };
  for (const book of new Set([...hitBooks, ...only.map((k) => k.split(".")[0])])) {
    const row = (peopleByBook[book] ??= []);
    row.push(hitBooks.has(book) ? id : `${id}?`);
  }
  peopleDetails[id] = {
    note: f.scripturePersonalityZh || "",
    open: `figure:${f.slug}`,
    rel: museumId ? museumPeople[museumId].cards.map((c) => `c:${c.cardId}`).filter((c) => items[c]) : [],
  };
  peopleStats.persons += 1;
  for (const key of [...hitChapters, ...only]) peopleStats.chapters.add(key);
}
/* ── 新增人物（事项 141，165 位主要人物里没有旧人物卡的）：只在「整章里这个名字每一处都已审定就是他」的章标，同名组、待复核的节一律不标（宁缺勿错）── */
{
  const nm = JSON.parse(readFileSync(join(ROOT, "data/figure-name-map.json"), "utf8"));
  const rv = JSON.parse(readFileSync(join(ROOT, "data/figure-name-map-review.json"), "utf8"));
  const pendingSet = new Set(Object.values(rv.pending).flat());
  const excluded = new Set();
  for (const f of ["data/figure-adjudication.json", "data/figure-adjudication-claude.json"]) for (const g of Object.values(JSON.parse(readFileSync(join(ROOT, f), "utf8")).groups)) for (const e of g.N) excluded.add(e);
  const pub = JSON.parse(readFileSync(join(ROOT, "data/figure-lives-public.json"), "utf8")).people;
  const ext = JSON.parse(readFileSync(join(ROOT, "data/figure-ext-public.json"), "utf8")).people; // 事项 141 第二批：扩展生平 + 人名卡，同样只按整章审定链接
  for (const life of [...pub.filter((x) => !x.card), ...ext]) {
    const P = nm.people[life.id]; const N = P.cuvName;
    if (!N || N.length < 2 || /[（）]/.test(N)) continue;
    const only = [];
    for (const [book, chs] of Object.entries(cuv)) for (const [ch, verses] of Object.entries(chs)) {
      let hit = 0, ok = true;
      for (const [v, t] of Object.entries(verses)) {
        if (!t.includes(N)) continue;
        hit++;
        const vk = `${book}.${ch}.${v}`;
        const cands = (nm.verses[vk] ?? []).filter((id) => (nm.people[id].cuvName || nm.people[id].nameZh) === N);
        if (!cands.includes(life.id) || cands.length !== 1 || pendingSet.has(`${vk}:${life.id}`) || excluded.has(`${vk}:${life.id}`)) { ok = false; break; }
      }
      if (hit && ok) only.push(`${book}.${ch}`);
    }
    if (!only.length) continue;
    const id = `n:${life.slug}`;
    people[id] = { title: life.nameZh, pattern: N, only };
    for (const book of new Set(only.map((k) => k.split(".")[0]))) (peopleByBook[book] ??= []).push(`${id}?`);
    const hint = life.confusable.length ? `易混淆：另有${life.confusable.map((c) => c.nameZh).join("、")}。` : "";
    peopleDetails[id] = { note: `${P.distinguishZh || (life.distinguish && life.distinguish !== "仅能以出处区分" ? `${life.nameZh}（${life.distinguish}）` : life.nameZh)}。${hint}`, open: `figure:${life.slug}`, rel: [] };
    peopleStats.persons += 1;
    for (const k of only) peopleStats.chapters.add(k);
  }
}
/* 人物改由上面整卷对位：章里原来那批「只标首次」的人物条目撤掉，免得重复 */
for (const key of Object.keys(chapters)) {
  chapters[key] = chapters[key].filter((e) => !e[0].startsWith("p:"));
  if (!chapters[key].length) delete chapters[key];
}
for (const id of Object.keys(items)) if (id.startsWith("p:")) delete items[id];
for (const it of Object.values(items)) it.rel = it.rel.filter((r) => !r.startsWith("p:") || people[r]);
const peopleJson = JSON.stringify(peopleDetails) + "\n";

/* ── 地名：地点百科对得上的地名每次出现都能点开地点卡片（JOSHUA 2026-12-19）。规则在 tools/read-illustration-places.mjs ── */
const landmarks = Object.fromEntries(landmarkDoc.landmarks.map((l) => [l.id, l]));
const sceneIds = new Set(home.scenes.map((s) => s.id));
const places = {};
const placesByBook = {};
const placeDetails = {};
const placeStats = { chapters: new Set() };
const CERTAINTY = { archaeological: "a", mainstream: "m", debated: "d" };
const personIdByName = Object.fromEntries(Object.entries(people).map(([id, p]) => [p.title, id]));
const km = (a, b) => Math.hypot((a[0] - b[0]) * 111, (a[1] - b[1]) * 111 * Math.cos((a[0] * Math.PI) / 180));
for (const [lid, pattern, scope] of PLACE_RULES) {
  const lm = landmarks[lid];
  if (!lm) { problems.push(`地名规则指向的地点不存在：${lid}`); continue; }
  const re = new RegExp(pattern);
  const except = new Set(scope.except ?? []);
  const wanted = [
    ...(scope.books ?? []).flatMap((book) => Object.keys(cuv[book] ?? {}).map((ch) => `${book}.${ch}`)),
    ...(scope.only ?? []),
  ];
  const hits = {};
  for (const key of new Set(wanted)) {
    if (except.has(key)) continue;
    const [book, ch] = key.split(".");
    if (Object.values(cuv[book]?.[ch] ?? {}).some((v) => re.test(v))) (hits[book] ??= []).push(Number(ch));
  }
  if (!Object.keys(hits).length) { problems.push(`地名规则没有命中任何经文：${lid} ${pattern}`); continue; }
  const id = `s:${lid}`;
  for (const [book, chs] of Object.entries(hits)) {
    (placesByBook[book] ??= []).push([id, pattern, chs.sort((a, b) => a - b)]);
    for (const ch of chs) placeStats.chapters.add(`${book}.${ch}`);
  }
  if (places[id]) continue;
  places[id] = { title: lm.zh, ...(sceneIds.has(lid) && !bannerHidden.has(lid) ? { thumb: `/museum-thumbs/scenes/${lid}.webp` } : {}) };
  const events = lm.keyEvents.map((e) => {
    const ref = parseRefs(e.ref)[0];
    return ref ? [e.ref, e.summary, ref.book, ref.chapter] : [e.ref, e.summary];
  });
  const nearCards = packs.flatMap((pack) => pack.cards)
    .filter((c) => Array.isArray(c.coordinates) && items[`c:${c.id}`] && km([lm.lat, lm.lon], c.coordinates) <= 6)
    .map((c) => `c:${c.id}`);
  placeDetails[id] = {
    region: lm.region,
    modern: lm.modernRef,
    certainty: CERTAINTY[lm.certainty] ?? "m",
    certaintyNote: lm.certaintyNote,
    geo: lm.geography,
    events,
    persons: lm.keyPersons ?? [],
    rel: [...new Set([...(lm.keyPersons ?? []).map((n) => personIdByName[n]).filter(Boolean), ...nearCards])].slice(0, 12),
    ...(bannerHidden.has(lid) ? {} : { img: `/banners/landmarks/${lid}.webp`, ...bannerSource(lid) }),
    map: lid,
  };
}
const placesJson = JSON.stringify(placeDetails) + "\n";

/* ── 路线：有行程的章放一张路线示意小图（JOSHUA 2026-12-19）。只用「看到」现成的行程数据，没有数据的不画 ── */
/** 不算行程的：镜头切换、送信 */
const ROUTE_SKIP_MODE = new Set(["aerial_cut", "epistle_courier"]);
const routeChapters = {};
const routePlaces = {};
const shortPlace = (lid) => (landmarks[lid]?.zh ?? "").split(/ · |（/)[0];
for (const e of journeyDoc.entries) {
  if (ROUTE_SKIP_MODE.has(e.mode) || !Array.isArray(e.waypoints) || e.waypoints.length < 2) continue;
  const raw = e.bookId.toUpperCase();
  const book = KD_BOOK[raw] ?? raw;
  if (!cuv[book]?.[e.chapter]?.[e.toVerse]) { problems.push(`行程经文不存在：${e.id}`); continue; }
  const from = landmarks[e.fromPlaceId];
  const to = landmarks[e.toPlaceId];
  /* 出埃及的路线、起止点位置有争议的，标明是其中一种说法 */
  const debated = e.mode === "exodus_pillar" || from?.certainty === "debated" || to?.certainty === "debated";
  for (const lid of [e.fromPlaceId, e.toPlaceId]) if (landmarks[lid]) routePlaces[lid] = [shortPlace(lid), landmarks[lid].lon, landmarks[lid].lat];
  (routeChapters[`${book}.${e.chapter}`] ??= []).push({
    v: [e.fromVerse, e.toVerse],
    from: e.fromPlaceId,
    to: e.toPlaceId,
    ref: e.scriptureRef,
    note: String(e.notes ?? "").replace(/^[^\s]*\d[:：]\d+[-–\d]*\s*/, "").replace(/（匹配[^）]*）/g, ""),
    ...(debated ? { debated: 1 } : {}),
    sea: /ship|boat/.test(e.mode) ? 1 : 0,
    pts: e.waypoints.map(([lon, lat]) => [Math.round(lon * 100) / 100, Math.round(lat * 100) / 100]),
  });
}
for (const list of Object.values(routeChapters)) list.sort((a, b) => a.v[0] - b.v[0]);
/* 路线图改用「看到」按章出好的地图静态图（O-97，2026-12-19）：清单在 /route-shots/index.json，每章有 route（点进去按路线取景用）和 hash（图片版本号）。
   逐张核对后的例外写在 data/read-illustrations-review.json 的 routeShots：own = 那张图的线不对或看不出路线，这一章仍用自绘小图；hide = 自绘的线同样不对，这一章先不显示路线图 */
const ROUTE_SHOT_OWN = new Set((REVIEW.routeShots?.own ?? []).map((r) => r.key));
const ROUTE_SHOT_HIDE = new Set((REVIEW.routeShots?.hide ?? []).map((r) => r.key));
for (const key of [...ROUTE_SHOT_OWN, ...ROUTE_SHOT_HIDE]) if (!routeChapters[key]) problems.push(`路线图例外里的章没有行程：${key}`);
for (const key of ROUTE_SHOT_HIDE) delete routeChapters[key];
const shotIndex = (await get("/route-shots/index.json")).chapters ?? {};
/** 书.章 → [「看到」的书卷写法, route 参数, 图片版本号]；图片地址 = /route-shots/<书卷>-<章>-720.webp（或 -1440） */
const routeShots = {};
for (const s of Object.values(shotIndex)) {
  const key = `${KD_BOOK[String(s.book).toUpperCase()] ?? String(s.book).toUpperCase()}.${s.chapter}`;
  if (!routeChapters[key] || ROUTE_SHOT_OWN.has(key)) continue;
  if (s.files?.["720"] !== `${s.book}-${s.chapter}-720.webp` || s.files?.["1440"] !== `${s.book}-${s.chapter}-1440.webp` || !s.route || !s.hash) { problems.push(`路线图清单格式变了：${key}`); continue; }
  routeShots[key] = [s.book, s.route, s.hash];
}
for (const key of Object.keys(routeChapters)) if (!routeShots[key] && !ROUTE_SHOT_OWN.has(key)) problems.push(`「看到」没有这一章的路线图，用自绘小图：${key}`);
/* 示意图上的陪衬地点：全部地点的短名和坐标 */
for (const l of landmarkDoc.landmarks) routePlaces[l.id] ??= [shortPlace(l.id), l.lon, l.lat];
const routesJson = JSON.stringify({ places: routePlaces, chapters: routeChapters, shots: routeShots }) + "\n";

/* 补图：本仓自己配的图（博物馆没有的章） */
const extraPath = join(ROOT, "data/read-illustrations-extra.json");
if (existsSync(extraPath)) {
  const extra = JSON.parse(readFileSync(extraPath, "utf8"));
  for (const e of extra.items ?? []) {
    const refs = [{ book: e.book, chapter: e.chapter, verse: e.verse }, ...(e.also ?? [])];
    const bad = refs.find((r) => !cuv[r.book]?.[r.chapter]?.[r.verse]);
    if (bad) { problems.push(`补图经文不存在：${e.id}`); continue; }
    /* 规矩同博物馆的图：照片必带作者授权和原图页面；生成图必带依据 */
    if (e.gen ? !e.basis : !e.credit || !e.source) { problems.push(`补图缺出处或依据：${e.id}`); continue; }
    const id = `x:${e.id}`;
    items[id] = { type: "extra", kind: e.kind, title: e.title, caption: e.caption ?? e.title, note: e.note ?? cuv[e.book][e.chapter][e.verse], refs: e.refs, ...(e.credit ? { credit: normalizeCredit(e.credit) } : {}), ...(!e.gen && e.source ? { src: e.source } : {}), ...(!e.gen && e.at ? { at: e.at } : {}), ...(!e.gen && e.when ? { when: e.when } : {}), ...(e.gen ? { gen: true, basis: e.basis } : {}), img: e.img, thumb: e.thumb ?? e.img, plate: e.size, rel: [] };
    for (const ref of refs) place(id, ref);
  }
}

for (const list of Object.values(chapters)) list.sort((a, b) => a[1] - b[1]);
const used = new Set(Object.values(chapters).flat().map((e) => e[0]));
for (const id of Object.keys(items)) {
  if (!used.has(id)) delete items[id];
  else items[id].rel = items[id].rel.filter((r) => used.has(r) || people[r]);
}
const sorted = Object.fromEntries(Object.keys(chapters).sort().map((k) => [k, chapters[k]]));
const illustrationsJson = JSON.stringify({ version: 3, origin: KD, portrait: PORTRAIT_SOURCE, items, chapters: sorted, people, peopleByBook, places, placesByBook, routeChapters: Object.keys(routeChapters).sort() }) + "\n";

for (const m of REVIEW.move ?? []) {
  const [id, key] = m.key.split("@");
  const [book, ch] = key.split(".");
  if (!cuv[book]?.[ch]?.[m.verse]) problems.push(`挪的经节不存在：${m.key}`);
  else if (!sorted[key]?.some((e) => e[0] === id && e[1] === m.verse)) problems.push(`挪没生效：${m.key}`);
}

/* ── 署名口径硬断言（先断言、后写盘：不合规就退出，一个字节都不落） ── */
assertCredit(Object.entries(items), "插图条目");
assertCredit(Object.entries(placeDetails), "地点卡片");
writeFileSync(join(ROOT, "data/read-illustration-people.json"), peopleJson);
writeFileSync(join(ROOT, "data/read-illustration-places.json"), placesJson);
writeFileSync(join(ROOT, "data/read-illustration-routes.json"), routesJson);
writeFileSync(join(ROOT, "data/read-illustrations.json"), illustrationsJson);

const kinds = { photo: 0, arch: 0, model: 0, recon: 0 };
for (const it of Object.values(items)) if (it.type !== "person") kinds[it.kind] += 1;
console.log(`章 ${Object.keys(sorted).length} · 图 ${Object.keys(items).length}（实拍 ${kinds.photo} / 考古资料 ${kinds.arch} / 模型复制品 ${kinds.model} / 复原示意 ${kinds.recon} ）`);
const allChapters = new Set([...Object.keys(sorted), ...peopleStats.chapters]);
console.log(`人物 ${peopleStats.persons} 位 · 人名可点的章 ${peopleStats.chapters.size} · 有图或有人物的章 ${allChapters.size} / 1189`);
console.log(`地点 ${Object.keys(places).length} 处 · 地名可点的章 ${placeStats.chapters.size} · 有图、人物或地名的章 ${new Set([...allChapters, ...placeStats.chapters]).size} / 1189`);
console.log(`路线 ${Object.values(routeChapters).flat().length} 段 · 有路线图的章 ${Object.keys(routeChapters).length}（用「看到」地图图 ${Object.keys(routeShots).length} · 仍用自绘小图 ${Object.keys(routeChapters).length - Object.keys(routeShots).length} · 先不显示 ${ROUTE_SHOT_HIDE.size}）`);
console.log(`没标的地点：${Object.entries(PLACE_SKIPPED).map(([k, v]) => `${k}（${v}）`).join("；")}`);
console.log(`没标的人物：${peopleStats.skipped.join("；")}`);
if (problems.length) console.log("要看的：\n  " + [...new Set(problems)].join("\n  "));
if (REPORT) {
  for (const [key, list] of Object.entries(sorted)) {
    const [book, ch] = key.split(".");
    for (const [id, verse, text] of list) console.log(`${key}:${verse}\t${id}\t${items[id].title}\t${text ?? ""}\t${cuv[book][ch][verse].slice(0, 46)}`);
  }
}
