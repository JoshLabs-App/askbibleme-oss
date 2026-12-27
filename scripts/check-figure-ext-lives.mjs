#!/usr/bin/env node
/**
 * 扩展人物（有叙事的人）生平审查门禁（事项 141）：data/figure-ext-lives.json（可用 EXT_FILE 指向别的文件）每段所述事实逐条对回所引的和合本经文。
 * 1 出处真实存在；2 引号里 4 字以上的话与和合本一字不差；3 段落里的数字（岁数、年数、银价…）必须出现在所引经文；
 * 4 段落里出现的人名必须出现在所引经文（本人及同名组标签除外），防止编出经文没有的亲属、关系；
 * 5 段落用字与所引经文的二字词重合度 ≥ 阈值（防止凭空情节）；6 带「一般认为」的是学者推断，须单独成句标明，其余句子照样检查；
 * 7 每位人物必须在对照表 data/figure-name-map.json 里有对应编号。
 * 经文没说清的，写「经文没有说明」，这类句子不查重合度。任何一条不过，退出码 1。
 */
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(resolve(root, p), "utf8");
const lives = JSON.parse(read(process.env.EXT_FILE ?? "data/figure-ext-lives.json")).lives;
const mainIds = new Set(JSON.parse(read("data/figure-lives.json")).lives.map((l) => l.id));
const skel = new Map(JSON.parse(read("data/figure-cards-skeleton.json")).cards.map((c) => [c.id, c]));
const map = JSON.parse(read("data/figure-name-map.json"));
const db = new DatabaseSync(join(root, "data/bible/sqlite/cuv-simp.sqlite"), { readOnly: true });
const verses = db.prepare("SELECT chapter c, verse v, text t FROM verse WHERE book_id = ? AND (chapter * 1000 + verse) BETWEEN ? AND ? ORDER BY chapter, verse");
const bookIds = new Map([...read("lib/bible/scripture-books.ts").matchAll(/bookId: "(\w+)", bookName: "([^"]+)"/g)].map((m) => [m[2], m[1]]));
const norm = (t) => t.replace(/〔[^〕]*〕/g, "").replace(/[^一-鿿]/g, "").replaceAll("甚么", "什么").replace(/(?<!什)么/g, "吗").replaceAll("那里", "哪里");
const COVER = Number(process.env.LIVES_COVER ?? 0.5);
const lexicon = [...new Set(Object.values(map.people).flatMap((p) => [p.cuvName, p.nameZh].filter((n) => n && n.length >= 2 && !/[（）]/.test(n))))].sort((a, b) => b.length - a.length);
// 不是人名的常用字串（避免把「以色列人」「犹太人」之类当人名）
const NOT_NAME = new Set(["以色列", "耶和华", "神国", "犹太", "埃及", "以东", "亚伯尼歌", "迦南", "抹大拉", "法利赛", "基督"]);
const bad = [];
{ const seen = new Set(); for (const l of lives) { if (seen.has(l.id)) bad.push(`${l.nameZh}：编号重复`); seen.add(l.id); } }
let paras = 0, quotes = 0, nums = 0;

const parseRef = (r) => {
  const m = r.match(/^(.+?) (\d+):(\d+)(?:-(?:(\d+):)?(\d+))?$/);
  if (!m) return null;
  return { book: m[1], bookId: bookIds.get(m[1]), from: +m[2] * 1000 + +m[3], to: +(m[4] ?? m[2]) * 1000 + +(m[5] ?? m[3]), label: r };
};
for (const life of lives) {
  const where = `${life.nameZh}`;
  if (mainIds.has(life.id)) bad.push(`${where}：已在 figure-lives.json，不得重复`);
  if (!skel.get(life.id)?.publishable) bad.push(`${where}：骨架里不是「可上线」，不收`);
  if (life.paras.length < 3) bad.push(`${where}：不足 3 段，不收`);
  if (!map.people[life.id]) bad.push(`${where}：对照表里没有人物编号 ${life.id}`);
  const own = new Set([life.nameZh, map.people[life.id]?.cuvName, map.people[life.id]?.nameZh, ...(map.people[life.id]?.altZh ?? [])].filter(Boolean));
  const ownText = [...own].join("|");
  let prev = null;
  life.paras.forEach((p, i) => {
    paras++;
    const tag = `${where} 第${i + 1}段`;
    let text = "";
    for (const r of p.refs) {
      const ref = parseRef(r);
      if (!ref?.bookId) { bad.push(`${tag}：出处写法不对「${r}」`); continue; }
      const rows = verses.all(ref.bookId, ref.from, ref.to);
      const has = (n) => rows.some((x) => x.c * 1000 + x.v === n);
      if (!has(ref.from) || !has(ref.to)) bad.push(`${tag}：出处不存在「${r}」`);
      text += rows.map((x) => x.t).join("");
      if (prev && prev.bookId === ref.bookId && ref.from < prev.from && i > 0 && p.refs.length === 1 && !/经文没有说明/.test(p.text)) bad.push(`${tag}：同一卷内没有按经文先后排「${r}」`);
      prev = ref;
    }
    const nt = norm(text);
    for (const [, q] of p.text.matchAll(/“([^”]{4,})”/g)) { quotes++; if (!nt.includes(norm(q))) bad.push(`${tag}：引文与所引经文不一致「${q}」`); }
    const plain = p.text.replace(/（见 disputes）/g, "").replace(/“[^”]*”/g, "");
    for (const [n] of plain.matchAll(/[一二三四五六七八九十百千两]+(?:岁|年|天|日|昼夜|舍客勒|个|次|位)|\d+/g)) {
      nums++;
      const bare = n.replace(/(岁|年|天|日|昼夜|舍客勒|个|次|位)$/, "");
      if (!text.includes(n) && !text.includes(bare) && !/^[一]个$/.test(n)) bad.push(`${tag}：数字「${n}」在所引经文里找不到`);
    }
    // 人名检查：长名字先消掉（马利亚 先于 亚拿），书卷名不算人名
    let work = plain;
    for (const b of bookIds.keys()) work = work.replaceAll(b, "□");
    for (const n of NOT_NAME) work = work.replaceAll(n, "□");
    for (const name of lexicon) {
      if (NOT_NAME.has(name) || ownText.includes(name) || [...own].some((o) => o.includes(name))) { work = work.replaceAll(name, "□"); continue; }
      if (work.includes(name)) { if (!text.includes(name)) bad.push(`${tag}：出现人名「${name}」，所引经文里没有`); work = work.replaceAll(name, "□"); }
    }
    {
      // 带「经文没有说明 / 没有写出 / 教会传统有不同看法 / 一般认为」的句子是对经文空白或分歧的说明，不查重合度
      const claim = norm(plain.split("。").filter((x) => !/经文没有说明|没有写出|教会传统有不同看法|一般认为/.test(x)).join(""));
      if (claim.length >= 6) {
        const grams = new Set(); for (let k = 0; k < claim.length - 1; k++) grams.add(claim.slice(k, k + 2));
        const hit = [...grams].filter((g) => nt.includes(g)).length;
        const cov = hit / grams.size;
        if (cov < COVER) bad.push(`${tag}：与所引经文的重合度 ${(cov * 100).toFixed(0)}% 低于 ${COVER * 100}%，可能有经文没有的内容`);
      }
    }
  });
}
if (bad.length) { console.error(`❌ 人物生平审查未通过（${bad.length} 处）：\n  ${bad.join("\n  ")}`); process.exit(1); }
console.log(`✅ 人物生平审查通过（${lives.length} 位、${paras} 段；引文 ${quotes} 条逐字对过和合本；数字 ${nums} 个、人名逐条对回所引经文）`);
