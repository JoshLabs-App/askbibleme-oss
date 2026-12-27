#!/usr/bin/env node
// 用 01AskBible 仓库里的真实反审规则，检查 scenes5.jsonl 的 128 行（只读，不改仓库）
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PLACE_RULES } from "/Users/joshua/Desktop/APP/圣经项目/01AskBible/tools/read-illustration-places.mjs";

const DIR = "/Users/joshua/Desktop/APP/TEMP/AskBible-TEMP/batchall";
const REPO = "/Users/joshua/Desktop/APP/圣经项目/01AskBible";

const EXTRA_PERSONS = ["亚当","夏娃","该隐","亚伯","塞特","以诺","玛土撒拉","拉麦","挪亚","闪","雅弗","亚伯兰","亚伯拉罕","撒莱","撒拉","以实玛利","以撒","利百加","以扫","雅各","利亚","拉结","流便","西缅","利未","犹大","拿弗他利","迦得","亚设","以萨迦","西布伦","底拿","约瑟","便雅悯","罗得","拿鹤","哈兰","麦基洗德","以利以谢","夏甲","亚比米勒","非各","他玛","法勒斯","谢拉","以法莲","玛拿西","米甸","波提乏","法老","摩西","亚伦","米利暗","叶忒罗","约书亚","迦勒","扫罗","大卫","所罗门","撒母耳","以利亚","以利沙","以赛亚","耶利米","以西结","但以理","何西阿","约珥","阿摩司","俄巴底亚","约拿","弥迦","那鸿","哈巴谷","西番雅","哈该","撒迦利亚","玛拉基","以斯拉","尼希米","以斯帖","末底改","哈曼","约伯","彼得","安得烈","腓力","巴多罗买","多马","马太","达太","西门","保罗","巴拿巴","提摩太","提多","路加","马可","亚居拉","百基拉","吕底亚","司提反","巴拉巴","该亚法","彼拉多"];
const PERSON_GUARD = { 利未: "利未(?!记)", 亚伯: "亚伯(?!兰|拉罕|伦)", 拿鹤: "拿鹤", 哈兰: "(?<![到往在从出开离进])哈兰", 米甸: "米甸(?!人|地|的)" };
const MODERN_WORDS = ["枪","炮","火药","汽车","火车","电车","摩托车","自行车","飞机","轮船","潜艇","眼镜","望远镜","显微镜","马路","柏油","水泥","电灯","路灯","电线","电话","手机","电视","电脑","机器人","教堂","尖塔","钟楼","烟囱","自来水","水龙头","手表","时钟","日历","报纸","相机","照片机","螺丝","玻璃窗","霓虹","标语牌","广告牌"];
const AI_RE = /AI|AIGC|人工智能|生成式|大模型/;
const HUMAN_GOD_RE = /人形神|神的人形|上帝像人|神像人一样|神以人形|拟人化的神/;
const PERSON_ALIASES = [["亚当","那人","男人"],["夏娃","女人","她"],["亚伯兰","亚伯拉罕"],["撒莱","撒拉"],["雅各","以色列"],["以撒","以扫"],["挪亚","挪亚"],["摩西","摩西"],["大卫","大卫"],["约瑟","约瑟"],["以斯拉","以斯拉"],["尼希米","尼希米"],["以斯帖","以斯帖"],["但以理","但以理"],["哥尼流","哥尼流"],["以赛亚","以赛亚"],["耶利米","耶利米"],["以西结","以西结"]];
function nameInChapter(name, chapter) {
  if (chapter.includes(name)) return true;
  const group = PERSON_ALIASES.find((g) => g.includes(name));
  if (!group) return false;
  return group.some((a) => a !== name && chapter.includes(a));
}
const cuv = JSON.parse(readFileSync(join(REPO, "data/bible/uploads/cuv-simp.json"), "utf8")).books;
const chapterText = (b, c) => { const v = cuv[b]?.[c] ?? {}; return Object.keys(v).map((x) => v[x]).join(""); };
const figureDoc = JSON.parse(readFileSync(join(REPO, "data/legacy-figure-preview.json"), "utf8"));
const PERSON_PATTERNS = [];
for (const f of figureDoc.profiles) for (const n of [f.displayNameZh, ...(f.aliasesZh ?? [])]) if (n && /[\u4e00-\u9fff]{2,}/.test(n) && !PERSON_PATTERNS.some((p) => p.name === n)) PERSON_PATTERNS.push({ name: n, re: new RegExp(n) });
for (const n of EXTRA_PERSONS) { if (PERSON_PATTERNS.some((p) => p.name === n)) continue; PERSON_PATTERNS.push({ name: n, re: new RegExp(PERSON_GUARD[n] ?? n) }); }
const ZH = { GEN:"创世记",EXO:"出埃及记",LEV:"利未记",NUM:"民数记",DEU:"申命记",JOS:"约书亚记",JDG:"士师记",RUT:"路得记","1SA":"撒母耳记上","2SA":"撒母耳记下","1KI":"列王纪上","2KI":"列王纪下","1CH":"历代志上","2CH":"历代志下",EZR:"以斯拉记",NEH:"尼希米记",EST:"以斯帖记",JOB:"约伯记",PSA:"诗篇",PRO:"箴言",ECC:"传道词",SNG:"雅歌",ISA:"以赛亚书",JER:"耶利米书",LAM:"耶利米哀歌",EZK:"以西结书",DAN:"但以理书",HOS:"何西阿书",JOL:"约珥书",AMO:"阿摩司书",OBA:"俄巴底亚书",JON:"约拿书",MIC:"弥迦书",NAM:"那鸿书",HAB:"哈巴谷书",ZEP:"西番雅书",HAG:"哈该书",ZEC:"撒迦利亚书",MAL:"玛拉基书",MAT:"马太福音",MRK:"马可福音",LUK:"路加福音",JHN:"约翰福音",ACT:"使徒行传",ROM:"罗马书","1CO":"哥林多前书","2CO":"哥林多后书",GAL:"加拉太书",EPH:"以弗所书",PHP:"腓立比书",COL:"歌罗西书","1TH":"帖撒罗尼迦前书","2TH":"帖撒罗尼迦后书","1TI":"提摩太前书","2TI":"提摩太后书",TIT:"提多书",PHM:"腓利门书",HEB:"希伯来书",JAS:"雅各书","1PE":"彼得前书","2PE":"彼得后书","1JN":"约翰一书","2JN":"约翰二书","3JN":"约翰三书",JUD:"犹大书",REV:"启示录" };
const chapters = JSON.parse(readFileSync(join(DIR, "chapters.json"), "utf8"));
const lmMap = new Map(); for (const c of chapters) lmMap.set(`${c.book}:${c.chapter}`, c.lm ?? "");
function refsFromLm(book, chapter) {
  const zh = ZH[book] ?? book; const lm = lmMap.get(`${book}:${chapter}`) ?? ""; const ranges = [];
  for (const line of lm.split("\n")) { const m = line.match(/\*\*(\d+):(\d+)(?:\s*[–\-—]\s*(\d+))?/); if (m) ranges.push({ chapter: Number(m[1]), from: Number(m[2]), to: m[3] ? Number(m[3]) : Number(m[2]) }); }
  if (!ranges.length) return zh;
  ranges.sort((a, b) => (b.to - b.from) - (a.to - a.from)); const r = ranges[0];
  return `${zh} ${r.chapter}:${r.from}-${r.to}`;
}
// 我的 128 行
const mine = readFileSync(join(DIR, "scenes5.jsonl"), "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l));
let warns = 0;
for (const s of mine) {
  const id = `gen-${s.book}${String(s.chapter).padStart(2, "0")}`;
  const zh = ZH[s.book] ?? s.book;
  const refs = refsFromLm(s.book, s.chapter);
  const title = s.title, caption = `${title}（${refs}）`;
  const note = `水彩复原示意图，画${zh} ${s.chapter} 章 ${refs} 的场景，按文字描述绘制。`;
  const basis = `按${zh} ${s.chapter} 章经文和查到的讲义脉络，按文字描述绘制的水彩插画；没有参考遗址照片或考古图。`;
  const entryText = [title, caption, note, basis].filter(Boolean).join("\n");
  const chkText = s.chk;
  const chapter = chapterText(s.book, s.chapter);
  const hits = [];
  for (const { name, re } of PERSON_PATTERNS) {
    const h = entryText.match(re); if (h && !nameInChapter(h[0], chapter)) hits.push(`人名「${h[0]}」不在本章经文`);
    const h2 = chkText.match(re); if (h2 && !nameInChapter(h2[0], chapter)) hits.push(`chk 人名「${h2[0]}」不在本章经文`);
  }
  for (const rule of PLACE_RULES) {
    const key = `${s.book}.${s.chapter}`;
    if (rule.books && !rule.books.includes(s.book)) continue;
    if (rule.only && !rule.only.includes(key)) continue;
    if (rule.except && rule.except.includes(key)) continue;
    const re = new RegExp(rule[1]);
    const h = entryText.match(re); if (h && !chapter.match(re)) hits.push(`地名「${h[0]}」不在本章经文`);
    const h2 = chkText.match(re); if (h2 && !chapter.match(re)) hits.push(`chk 地名「${h2[0]}」不在本章经文`);
  }
  for (const w of MODERN_WORDS) { if (entryText.includes(w)) hits.push(`现代物品词「${w}」`); if (chkText.includes(w)) hits.push(`chk 现代物品词「${w}」`); }
  const ai = entryText.match(AI_RE); if (ai) hits.push(`AI 字样「${ai[0]}」`);
  const hg = entryText.match(HUMAN_GOD_RE); if (hg) hits.push(`神人形「${hg[0]}」`);
  if (hits.length) { warns++; console.log(`${id}  ${hits.join(" / ")}\n    title=${title} | chk=${chkText}`); }
}
console.log(`\n我的 128 行里被反审命中：${warns} 章`);
