#!/usr/bin/env node
// 防旧盖新（D-539）：线上正在跑的提交必须在本次提交的历史里，否则本次发布会把别人刚上线的内容盖掉。
// 用法：node scripts/check-not-older.mjs --repo <仓库> --sha <本次提交> [--live <提交，测试用>]
import { spawnSync } from "node:child_process";

const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : "");
const repo = arg("--repo") || ".";
const sha = arg("--sha");
const git = (...a) => spawnSync("git", ["-C", repo, ...a], { encoding: "utf8" });

let live = arg("--live");
for (let i = 0; !live && i < 3; i++) {
  try {
    const res = await fetch(`https://xd.askbible.me/api/app-build?t=${Date.now()}`, { signal: AbortSignal.timeout(15000) });
    live = String((await res.json()).id || "");
  } catch {
    /* 再试 */
  }
}
if (!live) {
  console.log("[防旧盖新] 读不到线上版本（站点可能挂了），放行，好让修复能发上去");
  process.exit(0);
}
// 云端只检出最新一版，先补历史才比得出先后
if (git("rev-parse", "--is-shallow-repository").stdout.trim() === "true") git("fetch", "-q", "--deepen=300", "origin", sha);
if (git("cat-file", "-e", `${live}^{commit}`).status !== 0) git("fetch", "-q", "origin", live);
if (git("merge-base", "--is-ancestor", live, sha).status === 0) {
  console.log(`[防旧盖新] ✅ 线上 ${live.slice(0, 7)} 在本次 ${sha.slice(0, 7)} 的历史里`);
  process.exit(0);
}
console.error(`❌ [防旧盖新] 线上已是 ${live.slice(0, 7)}，比本次 ${sha.slice(0, 7)} 新或不在同一条线上。正式站没动；合并最新 main 后重新 npm run ship。`);
process.exit(1);
