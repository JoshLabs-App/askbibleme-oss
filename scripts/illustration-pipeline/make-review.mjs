#!/usr/bin/env node
/**
 * 生成反审网页（给 JOSHUA 逐张检查）。
 *
 * 结构（按卷分页，全书 1189 章一张页太大）：
 *   review/index.html      目录页：66 卷，每卷显示「已出图/总章数」，点进去
 *   review/<BOOK>.html     某一卷的卡片
 *   review/verses-<BOOK>.json  该卷的经文原文（点开卡片时才拉，页面轻）
 *
 * 创世记 50 章走独立的老流水线（../gen50），文案不在 scenes*.jsonl 里、
 * 图也不在本地 webp/ 与 uploaded.json 里（已上线、已过反审），
 * 所以这里单独并进来：文案取 gen50/scenes.mjs，线上真实地址取仓库 extra.json。
 *
 * 硬要求：与经文原文一致。每张卡都能就地展开本章经文原文来核对。
 * 标记（通过 / 需重画 / 下架）存 localStorage，同域名跨页共享；可导出 JSON。
 *
 *   node make-review.mjs                # 全量
 *   node make-review.mjs --book PSA     # 只某卷
 *   node make-review.mjs --out <path>   # 指定主页输出（分卷页仍写在同级目录）
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
const PUBLIC = "https://media.askbible.me/read/illust";
const OUT_DIR = join(DIR, "review");
mkdirSync(OUT_DIR, { recursive: true });

/* 创世记 50 章：走独立的老流水线（../gen50），文案在 scenes.mjs、线上地址在仓库 extra.json */
const GEN50_DIR = join(DIR, "..", "gen50");
const REPO_EXTRA =
  process.env.ASKBIBLE_EXTRA_JSON ??
  "/Users/joshua/Desktop/APP/圣经项目/01AskBible/data/read-illustrations-extra.json";

const arg = (k, d) => {
  const i = process.argv.indexOf(k);
  return i >= 1 ? process.argv[i + 1] : d;
};
const ONLY = arg("--book", "");
const OUT_MAIN = arg("--out", join(OUT_DIR, "index.html"));

const ZH = {
  GEN: "创世记", EXO: "出埃及记", LEV: "利未记", NUM: "民数记", DEU: "申命记", JOS: "约书亚记",
  JDG: "士师记", RUT: "路得记", "1SA": "撒上", "2SA": "撒下", "1KI": "王上", "2KI": "王下",
  "1CH": "代上", "2CH": "代下", EZR: "以斯拉", NEH: "尼希米", EST: "以斯帖", JOB: "约伯",
  PSA: "诗篇", PRO: "箴言", ECC: "传道书", SNG: "雅歌", ISA: "以赛亚", JER: "耶利米",
  LAM: "哀歌", EZK: "以西结", DAN: "但以理", HOS: "何西阿", JOL: "约珥", AMO: "阿摩司",
  OBA: "俄巴底亚", JON: "约拿", MIC: "弥迦", NAM: "那鸿", HAB: "哈巴谷", ZEP: "西番雅",
  HAG: "哈该", ZEC: "撒迦利亚", MAL: "玛拉基", MAT: "马太", MRK: "马可", LUK: "路加",
  JHN: "约翰", ACT: "使徒行传", ROM: "罗马", "1CO": "林前", "2CO": "林后", GAL: "加拉太",
  EPH: "以弗所", PHP: "腓立比", COL: "歌罗西", "1TH": "帖前", "2TH": "帖后", "1TI": "提前",
  "2TI": "提后", TIT: "提多", PHM: "腓利门", HEB: "希伯来", JAS: "雅各", "1PE": "彼前",
  "2PE": "彼后", "1JN": "约一", "2JN": "约二", "3JN": "约三", JUD: "犹大", REV: "启示录",
};
const ORDER = ["GEN", "EXO", "LEV", "NUM", "DEU", "JOS", "JDG", "RUT", "1SA", "2SA", "1KI", "2KI",
  "1CH", "2CH", "EZR", "NEH", "EST", "JOB", "PSA", "PRO", "ECC", "SNG", "ISA", "JER",
  "LAM", "EZK", "DAN", "HOS", "JOL", "AMO", "OBA", "JON", "MIC", "NAM", "HAB", "ZEP",
  "HAG", "ZEC", "MAL", "MAT", "MRK", "LUK", "JHN", "ACT", "ROM", "1CO", "2CO", "GAL",
  "EPH", "PHP", "COL", "1TH", "2TH", "1TI", "2TI", "TIT", "PHM", "HEB", "JAS", "1PE",
  "2PE", "1JN", "2JN", "3JN", "JUD", "REV"];

