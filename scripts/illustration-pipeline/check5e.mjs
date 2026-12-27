// 完整复刻仓库反审（title+caption+note+basis），含现代物品词/AI/神人形
import { readFileSync } from "node:fs";
import { PLACE_RULES } from "/Users/joshua/Desktop/APP/圣经项目/01AskBible/tools/read-illustration-places.mjs";
const REPO="/Users/joshua/Desktop/APP/圣经项目/01AskBible", DIR="/Users/joshua/Desktop/APP/TEMP/AskBible-TEMP/batchall";
const MODERN_WORDS=["枪","炮","火药","汽车","火车","电车","摩托车","自行车","飞机","轮船","潜艇","眼镜","望远镜","显微镜","马路","柏油","水泥","电灯","路灯","电线","电话","手机","电视","电脑","机器人","教堂","尖塔","钟楼","烟囱","自来水","水龙头","手表","时钟","日历","报纸","相机","照片机","螺丝","玻璃窗","霓虹","标语牌","广告牌"];
const AI_RE=/AI|AIGC|人工智能|生成式|大模型/;
const HUMAN_GOD_RE=/人形神|神的人形|上帝像人|神像人一样|神以人形|拟人化的神/;
const EXTRA_PERSONS=["亚当","夏娃","该隐","亚伯","塞特","以诺","玛土撒拉","拉麦","挪亚","闪","雅弗","亚伯兰","亚伯拉罕","撒莱","撒拉","以实玛利","以撒","利百加","以扫","雅各","利亚","拉结","流便","西缅","利未","犹大","拿弗他利","迦得","亚设","以萨迦","西布伦","底拿","约瑟","便雅悯","罗得","拿鹤","哈兰","麦基洗德","以利以谢","夏甲","亚比米勒","非各","他玛","法勒斯","谢拉","以法莲","玛拿西","米甸","波提乏","法老","摩西","亚伦","米利暗","叶忒罗","约书亚","迦勒","扫罗","大卫","所罗门","撒母耳","以利亚","以利沙","以赛亚","耶利米","以西结","但以理","何西阿","约珥","阿摩司","俄巴底亚","约拿","弥迦","那鸿","哈巴谷","西番雅","哈该","撒迦利亚","玛拉基","以斯拉","尼希米","以斯帖","末底改","哈曼","约伯","彼得","安得烈","腓力","巴多罗买","多马","马太","达太","西门","保罗","巴拿巴","提摩太","提多","路加","马可","亚居拉","百基拉","吕底亚","司提反","巴拉巴","该亚法","彼拉多"];
const PERSON_GUARD={利未:"利未(?!记)",亚伯:"亚伯(?!兰|拉罕|伦)",拿鹤:"拿鹤",哈兰:"(?<![到往在从出开离进])哈兰",米甸:"米甸(?!人|地|的)"};
const PERSON_ALIASES=[["亚当","那人","男人"],["夏娃","女人","她"],["亚伯兰","亚伯拉罕"],["撒莱","撒拉"],["雅各","以色列"],["以撒","以扫"],["挪亚","挪亚"],["摩西","摩西"],["大卫","大卫"],["约瑟","约瑟"],["以斯拉","以斯拉"],["尼希米","尼希米"],["以斯帖","以斯帖"],["但以理","但以理"],["哥尼流","哥尼流"],["以赛亚","以赛亚"],["耶利米","耶利米"],["以西结","以西结"]];
function nameInChapter(n,c){if(c.includes(n))return true;const g=PERSON_ALIASES.find(x=>x.includes(n));if(!g)return false;return g.some(a=>a!==n&&c.includes(a));}
const cuv=JSON.parse(readFileSync(`${REPO}/data/bible/uploads/cuv-simp.json`,"utf8")).books;
const chapterText=(b,c)=>{const v=cuv[b]?.[c]??{};return Object.keys(v).map(x=>v[x]).join("");};
const figureDoc=JSON.parse(readFileSync(`${REPO}/data/legacy-figure-preview.json`,"utf8"));
const PERSON_PATTERNS=[];
for(const f of figureDoc.profiles)for(const n of [f.displayNameZh,...(f.aliasesZh??[])])if(n&&/[\u4e00-\u9fff]{2,}/.test(n)&&!PERSON_PATTERNS.some(p=>p.name===n))PERSON_PATTERNS.push({name:n,re:new RegExp(n)});
for(const n of EXTRA_PERSONS){if(PERSON_PATTERNS.some(p=>p.name===n))continue;PERSON_PATTERNS.push({name:n,re:new RegExp(PERSON_GUARD[n]??n)});}
const ZH={HAG:"哈该书",MAL:"玛拉基书","1TI":"提摩太前书","1PE":"彼得前书",JOS:"约书亚记",JOB:"约伯记",MRK:"马可福音","1CH":"历代志上"};
const chapters=JSON.parse(readFileSync(`${DIR}/chapters.json`,"utf8"));
const lmMap=new Map();for(const c of chapters)lmMap.set(`${c.book}:${c.chapter}`,c.lm??"");
function refsFromLm(b,c){const zh=ZH[b]??b;const lm=lmMap.get(`${b}:${c}`)??"";const rs=[];for(const l of lm.split("\n")){const m=l.match(/\*\*(\d+):(\d+)(?:\s*[–\-—]\s*(\d+))?/);if(m)rs.push({chapter:Number(m[1]),from:Number(m[2]),to:m[3]?Number(m[3]):Number(m[2])});}if(!rs.length)return zh;rs.sort((x,y)=>(y.to-y.from)-(x.to-x.from));const r=rs[0];return `${zh} ${r.chapter}:${r.from}-${r.to}`;}
const mine=readFileSync(`${DIR}/scenes5.jsonl`,"utf8").split("\n").filter(l=>l.trim()).map(l=>JSON.parse(l));
const mineIssues=[];
for(const s of mine){
  const zh=ZH[s.book]??s.book, refs=refsFromLm(s.book,s.chapter);
  const entryText=[s.title,`${s.title}（${refs}）`,`水彩复原示意图，画${zh} ${s.chapter} 章 ${refs} 的场景，按文字描述绘制。`,`按${zh} ${s.chapter} 章经文和查到的讲义脉络，按文字描述绘制的水彩插画；没有参考遗址照片或考古图。`].join("\n");
  const t=chapterText(s.book,s.chapter);
  for(const w of MODERN_WORDS) if(s.title.includes(w)) mineIssues.push(`${s.book} ${s.chapter} title 含现代物品词「${w}」 → title=「${s.title}」`);
  const ai=s.title.match(AI_RE); if(ai) mineIssues.push(`${s.book} ${s.chapter} title 含 AI 字样「${ai[0]}」`);
  const hg=s.title.match(HUMAN_GOD_RE); if(hg) mineIssues.push(`${s.book} ${s.chapter} title 含神人形「${hg[0]}」`);
  for(const {name,re} of PERSON_PATTERNS){
    const h=s.title.match(re); if(h&&!nameInChapter(h[0],t)) mineIssues.push(`${s.book} ${s.chapter} title 含人名「${h[0]}」本章经文没有 → 「${s.title}」`);
  }
  for(const rule of PLACE_RULES){
    const key=`${s.book}.${s.chapter}`;
    if(rule.books&&!rule.books.includes(s.book))continue;
    if(rule.only&&!rule.only.includes(key))continue;
    if(rule.except&&rule.except.includes(key))continue;
    const re=new RegExp(rule[1]); const h=s.title.match(re);
    if(h&&!t.match(re)) mineIssues.push(`${s.book} ${s.chapter} title 含地名「${h[0]}」本章经文没有 → 「${s.title}」`);
  }
}
console.log("=== 我能改的字段（title）上的全部问题 ===");
mineIssues.forEach(x=>console.log("  "+x));
console.log("  合计",mineIssues.length,"处");
