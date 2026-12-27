import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { deferShellForEarlyMap, injectFirstPaintSnapshot } from "../src/first-paint-snapshot.js";

const HTML = `<!doctype html>
<html><head>
<script>window.__abPreload=function(late){};window.__abPreload(false)</script>
<script type="module" crossorigin src="/assets/index-Ab1.js"></script>
<link rel="modulepreload" crossorigin href="/assets/vendor-react-Cd2.js">
<link rel="stylesheet" crossorigin href="/assets/index-Ef3.css">
<script>window.__abPreload(true)</script>
</head><body><div id="root"></div></body></html>`;
const SNAP = {
  html: '<img class="nature-bg-cover-media"><blockquote><p>@@TEXT@@</p><footer>@@REF@@</footer></blockquote>',
  inlineCss: "p{color:red}",
  bodyClass: "font-sans",
  ready: "blockquote",
  verses: { "zh-CN": [["PHP.4.13", "腓立比书 4:13", "我靠着那加给我力量的，凡事都能作。"]], "zh-TW": [["PHP.4.13", "a", "b"]], en: [["PHP.4.13", "c", "d"]] },
};
const env = { ASSETS: { fetch: async (req) => (new URL(req.url).pathname === "/_snap/web-home.json" ? Response.json(SNAP) : new Response("", { status: 404 })) } };

it("网页首页：经文直接写在网页里，来过的人照旧等主样式表", async () => {
  const out = await injectFirstPaintSnapshot(HTML, "/web", env, "https://x");
  assert.match(out, /<p>我靠着那加给我力量的，凡事都能作。<\/p><footer>腓立比书 4:13<\/footer>/);
  assert.ok(out.indexOf("__abOpeningVerse=") < out.indexOf("document.write"), "先选句子，再决定样式表要不要挡");
  assert.equal(out.match(/@@/g), null);
  for (const [, js] of out.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Function(js);
});

it("网页首页：没有预渲染时原样返回", async () => {
  const none = { ASSETS: { fetch: async () => new Response("", { status: 404 }) } };
  assert.equal(await injectFirstPaintSnapshot(HTML, "/web", none, "https://x"), HTML);
});

it("地图页：外壳代码和路由预下载都等地图就绪（D-304；D-517 改写法后曾失效）", () => {
  const out = deferShellForEarlyMap(HTML, "/web/panorama");
  assert.doesNotMatch(out, /<script>window\.__abPreload\(true\)<\/script>/);
  assert.match(out, /R=1/);
  assert.doesNotMatch(out, /<script type="module"/);
});

it("地图页：打包写法一变这里就报错，别让它悄悄失效", () => {
  const config = readFileSync(new URL("../../../kernel/vite.config.ts", import.meta.url), "utf8");
  assert.ok(config.includes('<script>window.__abPreload(true)</script>'));
});

it("章页快照：内联脚本能解析，撤掉后会补点一次刚才点过的按钮", async () => {
  const snap = { html: '<button aria-label="播放今日读经"></button><div>@@VERSES@@</div>', inlineCss: "", bodyClass: "", ready: ".x" };
  const readEnv = {
    ASSETS: {
      fetch: async (req) => {
        const path = new URL(req.url).pathname;
        if (path === "/_snap/read.json") return Response.json(snap);
        if (path === "/scripture/cuv-simp/JUD.json") return Response.json({ c: { 1: ["经文"] } });
        return new Response("", { status: 404 });
      },
    },
  };
  const out = await injectFirstPaintSnapshot(HTML, "/read/JUD/1", readEnv, "https://x");
  assert.match(out, /id="ab-snap"/);
  assert.match(out, /off\(\);replay\(\)/);
  for (const [, js] of out.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Function(js);
});

/** 真跑内联脚本：最小的假页面，按 data-snap-tap 认按钮 */
async function tapOpeningSnapshot(html) {
  const button = (attrs) => ({
    disabled: false, clicks: 0, textContent: "",
    getAttribute: (k) => attrs[k] ?? null, getClientRects: () => [1], click() { this.clicks += 1; }, closest() { return this; },
  });
  const painted = button({ "data-snap-tap": "home-verse", "aria-label": "朗读" });
  const real = [button({ "data-snap-tap": "home-music", "aria-label": "Music · Calm" }), button({ "data-snap-tap": "home-verse", "aria-label": "Read aloud" })];
  let onClick;
  let ready = false;
  const text = {};
  const snap = { querySelector: () => ({ querySelector: () => text }), addEventListener: (_t, fn) => { onClick = fn; }, remove() {} };
  const document = {
    getElementById: (id) => (id === "ab-snap" ? snap : { remove() {} }),
    querySelector: (sel) => (sel === "#root blockquote" && ready ? {} : null),
    querySelectorAll: () => real,
  };
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((js) => js.includes('getElementById("ab-snap")'));
  new Function("document", "window", "location", "requestAnimationFrame", script)(document, { __abOpeningVerse: { key: "PHP.4.13", ref: "a", text: "b" } }, { pathname: "/web" }, (fn) => setTimeout(fn, 0));
  assert.ok(onClick, "首页快照没有接住点击");
  onClick({ target: painted });
  ready = true;
  await new Promise((r) => setTimeout(r, 250));
  return real.map((b) => b.clicks);
}

it("首页快照：刚打开就点「朗读」不丢，真页面接管后补点一次，界面是英文也认得", async () => {
  const realTimeout = globalThis.setTimeout;
  // 脚本里 30 秒的兜底定时器别拖住测试
  globalThis.setTimeout = (fn, ms, ...a) => { const t = realTimeout(fn, ms, ...a); if (ms >= 30000) t.unref(); return t; };
  try {
    const out = await injectFirstPaintSnapshot(HTML, "/web", env, "https://x");
    assert.deepEqual(await tapOpeningSnapshot(out), [0, 1]);
  } finally {
    globalThis.setTimeout = realTimeout;
  }
});
