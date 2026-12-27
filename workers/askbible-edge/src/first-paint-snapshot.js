// D-305 冷开首屏快照：把发布时预渲染的真实 DOM（tools/prerender-snapshots.mjs → /_snap/*.json）写进 HTML，
// 章页按地址填本章经文。快照放在 #root 前、盖在最上层；真实页面出现同一元素后撤掉（最长 15 秒）。
// 用户选了别的语言 / 译本、或在原生壳里时，内联脚本当场撤掉快照，不会闪错内容。
import { resolveBook } from "../../../lib/ai/askbible-ai-catalog.mjs";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function pickSnapshot(pathname) {
  const clean = (pathname || "/").replace(/^\/web(?=\/|$)/, "") || "/";
  if (pathname === "/") return { key: "home" };
  if (clean === "/") return { key: "web-home" };
  if (clean === "/explore/figures" || clean === "/explore/figures/") return { key: "figures" };
  const m = /^\/read\/([A-Za-z0-9]{3})\/(\d+)\/?$/.exec(clean);
  if (m) {
    const book = resolveBook(m[1]);
    const ch = Number(m[2]);
    if (book && ch >= 1 && ch <= book.chapters) return { key: "read", book, ch };
  }
  return null;
}

/**
 * 快照上的按钮是画出来的，还没接功能：这时点的按钮记下来（只记最后一次），真实页面接管后替用户点一次。
 * 以前这一下直接丢掉，打开章页马上点播放就没反应（D-548）。链接照常跳，不用管。
 * 认按钮先看 data-snap-tap：首页快照是中文拍的，英文 / 繁体界面里同一个按钮的名字不一样，只比名字会补不上。
 * 返回一段内联脚本：定义 replay()，撤快照后调用。
 */
export const SNAPSHOT_TAP_SCRIPT = `var tap=null;function label(b){return(b.getAttribute("data-snap-tap")||b.getAttribute("aria-label")||b.textContent||"").trim()}s.addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("button,[role=button]");tap=b?label(b):null});function replay(){if(!tap)return;var want=tap,n=0;tap=null;var i=setInterval(function(){var l=document.querySelectorAll("#root button,#root [role=button]");for(var j=0;j<l.length;j++)if(label(l[j])===want&&!l[j].disabled&&l[j].getClientRects().length){clearInterval(i);l[j].click();return}if(++n>40)clearInterval(i)},50)}`;

async function loadJson(env, origin, path) {
  const res = await env.ASSETS.fetch(new Request(`${origin}${path}`));
  if (!res.ok) return null;
  return res.json().catch(() => null);
}

function versesHtml(raw) {
  const spans = raw.map((e, i) => {
    const t = Array.isArray(e) ? e[1] : typeof e === "object" && e ? e.t ?? e.text : e;
    const n = Array.isArray(e) ? e[0] : (e && (e.v ?? e.verse)) || i + 1;
    return `<span data-verse="${n}" class="read-chapter-verse-inline-chunk"><sup class="read-chapter-verse-inline-num">${n}</sup><span>${esc(t || "")}</span> </span>`;
  });
  return `<p class="read-chapter-verse-paragraph-flow">${spans.join("")}</p>`;
}

