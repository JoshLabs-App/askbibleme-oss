#!/usr/bin/env node
/**
 * 复刻仓库 tools/check-read-illustrations.mjs 的文案侧检查，跑本批 scenes8.jsonl。
 * 仓库文件只读，不改。
 *
 *   node gate-check7.mjs
 */
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { PLACE_RULES } from "/Users/joshua/Desktop/APP/圣经项目/01AskBible/tools/read-illustration-places.mjs";

const DIR = dirname(fileURLToPath(import.meta.url));
const REPO = "/Users/joshua/Desktop/APP/圣经项目/01AskBible";

const ZH = {
  GEN: "创世记", EXO: "出埃及记", LEV: "利未记", NUM: "民数记", DEU: "申命记", JOS: "约书亚记",
  JDG: "士师记", RUT: "路得记", "1SA": "撒母耳记上", "2SA": "撒母耳记下", "1KI": "列王纪上",
  "2KI": "列王纪下", "1CH": "历代志上", "2CH": "历代志下", EZR: "以斯拉记", NEH: "尼希米记",
  EST: "以斯帖记", JOB: "约伯记", PSA: "诗篇", PRO: "箴言", ECC: "传道者", SNG: "雅歌",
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
const PERSON_GUARD = { 利未: "利未(?!记)", 亚伯: "亚伯(?!兰|拉罕|伦)", 拿鹤: "拿鹤", 哈兰: "(?<![到往在从出开离进])哈兰", 米甸: "米甸(?!人|地|的)" };

const MODERN_WORDS = [
  "枪", "炮", "火药", "汽车", "火车", "电车", "摩托车", "自行车", "飞机", "轮船", "潜艇",
  "眼镜", "望远镜", "显微镜", "马路", "柏油", "水泥", "电灯", "路灯", "电线", "电话", "手机",
  "电视", "电脑", "机器人", "教堂", "尖塔", "钟楼", "烟囱", "自来水", "水龙头", "手表",
  "时钟", "日历", "报纸", "相机", "照片机", "螺丝", "玻璃窗", "霓虹", "标语牌", "广告牌",
];
const AI_RE = /AI|AIGC|人工智能|生成式|大模型/;
const HUMAN_GOD_RE = /人形神|神的人形|上帝像人|神像人一样|神以人形|拟人化的神/;

const PERSON_ALIASES = [
  ["亚当", "那人", "男人"], ["夏娃", "女人", "她"], ["亚伯兰", "亚伯拉罕"], ["撒莱", "撒拉"],
  ["雅各", "以色列"], ["以撒", "以扫"], ["摩西", "摩西"], ["大卫", "大卫"], ["约瑟", "约瑟"],
  ["以斯拉", "以斯拉"], ["尼希米", "尼希米"], ["以斯帖", "以斯帖"], ["但以理", "但以理"],
  ["哥尼流", "哥尼流"], ["以赛亚", "以赛亚"], ["耶利米", "耶利米"], ["以西结", "以西结"],
];

const ZH_BOOK = Object.fromEntries(
  ("创 GEN|创世记 GEN|出 EXO|出埃及记 EXO|利 LEV|利未记 LEV|民 NUM|民数记 NUM|申 DEU|申命记 DEU|书 JOS|约书亚记 JOS|士 JDG|士师记 JDG|得 RUT|路得记 RUT|撒上 1SA|撒母耳记上 1SA|撒下 2SA|撒母耳记下 2SA|王上 1KI|列王纪上 1KI|王下 2KI|列王纪下 2KI|代上 1CH|历代志上 1CH|代下 2CH|历代志下 2CH|拉 EZR|以斯拉记 EZR|尼 NEH|尼希米记 NEH|斯 EST|以斯帖记 EST|伯 JOB|约伯记 JOB|诗 PSA|诗篇 PSA|箴 PRO|箴言 PRO|传 ECC|传道记 ECC|歌 SNG|雅歌 SNG|赛 ISA|以赛亚书 ISA|耶 JER|耶利米书 JER|哀 LAM|耶利米哀歌 LAM|结 EZK|以西结书 EZK|但 DAN|但以理书 DAN|何 HOS|何西阿书 HOS|珥 JOL|约珥书 JOL|摩 AMO|阿摩司书 AMO|俄 OBA|俄巴底亚书 OBA|拿 JON|约拿书 JON|弥 MIC|弥迦书 MIC|鸿 NAM|那鸿书 NAM|哈 HAB|哈巴谷书 HAB|番 ZEP|西番雅书 ZEP|该 HAG|哈该书 HAG|亚 ZEC|撒迦利亚书 ZEC|玛 MAL|玛拉基书 MAL|太 MAT|马太福音 MAT|可 MRK|马可福音 MRK|路 LUK|路加福音 LUK|约 JHN|约翰福音 JHN|徒 ACT|使徒行传 ACT|罗 ROM|罗马书 ROM|林前 1CO|哥林多前书 1CO|林后 2CO|哥林多后书 2CO|加 GAL|加拉太书 GAL|弗 EPH|以弗所书 EPH|腓 PHP|腓立比书 PHP|西 COL|歌罗西书 COL|帖前 1TH|帖撒罗尼迦前书 1TH|帖后 2TH|帖撒罗尼迦后书 2TH|提前 1TI|提摩太前书 1TI|提后 2TI|提摩太后书 2TI|多 TIT|提多书 TIT|门 PHM|腓利门书 PHM|来 HEB|希伯来书 HEB|雅 JAS|雅各书 JAS|彼前 1PE|彼得前书 1PE|彼后 2PE|彼得后书 2PE|约一 1JN|约翰一书 1JN|约二 2JN|约翰二书 2JN|约三 3JN|约翰三书 3JN|犹 JUD|犹大书 JUD|启 REV|启示录 REV")
    .split("|").map((p) => p.split(" ")),
);

function nameInChapter(name, chapter) {
  if (chapter.includes(name)) return true;
  const group = PERSON_ALIASES.find((g) => g.includes(name));
  if (!group) return false;
  return group.some((alias) => alias !== name && chapter.includes(alias));
}

function stripBookNames(text) {
  let out = text;
  for (const zh of Object.keys(ZH_BOOK)) {
    if (zh.length >= 2) out = out.split(zh).join(" ");
  }
  out = out.replace(/([创出利民书士得撒王代拉尼斯约伯诗箴传歌赛耶哀结但何珥摩俄拿弥鸿哈番该亚玛太可路约徒罗加弗腓西帖提前多门来雅彼约犹启])(?=\s*\d)/g, "$1 ");
  return out;
}

const cuv = JSON.parse(readFileSync(join(REPO, "data/bible/uploads/cuv-simp.json"), "utf8")).books;
const figureDoc = JSON.parse(readFileSync(join(REPO, "data/legacy-figure-preview.json"), "utf8"));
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
  PERSON_PATTERNS.push({ name, re: new RegExp(PERSON_GUARD[name] ?? name) });
}