/* ---------- 读文案（全部 scenes*.jsonl） ---------- */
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

/* ---------- 创世记 50 章：走独立的老流水线（../gen50） ----------
   文案在 gen50/scenes.mjs（ES module，动态 import 取 S）；
   线上真实图片地址在仓库 extra.json 里 id 形如 gen_chNN 的条目（不自己拼文件名）。
   这些图已上线、已过反审，不看本地 webp/ 与 uploaded.json。 */
const gen50Scenes = new Map(); // chapter -> {title, refs, scene, chk}
const gen50Online = new Map(); // chapter -> {img, thumb}
{
  const p = join(GEN50_DIR, "scenes.mjs");
  try {
    const mod = await import(pathToFileURL(p).href);
    for (const s of mod.S ?? []) {
      gen50Scenes.set(Number(s.ch), { title: s.t, refs: s.refs, scene: s.scene, chk: s.chk });
    }
  } catch (e) {
    console.warn(`⚠ 读不到 ${p}（${e.message}），创世记 50 章不会出现在审阅页`);
  }
  if (existsSync(REPO_EXTRA)) {
    try {
      const extra = JSON.parse(readFileSync(REPO_EXTRA, "utf8"));
      for (const it of extra.items ?? []) {
        const m = /^gen(?:_ch|-GEN)(\d+)$/.exec(it.id ?? "");
        if (m && it.img) gen50Online.set(Number(m[1]), { img: it.img, thumb: it.thumb ?? "" });
      }
    } catch (e) {
      console.warn(`⚠ 读 ${REPO_EXTRA} 出错（${e.message}），创世记 50 章取不到线上地址`);
    }
  } else {
    console.warn(`⚠ 没找到 ${REPO_EXTRA}，创世记 50 章取不到线上地址`);
  }
}

/* ---------- 读本章经文原文（合和本） ---------- */
const verseMap = new Map();
{
  const p = join(DIR, "chapters.json");
  if (existsSync(p)) {
    const chs = JSON.parse(readFileSync(p, "utf8"));
    for (const c of chs) {
      if (c.book && c.chapter && c.versesObj) verseMap.set(`${c.book}:${c.chapter}`, c.versesObj);
    }
  }
}

let list = [...map.values()];
/* 创世记 50 章：从独立老流水线并进来（文案 + 线上真实地址都已在上面读到） */
for (const [ch, s] of gen50Scenes) {
  if (map.has(`GEN:${ch}`)) continue;
  list.push({ book: "GEN", chapter: ch, ...s });
}
if (ONLY) list = list.filter((s) => s.book === ONLY);
list.sort((a, b) => {
  const oa = ORDER.indexOf(a.book), ob = ORDER.indexOf(b.book);
  return (oa < 0 ? 99 : oa) - (ob < 0 ? 99 : ob) || a.chapter - b.chapter;
});

