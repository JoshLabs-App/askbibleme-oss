#!/usr/bin/env node
// 发布后正式站核对（2026-12-15 JOSHUA「这一块变成以后发版的检查」）。
// 上正式站后自动跑：版本号必须是本次提交、/app-build.json 与 /api/app-build 一致、关键页面活着。
// 不过 = 发布失败，先回滚再排查。预发布阶段的真浏览器自检在 preview-smoke.mjs（同一份构建已验过页面内容，这里只核对「线上确实跑的是这一版且活着」）。
// 用法：node scripts/release-verify.mjs [--base https://xd.askbible.me] [--expect-id <完整提交SHA>]
//       （deploy-direct.sh 自动传 --expect-id；手动复核不带 --expect-id 时默认用本地 HEAD）
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const BASE = String(arg('--base', 'https://xd.askbible.me')).replace(/\/$/, '');
let EXPECT_ID = String(arg('--expect-id', ''));
if (!EXPECT_ID) {
  try { EXPECT_ID = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { EXPECT_ID = ''; }
}
const SHORT = EXPECT_ID ? EXPECT_ID.slice(0, 7) : '';

const fails = [];
const ok = (name, detail) => console.log(`[发布核对] ${name}  通过${detail ? `（${detail}）` : ''}`);
const bad = (name, why) => { fails.push(`${name}：${why}`); console.log(`[发布核对] ${name}  不通过（${why}）`); };

const NO_CACHE = { headers: { 'cache-control': 'no-cache' } };

/**
 * 带超时与重试的 fetch。
 * 为什么必须有（2026-12-21 实测）：正式站核对是「刚部署完立刻查线上」，
 * 这时候最容易撞上两件事 —— ① Cloudflare 边缘还在传播，版本号暂时是旧的；
 * ② 网络抖动直接抛 `TypeError: fetch failed`。
 * 原来一次 fetch 就下结论，遇到这两件事都会误判成「发布失败」，
 * 而线上其实好着 —— 白白触发回滚提示、把一次成功发布报成失败。
 * 这里改成：超时 20 秒、失败重试 4 次（退避 3/6/12/24 秒），
 * 只把「重试后仍然失败」才算真失败。标准没放宽，只是别让抖动当结论。
 */
async function fetchRetry(url, opts = {}, tries = 4) {
  let last = null;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(20000) });
      return res;
    } catch (e) {
      last = e;
      if (i < tries - 1) {
        const wait = 3000 * 2 ** i;
        console.log(`[发布核对] ${url.slice(0, 60)} 请求失败（${String(e).slice(0, 80)}），${wait / 1000} 秒后重试`);
        await new Promise((r) => setTimeout(r, wait));
      }
    }
  }
  throw last ?? new Error('fetch failed');
}

// 1. 版本号：正式站必须是本次发布的提交
//    刚部署完，Cloudflare 边缘还在传播，版本号可能暂时是上一版 ——
//    这不是发布失败，是还没生效。所以这里轮询等传播（最多 4 次、每次 15 秒），
//    只有一直等不到才判失败。标准没变（「线上必须是本次提交」这条一个字没动），
//    只是把「还没传播完」和「真的没上对」分开。
let liveId = '';
try {
  const maxTries = 4;
  for (let i = 0; i < maxTries; i++) {
    const res = await fetchRetry(`${BASE}/api/app-build`, { ...NO_CACHE, redirect: 'follow' });
    if (!res.ok) {
      if (i === maxTries - 1) bad('版本号', `HTTP ${res.status}`);
      else { console.log(`[发布核对] 版本号 HTTP ${res.status}，等边缘传播后重查…`); await new Promise((r) => setTimeout(r, 15000)); continue; }
    } else {
      const j = await res.json();
      liveId = String(j.id || '');
      if (!liveId) {
        if (i === maxTries - 1) bad('版本号', '响应里没有 id');
        else { console.log('[发布核对] 版本号响应里没有 id，等边缘传播后重查…'); await new Promise((r) => setTimeout(r, 15000)); continue; }
      } else if (EXPECT_ID && liveId !== EXPECT_ID) {
        if (i === maxTries - 1) bad('版本号', `线上是 ${liveId.slice(0, 7)}，本次发布的是 ${SHORT}`);
        else { console.log(`[发布核对] 线上还是 ${liveId.slice(0, 7)}（本次 ${SHORT}），等边缘传播后重查…`); await new Promise((r) => setTimeout(r, 15000)); continue; }
      } else { ok('版本号', liveId.slice(0, 7)); break; }
    }
  }
} catch (e) { bad('版本号', String(e).slice(0, 200)); }

// 2. 静态元数据与 API 一致（静态 CDN 与 Worker 是两条通道，见过不一致的发布事故）
try {
  const res = await fetchRetry(`${BASE}/app-build.json`, { ...NO_CACHE, redirect: 'follow' });
  if (!res.ok) bad('静态元数据', `HTTP ${res.status}`);
  else {
    const j = await res.json();
    const id = String(j.id || '');
    if (!liveId) bad('静态元数据', '版本号那步已失败，无法比对');
    else if (id !== liveId) bad('静态元数据', `app-build.json 是 ${id.slice(0, 7)}，/api/app-build 是 ${liveId.slice(0, 7)}`);
    else ok('静态元数据', '与 /api/app-build 一致');
  }
} catch (e) { bad('静态元数据', String(e).slice(0, 200)); }

// 3. 关键页面活着（/read/gen/1 会 301 到语言路径，跟随即可；看返回是不是真 HTML，防被错误页/空壳顶掉）
for (const [name, path] of [['首页', '/'], ['读经', '/read/gen/1']]) {
  try {
    const res = await fetchRetry(BASE + path, { ...NO_CACHE, redirect: 'follow' });
    const html = await res.text();
    if (res.status >= 400) bad(name, `HTTP ${res.status}`);
    else if (!/<!doctype html|<html/i.test(html.slice(0, 500))) bad(name, '返回的不是 HTML 页面');
    else ok(name, `${res.status}`);
  } catch (e) { bad(name, String(e).slice(0, 200)); }
}

// 4. 内容一致（D-539）：版本号对、内容却是旧的也算失败。拿线上数据和本次产物逐字节比
const ASSETS = arg('--assets', '');
if (ASSETS) {
  const FILES = ['legacy-figure-preview', 'legacy-figures-timeline', 'legacy-figures-mobile', 'explore-featured-articles', 'legacy-community-articles']
    .map((n) => `/data/static-bundles/${n}.json`)
    .concat(['/api-static/explore-figures.json', '/api-static/explore-modules.json']);
  const stale = [];
  for (const f of FILES) {
    try {
      const res = await fetchRetry(`${BASE}${f}?v=verify-${SHORT}-${Date.now()}`, NO_CACHE);
      if (!res.ok || !Buffer.from(await res.arrayBuffer()).equals(readFileSync(ASSETS + f))) stale.push(f);
    } catch (e) { stale.push(`${f}（${String(e).slice(0, 80)}）`); }
  }
  if (stale.length) bad('数据内容', `线上和本次产物不同：${stale.join('、')}`);
  else ok('数据内容', `${FILES.length} 份与本次产物一致`);
}

if (fails.length) {
  console.log('\n正式站核对：不通过。先回滚再排查（GitHub Actions Release 选 rollback）。');
  for (const f of fails) console.log(`  × ${f}`);
  process.exit(1);
}
console.log(`\n正式站核对：全部通过${SHORT ? `，线上确为本次提交 ${SHORT}` : ''}。`);
