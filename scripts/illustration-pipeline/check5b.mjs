#!/usr/bin/env node
// 只检查「我能改的字段」：title（chk 不进 extra.json，不影响反审）
// 分两类：A=我文案里的错（要改）；B=书名撞人名（流水线通病，不是我的文案问题）
import { readFileSync } from "node:fs";
import { PLACE_RULES } from "/Users/joshua/Desktop/APP/圣经项目/01AskBible/tools/read-illustration-places.mjs";
const REPO = "/Users/joshua/Desktop/APP/圣经项目/01AskBible";
const DIR = "/Users/joshua/Desktop/APP/TEMP/AskBible-TEMP/batchall";
const EXTRA_PERSONS = ["亚当","夏娃","该隐","亚伯","塞特","以诺","玛土撒拉","拉麦","挪亚","闪","雅弗","亚伯兰","亚伯拉罕","撒莱","撒拉","以实玛利","以撒","利百加","以扫","雅各","利亚","拉结","流便","西缅","利未","犹大","拿弗他利","迦得","亚设","以萨迦","西布伦","底拿","约瑟","便雅悯","罗得","拿鹤","哈兰","麦基洗德","以利以谢","夏甲","亚比米勒","非各","他玛","法勒斯","谢拉","以法莲","玛拿西","米甸","波提乏","法老","摩西","亚伦","米利暗","叶忒罗","约书亚","迦勒","扫罗","大卫","所罗门","撒母耳","以利亚","以利沙","以赛亚","耶利米","以西结","但以理","何西阿","约珥","阿摩司","俄巴底亚","约拿","弥迦","那鸿","哈巴谷","西番雅","哈该","撒迦利亚","玛拉基","以斯拉","尼希米","以斯帖","末底改","哈曼","约伯","彼得","安得烈","腓力","巴多罗买","多马","马太","达太","西门","保罗","巴拿巴","提摩太","提多","路加","马可","亚居拉","百基拉","吕底亚","司提反","巴拉巴","该亚法","彼拉多"];
const PERSON_GUARD = { 利未:"利未(?!记)", 亚伯:"亚伯(?!兰|拉罕|伦)", 拿鹤:"拿鹤", 哈兰:"(?<![到往在从出开离进])哈兰", 米甸:"米甸(?!人|地|的)" };
const PERSON_ALIASES = [["亚当","那人","男人"],["夏娃","女人","她"],["亚伯兰","亚伯拉罕"],["撒莱","撒拉"],["雅各","以色列"],["以撒","以扫"],["挪亚","挪亚"],["摩西","摩西"],["大卫","大卫"],["约瑟","约瑟"],["以斯拉","以斯拉"],["尼希米","尼希米"],["以斯帖","以斯帖"],["但以理","但以理"],["哥尼流","哥尼流"],["以赛亚","以赛亚"],["耶利米","耶利米"],["以西结","以西结"]];
function nameInChapter(name, chapter) { if (chapter.includes(name)) return true; const g = PERSON_ALIASES.find((x) => x.includes(name)); if (!g) return false; return g.some((a) => a !== name && chapter.includes(a)); }
const cuv = JSON.parse(readFileSync(`${REPO}/data/bible/uploads/cuv-simp.json`, "utf8")).books;
const chapterText = (b,c) => { const v = cuv[b]?.[c] ?? {}; return Object.keys(v).map((x)=>v[x]).join(""); };
const figureDoc = JSON.parse(readFileSync(`${REPO}/data/legacy-figure-preview.json`, "utf8"));
const PERSON_PATTERNS = [];
for (const f of figureDoc.profiles) for (const n of [f.displayNameZh, ...(f.aliasesZh ?? [])]) if (n && /[\u4e00-\u9fff]{2,}/.test(n) && !PERSON_PATTERNS.some((p)=>p.name===n)) PERSON_PATTERNS.push({ name:n, re:new RegExp(n) });
for (const n of EXTRA_PERSONS) { if (PERSON_PATTERNS.some((p)=>p.name===n)) continue; PERSON_PATTERNS.push({ name:n, re:new RegExp(PERSON_GUARD[n] ?? n) }); }
const ZH = { HAG:"哈该书", MAL:"玛拉基书", "1TI":"提摩太前书", "1PE":"彼得前书", JOS:"约书亚记", JOB:"约伯记", MRK:"马可福音", "1CH":"历代志上" };
const mine = readFileSync(`${DIR}/scenes5.jsonl`,"utf8").split("\n").filter((l)=>l.trim()).map((l)=>JSON.parse(l));
const A=[], B={};
for (const s of mine) {
  const chapter = chapterText(s.book, s.chapter);
  const t = s.title;
  for (const { name, re } of PERSON_PATTERNS) {
    const h = t.match(re);
    if (h && !nameInChapter(h[0], chapter)) {
      // 这名字是不是只是书名带来的？（caption/note/basis 都会带书名）
      const isBookName = (ZH[s.book] ?? "").includes(h[0]);
      (isBookName ? B : A).push ? null : null;
      if (isBookName) { (B[s.book] ??= []).push(`${s.chapter}「${h[0]}」`); }
      else A.push(`${s.book} ${s.chapter} title=「${t}」 含人名「${h[0]}」本章没有`);
    }
  }
  for (const rule of PLACE_RULES) {
    const key = `${s.book}.${s.chapter}`;
    if (rule.books && !rule.books.includes(s.book)) continue;
    if (rule.only && !rule.only.includes(key)) continue;
    if (rule.except && rule.except.includes(key)) continue;
    const re = new RegExp(rule[1]); const h = t.match(re);
    if (h && !chapter.match(re)) {
      if ((ZH[s.book] ?? "").includes(h[0])) (B[s.book] ??= []).push(`${s.chapter} 地名「${h[0]}」`);
      else A.push(`${s.book} ${s.chapter} title=「${t}」 含地名「${h[0]}」本章没有`);
    }
  }
}
console.log("=== A. 我的 title 里的错（必须改）===");
A.forEach((x)=>console.log("  "+x));
console.log("  共", A.length, "处");
console.log("\n=== B. 书名撞人名/地名（caption 自动带书名，通病）===");
for (const k of Object.keys(B)) console.log(`  ${k}(${ZH[k]}): ${B[k].length} 章 —— ${B[k].slice(0,4).join(" ")}`);
console.log("\n  合计", Object.values(B).flat().length, "章");
