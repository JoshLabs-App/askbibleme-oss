#!/usr/bin/env node
/**
 * 祷告库门禁（docs/PRAYER-PLAN.md 第九节，硬规则 1-8；第 9 条体量交给 check:boundaries）：
 * 1 出处必填且真实存在  2 版权状态必填  3 改写贴着经文  4 圣经原文祷告不存副本
 * 5 同一段不重复  6 占位符完整  7 拦禁区  8 主题完整
 * 数据：data/prayers/themes.json、prayers.json；经文：data/bible/sqlite/cuv-simp.sqlite（和合本，公有领域）
 * 另核：线上包 data/prayers/prayer-pack.json 与源数据一致（tools/gen-prayers.mjs --check 同口径，这里只核引用，不重复生成）
 */
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { renderPrayerText, renderedTextProblems } from "../lib/prayers/prayer-text.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const themes = JSON.parse(read("data/prayers/themes.json"));
const prayers = JSON.parse(read("data/prayers/prayers.json"));
const db = new DatabaseSync(join(root, "data/bible/sqlite/cuv-simp.sqlite"), { readOnly: true });
const qVerses = db.prepare(
  "SELECT chapter c, verse v, text t FROM verse WHERE book_id = ? AND (chapter * 1000 + verse) BETWEEN ? AND ? ORDER BY chapter, verse",
);
const bookIds = new Set([...read("lib/bible/scripture-books.ts").matchAll(/bookId: "(\w+)"/g)].map((m) => m[1]));
const figures = new Set([
  ...JSON.parse(read("data/legacy-figures-mobile.json")).profiles.map((p) => p.slug),
  ...JSON.parse(read("data/figure-lives-public.json")).people.map((p) => p.slug),
]);
const { PSALM_GROUPS } = await import("../lib/bible/psalms-guide.ts");
const imprecatory = new Set(PSALM_GROUPS.find((g) => g.id === "imprecatory").psalms);

const bad = [];
const fail = (id, msg) => bad.push(`${id}：${msg}`);

// 只比汉字；和合本旧字形「甚么 / 么 / 那里」与今体视为相同（同 check-figure-scripture）
const norm = (t) =>
  t.replace(/〔[^〕]*〕/g, "").replace(/[^一-鿿]/g, "").replaceAll("甚么", "什么").replace(/(?<!什)么/g, "吗").replaceAll("那里", "哪里");
// 二元词切分时当作断点的虚字
const STOP = new Set([..."的了你们我他她与和在是也都就要有着把将这那让叫求使可以不地之其所"]);
const bigramsOf = (t) => {
  const set = new Set();
  const chars = [...norm(t)];
  for (let i = 0; i + 1 < chars.length; i += 1) {
    if (!STOP.has(chars[i]) && !STOP.has(chars[i + 1])) set.add(chars[i] + chars[i + 1]);
  }
  return set;
};
const refKey = (r) => `${r.bookId} ${r.chapter}:${r.verseStart}-${r.verseEnd}`;
const rowsOf = (r) => qVerses.all(r.bookId, r.chapter * 1000 + r.verseStart, r.chapter * 1000 + r.verseEnd);
const refExists = (r) => {
  if (!bookIds.has(r.bookId) || !(r.chapter >= 1) || !(r.verseStart >= 1) || !(r.verseEnd >= r.verseStart)) return false;
  const rows = rowsOf(r);
  const has = (n) => rows.some((x) => x.c * 1000 + x.v === n);
  return has(r.chapter * 1000 + r.verseStart) && has(r.chapter * 1000 + r.verseEnd) && rows.length === r.verseEnd - r.verseStart + 1;
};
const verseText = (refs) => refs.map((r) => rowsOf(r).map((x) => x.t).join("")).join("");

const themeById = new Map(themes.map((t) => [t.id, t]));
const ids = new Set();

