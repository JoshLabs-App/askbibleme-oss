import { readFileSync } from "node:fs";
const REPO = "/Users/joshua/Desktop/APP/圣经项目/01AskBible";
const DIR = "/Users/joshua/Desktop/APP/TEMP/AskBible-TEMP/batchall";
const EXTRA_PERSONS = ["亚当","夏娃","该隐","亚伯","塞特","以诺","玛土撒拉","拉麦","挪亚","闪","雅弗","亚伯兰","亚伯拉罕","撒莱","撒拉","以实玛利","以撒","利百加","以扫","雅各","利亚","拉结","流便","西缅","利未","犹大","拿弗他利","迦得","亚设","以萨迦","西布伦","底拿","约瑟","便雅悯","罗得","拿鹤","哈兰","麦基洗德","以利以谢","夏甲","亚比米勒","非各","他玛","法勒斯","谢拉","以法莲","玛拿西","米甸","波提乏","法老","摩西","亚伦","米利暗","叶忒罗","约书亚","迦勒","扫罗","大卫","所罗门","撒母耳","以利亚","以利沙","以赛亚","耶利米","以西结","但以理","何西阿","约珥","阿摩司","俄巴底亚","约拿","弥迦","那鸿","哈巴谷","西番雅","哈该","撒迦利亚","玛拉基","以斯拉","尼希米","以斯帖","末底改","哈曼","约伯","彼得","安得烈","腓力","巴多罗买","多马","马太","达太","西门","保罗","巴拿巴","提摩太","提多","路加","马可","亚居拉","百基拉","吕底亚","司提反","巴拉巴","该亚法","彼拉多"];
const PERSON_GUARD = { 利未:"利未(?!记)", 亚伯:"亚伯(?!兰|拉罕|伦)", 拿鹤:"拿鹤", 哈兰:"(?<![到往在从出开离进])哈兰", 米甸:"米甸(?!人|地|的)" };
const PERSON_ALIASES = [["亚当","那人","男人"],["夏娃","女人","她"],["亚伯兰","亚伯拉罕"],["撒莱","撒拉"],["雅各","以色列"],["以撒","以扫"],["挪亚","挪亚"],["摩西","摩西"],["大卫","大卫"],["约瑟","约瑟"],["以斯拉","以斯拉"],["尼希米","尼希米"],["以斯帖","以斯帖"],["但以理","但以理"],["哥尼流","哥尼流"],["以赛亚","以赛亚"],["耶利米","耶利米"],["以西结","以西结"]];
function nameInChapter(n,c){ if(c.includes(n)) return true; const g=PERSON_ALIASES.find(x=>x.includes(n)); if(!g) return false; return g.some(a=>a!==n&&c.includes(a)); }
const cuv = JSON.parse(readFileSync(`${REPO}/data/bible/uploads/cuv-simp.json`,"utf8")).books;
const chapterText=(b,c)=>{const v=cuv[b]?.[c]??{}; return Object.keys(v).map(x=>v[x]).join("");};
const ZH = { HAG:"哈该书", MAL:"玛拉基书", "1TI":"提摩太前书", "1PE":"彼得前书", JOS:"约书亚记", JOB:"约伯记", MRK:"马可福音", "1CH":"历代志上" };
const mine = readFileSync(`${DIR}/scenes5.jsonl`,"utf8").split("\n").filter(l=>l.trim()).map(l=>JSON.parse(l));
let realTitle=[], bookNameOnly=[];
for (const s of mine) {
  const t = chapterText(s.book, s.chapter);
  const bn = ZH[s.book];
  for (const nm of EXTRA_PERSONS) {
    const re = new RegExp(PERSON_GUARD[nm] ?? nm);
    if (!re.test(s.title)) continue;
    if (nameInChapter(re.exec(s.title)[0], t)) continue;
    // 命中的是标题里的字样
    const inBookName = bn.includes(nm);
    const row = `${s.book} ${s.chapter} title=「${s.title}」 命中「${nm}」`;
    if (inBookName) bookNameOnly.push(row + `  ← 同时是书名的一部分（${bn}）`);
    else realTitle.push(row);
  }
}
console.log("=== A. 标题里的真错（我要改）===");
realTitle.forEach(x=>console.log("  "+x)); console.log("  共", realTitle.length, "处");
console.log("\n=== B. 标题命中，但该名字只因书名才出现（caption/note/basis 自动带书名，会被反审误判）===");
const byBook={}; for(const x of bookNameOnly){const b=x.split(" ")[0]; (byBook[b]??=[]).push(x);}
for(const b of Object.keys(byBook)) console.log(`  ${b}: ${byBook[b].length} 章`);
console.log("  合计", bookNameOnly.length, "章");
