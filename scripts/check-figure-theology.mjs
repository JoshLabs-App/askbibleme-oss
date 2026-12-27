#!/usr/bin/env node
/**
 * 神学总结审查门禁（事项 141）：data/figure-theology.json。
 * 1 每条结论必须登记出处（信经/公会议/教理问答/公认词典），出处 id 必须在 data/figure-theology-sources.json 里，无出处不收；
 * 2 「教会普遍认为」类（common）要有至少 1 个出处；有分歧的（divergent）至少并列 2 种立场，每种立场各带出处；
 * 3 禁用断语词（唯一正确、异端、必须相信、错误的……）；
 * 4 引用的经文出处真实存在、引号内 4 字以上与和合本一字不差；5 人物编号在对照表里。
 * 登记表里 verified=false 的出处数量会列在输出里：它们是「待人工核对原文」，核完改 true。
 */
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const T = JSON.parse(read("data/figure-theology.json"));
const SRC = JSON.parse(read("data/figure-theology-sources.json")).sources;
const map = JSON.parse(read("data/figure-name-map.json"));
const db = new DatabaseSync(join(root, "data/bible/sqlite/cuv-simp.sqlite"), { readOnly: true });
const verses = db.prepare("SELECT chapter c, verse v, text t FROM verse WHERE book_id = ? AND (chapter * 1000 + verse) BETWEEN ? AND ?");
const bookIds = new Map([...read("lib/bible/scripture-books.ts").matchAll(/bookId: "(\w+)", bookName: "([^"]+)"/g)].map((m) => [m[2], m[1]]));
const norm = (t) => t.replace(/〔[^〕]*〕/g, "").replace(/[^一-鿿]/g, "").replaceAll("甚么", "什么").replace(/(?<!什)么/g, "吗");
const BAN = /唯一正确|唯一的真理|异端|必须相信|才是对的|错误的看法|荒谬|无稽|不容置疑|毫无疑问/;
const bad = [];
let n = 0, div = 0, srcRefs = new Set();
const checkSrc = (list, tag) => {
  if (!Array.isArray(list) || !list.length) { bad.push(`${tag}：没有出处，不收`); return; }
  for (const s of list) { if (!SRC[s.src]) bad.push(`${tag}：出处「${s.src}」没有在登记表里`); else srcRefs.add(s.src); }
};
for (const p of T.people) {
  if (!map.people[p.id]) bad.push(`${p.nameZh}：对照表里没有人物编号 ${p.id}`);
  for (const c of p.conclusions) {
    n++;
    const tag = `${p.nameZh}／${c.id}`;
    const all = [c.textZh, ...(c.positions ?? []).map((x) => x.textZh)].join("");
    if (BAN.test(all)) bad.push(`${tag}：用了断语词`);
    if (c.kind === "common") { if (!/教会(传统)?普遍认为/.test(c.textZh)) bad.push(`${tag}：common 结论须以「教会普遍认为」表述`); checkSrc(c.sources, tag); }
    else if (c.kind === "divergent") {
      div++;
      if ((c.positions ?? []).length < 2) bad.push(`${tag}：有分歧的结论至少并列 2 种立场`);
      for (const [i, x] of (c.positions ?? []).entries()) checkSrc(x.sources, `${tag} 立场${i + 1}（${x.who}）`);
    } else if (c.kind === "direct") {
      // 经文明说的直接陈述：不加「教会普遍认为」，必须有经文出处；信经出处可作附注
      if (/教会(传统)?普遍认为/.test(c.textZh)) bad.push(`${tag}：经文明说的陈述不加「教会普遍认为」`);
      if (!(c.scripture ?? []).length) bad.push(`${tag}：direct 结论须有经文出处`);
      for (const s of c.sources ?? []) if (!SRC[s.src]) bad.push(`${tag}：出处「${s.src}」没有在登记表里`);
    } else if (c.kind === "reference") {
      // 词典说明：只转述公版词典（Easton 1897）原句，不写「教会普遍认为」；原句随条目保存，脚本生成时已核对确在抓到的原文里
      if (!/^圣经词典（Easton）说明：/.test(c.textZh)) bad.push(`${tag}：reference 结论须以「圣经词典（Easton）说明：」开头`);
      checkSrc(c.sources, tag);
      for (const s of c.sources ?? []) if (!s.quote || !s.slug || SRC[s.src]?.kind !== "dictionary") bad.push(`${tag}：词典出处须带原句 quote、条目 slug，且出处登记为词典`);
    } else bad.push(`${tag}：kind 只能是 common / divergent / direct / reference`);
    let text = "";
    for (const r of c.scripture ?? []) {
      const m = r.match(/^(.+?) (\d+):(\d+)(?:-(?:(\d+):)?(\d+))?$/);
      const id = m && bookIds.get(m[1]);
      if (!id) { bad.push(`${tag}：经文出处写法不对「${r}」`); continue; }
      const from = +m[2] * 1000 + +m[3], to = +(m[4] ?? m[2]) * 1000 + +(m[5] ?? m[3]);
      const rows = verses.all(id, from, to);
      if (!rows.length) bad.push(`${tag}：经文出处不存在「${r}」`);
      text += rows.map((x) => x.t).join("");
    }
    for (const [, q] of all.matchAll(/“([^”]{4,})”/g)) if (!norm(text).includes(norm(q))) bad.push(`${tag}：经文引文与和合本不一致「${q}」`);
    if (c.scripture?.length === 0 && c.kind) bad.push(`${tag}：没有经文依据`);
  }
}
if (bad.length) { console.error(`❌ 神学总结审查未通过（${bad.length} 处）：\n  ${bad.join("\n  ")}`); process.exit(1); }
const unverified = [...srcRefs].filter((s) => !SRC[s].verified).length;
console.log(`✅ 神学总结审查通过（${T.people.length} 位、${n} 条结论，其中分歧并列 ${div} 条；用到出处 ${srcRefs.size} 个，其中 ${unverified} 个待人工核对原文）`);
