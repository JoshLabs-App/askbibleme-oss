/**
 * 把共用组件（components/shared/）分发到兄弟仓库（D-392）。
 *
 *   npm run shared:sync -- [--target 看到] [--into <工作目录>]   只写入副本
 *   npm run shared:publish -- [--target 看到]                    临时工作目录里写入 → 过门禁 → 推 main → 上线
 */
import { execFileSync, execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { renderCatalogColorsCss, renderCatalogDataTs } from "./shared-ui/bible-catalog-export";

type Target = {
  name: string;
  repo: string;
  components: Record<string, string>;
  verifier: string;
  check: string;
  release: string;
  /** 深色跟系统走（没有显式 data-theme 时看 prefers-color-scheme） */
  systemDark?: boolean;
};

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SHARED = join(ROOT, "components/shared");
const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
// 在 worktree 里跑也要按主目录找兄弟仓库
const MAIN = dirname(git(ROOT, "rev-parse", "--path-format=absolute", "--git-common-dir"));

/** 临时工作目录里借用主目录已装好的依赖 */
const MODULE_DIRS = ["node_modules", "kernel/node_modules"];

/** 每个共用组件分发哪些文件：原样复制的 + 由寻到真源生成的 */
const EXPORTS: Record<string, (target: Target) => Record<string, string>> = {
  "bible-catalog": (target) => ({
    "bible-catalog.ts": readFileSync(join(SHARED, "bible-catalog/bible-catalog.ts"), "utf8"),
    "bible-catalog-labels.ts": readFileSync(join(SHARED, "bible-catalog/bible-catalog-labels.ts"), "utf8"),
    "bible-catalog.css": readFileSync(join(SHARED, "bible-catalog/bible-catalog.css"), "utf8"),
    "bible-catalog-data.ts": renderCatalogDataTs(),
    "bible-catalog-colors.css": renderCatalogColorsCss(target.systemDark),
  }),
  "email-login": () => ({ "email-login.ts": readFileSync(join(SHARED, "email-login/email-login.ts"), "utf8") }),
};

function writeInto(target: Target, checkout: string): void {
  for (const [component, rel] of Object.entries(target.components)) {
    const build = EXPORTS[component];
    if (!build) throw new Error(`没有名为 ${component} 的共用组件`);
    const dir = join(checkout, rel);
    const files = build(target);
    mkdirSync(dir, { recursive: true });
    for (const old of readdirSync(dir)) if (!(old in files)) rmSync(join(dir, old));
    const hashes: Record<string, string> = {};
    for (const [name, text] of Object.entries(files)) {
      writeFileSync(join(dir, name), text);
      hashes[name] = createHash("sha256").update(text).digest("hex");
    }
    const lock = { _说明: "01AskBible `npm run shared:sync` 写入，不要手改", files: hashes };
    writeFileSync(join(dir, "shared.lock.json"), `${JSON.stringify(lock, null, 2)}\n`);
  }
  writeFileSync(join(checkout, target.verifier), readFileSync(join(SHARED, "check-shared-ui.mjs"), "utf8"));
  console.log(`[shared] ${target.name}：已写入 ${checkout}`);
}

function publish(target: Target): void {
  const repo = resolve(MAIN, target.repo);
  if (git(ROOT, "status", "--porcelain", "--", "components/shared")) throw new Error("components/shared 有没提交的改动，先提交再发布");
  git(repo, "fetch", "-q", "origin", "main");
  const dir = join(repo, ".worktrees", `shared-publish-${Date.now()}`);
  git(repo, "worktree", "add", "-q", "--detach", dir, "origin/main");
  try {
    for (const rel of MODULE_DIRS) if (existsSync(join(repo, rel))) symlinkSync(join(repo, rel), join(dir, rel));
    writeInto(target, dir);
    const paths = [...Object.values(target.components), target.verifier];
    git(dir, "add", "--", ...paths);
    if (!git(dir, "diff", "--cached", "--name-only")) {
      console.log(`[shared] ${target.name}：已是最新，不用发`);
      return;
    }
    execSync(target.check, { cwd: dir, stdio: "inherit" });
    const source = git(ROOT, "log", "-1", "--format=%h", "--", "components/shared");
    git(dir, "commit", "-q", "-m", `chore(shared): 同步共用组件（01AskBible ${source}）`, "--", ...paths);
    git(dir, "push", "-q", "origin", "HEAD:main");
    execSync(target.release, { cwd: dir, stdio: "inherit" });
    console.log(`[shared] ${target.name}：已推 main 并触发上线 ${git(dir, "rev-parse", "--short", "HEAD")}`);
  } finally {
    for (const rel of MODULE_DIRS) rmSync(join(dir, rel), { force: true });
    git(repo, "worktree", "remove", "--force", dir);
  }
}

const args = process.argv.slice(2);
const value = (flag: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
const { targets } = JSON.parse(readFileSync(join(SHARED, "targets.json"), "utf8")) as { targets: Target[] };
const only = value("--target");
const picked = targets.filter((t) => !only || t.name === only);
if (!picked.length) throw new Error(`targets.json 里没有「${only}」`);
const into = value("--into");
if (into && picked.length > 1) throw new Error("--into 只能配一个 --target");

for (const target of picked) {
  if (args.includes("--publish")) publish(target);
  else writeInto(target, into ? resolve(into) : resolve(MAIN, target.repo));
}