/* ---------- 哪些章已经有图（且已传到 R2） ---------- */
const webpDir = join(DIR, "webp");
const thumbDir = join(webpDir, "thumbs");
const MANIFEST = join(DIR, "uploaded.json");
const uploaded = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : {};
/* 换名表：重画过的图换了文件名 */
const VERS = join(DIR, "r2-versions.json");
const versions = existsSync(VERS) ? JSON.parse(readFileSync(VERS, "utf8")) : {};
const hasImg = (s) => {
  const localId = `${s.book}${String(s.chapter).padStart(2, "0")}`;
  /* 创世记 50 章：图已上线（老命名 gen-chNN），本地没有 webp 文件也不在 uploaded 清单里，
     判据只有一条：线上地址取得到 */
  if (s.book === "GEN" && gen50Online.has(s.chapter)) return true;
  return (
    existsSync(join(webpDir, `${localId}.webp`)) &&
    existsSync(join(thumbDir, `${localId}.webp`)) &&
    !!uploaded[localId]
  );
};
/* 卡片要显示的图片地址：创世记用 extra.json 里的真实线上地址，其余用公共前缀 + 换名表 */
const imgUrl = (s) => {
  if (s.book === "GEN" && !uploaded[`GEN${String(s.chapter).padStart(2, "0")}`]) return gen50Online.get(s.chapter)?.img ?? "";
  const localId = `${s.book}${String(s.chapter).padStart(2, "0")}`;
  return `${PUBLIC}/gen-${localId}${versions[localId] ?? ""}.webp`;
};

const esc = (t) =>
  String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/* ---------- 公共样式与脚本（分卷页与目录页共用） ---------- */
const CSS = `
*{box-sizing:border-box;margin:0;padding:0}
:root{--bg:#1f1b16;--card:#2b2620;--hd:#3a3329;--line:#4a4034;--fg:#e8dcc4;--dim:#a99a80;--gold:#c9a24a;--amber:#e0a860;--ok:#7fb069}
body{background:var(--bg);color:var(--fg);font-family:-apple-system,"PingFang SC",sans-serif;padding:20px;padding-bottom:80px}
h1{font-size:23px;margin-bottom:4px}
.sub{color:var(--dim);font-size:13px;margin-bottom:14px;line-height:1.8}
.sub b{color:var(--gold)}
.bar{position:sticky;top:0;background:#1f1b16f5;backdrop-filter:blur(8px);padding:10px 0;margin-bottom:16px;border-bottom:1px solid var(--line);z-index:20}
.row{display:flex;flex-wrap:wrap;gap:7px;align-items:center}
.row+.row{margin-top:8px}
a{color:var(--gold)}
.filter button{font-size:12px;color:var(--dim);background:#241f1a;border:1px solid var(--line);border-radius:20px;padding:5px 13px;cursor:pointer}
.filter button.on{background:var(--gold);color:#1f1b16;border-color:var(--gold);font-weight:700}
.filter .count{font-size:12px;color:var(--dim);margin-left:auto}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
@media(max-width:1100px){.grid{grid-template-columns:repeat(2,1fr)}}
@media(max-width:720px){.grid{grid-template-columns:1fr}}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden;scroll-margin-top:120px}
.card.hide{display:none}
.card.v-pass{border-color:var(--ok)}
.card.v-redraw{border-color:#c05621}
.card.v-drop{opacity:.45}
.hd{display:flex;align-items:center;gap:9px;padding:9px 11px;background:var(--hd)}
.num{width:24px;height:24px;border-radius:50%;background:#8a5a2b;color:#fff;font-size:13px;display:flex;align-items:center;justify-content:center;flex:none}
.t{font-size:14px;font-weight:700}
.book{font-size:11px;color:#9a8b76;border:1px solid var(--line);border-radius:10px;padding:1px 7px}
.ref{margin-left:auto;font-size:11px;color:var(--gold)}
.card img{width:100%;display:block;aspect-ratio:16/9;object-fit:cover;background:#1a1712}
.pending{width:100%;aspect-ratio:16/9;display:flex;align-items:center;justify-content:center;background:#241f1a;color:#6d6252;font-size:12px}
.scene{padding:8px 11px 0;font-size:11.5px;color:var(--dim);line-height:1.65}
.scene b{color:var(--gold)}
.chk{padding:6px 11px 0;font-size:12px;color:#cbbca2;line-height:1.65}
.chk b{color:var(--amber)}
.scripture{margin:8px 11px 0;border-top:1px solid var(--line);padding-top:7px}
.scripture summary{font-size:11.5px;color:#8d8371;cursor:pointer;list-style:none}
.scripture summary::-webkit-details-marker{display:none}
.scripture summary:before{content:"▸ ";}
.scripture[open] summary:before{content:"▾ ";}
.verses{margin-top:6px;font-size:12px;line-height:1.85;color:#d8cbb2;max-height:340px;overflow:auto;border-left:2px solid var(--line);padding-left:9px}
.v{display:block;margin-bottom:2px}
.v i{color:var(--gold);font-style:normal;font-size:10.5px;margin-right:6px}
.verdict{display:flex;gap:12px;align-items:center;padding:9px 11px 11px;font-size:11.5px;color:#9a8b76;flex-wrap:wrap}
.verdict label{display:flex;align-items:center;gap:4px;cursor:pointer}
.note{margin-left:auto;font-size:10.5px}
.export{position:fixed;right:18px;bottom:18px;background:var(--gold);color:#1f1b16;border:none;border-radius:24px;padding:11px 19px;font-size:13px;font-weight:700;cursor:pointer;box-shadow:0 4px 16px #0007}
.toast{position:fixed;left:50%;bottom:80px;transform:translateX(-50%);background:#000c;color:var(--fg);padding:9px 17px;border-radius:20px;font-size:12.5px;opacity:0;transition:.25s;pointer-events:none}
.toast.on{opacity:1}
.books{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px}
.bl{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:11px 13px;text-decoration:none;display:flex;flex-direction:column;gap:3px}
.bl:hover{background:var(--hd)}
.bl .n{font-size:15px;color:var(--fg);font-weight:700}
.bl .m{font-size:11.5px;color:var(--dim)}
.bar2{font-size:12.5px;color:var(--dim);margin-bottom:12px}
.back{font-size:12.5px;display:inline-block;margin-bottom:10px;text-decoration:none}
.rd{padding:0 11px 11px}
.rd textarea{width:100%;background:#1a1712;color:var(--fg);border:1px solid var(--line);border-radius:8px;padding:7px 9px;font:12px/1.6 inherit;resize:vertical;min-height:44px}
.rd-row{display:flex;gap:9px;align-items:center;margin-top:6px;flex-wrap:wrap}
.rd-btn{background:var(--gold);color:#1f1b16;border:none;border-radius:16px;padding:6px 14px;font-size:12px;font-weight:700;cursor:pointer}
.rd-btn:disabled{background:#3a3329;color:#7d705c;cursor:not-allowed}
.rd-st{font-size:11.5px;color:var(--dim);line-height:1.5}
.rd-st.q{color:var(--amber)}.rd-st.r{color:var(--gold)}.rd-st.d{color:var(--ok)}.rd-st.f{color:#e07a5f}
.rd-hint{font-size:10.5px;color:#7d705c;margin-top:4px}
`;