export async function injectFirstPaintSnapshot(html, pathname, env, origin) {
  try {
    const pick = pickSnapshot(pathname);
    if (!pick || !html.includes('<div id="root"></div>')) return html;
    const [snap, doc] = await Promise.all([
      loadJson(env, origin, `/_snap/${pick.key}.json`),
      pick.key === "read" ? loadJson(env, origin, `/scripture/cuv-simp/${pick.book.id}.json`) : Promise.resolve(null),
    ]);
    if (!snap?.html) return html;
    if (pick.key === "web-home") return injectOpeningVerse(html, snap);
    let body = snap.html;
    let guard = "";
    if (pick.key === "read") {
      const raw = doc?.c?.[String(pick.ch)];
      if (!Array.isArray(raw) || !raw.length) return html;
      body = body
        .replace("@@VERSES@@", versesHtml(raw))
        .replaceAll("@@BOOK@@", esc(pick.book.zh))
        .replaceAll("@@BID@@", pick.book.id)
        .replaceAll("@@CH@@", String(pick.ch));
      guard = '||(T&&!/cuv-simp/.test(T))';
    }
    const links =
      (snap.inlineCss ? `<style id="ab-snap-css">${snap.inlineCss.replace(/<\/style/gi, "")}</style>` : "") +
      (snap.css || []).map((h) => `<link rel="stylesheet" href="${esc(h)}">`).join("");
    const ready = JSON.stringify(`#root ${snap.ready}`);
    const script = `<script>(function(){var s=document.getElementById("ab-snap");if(!s)return;${SNAPSHOT_TAP_SCRIPT}function off(){if(s&&s.parentNode){s.parentNode.removeChild(s);s=null;var c=document.getElementById("ab-snap-css");c&&c.parentNode.removeChild(c)}}try{var L=localStorage.getItem("selah-locale-v1"),T=localStorage.getItem("selah_read_bible_translation_v1");if(("AskBibleBridge" in window)||(L&&!/zh-CN/.test(L))${guard}){off();return}}catch(e){}var k=setInterval(function(){if(!s||(document.querySelector(${ready})&&!document.querySelector('link[media="print"][href^="/assets/index-"]'))){clearInterval(k);requestAnimationFrame(function(){off();replay()})}},50);setTimeout(function(){clearInterval(k);off();replay()},15000)})();</script>`;
    const wrap = `<div id="ab-snap" class="${esc(snap.bodyClass || "")}" style="position:fixed;inset:0;z-index:2147483000;overflow:auto;background:var(--ab-bg,#ECD9B9)">${body}</div>${script}`;
    // 快照自带用到的样式：主样式表改为不挡首屏（下完再生效，外壳代码比它晚到很多）
    html = html.replace(/<link rel="stylesheet" crossorigin href="(\/assets\/index-[\w-]+\.css)">/, '<link rel="stylesheet" crossorigin href="$1" media="print" onload="this.media=\'all\'">');
    return html.replace("</head>", `${links}</head>`).replace('<div id="root"></div>', `${wrap}<div id="root"></div>`);
  } catch {
    return html;
  }
}

/**
 * D-518 网页首页首次来访：经文和背景直接写进网页，不等程序下载。程序到了接着显示同一句
 * （`lib/home-prayer-pools/opening-verse.ts`），快照同一刻撤掉。
 * 来过的人（翻过金句、选过场景 / 字号 / 双语）当场撤掉：他们有自己的下一句，程序也已在本机。
 */
export const OPENING_RETURNING_KEYS = [
  "askbible-home-verse-shuffle-v1",
  "selah-home-verse-prefs-v1",
  "askbible-nature-home-active-scene-v1",
  "selah-nature-home-active-scene-v1",
  "askbible-nature-home-scene-day-v1",
  "askbible-nature-home-text-scale-v1",
  "selah-nature-home-text-scale-v1",
];

