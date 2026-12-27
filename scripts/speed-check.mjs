#!/usr/bin/env node
// AskBible 每周速度体检（D-301）。用法：node scripts/speed-check.mjs [--runs 5] [--base https://askbible.me] [--out docs/perf/runs/YYYY-MM-DD.json]
// 真 Chrome（系统 Chrome + npx 缓存的 playwright-core），单实例，finally close()。
import { existsSync, readdirSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const RUNS = Number(arg('--runs', 5));
// 默认模拟中档安卓：4G（1.6Mbps/150ms）+ CPU 慢 4 倍（D-304）；--fast 为本机 Mac 参考档
const SLOW = !process.argv.includes('--fast');
const BASE = arg('--base', 'https://askbible.me');
const today = new Date().toLocaleDateString('sv-SE');
// 只有 --save 或 --out 才落盘（每晚测速由 ~/bin/speed-nightly.mjs 自己存 docs/perf/nightly/）
const OUT = arg('--out', process.argv.includes('--save') ? `docs/perf/runs/${today}${SLOW ? '' : '-fast'}.json` : null);

// 体感上限（ms）：唯一真源 docs/perf/budgets.json（D-304 中档安卓 / D-301 Mac 参考档）
const BUDGETS = JSON.parse(readFileSync(new URL('../docs/perf/budgets.json', import.meta.url), 'utf8'));
export const BUDGET = BUDGETS.speed[SLOW ? 'mid-android-4g' : 'mac'];

function findPlaywright() {
  const root = join(homedir(), '.npm/_npx');
  for (const d of readdirSync(root)) {
    const p = join(root, d, 'node_modules/playwright-core/index.mjs');
    if (existsSync(p)) return p;
  }
  throw new Error('找不到 npx 缓存的 playwright-core：先跑 npx playwright-core --version');
}
const { chromium } = await import(findPlaywright());

const stat = (xs) => { const s = [...xs].sort((a, b) => a - b); return { median: +s[Math.floor(s.length / 2)].toFixed(1), worst: +s.at(-1).toFixed(1), n: s.length, samples: xs.map((x) => +x.toFixed(1)) }; };

const AUDIO_HOOK = () => {
  window.__ab = { playing: null };
  document.addEventListener('playing', () => { window.__ab.playing ??= performance.now(); }, true);
};

const _launch = chromium.launch.bind(chromium);
const browser = await _launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
// 固定中文界面：测速关键词是中文，浏览器跟着机器语言走时（GitHub 机器是英文）会落到英文译本、永远搜不到（2026-12-13 云端首发被拦的原因）
{ const plain = browser.newContext.bind(browser); browser.newContext = (o = {}) => plain({ locale: 'zh-CN', ...o }); }
const R = {};
// AB-B1（D-551）：外站一律换成固定延迟的假回应，测速不再随外网线路波动；站内各项上限一律不动。
//  - 音频 media.fhl.net 的 mp3：换成本地短静音 mp3（真 audio 元素照常解码播放）
//  - 地图站 kd.askbible.me 等其它外站：首次（预热那一轮，不计分）取回真内容存内存，之后每次都用存下的内容按固定延迟回应
//  - 统计脚本等第三方：空回应
//  不假：本站和自家站（askbible.me 其余子域、r2.dev）。
const FAKE_DELAY_MS = 120;
const SILENT_MP3 = (() => { const f = Buffer.alloc(417); f.set([0xff, 0xfb, 0x90, 0x00]); return Buffer.concat(Array(80).fill(f)); })(); // MPEG1 L3 128k 44.1k 全静音帧，约 2 秒
const extCache = new Map();
const isOwn = (h, baseHost) => h === baseHost || h === 'askbible.me' || (h.endsWith('.askbible.me') && h !== 'kd.askbible.me') || h.endsWith('.r2.dev') || h === 'localhost' || h === '127.0.0.1' || h === '';
{
  const wrapped = browser.newContext.bind(browser);
  browser.newContext = async (o = {}) => {
    const c = await wrapped(o);
    const baseHost = new URL(BASE).host;
    await c.route((u) => !isOwn(u.host, baseHost), async (route) => {
      const req = route.request(); const u = new URL(req.url());
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors }).catch(() => {});
      await new Promise((r) => setTimeout(r, FAKE_DELAY_MS));
      if (u.host === 'media.fhl.net') return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'audio/mpeg', 'accept-ranges': 'none' }, body: SILENT_MP3 }).catch(() => {});
      if (u.host === 'kd.askbible.me' && req.method() === 'GET') {
        let hit = extCache.get(req.url());
        if (!hit) {
          try { const r = await route.fetch(); hit = { status: r.status(), headers: Object.fromEntries(Object.entries(r.headers()).filter(([k]) => !/^(content-encoding|content-length|transfer-encoding)$/i.test(k))), body: await r.body() }; if (r.status() < 500) extCache.set(req.url(), hit); }
          catch { return route.abort().catch(() => {}); }
        }
        return route.fulfill(hit).catch(() => {});
      }
      return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/plain' }, body: '' }).catch(() => {});
    });
    return c;
  };
}
if (SLOW) {
  const orig = browser.newContext.bind(browser);
  // 限速必须在打开地址前挂好（HTML 自带首屏后，异步挂会漏掉第一个请求，D-304）
  browser.newContext = async (o) => { const c = await orig(o); const np = c.newPage.bind(c); c.newPage = async () => { const pg = await np(); const s = await c.newCDPSession(pg); await s.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 }); await s.send('Emulation.setCPUThrottlingRate', { rate: 4 }); return pg; }; return c; };
}
const push = (k, v) => (R[k] ??= []).push(v);
const mapFrames = []; // 每轮地图帧采样数（报告可见性用，不进 items）
try {
  // 预热（不计分）：把地图站内容存进内存，之后的测速轮全是固定延迟回应
  { const wc = await browser.newContext({ viewport: { width: 390, height: 844 } }); const wp = await wc.newPage();
    try { await wp.goto(`${BASE}/read/gen/1`, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {}); await wp.waitForTimeout(3000);
      await wp.goto(`${BASE}/panorama`, { waitUntil: 'commit' }); const fh = await wp.waitForSelector('iframe', { timeout: 30000 }); const fr = await fh.contentFrame(); await fr.waitForSelector('canvas', { state: 'visible', timeout: 60000 }); await wp.waitForTimeout(4000);
    } catch (e) { process.stderr.write(`预热未完成：${e.message}\n`); } finally { await wc.close(); } }
  for (let i = 0; i < RUNS; i++) {
    // 冷开：每轮新 context（无缓存）
    for (const [key, path, sel] of [
      ['open.home', '/', 'a.home-bottom-nav__tab, main a, main button'],
      ['open.read', '/read/gen/1', '.read-chapter-verse-inline-num'],
      ['open.figures', '/explore/figures', '.figure-library-figure-link'],
    ]) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const p = await ctx.newPage();
      const t0 = Date.now();
      await p.goto(BASE + path, { waitUntil: 'commit' });
      await p.locator(sel).first().waitFor({ state: 'visible', timeout: 20000 });
      push(key, Date.now() - t0);
      await ctx.close();
    }

    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(AUDIO_HOOK);
    const p = await ctx.newPage();
    try {
      // 翻章：点下一章 → 新章节号出现在标题且正文已渲染
      const ch = 1 + i;
      await p.goto(`${BASE}/read/gen/${ch}`, { waitUntil: 'networkidle' });
      await p.locator('.read-chapter-verse-inline-num').first().waitFor();
      // 章末「下一章」在限速下渲染较晚，先等它挂上再计时（否则偶发点空）
      await p.locator(`a[href$="/read/GEN/${ch + 1}"]`).first().waitFor({ state: 'attached', timeout: 20000 });
      const dt = await p.evaluate(async (next) => {
        const btn = document.querySelector(`a[href$="/read/GEN/${next}"]`);
        const t0 = performance.now();
        btn.click();
        return await new Promise((res) => {
          const tick = () => {
            const sw = document.querySelector('button[aria-label^="切换圣经书卷"]');
            const ok = sw && sw.getAttribute('aria-label').includes(` ${next}）`) && document.querySelector('.read-chapter-verse-inline-num');
            if (ok) requestAnimationFrame(() => res(performance.now() - t0)); else requestAnimationFrame(tick);
          };
          tick();
          setTimeout(() => res(-1), 10000);
        });
      }, ch + 1);
      if (dt >= 0) push('chapter.next', dt);

      // 音频起播：章页打开 1.5 秒后点播放 → playing 事件（真人不会翻章后 0.1 秒就点；页面会先预热本章音频）
      const play = p.locator('.read-scripture-dock__play').first();
      await play.waitFor({ timeout: 10000 });
      await p.waitForTimeout(1500);
      const a = await p.evaluate(async () => {
        window.__ab.playing = null;
        const t0 = performance.now();
        document.querySelector('.read-scripture-dock__play').click();
        for (let k = 0; k < 200; k++) { if (window.__ab.playing) return window.__ab.playing - t0; await new Promise((r) => setTimeout(r, 25)); }
        return -1;
      });
      if (a >= 0) push('audio.start', a);
      await p.evaluate(() => document.querySelectorAll('audio,video').forEach((m) => m.pause()));

      // 搜索：输入关键词 → 结果出现
      const kw = ['以马内利', '信心', '恩典', '牧人', '安息'][i % 5];
      await p.goto(`${BASE}/read/search`, { waitUntil: 'networkidle' });
      const input = p.locator('.read-scripture-search-input');
      await input.waitFor();
      const before = await p.evaluate(() => document.querySelectorAll('main a[href*="/read/"]').length);
      const t0 = Date.now();
      await input.fill(kw);
      await p.waitForFunction((n) => document.querySelectorAll('main a[href*="/read/"]').length > n, before, { timeout: 15000 });
      push('search.result', Date.now() - t0);
    } finally { await ctx.close(); }

    // 地图：冷开 iframe 里的 canvas 可见 → 拖动 / 缩放帧耗时
    const mctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mp = await mctx.newPage();
    try {
      const t0 = Date.now();
      await mp.goto(`${BASE}/panorama`, { waitUntil: 'commit' });
      const fh = await mp.waitForSelector('iframe', { timeout: 20000 });
      const fr = await fh.contentFrame();
      await fr.waitForSelector('canvas', { state: 'visible', timeout: 30000 });
      push('map.open', Date.now() - t0);
      await mp.waitForTimeout(1500);
      // 帧数要够，p95 才是真分位数：n≈70 帧时 ft[floor(n*0.95)] 其实是「第 4 差的帧」，
      // 一次掉帧突发（8×16.67=133ms）就把它顶到 4 倍上限，同一份代码时过时不过
      // （2026-12-22 实测：线上同一份代码 p95 在 16.8/33.4/50/133.4 之间跳）。
      // 拖到采满 FRAME_TARGET 帧再算分位数：p95 落在 16.8ms 的稳定值，真回归仍会被抓住。
      const FRAME_TARGET = 400;
      await fr.evaluate(() => { window.__ft = []; let last = performance.now(); const f = (t) => { window.__ft.push(t - last); last = t; if (window.__ft.length < 20000) requestAnimationFrame(f); }; requestAnimationFrame(f); });
      const box = await fh.boundingBox();
      const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
      let s = 0, nf = 0;
      await mp.mouse.move(cx, cy); await mp.mouse.down();
      const tDrag = Date.now();
      while (Date.now() - tDrag < 30000) {
        // y 用 (s % 19) 周期回绕，长拖不跑出画布（跑出 iframe 就采不到帧了）
        for (let k = 0; k < 10; k++, s++) await mp.mouse.move(cx + Math.sin(s / 6) * 125, cy + (s % 19) * 3);
        nf = await fr.evaluate(() => window.__ft.length);
        if (nf >= FRAME_TARGET) break;
      }
      await mp.mouse.up();
      // 滚轮缩放段保留且帧一起算分位数：掉帧全出在缩放段，漏了就测不到真实卡顿
      for (let k = 0; k < 20; k++) { await mp.mouse.wheel(0, k % 2 === 0 ? -120 : 120); await mp.waitForTimeout(30); }
      const ft = (await fr.evaluate(() => window.__ft.slice(1))).sort((a, b) => a - b);
      mapFrames.push(ft.length);
      push('map.frame.p95', ft[Math.floor(ft.length * 0.95)] ?? 0);
    } finally { await mctx.close(); }
    process.stderr.write(`round ${i + 1}/${RUNS} done\n`);
  }
} finally { await browser.close(); }