const JS = `
(function(){
  var KEY='askbible-illust-review-v1';
  var st={};
  try{ st=JSON.parse(localStorage.getItem(KEY)||'{}'); }catch(e){ st={}; }
  function save(){ try{ localStorage.setItem(KEY,JSON.stringify(st)); }catch(e){} }
  function setV(card,v){
    var id=card.dataset.id;
    if(v){ st[id]=v; } else { delete st[id]; }
    card.classList.remove('v-pass','v-redraw','v-drop');
    if(v) card.classList.add('v-'+v);
    save(); apply();
  }
  var V={};
  function loadVerses(book){
    if(V[book]) return Promise.resolve(V[book]);
    return fetch('verses-'+book+'.json').then(function(r){return r.json();}).then(function(j){
      V[book]=j; return j;
    });
  }
  function esc(t){return String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
  document.querySelectorAll('.card').forEach(function(card){
    var id=card.dataset.id;
    if(st[id]){ card.classList.add('v-'+st[id]); }
    var mk=function(cls,v){
      var el=card.querySelector(cls);
      if(!el) return;
      el.checked = st[id]===v;
      el.addEventListener('change',function(){
        if(!el.checked){ return; }
        document.querySelectorAll('.card').forEach(function(c){
          c.querySelectorAll('.verdict input').forEach(function(i){ if(i!==el) i.checked=false; });
        });
        setV(card,v);
      });
    };
    mk('.v-pass','pass'); mk('.v-redraw','redraw'); mk('.v-drop','drop');
    /* 经文按需加载 */
    var det=card.querySelector('details.scripture');
    if(det){
      det.addEventListener('toggle',function(){
        if(!det.open || det.dataset.loaded) return;
        det.dataset.loaded='1';
        var box=det.querySelector('.verses');
        box.textContent='正在加载本章经文…';
        loadVerses(card.dataset.book).then(function(j){
          var v=j[card.dataset.ch];
          if(!v){ box.textContent='本章经文取不到'; return; }
          var nums=Object.keys(v).sort(function(a,b){return Number(a)-Number(b);});
          box.innerHTML=nums.map(function(n){return '<span class="v"><i>'+n+'</i>'+esc(v[n])+'</span>';}).join('');
        }).catch(function(){ box.textContent='经文加载失败（检查网络）'; });
      });
    }
  });
  var filter='all';
  function apply(){
    var shown=0, cnt={none:0,pass:0,redraw:0,drop:0,noimg:0};
    document.querySelectorAll('.card').forEach(function(card){
      var id=card.dataset.id, v=st[id];
      var ok = filter==='all'
        || (filter==='none' && !v)
        || (filter==='pass' && v==='pass')
        || (filter==='redraw' && v==='redraw')
        || (filter==='drop' && v==='drop')
        || (filter==='noimg' && card.dataset.img!=='1');
      card.classList.toggle('hide',!ok);
      if(ok) shown++;
      if(!v) cnt.none++;
      if(v==='pass') cnt.pass++;
      if(v==='redraw') cnt.redraw++;
      if(v==='drop') cnt.drop++;
      if(card.dataset.img!=='1') cnt.noimg++;
    });
    var c=document.getElementById('cnt');
    if(c) c.textContent='显示 '+shown+' · 未标记 '+cnt.none+' · 通过 '+cnt.pass+' · 需重画 '+cnt.redraw+' · 下架 '+cnt.drop+' · 未出图 '+cnt.noimg;
  }
  document.querySelectorAll('.filter button').forEach(function(b){
    b.addEventListener('click',function(){
      document.querySelectorAll('.filter button').forEach(function(x){x.classList.remove('on');});
      b.classList.add('on'); filter=b.dataset.f; apply();
    });
  });
  var toast=document.getElementById('toast');
  function say(t){ toast.textContent=t; toast.classList.add('on'); setTimeout(function(){toast.classList.remove('on');},2200); }
  var exp=document.getElementById('exp');
  if(exp) exp.addEventListener('click',function(){
    var bad=[];
    document.querySelectorAll('.card').forEach(function(card){
      var id=card.dataset.id;
      if(st[id]==='redraw'||st[id]==='drop'){
        var n=card.querySelector('.num').textContent, b=card.querySelector('.book').textContent;
        bad.push({id:id,book:b,chapter:n,verdict:st[id],title:card.querySelector('.t').textContent});
      }
    });
    var payload={at:new Date().toISOString(),marked:st,needAction:bad};
    var txt=JSON.stringify(payload,null,2);
    if(navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(txt).then(function(){say('已复制 '+bad.length+' 条待处理标记（全站标记）');},function(){say('复制失败，看控制台');console.log(txt);});
    }else{ console.log(txt); say('已输出到控制台'); }
  });

  /* ---------- 修改说明 → 重画这一张（需要本机重画服务，见 redraw-server.mjs） ---------- */
  var LOCAL=/^(127\\.0\\.0\\.1|localhost)$/.test(location.hostname);
  var BASE=LOCAL?'':'http://127.0.0.1:8765';
  var apiOk=false, jobs={}, polling=null;
  var LABEL={queued:'排队中',running:'生成中',done:'已完成',failed:'失败'};
  var CLS={queued:'q',running:'r',done:'d',failed:'f'};
  function api(path,opt){ return fetch(BASE+path,opt).then(function(r){return r.json().then(function(j){j._code=r.status;return j;});}); }
  function cardOf(id){ return document.querySelector('.card[data-id="'+id+'"]'); }
  function paint(card){
    var id=card.dataset.id, j=jobs[id], ta=card.querySelector('.rd-note'), btn=card.querySelector('.rd-btn'), st=card.querySelector('.rd-st');
    if(!ta) return;
    var active=j&&(j.status==='queued'||j.status==='running');
    btn.disabled=!apiOk||active||ta.value.trim().length<2;
    ta.disabled=!!active;
    if(!apiOk){ st.className='rd-st'; st.textContent='未连上本机重画服务；在本机打开 http://127.0.0.1:8765/ 使用'; return; }
    if(j){
      st.className='rd-st '+CLS[j.status];
      st.textContent=LABEL[j.status]+(j.msg?' · '+j.msg:'');
      if(j.status==='done'&&j.img&&card.dataset.shown!==j.img){
        card.dataset.shown=j.img;
        var src=BASE+j.img, im=card.querySelector('img'), pend=card.querySelector('.pending');
        if(im){ im.src=src; }
        else if(pend){ im=document.createElement('img'); im.src=src; im.alt=''; pend.parentNode.replaceChild(im,pend); card.dataset.img='1'; }
      }
    } else { st.className='rd-st'; st.textContent=ta.value.trim().length<2?'先填修改说明，才能重画':''; }
  }
  function paintAll(){ document.querySelectorAll('.card').forEach(paint); }
  function poll(){
    api('/api/status').then(function(s){
      apiOk=true; jobs=s.jobs||{}; paintAll();
      var any=Object.keys(jobs).some(function(k){return jobs[k].status==='queued'||jobs[k].status==='running';});
      if(any&&!polling){ polling=setInterval(poll,4000); }
      if(!any&&polling){ clearInterval(polling); polling=null; }
    }).catch(function(){ apiOk=false; paintAll(); if(polling){clearInterval(polling);polling=null;} });
  }
  document.querySelectorAll('.card').forEach(function(card){
    var ta=card.querySelector('.rd-note'), btn=card.querySelector('.rd-btn');
    if(!ta) return;
    ta.addEventListener('input',function(){ paint(card); });
    btn.addEventListener('click',function(){
      var note=ta.value.trim(); if(note.length<2) return;
      btn.disabled=true;
      api('/api/redraw',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:card.dataset.id,note:note})}).then(function(j){
        if(j.ok){ jobs[card.dataset.id]=j.job; ta.value=''; paint(card); poll(); say('已排队：'+card.dataset.id); }
        else { say(j.error||'提交失败'); paint(card); }
      }).catch(function(){ apiOk=false; paintAll(); say('连不上本机重画服务'); });
    });
  });
  poll();
  apply();
})();
`;