function injectOpeningVerse(html, snap) {
  const sheet = /<link rel="stylesheet" crossorigin href="(\/assets\/index-[\w-]+\.css)">/.exec(html);
  const first = snap.verses?.["zh-CN"]?.[0];
  if (!sheet || !first) return html;
  const json = (v) => JSON.stringify(v).replace(/</g, "\\u003c");
  // 语言判断与 LocaleProvider 同一顺序：选过的 → cookie → 浏览器语言
  const pick = `<script>(function(){try{if("AskBibleBridge" in window||${json(OPENING_RETURNING_KEYS)}.some(function(k){return localStorage.getItem(k)!=null}))return;var c=/(?:^|;\\s*)selah_locale=([^;]*)/.exec(document.cookie),t=(localStorage.getItem("selah-locale-v1")||(c&&decodeURIComponent(c[1]))||(navigator.languages&&navigator.languages[0])||navigator.language||"zh-CN").toLowerCase(),l=/^zh-(tw|hk|mo)$|hant/.test(t)?"zh-TW":/^zh/.test(t)?"zh-CN":"en",a=${json(snap.verses)}[l],v=a[Math.floor(Math.random()*a.length)];window.__abOpeningVerse={locale:l,key:v[0],ref:v[1],text:v[2]}}catch(e){}})();</script>`;
  // 首次来访用快照自带的样式，主样式表不挡；来过的人照旧等主样式表，不会闪没样式的页面
  const css = `<link rel="preload" as="style" crossorigin href="${sheet[1]}"><script>document.write('<link rel="stylesheet" crossorigin href="${sheet[1]}"'+(window.__abOpeningVerse?' media="print" onload="this.media=\\'all\\'"':'')+'>')</script><noscript>${sheet[0]}</noscript>`;
  const body = snap.html.replace("@@TEXT@@", esc(first[2])).replace("@@REF@@", esc(first[1]));
  const wrap = `<style id="ab-snap-css">${snap.inlineCss.replace(/<\/style/gi, "")}</style><div id="ab-snap" class="${esc(snap.bodyClass || "")}" style="position:fixed;inset:0;z-index:2147483000;overflow:hidden;pointer-events:none">${body}</div>`;
  // 整层不挡点击，但底部「音乐 / 朗读 / 境况」自己开了 pointer-events，会接住点击：同样记下来，撤快照后补点
  const run = `<script>(function(){var s=document.getElementById("ab-snap"),c=document.getElementById("ab-snap-css"),v=window.__abOpeningVerse,p=location.pathname,t0=0,busy=0;function off(){clearInterval(k);s&&s.remove();c&&c.remove();s=c=null}if(!v){s.remove();c.remove();return}${SNAPSHOT_TAP_SCRIPT}var q=s.querySelector("blockquote");q.querySelector("p").textContent=v.text;q.querySelector("footer").textContent=v.ref;var k=setInterval(function(){if(location.pathname!==p)return off();if(busy||!document.querySelector("#root ${snap.ready}")||document.querySelector('link[media="print"][href^="/assets/index-"]'))return;t0=t0||Date.now();var i=document.querySelector("#root img.nature-bg-cover-media");if(i&&!i.complete&&Date.now()-t0<3000)return;busy=1;var go=function(){requestAnimationFrame(function(){off();replay()})};i&&i.complete&&i.decode?i.decode().then(go,go):go()},50);setTimeout(off,30000)})();</script>`;
  return html
    .replace(sheet[0], () => css)
    .replace(/<head>/, () => `<head>${pick}`)
    .replace('<div id="root"></div>', () => `${wrap}${run}<div id="root"></div>`);
}

// D-304 地图页首次来访：index.html 会先起「看到」地图 iframe。外壳代码（约 230KB）改为等地图舞台就绪
// （iframe 上 data-loaded，由 kandao:stage-tone 消息置位）再下载，不和地图抢 4G 带宽；最多等 5 秒（D-518 由 3.5 放宽：慢网下 3.5 秒地图还没好，外壳先跑会抢）。
// 回访（无先起 iframe）立即照常加载。
export function deferShellForEarlyMap(html, pathname) {
  if (pathname !== "/panorama" && pathname !== "/web/panorama") return html;
  const mod = /<script type="module" crossorigin src="(\/assets\/index-[\w-]+\.js)"><\/script>/.exec(html);
  if (!mod) return html;
  const pre = [...html.matchAll(/<link rel="modulepreload" crossorigin href="(\/assets\/[\w.-]+\.js)">/g)].map((m) => m[1]);
  let out = html.replace(mod[0], "");
  // 主样式表会挡住 body 里起地图 iframe 的内联脚本（脚本要等前面的样式表）：地图页改为不挡，外壳执行前早已下完
  out = out.replace(/<link rel="stylesheet" crossorigin href="(\/assets\/index-[\w-]+\.css)">/, '<link rel="stylesheet" crossorigin href="$1" media="print" onload="this.media=\'all\'">');
  for (const h of pre) out = out.replace(`<link rel="modulepreload" crossorigin href="${h}">`, "");
  // 按地址预拉路由代码块的脚本（routePreloadPlugin）也挪到地图就绪后再跑
  const latePreload = "<script>window.__abPreload(true)</script>";
  const hasPreload = out.includes(latePreload);
  out = out.replace(latePreload, "");
  const loader = `<script>(function(){var M=${JSON.stringify(mod[1])},P=${JSON.stringify(pre)},R=${hasPreload ? 1 : 0},done=0;function boot(){if(done)return;done=1;if(R)window.__abPreload(true);P.forEach(function(h){var l=document.createElement("link");l.rel="modulepreload";l.crossOrigin="";l.href=h;document.head.appendChild(l)});var s=document.createElement("script");s.type="module";s.crossOrigin="";s.src=M;document.head.appendChild(s)}var f=document.getElementById("ab-kd-early");if(!f||f.hasAttribute("data-loaded"))return boot();f.addEventListener("ab-ready",boot);setTimeout(boot,5000)})();</script>`;
  return out.replace("</body>", `${loader}</body>`);
}
