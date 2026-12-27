// 从和合本取证据原文，生成 data/book-authorship.json。用法：node tools/gen-book-authorship.mjs [--check]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { SRC } from "./book-authorship-src.mjs";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const db = new DatabaseSync(path.join(root, "data/bible/sqlite/cuv-simp.sqlite"), { readOnly: true });
const ABB = {创:"GEN",出:"EXO",利:"LEV",民:"NUM",申:"DEU",书:"JOS",士:"JDG",得:"RUT",撒上:"1SA",撒下:"2SA",王上:"1KI",王下:"2KI",代上:"1CH",代下:"2CH",拉:"EZR",尼:"NEH",斯:"EST",伯:"JOB",诗:"PSA",箴:"PRO",传:"ECC",歌:"SNG",赛:"ISA",耶:"JER",哀:"LAM",结:"EZK",但:"DAN",何:"HOS",珥:"JOL",摩:"AMO",俄:"OBA",拿:"JON",弥:"MIC",鸿:"NAM",哈:"HAB",番:"ZEP",该:"HAG",亚:"ZEC",玛:"MAL",太:"MAT",可:"MRK",路:"LUK",约:"JHN",徒:"ACT",罗:"ROM",林前:"1CO",林后:"2CO",加:"GAL",弗:"EPH",腓:"PHP",西:"COL",帖前:"1TH",帖后:"2TH",提前:"1TI",提后:"2TI",多:"TIT",门:"PHM",来:"HEB",雅:"JAS",彼前:"1PE",彼后:"2PE",约壹:"1JN",约贰:"2JN",约叁:"3JN",犹:"JUD",启:"REV"};
const q = db.prepare("select text from verse where book_id=? and chapter=? and verse=?");
const out = {}; const errs = [];
for (const [id, name, kind, author, evs, short, line, date, to] of SRC) {
  const ev = [];
  for (const [ref, k] of evs) {
    const m = ref.match(/^(\S+) (\d+):(\d+)(?:-(\d+))?$/);
    const b = m && ABB[m[1]];
    if (!b) { errs.push(`${id} 书卷缩写无法识别 ${ref}`); continue; }
    const v1 = +m[3], v2 = m[4] ? +m[4] : v1; let text = "";
    for (let v = v1; v <= v2; v++) { const r = q.get(b, +m[2], v); text += r ? r.text : ""; }
    if (!text) errs.push(`${id} ${ref} 查不到经文`);
    else if (!text.includes(k)) errs.push(`${id} ${ref} 里没有「${k}」：${text}`);
    ev.push({ ref, k, text });
  }
  out[id] = { name, kind, author, ev, short, line, date, to };
}
if (errs.length) { for (const e of errs) console.error("错误：", e); process.exit(1); }
const s = JSON.stringify({ v: 1, note: "66 卷作者与背景对照表；证据原文取自和合本（cuv-simp）；源 tools/book-authorship-src.mjs", books: out }, null, 1) + "\n";
const f = path.join(root, "data/book-authorship.json");
if (process.argv.includes("--check")) { if (!fs.existsSync(f) || fs.readFileSync(f, "utf8") !== s) { console.error("data/book-authorship.json 不是最新，先跑 node tools/gen-book-authorship.mjs"); process.exit(1); } }
else fs.writeFileSync(f, s);
console.log(`作者对照表 ${Object.keys(out).length} 卷`);
