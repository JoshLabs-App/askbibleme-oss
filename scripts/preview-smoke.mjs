#!/usr/bin/env node
// 预览站自检（2026-12-13 JOSHUA「按这个改」：先发预览站、自检、再上正式站）。
// 新版本先以「不接流量」的 Worker 版本上传，拿到预览地址后跑这里；不过就停，正式站和热更包都不动。
// 用法：node scripts/preview-smoke.mjs --base <预览地址> [--expect-id <提交号>]
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const BASE = String(arg('--base', '')).replace(/\/$/, '');
const EXPECT_ID = arg('--expect-id', '');
if (!/^https?:\/\//.test(BASE)) { console.error('用法：--base <预览地址>'); process.exit(2); }

const fails = [];
const ok = (name) => console.log(`[预览自检] ${name}  通过`);
const bad = (name, why) => { fails.push(`${name}：${why}`); console.log(`[预览自检] ${name}  不通过（${why}）`); };

// 1. 版本号：预览站必须是这次要发的那一版
try {
  const res = await fetch(`${BASE}/api/app-build`, { headers: { 'cache-control': 'no-cache' } });
  const j = await res.json();
  if (!res.ok) bad('版本号', `HTTP ${res.status}`);
  else if (EXPECT_ID && j.id !== EXPECT_ID) bad('版本号', `是 ${j.id}，应是 ${EXPECT_ID}`);
  else ok(`版本号 ${j.id}`);
} catch (e) { bad('版本号', String(e).slice(0, 200)); }

// 2. 关键页面：真浏览器打开，主要内容出来、没有脚本报错
function findPlaywright() {
  const root = join(homedir(), '.npm/_npx');
  for (const d of readdirSync(root)) {
    const p = join(root, d, 'node_modules/playwright-core/index.mjs');
    if (existsSync(p)) return p;
  }
  throw new Error('找不到 npx 缓存的 playwright-core：先跑 npx playwright-core --version');
}
const { chromium } = await import(findPlaywright());
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const pages = [
    ['首页', '/', 'a.home-bottom-nav__tab, main a, main button'],
    ['读经', '/read/gen/1', '.read-chapter-verse-inline-num'],
    ['人物', '/explore/figures', '.figure-library-figure-link'],
  ];
  for (const [name, path, sel] of pages) {
    const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 390, height: 844 } });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
    try {
      const res = await p.goto(BASE + path, { waitUntil: 'commit', timeout: 30000 });
      if (!res || res.status() >= 400) bad(name, `HTTP ${res?.status()}`);
      else {
        await p.locator(sel).first().waitFor({ state: 'visible', timeout: 30000 });
        if (errors.length) bad(name, `页面脚本报错：${errors[0]}`); else ok(name);
      }
    } catch (e) { bad(name, String(e.message || e).split('\n')[0].slice(0, 200)); }
    await ctx.close();
  }

  // 搜索：输入关键词能出结果
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  try {
    await p.goto(`${BASE}/read/search`, { waitUntil: 'networkidle', timeout: 60000 });
    const input = p.locator('.read-scripture-search-input');
    await input.waitFor({ timeout: 30000 });
    const before = await p.evaluate(() => document.querySelectorAll('main a[href*="/read/"]').length);
    await input.fill('信心');
    await p.waitForFunction((n) => document.querySelectorAll('main a[href*="/read/"]').length > n, before, { timeout: 30000 });
    ok('搜索');
  } catch (e) { bad('搜索', String(e.message || e).split('\n')[0].slice(0, 200)); }
  await ctx.close();
} finally { await browser.close(); }

if (fails.length) {
  console.log('\n预览站自检：不通过，不上正式站。');
  for (const f of fails) console.log(`  × ${f}`);
  process.exit(1);
}
console.log('\n预览站自检：全部通过。');
