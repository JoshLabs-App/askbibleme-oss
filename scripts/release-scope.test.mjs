/** 发布要不要测速（D-553）：只有文字改动能跳过测速，其它一律照旧测。用例取自 PR 150 / 151 的真实改法。 */
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, test } from 'vitest';
import { codeWords, judge, judgeCommits, MAX_GROWTH_BYTES } from './release-scope.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ok = (path, a, b) => codeWords(ts, path, a, b) === null;
const M = (path, more = {}) => ({ status: 'M', oldMode: '100644', newMode: '100644', path, ...more });
const one = (path, a, b, more) => judge([M(path, more)], (side) => (side === 'old' ? a : b), ts).textOnly;

describe('代码文件里只改文字', () => {
  const tsx = 'components/bible/X.tsx';
  test('PR 150 的几种改法都算文字', () => {
    expect(ok(tsx, 'const a = <p>{x ? tx("神先遇见了摩西", "God met Moses") : tx("甲", "A b")}</p>;', 'const a = <p>{x ? tx("神向摩西启示自己", "God revealed himself to Moses") : tx("甲", "A b")}</p>;')).toBe(true);
    expect(ok(tsx, 'const a = <i>{en ? "From Moses on" : zh("从摩西遇见神讲起")}</i>;', 'const a = <i>{en ? "Starting with Moses" : zh("从神启示自己讲起")}</i>;')).toBe(true);
    expect(ok(tsx, '/** 旧说明 */\nexport const a = 1; // 旧', '/** 新说明，多一行\n * 第二行 */\nexport const a = 1;')).toBe(true);
    expect(ok(tsx, 'const a = <p>旧的一句</p>;', 'const a = <p>新的一句话</p>;')).toBe(true);
    expect(ok('workers/askbible-edge/src/route-meta.js', 'const R = { "/a": { summary: `${P} 来历 — 从遇见神讲起。` } };', 'const R = { "/a": { summary: `${P} 来历 — 从启示讲起。` } };')).toBe(true);
    const data = (zh, en, refs) => `export const N = [{ bookId: "GEN", noteZh: "${zh}", noteEn: "${en}", refs: [${refs}] }];`;
    const [a, b] = [data('旧的', 'Old words', 'ref("EXO", 3, 1, 15)'), data('新的', 'New words here', 'ref("EXO", 3, 1, 15), ref("EXO", 6, 2, 3)')];
    expect(ok('lib/bible/book-guide/origins-moses.ts', a, b)).toBe(true);
    // 经文出处只在书卷导读里算文字
    expect(ok('lib/read/other.ts', a, b)).toBe(false);
  });

  test.each([
    ['多了判断（PR 151）', 'const a = <p>{tx("甲", "A b")}</p>;', 'const a = <p>{ok && tx("甲", "A b")}</p>;'],
    ['类名', 'const a = <p className="card one">甲</p>;', 'const a = <p className="card two">甲</p>;'],
    ['夹中文的类名', 'const a = <p className="甲">甲</p>;', 'const a = <p className="乙">甲</p>;'],
    ['网址', 'const a = <img alt="甲" src="/a.webp" />;', 'const a = <img alt="甲" src="/b.webp" />;'],
    ['文字属性里塞图片', 'const a = { note: "甲" };', 'const a = { note: "甲 /b.webp" };'],
    ['数字', 'const a = { note: "甲", ms: 1 };', 'const a = { note: "甲", ms: 9 };'],
    ['运算符', 'const a = !b;', 'const a = -b;'],
    ['let 换 const', 'let a = "甲";', 'const a = "甲";'],
    ['比较用的中文', 'if (k === "甲") go();', 'if (k === "乙") go();'],
    ['普通函数的参数', 'load("甲甲");', 'load("乙乙");'],
    ['没有中文对照的英文', 'const a = { mode: "slow" };', 'const a = { mode: "fast" };'],
    ['引入别的文件', 'import a from "./甲";', 'import a from "./乙";'],
    ['内嵌样式', 'const a = <style>{`/* 甲 */ p{color:red}`}</style>;', 'const a = <style>{`/* 甲 */ p{color:blue}`}</style>;'],
    ['影响打包的注释', 'const a = import(/* @vite-ignore */ x);', 'const a = import(/* 甲 */ x);'],
    ['给测速和流程用来找按钮的 aria-label', 'const a = <b aria-label="甲" />;', 'const a = <b aria-label="乙" />;'],
    ['语法坏了', 'const a = "甲";', 'const a = ;'],
  ])('%s 要测速', (_n, a, b) => expect(ok(tsx, a, b)).toBe(false));
});