const head = (title, extra = "") => `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><style>${CSS}</style></head><body>`;

/* ---------- 分卷页 ---------- */
const byBook = {};
for (const s of list) {
  (byBook[s.book] ??= []).push(s);
}
const bookOrder = Object.keys(byBook).sort(
  (a, b) => (ORDER.indexOf(a) < 0 ? 99 : ORDER.indexOf(a)) - (ORDER.indexOf(b) < 0 ? 99 : ORDER.indexOf(b)),
);

let cardCount = 0;
for (const book of bookOrder) {
  const items = byBook[book];
  const zh = ZH[book] ?? book;
  const cards = items
    .map((s) => {
    const id = `${s.book}${String(s.chapter).padStart(2, "0")}`;
    const img = hasImg(s)
      ? `<img src="${esc(imgUrl(s))}" loading="lazy" alt="${esc(s.title)}">`
      : `<div class="pending">尚未出图</div>`;
      return `
  <div class="card" data-book="${esc(s.book)}" data-ch="${s.chapter}" data-id="${id}" data-img="${hasImg(s) ? 1 : 0}">
    <div class="hd"><span class="num">${s.chapter}</span><span class="t">${esc(s.title)}</span><span class="book">${esc(zh)}</span><span class="ref">${esc(s.refs)}</span></div>
    ${img}
    <div class="scene"><b>画面</b>：${esc(s.scene)}</div>
    <div class="chk"><b>反审要点</b>：${esc(s.chk)}</div>${s.basis ? `
    <div class="chk"><b>参考依据</b>：${esc(s.basis)}</div>` : ""}
    <details class="scripture"><summary>本章经文原文（合和本）· 核对「与原文一致」</summary><div class="verses"></div></details>
    <div class="verdict">
      <label><input type="checkbox" class="v-pass"> 通过</label>
      <label><input type="checkbox" class="v-redraw"> 需重画</label>
      <label><input type="checkbox" class="v-drop"> 下架</label>
      <span class="note">内容对位 / 崩坏 / 合理性</span>
    </div>
    <div class="rd">
      <textarea class="rd-note" rows="2" maxlength="500" placeholder="修改说明（只对这一张有效，不保存）：例如「羊群放在画面左侧，远处加山」"></textarea>
      <div class="rd-row"><button class="rd-btn" disabled>按说明重画这一张</button><span class="rd-st"></span></div>
    </div>
  </div>`;
    })
    .join("\n");
  cardCount += items.length;

  /* 该卷的经文单独一份 JSON，点开卡片才拉 */
  const verses = {};
  for (const s of items) {
    const v = verseMap.get(`${s.book}:${s.chapter}`);
    if (v) verses[s.chapter] = v;
  }
  writeFileSync(join(OUT_DIR, `verses-${book}.json`), JSON.stringify(verses));

  const html = `${head(`${zh} · 圣经插图反审表`)}
<a class="back" href="index.html">← 返回目录</a>
<h1>${esc(zh)} · 插图反审</h1>
<div class="sub">本章共 ${items.length} 章 · 已出图 ${items.filter(hasImg).length} 张。<b>与经文原文一致</b>是硬要求：三关（<b>内容对位</b> / <b>崩坏</b> / <b>合理性</b>）都过才算通过。点「本章经文原文」可展开合和本经文逐句核对。</div>
<div class="bar">
  <div class="row filter">
    <button class="on" data-f="all">全部</button>
    <button data-f="none">未标记</button>
    <button data-f="pass">通过</button>
    <button data-f="redraw">需重画</button>
    <button data-f="drop">下架</button>
    <button data-f="noimg">未出图</button>
    <span class="count" id="cnt"></span>
  </div>
</div>
<div class="grid">${cards}</div>
<button class="export" id="exp">导出标记</button>
<div class="toast" id="toast"></div>
<script>${JS}</script>
</body></html>`;
  writeFileSync(join(OUT_DIR, `${book}.html`), html);
}