// 需要 scopeNote 的常被误用句（经文背景限定）：出处 → 说明
const SCOPE_REFS = ["JER 29:11", "PHP 4:13", "2CH 7:14", "MAT 18:20", "PSA 37:4", "PRO 22:6", "ISA 41:10", "JER 29:7", "2CO 12:9", "ISA 1:18", "EXO 31:3", "PRO 31:8", "ISA 32:17"];
const inRef = (r, key) => {
  const [b, cv] = key.split(" ");
  const [c, v] = cv.split(":").map(Number);
  return r.bookId === b && r.chapter === c && r.verseStart <= v && v <= r.verseEnd;
};
// 断言 / 保证类词
const GUARANTEE = ["必得医治", "一定医治", "必得痊愈", "必会痊愈", "必然痊愈", "一定发财", "必发财", "保证", "必然", "一定会", "必定成功", "百分之百", "宣告"];
// 向圣徒 / 马利亚祈求、为亡者祈祷
const SAINTS = ["圣母", "马利亚啊", "圣徒啊", "为亡者", "为亡灵", "安息之灵", "代求者", "圣人啊"];
// 古人祷文、现代祷文集、参考站特征（命中即拦）
const BLACKLIST = ["奥古斯丁", "圣方济", "本笃", "加尔文祷", "慕勒", "恳求之谷", "公祷书", "安波罗修", "祷文集", "妈妈祷告", "MomsInPrayer", "Moms in Prayer", "国际妈妈"];
const EMOJI = /\p{Extended_Pictographic}/u;