function ruleApplies(rule, book, chapter) {
  const opt = rule[2] ?? {};
  const key = `${book}.${chapter}`;
  if (opt.books && !opt.books.includes(book)) return false;
  if (opt.only && !opt.only.includes(key)) return false;
  if (opt.except && opt.except.includes(key)) return false;
  return true;
}

function chapterText(book, chapter) {
  const verses = cuv[book]?.[chapter] ?? {};
  return Object.keys(verses).map((v) => verses[v]).join("");
}

/* 组装 build-extra.mjs 会写进 extra.json 的文案字段 */
function entryTextOf(s) {
  const zh = ZH[s.book] ?? s.book;
  const refs = s.refs;
  return [
    s.title,
    `${s.title}（${refs}）`,
    `水彩复原示意图，画${zh} ${s.chapter} 章 ${refs} 的场景，按文字描述绘制。`,
    `按${zh} ${s.chapter} 章经文和查到的讲义脉络，按文字描述绘制的水彩插画；没有参考遗址照片或考古图。`,
  ].join("\n");
}

const scenes = readFileSync(join(DIR, "scenes8.jsonl"), "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l));
let warnCount = 0;
for (const s of scenes) {
  const entryText = entryTextOf(s);
  const entryTextNoBook = stripBookNames(entryText);
  const chapter = chapterText(s.book, s.chapter);
  const id = `gen-${s.book}${String(s.chapter).padStart(2, "0")}`;
  if (!chapter) { console.log(`WARN ${id}: 本章经文取不到`); warnCount++; continue; }
  for (const { name, re } of PERSON_PATTERNS) {
    const hit = entryTextNoBook.match(re);
    if (hit && !nameInChapter(hit[0], chapter)) { console.log(`WARN ${id}: 提到人名「${hit[0]}」不在本章经文里`); warnCount++; }
  }
  for (const rule of PLACE_RULES) {
    if (!ruleApplies(rule, s.book, s.chapter)) continue;
    const re = new RegExp(rule[1]);
    const hit = entryTextNoBook.match(re);
    if (hit && !chapter.match(re)) { console.log(`WARN ${id}: 提到地名「${hit[0]}」不在本章经文里`); warnCount++; }
  }
  for (const word of MODERN_WORDS) {
    if (entryText.includes(word)) { console.log(`WARN ${id}: 出现现代物品词「${word}」`); warnCount++; }
  }
  const ai = entryText.match(AI_RE);
  if (ai) { console.log(`WARN ${id}: 出现 AI 字样「${ai[0]}」`); warnCount++; }
  const hg = entryText.match(HUMAN_GOD_RE);
  if (hg) { console.log(`WARN ${id}: 出现把神画成人形的措辞「${hg[0]}」`); warnCount++; }
}
console.log(`\n检查 ${scenes.length} 章 · 警告 ${warnCount} 条`);
