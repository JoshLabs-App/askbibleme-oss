#!/usr/bin/env node
/**
 * 故事版圣经上传（D-528）：把 chapters.json 里的成品传到 R2 `story-bible/`，最后换掉目录 index.json。
 * 目录一换，网页和 App 当场能听到新章，不用发版。
 *   node tools/story-bible/publish.mjs          上传缺的章并更新目录
 *   node tools/story-bible/publish.mjs --dry    只看要传什么
 * 同时传这一章的文字稿（docs/story-scripts 的讲稿＋录音时间表），网页上能打开看。
 * 潮语录音（D-535）在 teochew.json，只记哪一章、哪个文件；标题一律用 chapters.json 里普通话那一章的，
 * 同一份故事版、两个语言版本。成品在 audio/jianggu/teochew/，文字稿直接由录音时间表生成。
 * 目录是合并着改的（12-19）：先读线上最新的 index.json，只换掉 / 加上本机清单里的章，写完再读回来核对；
 * 线上有而本机清单里没有的条目一律保留，不删。两台 WIN 录完自己上线（audio/jianggu/solo/win/line/upload.mjs），
 * 代码仓库的 chapters.json 是事后留底，会落后几分钟；整个重写目录会把它们刚上线的章冲掉。
 * 线上那一条的时长和文字稿都和本机一样，就算同一版，沿用线上的文件，不再传（不同机器挪索引后的指纹会差一点）。
 * 文件名带内容指纹：重录一章就是新文件名，不会听到缓存的旧版。成品在 audio/jianggu/solo/（不进 git）。
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildScript, buildTeochewScript } from "./script.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const audioRoot = path.join(root, "audio/jianggu");
const scriptDir = path.join(root, "docs/story-scripts");
const base = "https://media.askbible.me/story-bible";
const dry = process.argv.includes("--dry");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "story-bible-"));

const hash8 = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex").slice(0, 8);
const FOREVER = "public, max-age=31536000, immutable";

function put(key, file, type, cache) {
  const net = path.join(os.homedir(), "bin/cf-wrangler-net.mjs");
  const env = { ...process.env, WRANGLER_SEND_METRICS: "false" };
  if (fs.existsSync(net)) env.NODE_OPTIONS = `--import=file://${net} --no-network-family-autoselection`;
  const args = ["wrangler", "r2", "object", "put", `askbible-media/story-bible/${key}`, "--file", file, "--content-type", type, "--cache-control", cache, "--remote"];
  for (let n = 1; ; n += 1) {
    try {
      execFileSync("npx", args, { cwd: root, env, stdio: ["ignore", "ignore", "inherit"], timeout: 480_000 });
      return;
    } catch (err) {
      if (n >= 3) throw err;
    }
  }
}

try {
  const read = (name) => JSON.parse(fs.readFileSync(path.join(here, name), "utf8"));
  const mandarin = read("chapters.json");
  const titleOf = new Map(mandarin.map((c) => [`${c.book}-${c.chapter}`, c.title]));
  const teochewList = read("teochew.json").map((c) => {
    const title = titleOf.get(`${c.book}-${c.chapter}`);
    if (!title) throw new Error(`潮语 ${c.book} ${c.chapter} 在 chapters.json 里没有普通话那一章，先录普通话`);
    return { ...c, title, teochew: true };
  });
  const list = [...mandarin, ...teochewList];
  const chapters = [];
  const teochews = [];
  const same = (a, b) => a.book === b.book && a.chapter === b.chapter;
  const fetchIndex = async () => {
    const got = await (await fetch(`${base}/index.json?v=${Date.now()}`)).json();
    if (!Array.isArray(got.chapters) || !Array.isArray(got.teochew) || got.chapters.length < 20) throw new Error("线上目录读出来不对，不敢改");
    return got;
  };
  // 线上目录 + 本机这一批 → 合并后的目录：本机有的换掉或插到同一卷里章号比它小的最后一条后面，线上独有的原样留着
  const merge = (online, mine) => {
    const out = online.slice();
    for (const m of mine) {
      const at = out.findIndex((x) => same(x, m));
      if (at >= 0) { out[at] = m; continue; }
      let p = -1;
      out.forEach((x, i) => { if (x.book === m.book && x.chapter < m.chapter) p = i; });
      if (p < 0) p = out.findLastIndex((x) => x.book === m.book);
      out.splice(p < 0 ? out.length : p + 1, 0, m);
    }
    return out;
  };
  const before = await fetchIndex();
  for (const { book, chapter, title, src, teochew } of list) {
    const audioDir = path.join(audioRoot, teochew ? "teochew" : "solo");
    const name = `${book}-${chapter}${teochew ? "-teochew" : ""}`;
    const out = path.join(tmp, `${name}.m4a`);
    // 把索引挪到文件开头，手机边下边播不用等整段
    execFileSync("ffmpeg", ["-y", "-v", "error", "-i", path.join(audioDir, src), "-c", "copy", "-map_metadata", "-1", "-movflags", "+faststart", out]);
    const sec = Math.round(Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out], { encoding: "utf8" })));
    if (!(sec > 30)) throw new Error(`${src} 时长不对：${sec}`);
    const file = `${name}-${hash8(out)}.m4a`;
    const cues = JSON.parse(fs.readFileSync(path.join(audioDir, src.replace(/\.m4a$/, "_cues.json")), "utf8"));
    const scriptOut = path.join(tmp, `${name}.json`);
    let script;
    if (teochew) script = buildTeochewScript(cues, title);
    else {
      const md = fs.readdirSync(scriptDir).find((f) => f.startsWith(`${book}${chapter}-`) || (f.startsWith(`${book}-`) && chapter === 1));
      script = buildScript(fs.readFileSync(path.join(scriptDir, md), "utf8"), cues, title);
    }
    fs.writeFileSync(scriptOut, JSON.stringify(script));
    const text = `${name}-${hash8(scriptOut)}.json`;
    const on = (teochew ? before.teochew : before.chapters).find((x) => same(x, { book, chapter }));
    if (on && on.sec === sec && on.text === text && on.title === title) {   // 线上已是这一版（可能是另一台机器传的）
      console.log(`已在线  ${on.file}  ${title}  ${sec} 秒`);
      (teochew ? teochews : chapters).push(on);
      continue;
    }
    for (const [key, local, type] of [[file, out, "audio/mp4"], [text, scriptOut, "application/json; charset=utf-8"]]) {
      const live = (await fetch(`${base}/${key}`, { method: "HEAD" })).ok;
      console.log(`${live ? "已在线" : "要上传"}  ${key}  ${title}  ${sec} 秒`);
      if (!live && !dry) put(key, local, type, FOREVER);
    }
    (teochew ? teochews : chapters).push({ book, chapter, title, sec, file, text });
  }
  if (!dry) {
    for (const key of [...chapters, ...teochews].flatMap((c) => [c.file, c.text])) {
      const r = await fetch(`${base}/${key}?v=${Date.now()}`, { method: "HEAD" });
      if (!r.ok) throw new Error(`${key} 传完取不到：${r.status}`);
    }
    const index = path.join(tmp, "index.json");
    for (let n = 1; ; n++) {
      const online = await fetchIndex();   // 上传要几分钟，写之前再读一次最新的
      const want = { chapters: merge(online.chapters, chapters), teochew: merge(online.teochew, teochews) };
      if (want.chapters.length < online.chapters.length || want.teochew.length < online.teochew.length) throw new Error("合并后条目变少了，不写");
      if (JSON.stringify(want) !== JSON.stringify(online)) {
        fs.writeFileSync(index, JSON.stringify(want));
        put("index.json", index, "application/json; charset=utf-8", "public, max-age=300");
      }
      await new Promise((r) => setTimeout(r, 4000));
      const got = await fetchIndex();
      const kept = [...chapters.map((c) => got.chapters.find((x) => same(x, c))), ...teochews.map((c) => got.teochew.find((x) => same(x, c)))];
      const mineOk = [...chapters, ...teochews].every((c, i) => JSON.stringify(kept[i]) === JSON.stringify(c));
      if (mineOk && got.chapters.length >= online.chapters.length && got.teochew.length >= online.teochew.length) {
        console.log(`目录已更新，故事版 ${got.chapters.length} 章，其中 ${got.teochew.length} 章有潮语（本机清单 ${chapters.length} 章，线上独有的 ${got.chapters.length - chapters.length} 章原样保留）`);
        break;
      }
      if (n >= 4) throw new Error("线上目录和本机不一致（写了 4 次都被别的机器盖掉或没生效）");
    }
  } else {
    const want = { chapters: merge(before.chapters, chapters), teochew: merge(before.teochew, teochews) };
    console.log(`试算：线上 ${before.chapters.length} 章 / 潮语 ${before.teochew.length}，合并后 ${want.chapters.length} 章 / 潮语 ${want.teochew.length}，${JSON.stringify(want) === JSON.stringify(before) ? "目录不用改" : "目录会改"}`);
    if (want.chapters.length < before.chapters.length || want.teochew.length < before.teochew.length) throw new Error("合并后条目变少了");
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
