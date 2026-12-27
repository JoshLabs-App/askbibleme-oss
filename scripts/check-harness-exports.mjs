#!/usr/bin/env node
// 对拍 harness 的导出依赖门禁（零依赖）。
//
// 问题背景（2026-12-14）：`advanceNtDeepRepeatNtDay` 被「深度清死代码」误删——
// 它在 lib/ 内零引用，只被 tools/reading-plan-expect.mts 的对拍 harness 调用，
// 清理脚本只看 lib/ 内的引用，漏扫 tools/，于是把导出删掉，
// check:reading-plan 直接 TypeError 崩溃，且 check:native 是 && 串联，后面 5 项全被短路。
//
// 本门禁的做法：不判断「有没有引用」，而是直接验证「harness 要用的导出还在不在」。
// 具名导入：查 import { X } from '...'，X 必须被目标模块导出。
// 命名空间导入 + unwrap：查 unwrap(ns) 得到的别名上用到的 alias.prop，prop 必须被目标模块导出。
// 两种都是「import 存在但导出没了」才报错，不会误报正常代码。
//
// 用法：node scripts/check-harness-exports.mjs
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, relative, dirname, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// 对拍 harness 所在的目录。只扫 tools/ 下引用 lib/ 的脚本。
const HARNESS_DIR = 'tools';
const HARNESS_EXT = /\.(mts|mjs|ts|js)$/;
const EXT = /\.(ts|tsx|mts|js|mjs)$/;
const SKIP = /(^|\/)(node_modules|\.next|dist|__tests__)(\/|$)|\.test\.|\.d\.ts$/;

// harness 里的导入目标必须是这些前缀之一才纳入检查（其余是已退役目录等，不在本门禁范围）
const WATCH_TARGET = ['lib/'];

function listHarnessFiles() {
  const out = [];
  const dir = join(root, HARNESS_DIR);
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const rel = `${HARNESS_DIR}/${name}`;
    if (!HARNESS_EXT.test(name) || SKIP.test(rel)) continue;
    out.push(rel);
  }
  return out;
}

// 解析目标模块导出清单
function exportsOf(absPath) {
  const src = readFileSync(absPath, 'utf8');
  const names = new Set();
  for (const m of src.matchAll(/export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z0-9_$]+)/g)) names.add(m[1]);
  for (const m of src.matchAll(/export\s+type\s+([A-Za-z0-9_$]+)/g)) names.add(m[1]);
  for (const m of src.matchAll(/export\s+interface\s+([A-Za-z0-9_$]+)/g)) names.add(m[1]);
  for (const m of src.matchAll(/export\s*\{([^}]*)\}/g)) {
    for (const part of m[1].split(',')) {
      const t = part.trim().split(/\s+as\s+/).pop()?.trim();
      if (t) names.add(t);
    }
  }
  // export * from '...' —— 无法静态确定，交给调用方按「未知」处理
  const hasStarReexport = /export\s*\*\s*from/.test(src);
  return { names, hasStarReexport };
}

function resolveTarget(fromRel, spec) {
  if (spec.startsWith('@/')) return spec.slice(2);
  if (spec.startsWith('.')) return relative(root, resolve(root, dirname(fromRel), spec));
  return null;
}

function candidateFiles(targetRel) {
  const base = join(root, targetRel);
  const out = [];
  // import 已写明扩展名（如 '../lib/bible/scripture-books.ts'）时直接用
  if (EXT.test(targetRel) && existsSync(base)) return [base];
  for (const ext of ['.ts', '.tsx', '.mts', '.js', '.mjs']) {
    if (existsSync(base + ext)) out.push(base + ext);
  }
  for (const ext of ['.ts', '.tsx', '.mts', '.js', '.mjs']) {
    if (existsSync(join(base, `index${ext}`))) out.push(join(base, `index${ext}`));
  }
  return out;
}