/* ---------- 目录页 ---------- */
const bookCards = bookOrder
  .map((b) => {
    const items = byBook[b];
    const n = items.filter(hasImg).length;
    return `<a class="bl" href="${b}.html"><span class="n">${esc(ZH[b] ?? b)}</span><span class="m">已出图 ${n} / 共 ${items.length} 章</span></a>`;
  })
  .join("");

const totalCh = list.length;
const totalImg = list.filter(hasImg).length;

const indexHtml = `${head("圣经插图反审表")}
<h1>圣经插图反审表</h1>
<div class="sub">
全书 ${totalCh} 章 · 已出图 ${totalImg} 张 · 每章 1 张 16:9 水彩复原示意图。<br>
<b>与经文原文一致</b>是硬要求：三关（<b>内容对位</b>：图里的人和事能在本章经文找到出处 / <b>崩坏</b>：手指、肢体、文字、比例 / <b>合理性</b>：时代物品、地理、人数）都过才算通过。<br>
画面是「按文字描述绘制」的示意图，没有参考遗址照片或考古图。勾「需重画」的请在备注里写清哪里不对（点「导出标记」可把标记复制出来）。
</div>
<div class="bar"><div class="row filter">
  <span class="count">勾选状态存在本机浏览器里，跨页共享；换设备看不到已勾的。</span>
</div></div>
<div class="books">${bookCards}</div>
</body></html>`;
writeFileSync(OUT_MAIN, indexHtml);

console.log(`审阅页已生成：${OUT_MAIN}`);
console.log(`${bookOrder.length} 卷分页 · 共 ${totalCh} 章 · 已出图 ${totalImg} 张`);
