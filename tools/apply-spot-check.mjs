#!/usr/bin/env node
/** 采纳抽查结果：node tools/apply-spot-check.mjs intros|chapters  （词条见 patch-spot-words.mjs） */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const D = path.join(ROOT, "data/spot-check");
const kind = process.argv[2];
const res = JSON.parse(fs.readFileSync(path.join(D, `results-${kind}.json`), "utf8"));
const applied = path.join(D, `applied-${kind}.json`);
const done = fs.existsSync(applied) ? JSON.parse(fs.readFileSync(applied, "utf8")) : {};
const skipped = [];
const strip = (s) => s.replace(/[（(]?仅供参考[）)]?[，。]?/g, "");
if (kind === "intros") {
  for (const [key, r] of Object.entries(res)) {
    if (r.verdict === "ok" || done[key]) continue;
    const b = key.split(".")[0]; const f = path.join(ROOT, `data/chapter-context/intros/${b}.json`);
    const old = JSON.parse(fs.readFileSync(f, "utf8"));
    let nw;
    try { nw = typeof r.fixed === "string" ? JSON.parse(r.fixed) : r.fixed; } catch { nw = null; }
    if (r.verdict === "downgrade" && !nw) nw = { ...old, conf: "C" };
    if (!nw || !["author", "to", "bg", "theme", "date", "conf"].every((k) => typeof nw[k] === "string" && nw[k])) { skipped.push(key); continue; }
    for (const k of ["author", "to", "bg", "theme", "date"]) nw[k] = strip(nw[k]);
    if (r.verdict !== "ok" && r.issue.match(/没有共识|无共识|不是学界通说|没有统一的通说|不能称作|不能叫「?通说/) && nw.conf === "A") nw.conf = "B";
    fs.writeFileSync(f, JSON.stringify(nw));
    done[key] = { old, new: nw };
  }
} else {
  for (const [key, r] of Object.entries(res)) {
    if (r.verdict === "ok" || done[key]) continue;
    const [b, ch] = key.split("."); const f = path.join(ROOT, `data/chapter-context/chapters/${b}.txt`);
    const lines = fs.readFileSync(f, "utf8").split("\n");
    const i = lines.findIndex((l) => l.startsWith(`${ch}|`)); if (i < 0) continue;
    const [c, conf, ...t] = lines[i].split("|");
    if (r.verdict === "drop") { skipped.push(key + "(drop)"); continue; }
    let text = r.verdict === "downgrade" ? t.join("|") : strip((r.fixed ?? "").trim());
    let nc = r.verdict === "downgrade" ? "C" : conf;
    if (!text || [...text].length > 100) { skipped.push(key); continue; }
    lines[i] = `${c}|${nc}|${text}`;
    fs.writeFileSync(f, lines.join("\n"));
    done[key] = { old: t.join("|"), oldConf: conf, new: text, newConf: nc };
  }
}
fs.writeFileSync(applied, JSON.stringify(done, null, 1));
console.log(kind, "已采纳", Object.keys(done).length, "未能自动采纳", skipped.length, skipped.join(" "));
