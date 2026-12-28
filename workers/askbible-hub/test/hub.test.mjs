import assert from "node:assert/strict";
import { describe, it } from "node:test";
import worker, { pickDaily } from "../src/index.js";
import { DAILY } from "../src/daily-data.js";
import { existsSync, readFileSync } from "node:fs";
import { renderLegalPage } from "../../../tools/gen-legal-pages.mjs";

function createMockEnv() {
  const webCalls = [];
  const syncCalls = [];
  const assets = new Map([
    ["/index.html", { body: "<html><body>AskBible 信仰平台</body></html>", type: "text/html; charset=utf-8" }],
    ["/privacy.html", { body: "<html><body>隐私政策</body></html>", type: "text/html; charset=utf-8" }],
    ["/terms.html", { body: "<html><body>使用条款</body></html>", type: "text/html; charset=utf-8" }],
    ["/llms.txt", { body: "# AskBible 信仰平台", type: "text/plain; charset=utf-8" }],
    ["/robots.txt", { body: "User-agent: *\nAllow: /", type: "text/plain; charset=utf-8" }],
    ["/sitemap.xml", { body: "<urlset></urlset>", type: "application/xml; charset=utf-8" }],
    ["/favicon.ico", { body: "ico", type: "image/x-icon" }],
    ["/zhongwen-shengjing-app.html", { body: "<html><body>中文圣经 App</body></html>", type: "text/html; charset=utf-8" }],
    ["/xiaozu-chajing-jiangyi.html", { body: "<html><body>小组查经讲义</body></html>", type: "text/html; charset=utf-8" }],
    ["/dujing-jihua.html", { body: "<html><body>读经计划</body></html>", type: "text/html; charset=utf-8" }],
    ["/heheben-zaixian-yuedu.html", { body: "<html><body>和合本在线阅读</body></html>", type: "text/html; charset=utf-8" }],
    ["/ting-shengjing.html", { body: "<html><body>听圣经</body></html>", type: "text/html; charset=utf-8" }],
  ]);

  return {
    webCalls,
    syncCalls,
    ASSETS: {
      async fetch(req) {
        const p = new URL(req.url).pathname;
        const item = assets.get(p);
        if (!item) return new Response("Not Found", { status: 404 });
        return new Response(item.body, { status: 200, headers: { "Content-Type": item.type } });
      },
    },
    ASKBIBLE_WEB: {
      async fetch(req) {
        const u = new URL(req.url);
        webCalls.push({ method: req.method, pathname: u.pathname, search: u.search });
        if (u.pathname.startsWith("/data/home-prayer-pools/home-golden-v2/pack-")) {
          return new Response(JSON.stringify({ version: 1, verses: [
            ["PRO.3.5-PRO.3.6", 275, "箴言 3:5–6", "你要专心仰赖耶和华"],
            ["ROM.15.13", 267, "罗马书 15:13", "但愿使人有盼望的神"],
            ["PSA.23.1", 200, "诗篇 23:1", "耶和华是我的牧者"],
            ["JHN.3.16", 190, "约翰福音 3:16", "神爱世人"],
          ] }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        return new Response(JSON.stringify({ proxiedTo: "askbible-web", pathname: u.pathname }), {
          status: 200,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        });
      },
    },
    ASKBIBLE_SYNC: {
      async fetch(req) {
        const u = new URL(req.url);
        syncCalls.push({ method: req.method, pathname: u.pathname });
        return new Response(JSON.stringify({ proxiedTo: "askbible-sync", pathname: u.pathname }), {
          status: 200,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        });
      },
    },
  };
}

describe("askbible-hub worker", () => {
  it("隐私政策与使用条款由总站直出，和文案源一致，且写全 ChatGPT 插件审核要求的几项", async () => {
    const env = createMockEnv();
    const terms = await worker.fetch(new Request("https://askbible.me/terms"), env);
    assert.equal(terms.status, 200);
    assert.match(await terms.text(), /使用条款/);

    const copy = JSON.parse(readFileSync(new URL("../../../components/legal/legal-copy.json", import.meta.url), "utf8"));
    for (const id of ["privacy", "terms"]) {
      const html = readFileSync(new URL(`../public/${id}.html`, import.meta.url), "utf8");
      assert.equal(html, renderLegalPage(copy, id), `${id}.html 过期，跑 node tools/gen-legal-pages.mjs`);
    }
    const titles = copy.docs.privacy.sections.map((s) => s.title.en).join("|");
    for (const need of [/What we collect/, /How we use/, /Who receives/, /How long/, /controls/]) assert.match(titles, need);
  });

  it("serves platform home on askbible.me/ and redirects www.askbible.me", async () => {
    const env = createMockEnv();
    const res = await worker.fetch(new Request("https://askbible.me/"), env);
    assert.equal(res.status, 200);
    assert.match(await res.text(), /AskBible 信仰平台/);

    const wwwRes = await worker.fetch(new Request("https://www.askbible.me/?lang=en"), env);
    assert.equal(wwwRes.status, 301);
    assert.equal(wwwRes.headers.get("Location"), "https://askbible.me/?lang=en");

    const icoRes = await worker.fetch(new Request("https://askbible.me/favicon.ico"), env);
    assert.equal(icoRes.status, 200);
    assert.equal(icoRes.headers.get("Content-Type"), "image/x-icon");
  });

  it("serves SEO category pages with and without trailing slash", async () => {
    const env = createMockEnv();
    for (const [p, text] of [
      ["/zhongwen-shengjing-app/", /中文圣经 App/],
      ["/xiaozu-chajing-jiangyi", /小组查经讲义/],
      ["/dujing-jihua/", /读经计划/],
      ["/heheben-zaixian-yuedu/", /和合本在线阅读/],
      ["/ting-shengjing", /听圣经/],
    ]) {
      const res = await worker.fetch(new Request(`https://askbible.me${p}`), env);
      assert.equal(res.status, 200, p);
      assert.match(await res.text(), text);
    }
  });

  it("preserves legacy app & machine routes in-place (200, never 301)", async () => {
    const env = createMockEnv();
    for (const p of [
      "/v3/app-pack/pack-manifest.json",
      "/v4/app-pack/pack-manifest.json",
      "/pack-manifest.json",
      "/app-build.json",
      "/api/health",
      "/api/home/bible-translations-catalog",
      "/scripture/cuv-simp/GEN.json",
      "/read/companion/JHN.json",
      "/read/info-edition/JHN.json",
      "/verse-timings/cuv/GEN.json",
      "/data/bible-reading-plans/year-365.json",
      "/assets/index-abc.js",
      "/read/PSA/23.md",
      "/mcp",
      "/.well-known/mcp.json",
    ]) {
      const res = await worker.fetch(new Request(`https://askbible.me${p}`), env);
      assert.equal(res.status, 200, p);
    }

    const syncRes = await worker.fetch(new Request("https://askbible.me/api/sync/v1/reading", { method: "POST" }), env);
    assert.equal(syncRes.status, 200);
    assert.equal(env.syncCalls.length, 1);

    const mdRes = await worker.fetch(
      new Request("https://askbible.me/read/PSA/23", { headers: { Accept: "text/markdown" } }),
      env,
    );
    assert.equal(mdRes.status, 200);
  });

  it("301-redirects human legacy pages to xd.askbible.me", async () => {
    const env = createMockEnv();
    const cases = [
      ["/web", "https://xd.askbible.me/web"],
      ["/web/read/GEN/1", "https://xd.askbible.me/web/read/GEN/1"],
      ["/app", "https://xd.askbible.me/download"],
      ["/download", "https://xd.askbible.me/download"],
      ["/read/GEN/1?t=cuv-simp", "https://xd.askbible.me/web/read/GEN/1?t=cuv-simp"],
      ["/explore/figures", "https://xd.askbible.me/web/explore/figures"],
      ["/panorama", "https://xd.askbible.me/web/panorama"],
      ["/login", "https://xd.askbible.me/login"],
    ];
    for (const [from, to] of cases) {
      const res = await worker.fetch(new Request(`https://askbible.me${from}`), env);
      assert.equal(res.status, 301, from);
      assert.equal(res.headers.get("Location"), to, from);
    }
  });

  it("serves TV browsers the TV page directly (no redirect) for / and /tv; 302 for the rest", async () => {
    const env = createMockEnv();
    const tvAgents = [
      "Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.41 (KHTML, like Gecko) Chrome/79.0.3945.79 WebAppManager",
      "Mozilla/5.0 (Linux; NetCast; U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 SmartTV/10.0 Colt/2.0",
      "Mozilla/5.0 (SMART-TV; Linux; Tizen 6.5) AppleWebKit/537.36 (KHTML, like Gecko) Version/6.0 TV Safari/537.36",
      "Mozilla/5.0 (Linux; VIDAA; U; zh-CN) AppleWebKit/537.36",
      "Mozilla/5.0 (Linux; Android 11; AFTMM) AppleWebKit/537.36 Silk/108.3",
      "Mozilla/5.0 (X11; Linux armv7l) AppleWebKit/537.36 CrKey/1.56",
    ];
    for (const ua of tvAgents) {
      // / 和 /tv：200 直出电视页（12-15 NetCast 实测跳转会挂），一律 no-store
      for (const p of ["/", "/tv"]) {
        const res = await worker.fetch(
          new Request(`https://askbible.me${p}`, { headers: { "user-agent": ua } }),
          env,
        );
        assert.equal(res.status, 200, `${ua} ${p}`);
        assert.match(res.headers.get("Cache-Control") || "", /no-store/, `${ua} ${p}`);
        assert.match(await res.text(), /proxiedTo.*askbible-web/, `${ua} ${p}`);
      }
      // 其余电视入口路径保持 302 且不缓存
      for (const p of ["/index.html", "/web"]) {
        const res = await worker.fetch(
          new Request(`https://askbible.me${p}`, { headers: { "user-agent": ua } }),
          env,
        );
        assert.equal(res.status, 302, `${ua} ${p}`);
        assert.equal(res.headers.get("Location"), "https://xd.askbible.me/tv", `${ua} ${p}`);
        assert.match(res.headers.get("Cache-Control") || "", /no-store/, `${ua} ${p}`);
      }
    }
    // web 通道不可用时退回 302，不比旧版更糟
    const broken = createMockEnv();
    broken.ASKBIBLE_WEB = undefined;
    const res = await worker.fetch(
      new Request("https://askbible.me/tv", { headers: { "user-agent": tvAgents[0] } }),
      broken,
    );
    assert.equal(res.status, 302);
    assert.equal(res.headers.get("Location"), "https://xd.askbible.me/tv");
  });

  it("keeps desktop browsers on the hub page and never hijacks machine routes for TVs", async () => {
    const env = createMockEnv();
    const desktopUa =
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    const home = await worker.fetch(
      new Request("https://askbible.me/", { headers: { "user-agent": desktopUa } }),
      env,
    );
    assert.equal(home.status, 200);
    assert.match(await home.text(), /AskBible 信仰平台/);

    // 电视 UA 也不许劫持老版 App 的取包与同步接口
    const tvUa = "Mozilla/5.0 (SMART-TV; Linux; Tizen 6.5) AppleWebKit/537.36";
    for (const p of ["/pack-manifest.json", "/app-build.json", "/v4/app-pack/pack-manifest.json", "/api/health"]) {
      const res = await worker.fetch(
        new Request(`https://askbible.me${p}`, { headers: { "user-agent": tvUa } }),
        env,
      );
      assert.equal(res.status, 200, p);
    }
    // 电视 UA 打 /privacy 这类总站自有页也不跳
    const privacy = await worker.fetch(
      new Request("https://askbible.me/privacy", { headers: { "user-agent": tvUa } }),
      env,
    );
    assert.equal(privacy.status, 200);
  });

  it("今天的经文按访客当地日期轮换并直接写进首页（D-519）", async () => {
    const at = (s, tz) => pickDaily(new Date(s), tz).id;
    assert.notEqual(at("2026-12-17T02:00:00Z", "Asia/Shanghai"), at("2026-12-17T02:00:00Z", "America/Los_Angeles"));
    assert.equal(at("2026-12-25T12:00:00Z", "Asia/Shanghai"), "luk-2-11");
    assert.ok(at("2026-12-17T02:00:00Z", "不存在的时区"));
    const days = new Set(DAILY.map((_, i) => at(new Date(Date.UTC(2027, 0, 1 + i, 4)).toISOString(), "UTC")));
    assert.equal(days.size, DAILY.length);

    const env = createMockEnv();
    const page = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
    env.ASSETS.fetch = async () => new Response(page, { status: 200 });
    const html = await (await worker.fetch(new Request("https://askbible.me/"), env)).text();
    assert.doesNotMatch(html, /%%\w+%%/);
    const day = JSON.parse(html.match(/id="hub-daily">(.*?)<\/script>/s)[1]);
    assert.ok(html.includes(day["zh-CN"].verse));
  });

  it("每段经文的地图、底图和五个链接都在", () => {
    // Open-source snapshot ships without hub-assets media; only assert
    // asset files when the directory is present (private/official tree).
    const assetsPresent = existsSync(new URL("../public/hub-assets/daily/", import.meta.url));
    for (const d of DAILY) {
      if (assetsPresent) {
        for (const f of [d.id, `bg-${d.bg}`]) {
          assert.ok(existsSync(new URL(`../public/hub-assets/daily/${f}.webp`, import.meta.url)), f);
        }
      }
      for (const k of ["xd", "td", "cd", "kd", "sg"]) assert.match(d.url[k], /^https:\/\//, `${d.id} ${k}`);
    }
  });
});

describe("金句流接口 /api/verse-stream", () => {
  it("random 取 N 条、CORS 开放、复用软件首页金句池", async () => {
    const env = createMockEnv();
    const res = await worker.fetch(new Request("https://askbible.me/api/verse-stream?count=2&seed=tovcore"), env);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("access-control-allow-origin"), "*");
    const d = await res.json();
    assert.equal(d.ok, true);
    assert.equal(d.count, 2);
    assert.equal(d.total, 4);
    assert.ok(d.verses.every((v) => v.key && v.ref && v.text));
    assert.ok(env.webCalls.some((c) => c.pathname === "/data/home-prayer-pools/home-golden-v2/pack-zh-CN.json"));
    assert.equal(env.webCalls.some((c) => c.pathname === "/api/verse-stream"), false);
  });
  it("同 seed 同结果，daily 按日固定，top 取最热门", async () => {
    const env = createMockEnv();
    const get = async (qs) => (await (await worker.fetch(new Request(`https://askbible.me/api/verse-stream?${qs}`), env)).json()).verses.map((v) => v.key);
    assert.deepEqual(await get("count=3&seed=a"), await get("count=3&seed=a"));
    assert.deepEqual(await get("count=2&mode=daily&date=2026-12-28"), await get("count=2&mode=daily&date=2026-12-28"));
    assert.deepEqual(await get("count=2&mode=top"), ["PRO.3.5-PRO.3.6", "ROM.15.13"]);
  });
  it("OPTIONS 预检与 count 上限", async () => {
    const env = createMockEnv();
    const pre = await worker.fetch(new Request("https://askbible.me/api/verse-stream", { method: "OPTIONS" }), env);
    assert.equal(pre.status, 204);
    const d = await (await worker.fetch(new Request("https://askbible.me/api/verse-stream?count=999"), env)).json();
    assert.ok(d.count <= 50);
  });
});
