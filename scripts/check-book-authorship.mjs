// 作者与背景门禁（JOSHUA 2026-12-24）：圣经自己、耶稣、使徒有明确证据的卷，必须确定地写，不许「教会普遍认为/一般认为/历来认为……写的」。
// 1 对照表 data/book-authorship.json 与和合本逐字一致、且是最新生成；2 导读源（作者/时间/读者）与对照表一致；
// 3 读经页文案、圣经的来历、人物页、章前背景条里不得出现模糊作者句；4 讲古稿（本机主目录，存在才查）卷首开场不得出现。
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const errs = [];
try { execFileSync("node", [path.join(root, "tools/gen-book-authorship.mjs"), "--check"], { stdio: "pipe" }); }
catch (e) { errs.push("对照表不是最新或证据原文与和合本不一致：" + String(e.stderr || e.message).trim().split("\n")[0]); }
const T = JSON.parse(fs.readFileSync(path.join(root, "data/book-authorship.json"), "utf8")).books;
const ids = Object.keys(T);
if (ids.length !== 66) errs.push(`对照表应有 66 卷，现有 ${ids.length}`);
for (const [id, b] of Object.entries(T)) {
  if (!b.ev.length) errs.push(`${id} 没有证据经文`);
  if (b.kind === "anon" && b.short.includes("写的") && !b.short.includes("没有署名") && !b.short.includes("没有写出")) errs.push(`${id} 书上没有署名的卷不能写成「某某写的」`);
}
// 2 导读源
for (const id of ids) {
  const j = JSON.parse(fs.readFileSync(path.join(root, `data/chapter-context/intros/${id}.json`), "utf8"));
  const t = T[id];
  if (j.author !== t.short) errs.push(`${id} 导读作者句与对照表不一致`);
  if (j.date !== t.date) errs.push(`${id} 导读成书背景与对照表不一致`);
  if (j.to !== t.to) errs.push(`${id} 导读读者句与对照表不一致`);
}
// 3 模糊作者句
const VAGUE = /(教会普遍认为|普遍认为|一般认为|历来认为|传统认为|传统上认为|犹太传统认为|据说|相传|有人认为|学者认为|通常认为)[^。；\n]{0,40}(写的|所写|作者|写成|编成|写了|归给|归于)|(写的|所写|作者)[^。；\n]{0,14}(普遍认为|传统认为|相传|据说)|教会普遍认为[，,]?这一卷书|传统上视为|教会历来认为他是/;
const GOD_EQUAL = /神遇见了|耶和华遇见了|遇见了神|神与人相遇|神与祂子民相遇/;
const files = [];
const walk = (d, re) => { for (const n of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, n.name); if (n.isDirectory()) walk(p, re); else if (re.test(n.name)) files.push(p); } };
for (const d of ["data/chapter-context/intros", "data/chapter-context/chapters", "lib/bible/book-guide"]) walk(path.join(root, d), /\.(json|txt|ts|tsx)$/);
for (const f of ["data/read-book-intros.json", "data/read-chapter-context.json", "lib/bible/psalms-guide.ts", "lib/legacy-figure-preview.ts", "data/legacy-figure-preview.json", "data/legacy-figures-mobile.json", "data/read-illustration-people.json", "components/bible/ReadBookGuideSections-origins.tsx"]) files.push(path.join(root, f));
for (const f of files) {
  if (!fs.existsSync(f)) continue;
  const s = fs.readFileSync(f, "utf8");
  const m = s.match(VAGUE);
  if (m) errs.push(`${path.relative(root, f)} 有模糊作者句：「${m[0].slice(0, 40)}」`);
  const g = s.match(GOD_EQUAL);
  if (g) errs.push(`${path.relative(root, f)} 把神放在平等位置：「${g[0]}」`);
}
// 4 讲古稿（只在有主目录的本机查；不进 git）
const SOLO = path.join(process.env.HOME || "", "Desktop/APP/圣经项目/01AskBible/audio/jianggu");
let jg = 0;
for (const [dir, re] of [["solo/草稿", /^[0-9A-Z]+\d+\.txt$/], ["solo/G稿", /\.md$/], ["teochew/全本稿", /\.txt$/]]) {
  const d = path.join(SOLO, dir);
  if (!fs.existsSync(d)) continue;
  for (const n of fs.readdirSync(d)) {
    if (!re.test(n)) continue;
    const s = fs.readFileSync(path.join(d, n), "utf8");
    jg++;
    const m = s.match(VAGUE) || s.match(/教会普遍认为/);
    if (m) errs.push(`讲古稿 ${dir}/${n} 有模糊说法：「${m[0].slice(0, 30)}」`);
    const g = s.match(GOD_EQUAL);
    if (g) errs.push(`讲古稿 ${dir}/${n} 把神放在平等位置：「${g[0]}」`);
  }
}
if (errs.length) { for (const e of errs.slice(0, 60)) console.error("作者与背景门禁：", e); if (errs.length > 60) console.error(`……另有 ${errs.length - 60} 条`); process.exit(1); }
console.log(`作者与背景门禁通过：66 卷对照表、导读、读经页文案${jg ? `、讲古稿 ${jg} 份` : "（本机无讲古稿目录，未查讲古）"}`);