describe('按文件判', () => {
  test('允许的文字文件', () => {
    expect(one('docs/a/b.md', 'x', 'y')).toBe(true);
    expect(one('data/chapter-context/chapters/GEN.txt', 'x', 'y')).toBe(true);
    const notes = (...items) => JSON.stringify({ entries: [{ date: '2026-12-24', items: items.map((zh) => ({ zh })) }] });
    expect(one('lib/explore/release-notes.json', notes('甲'), notes('乙', '甲'))).toBe(true);
    expect(one('lib/explore/release-notes.json', notes('甲'), notes('https://a.b/c', '甲'))).toBe(false);
  });
  test('祷告、人物、词条数据只许改句子', () => {
    const p = 'data/prayers/prayers.json';
    const row = (o) => JSON.stringify([{ id: 'pr-1', textZh: '神啊，求你帮助{名}', ...o }]);
    expect(one(p, row({}), row({ textZh: '神啊，求你看顾{名}' }))).toBe(true);
    expect(one(p, row({}), row({ id: 'pr-2' }))).toBe(false);
    expect(one(p, row({}), row({ more: '甲' }))).toBe(false);
    expect(one(p, row({}), JSON.stringify([...JSON.parse(row({})), ...JSON.parse(row({}))]))).toBe(false);
  });
  test.each(['data/read-illustrations.json', 'app/tokens.css', 'package.json', 'scripts/deploy-direct.sh', 'docs/perf/budgets.json', 'apps/askbible-ios/a.swift', 'public/a.md', 'workers/askbible-sync/src/index.js'])('%s 不在名单里', (p) => expect(one(p, '{}', '{ }')).toBe(false));
  test('一次夹着一个别的文件，整次都要测速；空改动、新增删除代码、改权限也要', () => {
    const read = () => 'x';
    expect(judge([M('docs/a.md'), M('app/tokens.css')], read, ts).textOnly).toBe(false);
    expect(judge([], read, ts).textOnly).toBe(false);
    for (const status of ['A', 'D', 'T']) expect(one('lib/a.ts', '', '', { status })).toBe(false);
    expect(one('lib/a.ts', '', '', { newMode: '100755' })).toBe(false);
    expect(one('docs/a.md', '', '', { newMode: '120000', oldMode: '000000', status: 'A' })).toBe(false);
  });
  test('文字一次加太多要测速', () => {
    const src = (n) => `export const a = { note: "${'神'.repeat(n)}" };`;
    expect(one('lib/a.ts', src(1), src(100))).toBe(true);
    expect(one('lib/a.ts', src(1), src(MAX_GROWTH_BYTES / 3 + 10))).toBe(false);
  });
});

describe('和线上版本比', () => {
  const dir = mkdtempSync(join(tmpdir(), 'askbible-scope-'));
  // 从提交钩子里跑测试时 GIT_DIR 指着真仓库，必须去掉，免得把测试提交写进去
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const git = (...a) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8', env }).trim();
  const commit = (path, text) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
    git('add', '-A');
    git('commit', '-qm', path);
    return git('rev-parse', 'HEAD');
  };
  test('线上到本次之间的全部改动一起判；比不出来就测速', () => {
    git('init', '-q');
    const first = commit('lib/中文 名.ts', 'export const a = { note: "甲" };');
    const words = commit('lib/中文 名.ts', 'export const a = { note: "乙" };');
    const image = commit('data/read-illustrations.json', '{}');
    const words2 = commit('lib/中文 名.ts', 'export const a = { note: "丙" };');
    expect(judgeCommits(dir, first, words, ts).textOnly).toBe(true);
    expect(judgeCommits(dir, image, words2, ts).textOnly).toBe(true);
    expect(judgeCommits(dir, first, words2, ts).textOnly).toBe(false);
    expect(judgeCommits(dir, words2, words, ts).textOnly).toBe(false);
    for (const live of ['', 'main', 'f'.repeat(40)]) expect(judgeCommits(dir, live, words, ts).textOnly).toBe(false);
    rmSync(dir, { recursive: true, force: true });
  }, 60_000);

  test('从软链接目录运行、读不到线上版本：说一句要测速，不会悄悄放行', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'askbible-scope-'));
    symlinkSync(HERE, join(tmp, 's'));
    const stub = 'data:text/javascript,globalThis.fetch=()=>Promise.reject(new Error("x"))';
    const r = spawnSync(process.execPath, ['--import', stub, join(tmp, 's/release-scope.mjs'), '--repo', HERE], { encoding: 'utf8' });
    rmSync(tmp, { recursive: true, force: true });
    expect(r.status).toBe(10);
    expect(r.stdout.trim()).toBe('[测速] 这次要测速：读不到线上是哪一版。');
  }, 60_000);
});

describe('发布脚本怎么用这个结果', () => {
  const sh = readFileSync(join(HERE, 'deploy-direct.sh'), 'utf8');
  const block = sh.match(/# >>> 只改了文字就不测速[\s\S]*?# <<< 只改了文字就不测速/)?.[0] ?? '';
  const run = (says, code, later = '') => {
    const tmp = mkdtempSync(join(tmpdir(), 'askbible-scope-'));
    writeFileSync(join(tmp, 'node'), `#!/bin/sh\necho "${says}"\nexit ${code}\n`);
    chmodSync(join(tmp, 'node'), 0o755);
    const r = spawnSync('bash', ['-c', `set -euo pipefail\nROOT=. SHA=x SHIP_SCOPE=full SPEED_LATER="${later}" GATE_ITEMS=weight,overflow,reading,flows,speed\n${block}\necho "$GATE_ITEMS|$SPEED_LATER"`], { encoding: 'utf8', env: { ...process.env, PATH: `${tmp}:${process.env.PATH}` } });
    rmSync(tmp, { recursive: true, force: true });
    return r.stdout.trim().split('\n').at(-1);
  };
  test('只有正常退出并明确说不测速才跳过，而且只少速度一项', () => {
    expect(run('[测速] 这次不测速：全是文字', 0)).toBe('weight,overflow,reading,flows|');
    expect(run('[测速] 这次不测速：全是文字', 0, '1')).toBe('weight,overflow,reading,flows|');
    for (const [says, code] of [['[测速] 这次要测速：x', 10], ['', 0], ['[测速] 这次不测速：x', 1], ['乱七八糟', 0]]) expect(run(says, code)).toBe('weight,overflow,reading,flows,speed|');
  }, 60_000);
  test('没有能跳过测速的环境变量或参数', () => {
    expect(readFileSync(join(HERE, 'release-scope.mjs'), 'utf8')).not.toMatch(/process\.env|--live|--force|--skip/);
  });
});
