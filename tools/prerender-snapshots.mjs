#!/usr/bin/env node
// D-305 首屏快照：发布时用本机 Chrome 打开刚构建好的 dist-edge-assets，把首页 / 人物页 / 章页（模板）的真实 DOM 存成
// dist-edge-assets/_snap/*.json；边缘 Worker 冷开时先把快照写进 HTML，代码到了真实页面接管后快照自动撤掉。
// 失败只告警不拦发布（没有快照时边缘照旧出空壳）。
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join, normalize } from "node:path";

const ROOT = process.argv[2] || "dist-edge-assets";
const OUT = join(ROOT, "_snap");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2" };

function findPlaywright() {
  const root = join(homedir(), ".npm/_npx");
  for (const d of existsSync(root) ? readdirSync(root) : []) {
    const p = join(root, d, "node_modules/playwright-core/index.mjs");
    if (existsSync(p)) return p;
  }
  return null;
}

// 快照页：key、地址、真实页面就绪的选择器（快照撤掉的时机）
const PAGES = [
  { key: "home", path: "/", ready: "main a" },
  { key: "web-home", path: "/web", ready: "blockquote" },
  { key: "figures", path: "/explore/figures", ready: ".figure-library-figure-link" },
  { key: "read", path: "/read/GEN/1", ready: ".read-chapter-verse-inline-num" },
];

/** 首次来访先出的金句：最热门里挑短的，小屏也不用缩字。程序随后从同一份名单接着显示。 */
function openingVerses() {
  const { packs } = JSON.parse(readFileSync(new URL("../lib/generated/home-golden-starter.json", import.meta.url), "utf8"));
  return Object.fromEntries(
    Object.entries(packs).map(([locale, list]) => {
      const english = locale === "en";
      const picked = list
        .map(([key, , ref, text]) => [key, ref, text.split("\n").map((s) => s.trim()).filter(Boolean).join(english ? " " : "")])
        .filter(([, , text]) => text.length <= (english ? 170 : 60));
      if (!picked.length) throw new Error(`开场金句 ${locale} 一句都没有`);
      return [locale, picked.slice(0, 16)];
    }),
  );
}