// 解包后的别名可能是数组 / 对象，其内建方法不是模块导出，不能当缺失报错
const BUILTIN_METHODS = new Set([
  'map', 'filter', 'forEach', 'reduce', 'find', 'findIndex', 'some', 'every',
  'slice', 'splice', 'concat', 'push', 'pop', 'shift', 'unshift', 'sort', 'reverse',
  'includes', 'indexOf', 'lastIndexOf', 'join', 'keys', 'values', 'entries',
  'flat', 'flatMap', 'length', 'size', 'then', 'catch', 'finally',
  'toString', 'valueOf', 'hasOwnProperty', 'get', 'set', 'has', 'add', 'delete', 'clear',
]);

const problems = [];
let checked = 0;

for (const harnessRel of listHarnessFiles()) {
  const harnessAbs = join(root, harnessRel);
  const src = readFileSync(harnessAbs, 'utf8');

  // 1) 具名导入：import { A, B as C } from '...'
  const namedRe = /import\s+type\s*\{([^}]*)\}\s*from\s*["']([^"']+)["']|import\s+\{([^}]*)\}\s*from\s*["']([^"']+)["']/g;
  for (const m of src.matchAll(namedRe)) {
    const clause = m[1] ?? m[3];
    const spec = m[2] ?? m[4];
    const targetRel = resolveTarget(harnessRel, spec);
    if (!targetRel || !WATCH_TARGET.some((p) => targetRel.startsWith(p))) continue;
    const files = candidateFiles(targetRel);
    if (!files.length) { problems.push(`${harnessRel}: 找不到目标模块 ${targetRel}`); continue; }
    const { names } = exportsOf(files[0]);
    for (const raw of clause.split(',')) {
      const t = raw.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0].trim();
      if (!t) continue;
      checked++;
      if (!names.has(t)) problems.push(`${harnessRel}: ${targetRel} 不再导出 ${t}（harness 仍在用）`);
    }
  }

  // 2) 命名空间导入 + unwrap：import * as NS from '...'  →  const alias = unwrap(NS)
  const nsRe = /import\s*\*\s*as\s+([A-Za-z0-9_$]+)\s*from\s*["']([^"']+)["']/g;
  const nsList = [];
  for (const m of src.matchAll(nsRe)) nsList.push({ ns: m[1], spec: m[2] });
  for (const { ns, spec } of nsList) {
    const targetRel = resolveTarget(harnessRel, spec);
    if (!targetRel || !WATCH_TARGET.some((p) => targetRel.startsWith(p))) continue;
    const files = candidateFiles(targetRel);
    if (!files.length) { problems.push(`${harnessRel}: 找不到目标模块 ${targetRel}`); continue; }
    const { names, hasStarReexport } = exportsOf(files[0]);
    if (hasStarReexport) continue; // export * 无法静态确定，不误报

    // harness 里 unwrap(NS) 赋给哪个别名
    const aliasOf = new Map();
    for (const m of src.matchAll(new RegExp(`\\b([A-Za-z0-9_$]+)\\s*(?::[^=]+)?=\\s*unwrap\\(\\s*${ns}\\s*\\)`, 'g'))) {
      aliasOf.set(m[1], ns);
    }
    // 也可能直接写 alias.NS.prop
    const aliases = new Set([...aliasOf.keys(), ns]);
    for (const alias of aliases) {
      for (const m of src.matchAll(new RegExp(`\\b${alias}\\.([A-Za-z0-9_$]+)`, 'g'))) {
        const prop = m[1];
        if (prop === 'default' || BUILTIN_METHODS.has(prop)) continue;
        checked++;
        if (!names.has(prop)) {
          problems.push(`${harnessRel}: ${targetRel} 不再导出 ${prop}（${alias}.${prop} 仍在用）`);
        }
      }
    }
  }
}

if (problems.length) {
  console.error(`[harness-exports] ${problems.length} 处 harness 依赖的导出已消失：`);
  for (const p of [...new Set(problems)].sort()) console.error(`  ${p}`);
  console.error('  被「清死代码」删掉的导出，harness 还在用 —— 请恢复导出，或同步改 harness 与两端原生实现。');
  process.exit(1);
}
console.log(`[harness-exports] 通过（${checked} 处 harness 依赖的导出都在）`);
