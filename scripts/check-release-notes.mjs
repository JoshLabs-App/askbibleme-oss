#!/usr/bin/env node
// 更新说明门禁（JOSHUA 2026-12-13「探索页最下面要有更新说明……每次有更新，打开时有一个不打扰的提示」）。
// 数据唯一来源 lib/explore/release-notes.json（探索页底部「更新说明」+ 新版轻提示都读它）。
//
// 用法：
//   node scripts/check-release-notes.mjs                 只校验格式（发布脚本与 npm run check 里跑，不过就拦）
//   node scripts/check-release-notes.mjs --pr-base <ref> 另外提醒：这次改了用户看得见的代码却没写更新说明
//                                                         （合并请求预检里跑，只出黄色提醒、不拦，纯内部改动可以不写）
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const NOTES_PATH = 'lib/explore/release-notes.json';
const errors = [];

let data;
try {
  data = JSON.parse(readFileSync(join(ROOT, NOTES_PATH), 'utf8'));
} catch (e) {
  console.error(`❌ ${NOTES_PATH} 读不出来或不是合法 JSON：${e.message}`);
  process.exit(1);
}

// 写给用户看，内部编号 / 文件名 / 合并请求号不该出现
const INTERNAL_RE = /\b[DOU]-\d{2,}\b|#\d+|\b(?:lib|components|kernel|scripts|apps|workers)\/|\.(?:tsx?|mjs|css|json)\b/;
const isText = (t) => t && typeof t === 'object' && typeof t.zh === 'string' && t.zh.trim() !== '' && (t.en === undefined || (typeof t.en === 'string' && t.en.trim() !== ''));

const entries = Array.isArray(data?.entries) ? data.entries : null;
if (!entries || entries.length === 0) errors.push('entries 必须是非空数组');

// 允许比今天（多伦多时间）晚一天，防止时区差；更晚的日期多半写错了
const tomorrow = new Date(Date.now() + 36 * 3600 * 1000).toISOString().slice(0, 10);
let prev = null;
for (const [i, e] of (entries ?? []).entries()) {
  const where = `entries[${i}]${e?.date ? `（${e.date}）` : ''}`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e?.date ?? '') || Number.isNaN(Date.parse(e.date))) {
    errors.push(`${where} date 要写成 YYYY-MM-DD`);
    continue;
  }
  if (e.date > tomorrow) errors.push(`${where} 日期在未来`);
  if (prev && e.date >= prev) errors.push(`${where} 要按日期从新到旧排，且同一天只写一条（${prev} 后面不能是 ${e.date}）`);
  prev = e.date;
  if (!isText(e.title)) errors.push(`${where} title 要有 zh（en 可选，写了就别空着）`);
  if (!Array.isArray(e.items) || e.items.length === 0) errors.push(`${where} items 至少一条`);
  for (const [j, it] of (e.items ?? []).entries()) {
    if (!isText(it)) errors.push(`${where} items[${j}] 要有 zh（en 可选，写了就别空着）`);
    // 2026-12-18 JOSHUA 选「原位折叠」：每条一句话，30 字左右，超 32 字就拦
    else if ([...it.zh.trim()].length > 32) errors.push(`${where} items[${j}] 太长（${[...it.zh.trim()].length} 字），压到 30 字以内：「${it.zh}」`);
  }
  for (const t of [e.title, ...(e.items ?? [])]) {
    for (const s of [t?.zh, t?.en]) {
      if (typeof s === 'string' && INTERNAL_RE.test(s)) errors.push(`${where} 有内部编号或文件名，写成用户听得懂的话：「${s}」`);
    }
  }
}

if (errors.length) {
  console.error(`❌ 更新说明 ${NOTES_PATH} 没过：`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(`✓ 更新说明 ${entries.length} 条，最新 ${entries[0].date}`);

// ── 合并请求提醒：改了用户看得见的代码，最好在更新说明里写一句 ──
const baseIdx = process.argv.indexOf('--pr-base');
if (baseIdx > 0) {
  const base = process.argv[baseIdx + 1];
  let changed = [];
  try {
    changed = execFileSync('git', ['diff', '--name-only', base, 'HEAD'], { cwd: ROOT, encoding: 'utf8' })
      .split('\n')
      .filter(Boolean);
  } catch (e) {
    console.log(`（比对 ${base} 失败，跳过更新说明提醒：${e.message.split('\n')[0]}）`);
    process.exit(0);
  }
  const USER_FACING = /^(app|components|hooks|store|kernel\/src|lib|data)\//;
  const TEST = /(__tests__|\.test\.|\.spec\.)/;
  const userFacing = changed.filter((f) => USER_FACING.test(f) && !TEST.test(f));
  if (userFacing.length && !changed.includes(NOTES_PATH)) {
    const msg = `这次改了 ${userFacing.length} 个用户看得见的文件，但没在 ${NOTES_PATH} 写更新说明。用户能感觉到的改动请在最前面加一条（当天已有就往 items 里加）；纯内部改动可以忽略。`;
    console.log(process.env.GITHUB_ACTIONS ? `::warning file=${NOTES_PATH}::${msg}` : `⚠ ${msg}`);
  }
}
