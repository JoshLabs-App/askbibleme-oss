import { DAILY } from "./daily-data.js";
import { isTvBrowserUserAgent } from "../../../lib/dom/tv-browser-ua.mjs";

const XD_ORIGIN = "https://xd.askbible.me";
const HUB_ORIGIN = "https://askbible.me";
const TV_ORIGIN_PATH = "/tv";

const PUBLIC_CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Accept, Content-Type",
};

const MACHINE_EXACT_PATHS = new Set([
  "/pack-manifest.json",
  "/app-build.json",
  "/sw.js",
  "/opfs-sqlite-worker.js",
  "/manifest.webmanifest",
  "/llms-full.txt",
  "/mcp",
  "/api/mcp",
]);

const MACHINE_PREFIXES = [
  "/v3/app-pack/",
  "/v4/app-pack/",
  "/v2/",
  "/api/",
  "/.well-known/",
  "/scripture/",
  "/xrefs/",
  "/data/",
  "/api-static/",
  "/read/companion/",
  "/read/info-edition/",
  "/read/open-usfm-chapter-segments.",
  "/verse-timings/",
  "/music/uploads/",
  "/nature/uploads/",
  "/nature/audio-uploads/",
  "/assets/",
  "/icons/",
  "/fonts/",
  "/vendor/",
  "/_snap/",
  "/site/",
  "/branding/",
];

const HUMAN_WEB_APP_PATHS = [
  "/read",
  "/explore",
  "/plan",
  "/plans",
  "/music",
  "/panorama",
  "/journey",
  "/scenes",
  "/relax",
  "/figures",
  "/ex-libris",
  "/prayer",
  "/about",
  "/feedback",
  "/install",
  "/settings",
  "/offline",
  "/welcome",
];

/**
 * 电视自带浏览器要直达的入口（总站门面是手机框画廊，遥控器在电视上点不动）。
 * 只含总站首页与网页版入口：机器接口（/api/*、/v3|v4/app-pack/*、pack-manifest.json 等）
 * 不在其中，电视 UA 也不许劫持老版 App 的取包与同步请求。
 */
const TV_ENTRY_PATHS = new Set(["/", "/index.html", "/web", "/tv"]);

function isMarkdownPassageRequest(pathname, request) {
  if (/^(?:\/web)?\/read\/[A-Za-z0-9]+\/\d+\.md$/.test(pathname)) return true;
  if (/^(?:\/web)?\/read\/[A-Za-z0-9]+\/\d+$/.test(pathname)) {
    const accept = (request.headers.get("accept") || "").toLowerCase();
    const reqHeaders = (request.headers.get("access-control-request-headers") || "").toLowerCase();
    return (accept.includes("text/markdown") && !accept.includes("text/html")) || reqHeaders.includes("accept");
  }
  return false;
}

function isMachineOrLegacyAppPath(pathname, request) {
  if (MACHINE_EXACT_PATHS.has(pathname)) return true;
  if (MACHINE_PREFIXES.some((p) => pathname.startsWith(p))) return true;
  if (isMarkdownPassageRequest(pathname, request)) return true;
  const lastSeg = pathname.slice(pathname.lastIndexOf("/") + 1);
  if (/\.(?:json|js|mjs|css|webp|png|jpg|jpeg|svg|woff2?|ttf|mp3|m4a|mp4|webm|sqlite|wasm)$/i.test(lastSeg)) {
    return true;
  }
  return false;
}

function resolveHumanXdRedirect(pathname, search) {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, "") : "/";
  if (clean === "/web" || clean.startsWith("/web/")) {
    return `${XD_ORIGIN}${clean}${search}`;
  }
  if (clean === "/app" || clean === "/download") {
    return `${XD_ORIGIN}/download${search}`;
  }
  if (clean === "/tv" || clean === "/login" || clean === "/register" || clean === "/support") {
    return `${XD_ORIGIN}${clean}${search}`;
  }
  if (HUMAN_WEB_APP_PATHS.some((p) => clean === p || clean.startsWith(`${p}/`))) {
    return `${XD_ORIGIN}/web${clean}${search}`;
  }
  return null;
}

async function serveHubAsset(env, origin, assetPath, contentType, cacheControl = "public, max-age=300") {
  if (!env.ASSETS || typeof env.ASSETS.fetch !== "function") {
    return new Response("ASSETS binding unavailable", { status: 503 });
  }
  const res = await env.ASSETS.fetch(new Request(`${origin}${assetPath}`, { method: "GET" }));
  if (!res.ok) return new Response("Not Found", { status: 404 });
  const headers = new Headers(res.headers);
  if (contentType) headers.set("Content-Type", contentType);
  headers.set("Cache-Control", cacheControl);
  headers.set("Access-Control-Allow-Origin", "*");
  return new Response(res.body, { status: 200, headers });
}