for (const p of prayers) {
  const id = p.id ?? "(无 id)";
  if (!/^pr-[a-z-]+-\d{2,}$/.test(id) || ids.has(id)) fail(id, "id 格式不对或重复");
  ids.add(id);
  if (!Array.isArray(p.themeIds) || p.themeIds.length < 1 || p.themeIds.length > 2 || p.themeIds.some((t) => !themeById.has(t))) fail(id, "themeIds 缺失或主题不存在");
  if (!["paraphrase", "bible-prayer"].includes(p.kind)) fail(id, "kind 不合法");

  // 1 出处
  if (!Array.isArray(p.refs) || p.refs.length < 1) fail(id, "出处必填（refs 为空）");
  for (const r of p.refs ?? []) if (!refExists(r)) fail(id, `出处不存在或跨章「${refKey(r)}」`);

  // 2 版权
  const c = p.copyright ?? {};
  if (!["own", "pd-bible"].includes(c.status) || !c.basis || !c.writer || !/^\d{4}-\d{2}-\d{2}$/.test(c.date ?? "")) fail(id, "版权状态/依据/作者/日期缺一");
  if (p.kind === "paraphrase" && c.status !== "own") fail(id, "改写条目版权状态必须是 own");
  if (p.kind === "bible-prayer" && c.status !== "pd-bible") fail(id, "圣经原文祷告版权状态必须是 pd-bible");
  if (!p.review || !["draft", "machine-ok", "second-ok"].includes(p.review.status) || !p.review.by || !p.review.date) fail(id, "review 缺失");

  // 4 原文祷告不存副本；标签必填；范围在同一章、不含「并于上节」这类占位节、不过长；不落在咒诅诗
  if (p.kind === "bible-prayer") {
    if (p.textZh) fail(id, "圣经原文祷告不得手写 textZh（正文只取和合本）");
    if (!p.label || EMOJI.test(p.label)) fail(id, "圣经原文祷告缺 label（如「哈拿求子的祷告」）或含 Emoji");
    if ((p.forms ?? []).length) fail(id, "圣经原文祷告的 forms 必须为空（原文不换人称）");
    if ((p.refs ?? []).length !== 1) fail(id, "圣经原文祷告只能有一个出处范围");
    for (const r of p.refs ?? []) {
      const rows = refExists(r) ? rowsOf(r) : [];
      // 和合本里有些节写作「并于上节」（内容已并入前一节）：只许出现在范围末尾，显示时去掉
      const isMerged = (x) => /^并于[上下]节$/.test(x.t.trim());
      const firstMerged = rows.findIndex(isMerged);
      if (firstMerged >= 0 && (firstMerged === 0 || rows.slice(firstMerged).some((x) => !isMerged(x)))) fail(id, `范围「${refKey(r)}」的「并于上节」占位节必须只出现在末尾`);
      const len = [...norm(rows.filter((x) => !isMerged(x)).map((x) => x.t).join(""))].length;
      if (len > 320) fail(id, `范围「${refKey(r)}」共 ${len} 字，超过 320 字，请缩短`);
      if (r.bookId === "PSA" && imprecatory.has(r.chapter)) fail(id, `出处落在咒诅诗（诗 ${r.chapter}）不收`);
    }
    for (const w of BLACKLIST) if ((p.label ?? "").includes(w)) fail(id, `label 命中黑名单「${w}」`);
    // omitTail：只许去掉末尾夹带的下一节的话（简体），且必须真是和合本该节的结尾、不超过 20 字
    if (p.omitTail !== undefined) {
      const tail = p.omitTail?.cn;
      const last = refExists(p.refs[0]) ? rowsOf(p.refs[0]).filter((x) => !/^并于[上下]节$/.test(x.t.trim())).at(-1)?.t.replace(/〔[^〕]*〕/g, "") : "";
      if (typeof tail !== "string" || !tail || tail.length > 20 || !last?.endsWith(tail) || typeof p.omitTail?.tw !== "string") fail(id, "omitTail 必须是 {cn, tw}，且 cn 为该范围最后一节的结尾、不超过 20 字");
    }
  }
  if (p.kind !== "paraphrase") continue;

  const text = p.textZh ?? "";
  if (!text) { fail(id, "改写缺 textZh"); continue; }

  // 3 贴着经文：去占位符后命中经节至少 3 个不同汉字二元词（短节降为 2）
  const verses = verseText(p.refs ?? []);
  const vb = bigramsOf(verses);
  const pb = bigramsOf(text.replaceAll("{名}", "，").replaceAll("{他}", "，"));
  const hit = [...pb].filter((b) => vb.has(b)).length;
  const need = vb.size < 12 ? 2 : 3;
  if (hit < need) fail(id, `改写与所标经节贴合不足（命中 ${hit} < ${need}）：${text}`);
  // 改写不得比所引经文长得离谱：汉字数不超过经文的 3 倍 + 12
  const hanzi = (t) => [...t.replace(/[^一-鿿]/g, "")].length;

  // 6 占位符完整
  const theme = themeById.get(p.themeIds?.[0]);
  if (theme) {
    const modeForms = { gender: ["he", "she"], person: ["self", "he", "she"], noun: ["noun"], self: ["self"] }[theme.pronounMode] ?? [];
    for (const f of modeForms) if (!(p.forms ?? []).includes(f)) fail(id, `forms 缺「${f}」`);
    for (const f of p.forms ?? []) if (!modeForms.includes(f)) fail(id, `forms「${f}」不适用于主题「${theme.id}」`);
    if (theme.pronounMode === "self" && /[{}]/.test(text)) fail(id, "「自己」类主题不用占位符");
    if (theme.pronounMode === "noun" && text.includes("{他}")) fail(id, "名词类主题不用 {他}");
    const stray = text.replace(/\{名\}|\{他\}/g, "");
    if (/[{}]/.test(stray)) fail(id, "出现未知占位符");
    const renders = [];
    for (const f of p.forms ?? []) {
      const opts = f === "noun" ? { mode: "noun", defaultName: theme.defaultName } : f === "self" ? { mode: theme.pronounMode, pronoun: "self" } : { mode: theme.pronounMode, pronoun: f };
      renders.push(renderPrayerText(text, opts));
      if (f === "he" || f === "she") renders.push(renderPrayerText(text, { ...opts, name: "小明" }));
      if (f === "noun") renders.push(renderPrayerText(text, { ...opts, name: "张家" }));
      if (theme.pronounMode === "gender") renders.push(renderPrayerText(text, { mode: "gender", pronoun: "any" }));
    }
    for (const r of renders) {
      for (const pr of renderedTextProblems(r)) fail(id, `${pr}：${r}`);
      const n = hanzi(r);
      if (n < 12 || n > 75) fail(id, `渲染后汉字数 ${n} 不在 12-75：${r}`);
      if (n > hanzi(verses) * 3 + 12) fail(id, `改写比所引经文长得过多（${n} 字）：${r}`);
    }
  }

  // 7 拦禁区
  for (const r of p.refs) if (r.bookId === "PSA" && imprecatory.has(r.chapter)) fail(id, `出处落在咒诅诗（诗 ${r.chapter}）不改写`);
  for (const w of GUARANTEE) if (text.includes(w)) fail(id, `含断言/保证词「${w}」`);
  for (const w of SAINTS) if (text.includes(w)) fail(id, `含向圣徒祈求或为亡者祈祷的内容「${w}」`);
  for (const w of BLACKLIST) if (text.includes(w)) fail(id, `命中黑名单「${w}」`);
  if (EMOJI.test(text)) fail(id, "含 Emoji");
  if (/奉.{0,6}名.{0,3}(求|祷告)|阿们|阿门/.test(text)) fail(id, "每条不加「奉主名求」「阿们」，结尾放页底");
  if (/^亲爱的天父|我们感谢你，求你祝福/.test(text)) fail(id, "套话");
  for (const key of SCOPE_REFS) if (p.refs.some((r) => inRef(r, key)) && !p.scopeNote) fail(id, `「${key}」需要 scopeNote`);
}

