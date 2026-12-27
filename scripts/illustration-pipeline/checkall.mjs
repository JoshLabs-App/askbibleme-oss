// 全项目复算：8 个正本 scenes1..8.jsonl，按 build-extra.mjs + check-read-illustrations.mjs 真实逻辑，
// 统计「因 caption/note/basis 自动带书名而命中人名」导致 --strict 失败的章
import { readFileSync } from "node:fs";
const REPO="/Users/joshua/Desktop/APP/圣经项目/01AskBible", DIR="/Users/joshua/Desktop/APP/TEMP/AskBible-TEMP/batchall";
const EXTRA_PERSONS=["亚当","夏娃","该隐","亚伯","塞特","以诺","玛土撒拉","拉麦","挪亚","闪","雅弗","亚伯兰","亚伯拉罕","撒莱","撒拉","以实玛利","以撒","利百加","以扫","雅各","利亚","拉结","流便","西缅","利未","犹大","拿弗他利","迦得","亚设","以萨迦","西布伦","底拿","约瑟","便雅悯","罗得","拿鹤","哈兰","麦基洗德","以利以谢","夏甲","亚比米勒","非各","他玛","法勒斯","谢拉","以法莲","玛拿西","米甸","波提乏","法老","摩西","亚伦","米利暗","叶忒罗","约书亚","迦勒","扫罗","大卫","所罗门","撒母耳","以利亚","以利沙","以赛亚","耶利米","以西结","但以理","何西阿","约珥","阿摩司","俄巴底亚","约拿","弥迦","那鸿","哈巴谷","西番雅","哈该","撒迦利亚","玛拉基","以斯拉","尼希米","以斯帖","末底改","哈曼","约伯","彼得","安得烈","腓力","巴多罗买","多马","马太","达太","西门","保罗","巴拿巴","提摩太","提多","路加","马可","亚居拉","百基拉","吕底亚","司提反","巴拉巴","该亚法","彼拉多"];
const PERSON_GUARD={利未:"利未(?!记)",亚伯:"亚伯(?!兰|拉罕|伦)",拿鹤:"拿鹤",哈兰:"(?<![到往在从出开离进])哈兰",米甸:"米甸(?!人|地|的)"};
const PERSON_ALIASES=[["亚当","那人","男人"],["夏娃","女人","她"],["亚伯兰","亚伯拉罕"],["撒莱","撒拉"],["雅各","以色列"],["以撒","以扫"],["挪亚","挪亚"],["摩西","摩西"],["大卫","大卫"],["约瑟","约瑟"],["以斯拉","以斯拉"],["尼希米","尼希米"],["以斯帖","以斯帖"],["但以理","但以理"],["哥尼流","哥尼流"],["以赛亚","以赛亚"],["耶利米","耶利米"],["以西结","以西结"]];
function nameInChapter(n,c){if(c.includes(n))return true;const g=PERSON_ALIASES.find(x=>x.includes(n));if(!g)return false;return g.some(a=>a!==n&&c.includes(a));}
const cuv=JSON.parse(readFileSync(`${REPO}/data/bible/uploads/cuv-simp.json`,"utf8")).books;
const chapterText=(b,c)=>{const v=cuv[b]?.[c]??{};return Object.keys(v).map(x=>v[x]).join("");};
const ZH={GEN:"创世记",EXO:"出埃及记",LEV:"利未记",NUM:"民数记",DEU:"申命记",JOS:"约书亚记",JDG:"士师记",RUT:"路得记","1SA":"撒母耳记上","2SA":"撒母耳记下","1KI":"列王纪上","2KI":"列王纪下","1CH":"历代志上","2CH":"历代志下",EZR:"以斯拉记",NEH:"尼希米记",EST:"以斯帖记",JOB:"约伯记",PSA:"诗篇",PRO:"箴言",ECC:"传道词",SNG:"雅歌",ISA:"以赛亚书",JER:"耶利米书",LAM:"耶利米哀歌",EZK:"以西结书",DAN:"但以理书",HOS:"何西阿书",JOL:"约珥书",AMO:"阿摩司书",OBA:"俄巴底亚书",JON:"约拿书",MIC:"弥迦书",NAM:"那鸿书",HAB:"哈巴谷书",ZEP:"西番雅书",HAG:"哈该书",ZEC:"撒迦利亚书",MAL:"玛拉基书",MAT:"马太福音",MRK:"马可福音",LUK:"路加福音",JHN:"约翰福音",ACT:"使徒行传",ROM:"罗马书","1CO":"哥林多前书","2CO":"哥林多后书",GAL:"加拉太书",EPH:"以弗所书",PHP:"腓立比书",COL:"歌罗西书","1TH":"帖撒罗尼迦前书","2TH":"帖撒罗尼迦后书","1TI":"提摩太前书","2TI":"提摩太后书",TIT:"提多书",PHM:"腓利门书",HEB:"希伯来书",JAS:"雅各书","1PE":"彼得前书","2PE":"彼得后书","1JN":"约翰一书","2JN":"约翰二书","3JN":"约翰三书",JUD:"犹大书",REV:"启示录"};
const chapters=JSON.parse(readFileSync(`${DIR}/chapters.json`,"utf8"));
const lmMap=new Map();for(const c of chapters)lmMap.set(`${c.book}:${c.chapter}`,c.lm??"");
function refsFromLm(b,c){const zh=ZH[b]??b;const lm=lmMap.get(`${b}:${c}`)??"";const rs=[];for(const l of lm.split("\n")){const m=l.match(/\*\*(\d+):(\d+)(?:\s*[–\-—]\s*(\d+))?/);if(m)rs.push({chapter:Number(m[1]),from:Number(m[2]),to:m[3]?Number(m[3]):Number(m[2])});}if(!rs.length)return zh;rs.sort((x,y)=>(y.to-y.from)-(x.to-x.from));const r=rs[0];return `${zh} ${r.chapter}:${r.from}-${r.to}`;}
// 合并 8 个正本（与 build-extra.mjs 同样的 map 语义）
const map=new Map();
for(let i=1;i<=8;i++){const f=`${DIR}/scenes${i}.jsonl`;for(const line of readFileSync(f,"utf8").split("\n")){if(!line.trim())continue;try{const r=JSON.parse(line);if(r?.scene&&r?.book&&r?.chapter)map.set(`${r.book}:${r.chapter}`,r);}catch{}}}
console.log("合并正本章数:", map.size);
const byBook={}, details=[];
for(const s of map.values()){
  const zh=ZH[s.book]??s.book, refs=refsFromLm(s.book,s.chapter);
  const entryText=[s.title,`${s.title}（${refs}）`,`水彩复原示意图，画${zh} ${s.chapter} 章 ${refs} 的场景，按文字描述绘制。`,`按${zh} ${s.chapter} 章经文和查到的讲义脉络，按文字描述绘制的水彩插画；没有参考遗址照片或考古图。`].join("\n");
  const t=chapterText(s.book,s.chapter);
  for(const nm of EXTRA_PERSONS){
    const re=new RegExp(PERSON_GUARD[nm]??nm);
    const h=entryText.match(re); if(!h)continue;
    if(nameInChapter(h[0],t))continue;
    const fromTitle=re.test(s.title);
    const fromBookName=zh.includes(nm);
    const key=`${nm}|${fromTitle?"T":"B"}`;
    byBook[key]=(byBook[key]??0)+1;
    if(fromTitle&&!fromBookName) details.push(`${s.book} ${s.chapter} title=「${s.title}」 含「${h[0]}」`);
  }
}
console.log("\n=== 因「书名自带人名」被误判的章（caption 自动带书名，与文案无关）===");
let tot=0;
for(const [k,v] of Object.entries(byBook).sort((a,b)=>b[1]-a[1])){const [nm,src]=k.split("|");console.log(`  ${nm}（来自${src==="B"?"书名":"title"}）: ${v} 章`);tot+=v;}
console.log("  合计",tot,"章 —— 这些会全部触发 --strict 失败");
console.log("\n=== 真·文案问题（title 自己带人名，且本章经文没有）===");
details.forEach(x=>console.log("  "+x));
console.log("  合计",details.length,"处");