const result = { date: today, base: BASE, runs: RUNS, profile: SLOW ? 'mid-android-4g' : 'mac', budget: BUDGET, mapFrames, metrics: Object.fromEntries(Object.entries(R).map(([k, v]) => [k, stat(v)])) };
// 对比上周
const runsDir = 'docs/perf/runs';
mkdirSync(runsDir, { recursive: true });
const prev = readdirSync(runsDir).filter((f) => f.endsWith(SLOW ? '.json' : '-fast.json') && (SLOW ? !f.includes('-fast') : true) && f < `${today}`).sort().at(-1);
const prevM = prev ? JSON.parse(readFileSync(join(runsDir, prev), 'utf8')).metrics : {};
const lines = [`# AskBible 速度体检 ${today}（${BASE}，每项 ${RUNS} 次）`, '', '| 项 | 中位 ms | 最慢 ms | 上限 | 上周中位 | 结论 |', '|---|---|---|---|---|---|'];
for (const [k, m] of Object.entries(result.metrics)) {
  const b = BUDGET[k]; const pm = prevM[k]?.median;
  const flags = [m.median > b ? '超上限' : '', pm && m.median > pm * 1.2 ? '退步>20%' : ''].filter(Boolean).join('、') || '达标';
  lines.push(`| ${k} | ${m.median} | ${m.worst} | ${b} | ${pm ?? '-'} | ${flags} |`);
}
if (mapFrames.length) lines.push('', `地图帧采样：${mapFrames.map((n, i) => `第${i + 1}轮 ${n} 帧`).join(' / ')}（p95 基于全量帧计算）`);
result.report = lines.join('\n');
if (OUT) writeFileSync(OUT, JSON.stringify(result, null, 2));
console.log(result.report);
// 给 ~/bin/speed-nightly.mjs：最后一行打印 {"items":[...]}（中位数）
const NAMES = { 'audio.start': '音频起播', 'chapter.next': '翻章', 'open.home': '首页打开', 'open.read': '读经页打开', 'open.figures': '人物页打开', 'search.result': '搜索出结果', 'map.open': '地图打开', 'map.frame.p95': '地图每帧p95' };
console.log(JSON.stringify({ items: Object.entries(result.metrics).map(([k, m]) => ({ key: k, name: NAMES[k] ?? k, ms: m.median, limit: BUDGET[k] })) }));