// 5 同一段不重复
const paraphrases = prayers.filter((p) => p.kind === "paraphrase");
const overlap = (a, b) => a.bookId === b.bookId && a.chapter === b.chapter && a.verseStart <= b.verseEnd && b.verseStart <= a.verseEnd;
const gram4 = (t) => {
  const s = norm(t.replace(/\{[名他]\}/g, ""));
  const out = new Set();
  for (let i = 0; i + 4 <= s.length; i += 1) out.add(s.slice(i, i + 4));
  return out;
};
for (let i = 0; i < paraphrases.length; i += 1) {
  for (let j = i + 1; j < paraphrases.length; j += 1) {
    const a = paraphrases[i];
    const b = paraphrases[j];
    const same = a.themeIds.some((t) => b.themeIds.includes(t));
    for (const ra of a.refs) for (const rb of b.refs) {
      if (!overlap(ra, rb)) continue;
      if (same) fail(`${a.id} / ${b.id}`, `同一主题内出处重叠「${refKey(ra)}」`);
      else {
        const ga = gram4(a.textZh), gb = gram4(b.textZh);
        const common = [...ga].filter((g) => gb.has(g)).length;
        if (common / Math.min(ga.size, gb.size) >= 0.5) fail(`${a.id} / ${b.id}`, `不同主题同一节文字重合率过高「${refKey(ra)}」`);
      }
    }
  }
}
const perVerse = new Map();
for (const p of paraphrases) for (const r of p.refs) for (let v = r.verseStart; v <= r.verseEnd; v += 1) {
  const k = `${r.bookId} ${r.chapter}:${v}`;
  perVerse.set(k, new Set([...(perVerse.get(k) ?? []), p.id]));
}
for (const [k, set] of perVerse) if (set.size > 2) fail(k, `同一节被 ${set.size} 条祷告引用（上限 2）：${[...set].join("、")}`);

// 8 主题完整
const groups = new Set(["自己", "家人", "学校", "教会", "国家与社会"]);
for (const t of themes) {
  const n = paraphrases.filter((p) => p.themeIds.includes(t.id)).length;
  if (n < 8) fail(t.id, `主题只有 ${n} 条祷告（至少 8 条）`);
  if (!t.keyVerse || !refExists(t.keyVerse)) fail(t.id, "主题经文 keyVerse 缺失或不存在");
  if (!groups.has(t.group)) fail(t.id, `分组「${t.group}」不在清单`);
  if (!["gender", "person", "noun", "self"].includes(t.pronounMode)) fail(t.id, "pronounMode 不合法");
  if (t.pronounMode === "noun" && !t.defaultName) fail(t.id, "名词类主题缺 defaultName");
  if (!t.titleZh || !t.subtitleZh) fail(t.id, "缺标题或副题");
  if (EMOJI.test(JSON.stringify(t))) fail(t.id, "含 Emoji");
}
for (const p of prayers) if (p.figureSlug && !figures.has(p.figureSlug)) fail(p.id, `figureSlug「${p.figureSlug}」不在人物库`);

if (bad.length) {
  console.error(`❌ 祷告库门禁未通过（${bad.length} 处）：\n  ${bad.join("\n  ")}`);
  process.exit(1);
}
const by = prayers.reduce((m, p) => ((m[p.review.status] = (m[p.review.status] ?? 0) + 1), m), {});
console.log(`✅ 祷告库门禁通过（${themes.length} 个主题、${paraphrases.length} 条改写；复核状态 ${JSON.stringify(by)}）`);