async function main() {
  const pw = findPlaywright();
  if (!pw) throw new Error("找不到 npx 缓存的 playwright-core");
  const server = createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, "http://x").pathname);
    let f = normalize(join(ROOT, u));
    if (!f.startsWith(normalize(ROOT)) || !existsSync(f) || statSync(f).isDirectory()) f = join(ROOT, "index.html");
    res.writeHead(200, { "content-type": TYPES[extname(f)] || "application/octet-stream" });
    res.end(readFileSync(f));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const { chromium } = await import(pw);
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  mkdirSync(OUT, { recursive: true });
  try {
    for (const pg of PAGES) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "zh-CN" });
      const p = await ctx.newPage();
      await p.goto(base + pg.path);
      await p.locator(pg.ready).first().waitFor({ timeout: 30000 });
      await p.waitForTimeout(1200);
      const snap = await p.evaluate(async (key) => {
        const root = document.getElementById("root").cloneNode(true);
        if (key === "web-home") {
          // 金句留空位给边缘 Worker 填；微动效画布不要；背景大图让程序先下，没到之前先铺一张极小的模糊底图
          root.querySelectorAll("canvas").forEach((n) => n.remove());
          root.querySelector("blockquote p").textContent = "@@TEXT@@";
          root.querySelector("blockquote footer").textContent = "@@REF@@";
          const img = root.querySelector("img.nature-bg-cover-media");
          img.setAttribute("fetchpriority", "low");
          const tiny = document.createElement("canvas");
          tiny.width = 48;
          const real = document.querySelector("#root img.nature-bg-cover-media");
          await real.decode();
          // 按整张图缩（和真图一样靠左、cover 裁，见 nature-home-portrait-pan.css），不管什么屏幕比例都对得上
          tiny.height = Math.round((tiny.width * real.naturalHeight) / real.naturalWidth);
          const pen = tiny.getContext("2d");
          pen.imageSmoothingQuality = "high";
          pen.drawImage(real, 0, 0, tiny.width, tiny.height);
          img.style.background = `url(${tiny.toDataURL("image/webp", 0.7)}) left center / cover no-repeat`;
        }
        root.querySelectorAll("audio,video,script,iframe").forEach((n) => n.remove());
        if (key === "read") {
          const verses = root.querySelector(".read-chapter-verses-root");
          verses.innerHTML = "@@VERSES@@";
          root.querySelector(".read-chapter-ending")?.remove();
          root.querySelector(".book-guide-card")?.remove(); // 体裁卡是创世记的，别的章会闪一下错的
          // 播放条的总时长是创世记 1 章的，换章就不对：清掉，真实页面接管后再显示
          const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
          for (let n = tw.nextNode(); n; n = tw.nextNode()) if (/^\s*\d{1,2}:\d\d\s*$/.test(n.nodeValue) && n.nodeValue.trim() !== "0:00") n.nodeValue = "";
          const h1 = root.querySelector(".read-chapter-title");
          if (h1) h1.innerHTML = '@@BOOK@@ <span class="read-chapter-title-chapter tabular-nums">第@@CH@@章</span>';
        }
        // 只抽快照实际用到的样式规则，内联进 HTML（不再等整份样式表下载）
        const keep = (sel) => {
          if (/(^|[\s,>+~(])(:root|html|body|\*)/.test(sel)) return true;
          let bare = sel.replace(/::?[a-z-]+(\([^)]*\))?/gi, "").trim();
          // 快照在浅色下拍，深色主题的规则也要带上（不然深色用户冷开先闪一屏羊皮卷）
          if (/\.dark$/.test(bare)) return true;
          bare = bare.replace(/(html)?\.dark(?=[\s\[])\s*/g, "");
          if (!bare) return false;
          try { return bare.split(",").some((x) => x.trim() && document.querySelector(x)); } catch { return false; }
        };
        const walkRules = (rules) => {
          let out = "";
          for (const r of rules) {
            if (r instanceof CSSStyleRule) { if (keep(r.selectorText)) out += r.cssText; }
            else if (r instanceof CSSMediaRule || r instanceof CSSSupportsRule || (typeof CSSLayerBlockRule !== "undefined" && r instanceof CSSLayerBlockRule)) {
              const inner = walkRules(r.cssRules);
              if (inner) out += r.cssText.slice(0, r.cssText.indexOf("{") + 1) + inner + "}";
            } else if (r instanceof CSSFontFaceRule || r instanceof CSSPropertyRule) out += r.cssText;
          }
          return out;
        };
        let inlineCss = "";
        for (const sh of document.styleSheets) { try { inlineCss += walkRules(sh.cssRules); } catch {} }
        const css = [];
        let html = root.innerHTML;
        if (key === "read") {
          html = html.replace(/创世记 1/g, "@@BOOK@@ @@CH@@").replace(/bookId=GEN&amp;chapter=1/g, "bookId=@@BID@@&amp;chapter=@@CH@@");
        }
        return { css, inlineCss, html, bodyClass: document.body.className };
      }, pg.key);
      if (pg.key === "read" && !snap.html.includes("@@VERSES@@")) throw new Error("章页快照缺经文位");
      const extra = pg.key === "web-home" ? { verses: openingVerses() } : {};
      writeFileSync(join(OUT, `${pg.key}.json`), JSON.stringify({ ...snap, ...extra, ready: pg.ready }));
      console.log(`快照 ${pg.key}: ${(snap.html.length / 1024).toFixed(1)}KB, 内联样式 ${(snap.inlineCss.length / 1024).toFixed(1)}KB`);
      await ctx.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((e) => {
  console.warn(`首屏快照未生成（不拦发布）：${e.message}`);
});
