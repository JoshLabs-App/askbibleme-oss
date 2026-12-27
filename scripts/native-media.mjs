#!/usr/bin/env node
// 原生安装包内置素材（首页场景视频 / 海报、内置音乐，约 170MB，不入 git）在云端打包时从 R2 取。
//   Mac 上（素材有变时跑一次）：node scripts/native-media.mjs upload
//       把安卓 assets/nature、assets/music 与 iOS Resources/nature、Resources/track-*.mp3 各打成一个 tar，
//       传到 R2 askbible-media/native-media/，并写 native-media/<平台>-latest.json（含 sha256）。
//   云端打包前：node scripts/native-media.mjs fetch android|ios
//       从 https://media.askbible.me/native-media/<平台>-latest.json 找到 tar，下载、核 sha256、解到原位。
// 素材本来就公开播放，放在公开的 media 域名下没问题；签名证书、密钥绝不走这里。
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_BASE = 'https://media.askbible.me';
const BUCKET = 'askbible-media';
const PREFIX = 'native-media';
// 每个平台要带上的路径（相对仓库根）；目录整目录，带 * 的按文件名匹配
const SETS = {
  android: ['apps/askbible-android/app/src/main/assets/nature', 'apps/askbible-android/app/src/main/assets/music'],
  ios: ['apps/askbible-ios/AskBible/Resources/nature', 'apps/askbible-ios/AskBible/Resources/track-*.mp3'],
};

function expand(spec) {
  if (!spec.includes('*')) return existsSync(path.join(ROOT, spec)) ? [spec] : [];
  const dir = path.dirname(spec);
  const re = new RegExp('^' + path.basename(spec).replace(/[.]/g, '\\.').replace(/\*/g, '.*') + '$');
  return readdirSync(path.join(ROOT, dir)).filter((f) => re.test(f)).map((f) => `${dir}/${f}`).sort();
}
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

async function upload() {
  const tmp = mkdtempSync(path.join(tmpdir(), 'native-media-'));
  for (const [platform, specs] of Object.entries(SETS)) {
    const paths = specs.flatMap(expand);
    if (!paths.length) throw new Error(`${platform}：本机没有素材（${specs.join('、')}），先在 Mac 上把素材放回原位`);
    const tar = path.join(tmp, `${platform}.tar`);
    execFileSync('tar', ['-cf', tar, ...paths], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, COPYFILE_DISABLE: '1' } });
    const hash = sha256(tar);
    const key = `${PREFIX}/${platform}-${hash.slice(0, 16)}.tar`;
    const bytes = statSync(tar).size;
    console.log(`${platform}：${paths.length} 项，${(bytes / 1048576).toFixed(1)} MB → ${key}`);
    execFileSync('npx', ['wrangler', 'r2', 'object', 'put', `${BUCKET}/${key}`, '--file', tar, '--content-type', 'application/x-tar', '--remote'], { cwd: ROOT, stdio: 'inherit' });
    const pointer = path.join(tmp, `${platform}-latest.json`);
    writeFileSync(pointer, JSON.stringify({ key, sha256: hash, bytes, paths, uploadedAt: new Date().toISOString() }, null, 2) + '\n');
    execFileSync('npx', ['wrangler', 'r2', 'object', 'put', `${BUCKET}/${PREFIX}/${platform}-latest.json`, '--file', pointer, '--content-type', 'application/json', '--cache-control', 'no-cache', '--remote'], { cwd: ROOT, stdio: 'inherit' });
  }
  console.log('已上传。云端打包会用这一份。');
}

async function fetchSet(platform) {
  if (!SETS[platform]) throw new Error('用法：fetch android|ios');
  const res = await fetch(`${PUBLIC_BASE}/${PREFIX}/${platform}-latest.json`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`取不到 ${platform}-latest.json（HTTP ${res.status}）：先在 Mac 上跑 node scripts/native-media.mjs upload`);
  const meta = await res.json();
  const tarRes = await fetch(`${PUBLIC_BASE}/${meta.key}`);
  if (!tarRes.ok) throw new Error(`下载 ${meta.key} 失败（HTTP ${tarRes.status}）`);
  const tmp = mkdtempSync(path.join(tmpdir(), 'native-media-'));
  const tar = path.join(tmp, `${platform}.tar`);
  writeFileSync(tar, Buffer.from(await tarRes.arrayBuffer()));
  const got = sha256(tar);
  if (got !== meta.sha256) throw new Error(`${meta.key} 校验不符：${got} ≠ ${meta.sha256}`);
  execFileSync('tar', ['-xf', tar], { cwd: ROOT, stdio: 'inherit' });
  console.log(`${platform} 内置素材已就位：${meta.paths.length} 项，${(meta.bytes / 1048576).toFixed(1)} MB（${meta.uploadedAt}）`);
}

const [cmd, platform] = process.argv.slice(2);
try {
  if (cmd === 'upload') await upload();
  else if (cmd === 'fetch') await fetchSet(platform);
  else { console.error('用法：node scripts/native-media.mjs upload | fetch android|ios'); process.exit(2); }
} catch (e) { console.error(`❌ ${e.message}`); process.exit(1); }