/** 今天是哪一段（D-519）：按访客当地日期轮换，圣诞三天固定降生经文 */
export function pickDaily(now, timeZone) {
  let ymd;
  try {
    ymd = new Intl.DateTimeFormat("en-CA", { timeZone: timeZone || "Asia/Shanghai" }).format(now);
  } catch {
    ymd = now.toISOString().slice(0, 10);
  }
  if (/-12-2[456]$/.test(ymd)) return DAILY.find((d) => d.id === "luk-2-11");
  return DAILY[Math.floor(Date.parse(`${ymd}T00:00:00Z`) / 86400000) % DAILY.length];
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** 把今天的经文直接写进首页，手机一打开就有字，不等脚本 */
async function serveHome(env, origin, request) {
  const res = await serveHubAsset(env, origin, "/index.html", "text/html; charset=utf-8", "private, max-age=60, must-revalidate");
  if (!res.ok) return res;
  const day = pickDaily(new Date(), request.cf?.timezone);
  const z = day["zh-CN"];
  const fill = {
    id: day.id, bg: day.bg, verse: z.verse, ref: z.ref, place: z.place,
    td: z.td[0], tdBy: z.td[1], cd: z.cd[0], cdBy: z.cd[1], sg: z.sg[0],
    json: JSON.stringify(day).replace(/</g, "\\u003c"),
  };
  const html = (await res.text()).replace(/%%(\w+)%%/g, (m, k) => (k === "json" ? fill.json : k in fill ? escapeHtml(fill[k]) : m));
  return new Response(html, { status: 200, headers: res.headers });
}


/**
 * 金句流接口 GET /api/verse-stream —— 复用软件首页金句池 home-golden-v2
 * （xd.askbible.me/web 首页轮播同源，清单 data/scripture/home-golden-v2.json，
 * 公开包 /data/home-prayer-pools/home-golden-v2/pack-<lang>.json），不另建一套。
 * 参数：count 1-50（默认 10）| mode random（按热门权重抽，默认）/ daily（按日固定）/ top（最热门）
 *       lang zh-CN（默认）/ zh-TW / en | seed 任意字符串（同 seed 同结果）| date YYYY-MM-DD（daily 用）
 * 供 TovCore 聚会前金句轮换等跨站复用，CORS 开放。
 */
const VERSE_PACK_PATH = (lang) => `/data/home-prayer-pools/home-golden-v2/pack-${lang}.json`;
const versePackCache = new Map(); // lang -> { at, verses }
async function loadVersePack(env, lang) {
  const hit = versePackCache.get(lang);
  if (hit && Date.now() - hit.at < 3600000) return hit.verses;
  if (!env.ASKBIBLE_WEB || typeof env.ASKBIBLE_WEB.fetch !== "function") throw new Error("ASKBIBLE_WEB binding unavailable");
  const res = await env.ASKBIBLE_WEB.fetch(new Request(`${XD_ORIGIN}${VERSE_PACK_PATH(lang)}`));
  if (!res.ok) throw new Error(`verse pack ${res.status}`);
  const data = await res.json();
  const verses = Array.isArray(data.verses) ? data.verses : [];
  versePackCache.set(lang, { at: Date.now(), verses });
  return verses;
}
function seededRandom(seedStr) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) { h ^= seedStr.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
}
export function pickVerses(pack, { count, mode, seed }) {
  if (mode === "top") return pack.slice(0, count);
  const rand = seed ? seededRandom(seed) : Math.random;
  // 按热门权重无放回抽样（Efraimidis-Spirakis）：热门金句更容易出现，与软件首页轮播口径一致
  return pack
    .map((v) => ({ v, k: Math.pow(rand(), 1 / Math.max(1, v[1] || 1)) }))
    .sort((a, b) => b.k - a.k)
    .slice(0, count)
    .map((x) => x.v);
}
async function serveVerseStream(request, env, url) {
  const cors = { ...PUBLIC_CORS, "Access-Control-Max-Age": "86400" };
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(JSON.stringify({ ok: false, error: "method not allowed" }), { status: 405, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });
  }
  const q = url.searchParams;
  const lang = ["zh-CN", "zh-TW", "en"].includes(q.get("lang")) ? q.get("lang") : "zh-CN";
  const mode = ["random", "daily", "top"].includes(q.get("mode")) ? q.get("mode") : "random";
  const count = Math.min(50, Math.max(1, parseInt(q.get("count") || "10", 10) || 10));
  let seed = q.get("seed") || "";
  if (mode === "daily") {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(q.get("date") || "") ? q.get("date")
      : new Intl.DateTimeFormat("en-CA", { timeZone: request.cf?.timezone || "Asia/Shanghai" }).format(new Date());
    seed = `daily:${date}:${lang}`;
  }
  let pack;
  try { pack = await loadVersePack(env, lang); } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: String(e.message || e) }), { status: 502, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });
  }
  const verses = pickVerses(pack, { count, mode, seed }).map(([key, weight, ref, text]) => ({ key, weight, ref, text }));
  const body = JSON.stringify({
    ok: true, source: "AskBible 软件首页金句池 home-golden-v2", translation: lang === "en" ? "KJV" : "和合本",
    lang, mode, count: verses.length, total: pack.length, verses,
  });
  const cache = mode === "daily" ? "public, max-age=3600" : seed || mode === "top" ? "public, max-age=86400" : "no-store";
  return new Response(request.method === "HEAD" ? null : body, {
    status: 200,
    headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": cache },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname, search } = url;

    // 1. www.askbible.me → 301 到根域 askbible.me
    if (url.hostname.toLowerCase() === "www.askbible.me") {
      return Response.redirect(`${HUB_ORIGIN}${pathname}${search}`, 301);
    }

    // 1.2 电视浏览器直达：不做任何跳转，直接把 xd 的 /tv 页面 HTML 原样端出来。
    // 12-15 实测（LG NetCast, Chrome 120）：电视打不开 askbible.me/tv（301），直接开
    // xd/tv 就好——老电视对跨域跳转与启发式缓存的旧 HTML 很脆弱。/assets、/api、/sw.js
    // 在 hub 上都有透传（isMachineOrLegacyAppPath），页面可以完全跑在 askbible.me 上。
    // HTML 一律 no-store；xd 取不到时退回原有跳转，不比现状更糟。
    if (
      (request.method === "GET" || request.method === "HEAD") &&
      (pathname === "/" || pathname === "/tv") &&
      isTvBrowserUserAgent(request.headers.get("user-agent")) &&
      env.ASKBIBLE_WEB && typeof env.ASKBIBLE_WEB.fetch === "function"
    ) {
      try {
        const upstream = await env.ASKBIBLE_WEB.fetch(new Request(`${XD_ORIGIN}/tv`, { method: request.method }));
        if (upstream.ok) {
          const headers = new Headers();
          headers.set("Content-Type", upstream.headers.get("content-type") || "text/html; charset=utf-8");
          headers.set("Cache-Control", "private, no-store");
          return new Response(request.method === "HEAD" ? null : upstream.body, { status: 200, headers });
        }
      } catch {
        /* 落回下方 302 */
      }
    }

    // 1.5 电视自带浏览器（webOS / Tizen / VIDAA / Android TV 等）→ 直达电视页。
    // 总站首页是手机框画廊，电视上没有鼠标点不动；电视专用页是遥控器数字键操作的版本。
    // 用 302 且不缓存：按 UA 分流，不能被浏览器或 CDN 当成永久跳转记下来。
    if (
      (request.method === "GET" || request.method === "HEAD") &&
      TV_ENTRY_PATHS.has(pathname) &&
      isTvBrowserUserAgent(request.headers.get("user-agent"))
    ) {
      return new Response(null, {
        status: 302,
        headers: {
          Location: `${XD_ORIGIN}${TV_ORIGIN_PATH}`,
          "Cache-Control": "private, no-store",
        },
      });
    }

    // 2. MCP POST / 请求透传给 askbible-web
    if (pathname === "/" && request.method === "POST") {
      if (env.ASKBIBLE_WEB && typeof env.ASKBIBLE_WEB.fetch === "function") {
        return env.ASKBIBLE_WEB.fetch(request);
      }
      return new Response("ASKBIBLE_WEB binding unavailable", { status: 503 });
    }

    // 3. 认证与同步透传 askbible-sync Service Binding（保活老端与共享通行证）
    if (
      pathname === "/api/sync" ||
      pathname.startsWith("/api/sync/") ||
      pathname === "/api/auth" ||
      pathname.startsWith("/api/auth/")
    ) {
      if (env.ASKBIBLE_SYNC && typeof env.ASKBIBLE_SYNC.fetch === "function") {
        return env.ASKBIBLE_SYNC.fetch(request);
      }
      if (env.ASKBIBLE_WEB && typeof env.ASKBIBLE_WEB.fetch === "function") {
        return env.ASKBIBLE_WEB.fetch(request);
      }
      return new Response("ASKBIBLE_SYNC binding unavailable", { status: 503 });
    }

    // 3.5 金句流接口（复用软件首页金句池，见 serveVerseStream）
    if (pathname === "/api/verse-stream") {
      return serveVerseStream(request, env, url);
    }

    // 4. 老版 App 机器接口、热更包与静态只读数据原地透传 askbible-web（绝不 301）
    if (isMachineOrLegacyAppPath(pathname, request)) {
      if (env.ASKBIBLE_WEB && typeof env.ASKBIBLE_WEB.fetch === "function") {
        return env.ASKBIBLE_WEB.fetch(request);
      }
      return new Response("ASKBIBLE_WEB binding unavailable", { status: 503 });
    }

    // 5. Hub 平台站自有文档与资源
    const CATEGORY_PAGES = {
      "/zhongwen-shengjing-app": "/zhongwen-shengjing-app.html",
      "/xiaozu-chajing-jiangyi": "/xiaozu-chajing-jiangyi.html",
      "/dujing-jihua": "/dujing-jihua.html",
      "/heheben-zaixian-yuedu": "/heheben-zaixian-yuedu.html",
      "/ting-shengjing": "/ting-shengjing.html",
    };
    const categoryPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
    if (request.method === "OPTIONS" && (pathname === "/" || pathname === "/privacy" || pathname === "/terms" || pathname === "/llms.txt" || pathname === "/robots.txt" || pathname === "/sitemap.xml" || CATEGORY_PAGES[categoryPath])) {
      return new Response(null, { status: 204, headers: { ...PUBLIC_CORS, "Access-Control-Max-Age": "86400" } });
    }

    if (request.method === "GET" || request.method === "HEAD") {
      if (pathname === "/" || pathname === "/index.html") {
        const res = await serveHome(env, url.origin, request);
        return request.method === "HEAD" ? new Response(null, { status: res.status, headers: res.headers }) : res;
      }
      if (pathname === "/privacy" || pathname === "/privacy.html") {
        const res = await serveHubAsset(env, url.origin, "/privacy.html", "text/html; charset=utf-8");
        return request.method === "HEAD" ? new Response(null, { status: res.status, headers: res.headers }) : res;
      }
      if (pathname === "/terms" || pathname === "/terms.html") {
        const res = await serveHubAsset(env, url.origin, "/terms.html", "text/html; charset=utf-8");
        return request.method === "HEAD" ? new Response(null, { status: res.status, headers: res.headers }) : res;
      }
      if (CATEGORY_PAGES[categoryPath]) {
        // SEO 品类页：中文圣经 App / 小组查经讲义 / 读经计划 / 和合本在线阅读 / 听圣经
        const res = await serveHubAsset(env, url.origin, CATEGORY_PAGES[categoryPath], "text/html; charset=utf-8");
        return request.method === "HEAD" ? new Response(null, { status: res.status, headers: res.headers }) : res;
      }
      if (pathname === "/favicon.ico") {
        const res = await serveHubAsset(env, url.origin, "/favicon.ico", "image/x-icon", "public, max-age=86400");
        return request.method === "HEAD" ? new Response(null, { status: res.status, headers: res.headers }) : res;
      }
      if (pathname === "/llms.txt") {
        const res = await serveHubAsset(env, url.origin, "/llms.txt", "text/plain; charset=utf-8", "public, max-age=3600");
        return request.method === "HEAD" ? new Response(null, { status: res.status, headers: res.headers }) : res;
      }
      if (pathname === "/robots.txt") {
        const res = await serveHubAsset(env, url.origin, "/robots.txt", "text/plain; charset=utf-8", "public, max-age=3600");
        return request.method === "HEAD" ? new Response(null, { status: res.status, headers: res.headers }) : res;
      }
      if (pathname === "/sitemap.xml") {
        const res = await serveHubAsset(env, url.origin, "/sitemap.xml", "application/xml; charset=utf-8", "public, max-age=3600");
        return request.method === "HEAD" ? new Response(null, { status: res.status, headers: res.headers }) : res;
      }
      if (/^\/[0-9a-f]{32}\.txt$/.test(pathname)) {
        // IndexNow 所有权验证 key 文件（SEO P0）
        const res = await serveHubAsset(env, url.origin, pathname, "text/plain; charset=utf-8", "public, max-age=3600");
        if (res) return res;
      }
      if (pathname.startsWith("/hub-assets/")) {
        const res = await env.ASSETS.fetch(request);
        if (res.ok) return res;
      }

      // 6. 人类旧网页链接 301 到 xd.askbible.me
      const xdTarget = resolveHumanXdRedirect(pathname, search);
      if (xdTarget) {
        return Response.redirect(xdTarget, 301);
      }
    }

    return new Response("Not Found", { status: 404 });
  },
};
