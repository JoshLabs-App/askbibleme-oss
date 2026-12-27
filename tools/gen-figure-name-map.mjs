/**
 * 全经人名对照表（事项 141 第一阶段）：节级位置 → 具体人物，生成 data/figure-name-map.json（说明见 docs/figure-name-map.md）。
 * 来源：
 *  - STEPBible TIPNR（CC BY 4.0，Tyndale House）：每个人一个唯一编号，附全部出现的节（人物拆分、同名区分、父母配偶关系）。
 *  - 信望愛 dunv：和合本逐词带 Strong 编号，用来取「这个人在和合本里叫什么」。
 *  - 本仓和合本 data/bible/sqlite/cuv-simp.sqlite：检查每个节位置真实存在。
 * 人工内容（同名区分、有争议认同）全在 data/figure-name-map-curation.json，脚本只合并，不改写。
 * 源文件默认在 ~/Desktop/APP/TEMP/AskBible-TEMP/（tipnr 在 figure-src，dunv 在 orig-words-src）。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import OpenCC from "opencc-js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TMP = path.join(os.homedir(), "Desktop/APP/TEMP/AskBible-TEMP");
const TIPNR = process.env.TIPNR_SRC ?? path.join(TMP, "figure-src/stepbible-tipnr.txt");
const DUNV = process.env.DUNV_SRC ?? path.join(TMP, "orig-words-src/dunv");
const t2s = OpenCC.Converter({ from: "tw", to: "cn" });

const BOOK = { Gen: "GEN", Exo: "EXO", Lev: "LEV", Num: "NUM", Deu: "DEU", Jos: "JOS", Jdg: "JDG", Rut: "RUT", "1Sa": "1SA", "2Sa": "2SA", "1Ki": "1KI", "2Ki": "2KI", "1Ch": "1CH", "2Ch": "2CH", Ezr: "EZR", Neh: "NEH", Est: "EST", Job: "JOB", Psa: "PSA", Pro: "PRO", Ecc: "ECC", Sng: "SNG", Isa: "ISA", Jer: "JER", Lam: "LAM", Eze: "EZK", Ezk: "EZK", Dan: "DAN", Hos: "HOS", Jol: "JOL", Amo: "AMO", Oba: "OBA", Jon: "JON", Mic: "MIC", Nam: "NAM", Hab: "HAB", Zep: "ZEP", Hag: "HAG", Zec: "ZEC", Mal: "MAL", Mat: "MAT", Mrk: "MRK", Luk: "LUK", Jhn: "JHN", Act: "ACT", Rom: "ROM", "1Co": "1CO", "2Co": "2CO", Gal: "GAL", Eph: "EPH", Php: "PHP", Col: "COL", "1Th": "1TH", "2Th": "2TH", "1Ti": "1TI", "2Ti": "2TI", Tit: "TIT", Phm: "PHM", Heb: "HEB", Jas: "JAS", "1Pe": "1PE", "2Pe": "2PE", "1Jn": "1JN", "2Jn": "2JN", "3Jn": "3JN", Jud: "JUD", Rev: "REV" };
const DUNV_BOOK = { "1 Chr": "1CH", "1 Cor": "1CO", "1 John": "1JN", "1 Kin": "1KI", "1 Pet": "1PE", "1 Sam": "1SA", "1 Thess": "1TH", "1 Tim": "1TI", "2 Chr": "2CH", "2 Cor": "2CO", "2 John": "2JN", "2 Kin": "2KI", "2 Pet": "2PE", "2 Sam": "2SA", "2 Thess": "2TH", "2 Tim": "2TI", "3 John": "3JN", Acts: "ACT", Amos: "AMO", Col: "COL", Dan: "DAN", Deut: "DEU", Eccl: "ECC", Eph: "EPH", Esth: "EST", Ex: "EXO", Ezek: "EZK", Ezra: "EZR", Gal: "GAL", Gen: "GEN", Hab: "HAB", Hag: "HAG", Heb: "HEB", Hos: "HOS", Is: "ISA", James: "JAS", Jer: "JER", Job: "JOB", Joel: "JOL", John: "JHN", Jon: "JON", Josh: "JOS", Jude: "JUD", Judg: "JDG", Lam: "LAM", Lev: "LEV", Luke: "LUK", Mal: "MAL", Mark: "MRK", Matt: "MAT", Mic: "MIC", Nah: "NAM", Neh: "NEH", Num: "NUM", Obad: "OBA", Phil: "PHP", Philem: "PHM", Prov: "PRO", Ps: "PSA", Rev: "REV", Rom: "ROM", Ruth: "RUT", Song: "SNG", Titus: "TIT", Zech: "ZEC", Zeph: "ZEP" };
const ORDER = Object.values(BOOK);

/* ── 1. 和合本节表（检查节位置存在）+ 书卷中文名 ── */
const db = new DatabaseSync(path.join(ROOT, "data/bible/sqlite/cuv-simp.sqlite"), { readOnly: true });
const exists = new Set(db.prepare("SELECT book_id b, chapter c, verse v FROM verse").all().map((r) => `${r.b}.${r.c}.${r.v}`));

/* ── 2. dunv：每节里「带 Strong 编号的词」→ 中文词（用来取人物在和合本里的叫法） ── */
const strongWords = new Map(); // "GEN.1.1" → Map(strongNum → [中文词...])
for (const line of fs.readFileSync(DUNV, "utf8").split("\n")) {
  const f = line.split("#");
  const bk = DUNV_BOOK[f[1]?.trim()];
  if (!bk) continue;
  const text = f[4] ?? "";
  const m = new Map();
  let last = 0;
  for (const t of text.matchAll(/<W[AT]?([HG])(\d+)>/g)) {
    if (t[0].startsWith("<WT")) continue;
    const seg = text.slice(last, t.index).replace(/<[^>]*>/g, "").replace(/[{}]/g, "");
    last = t.index + t[0].length;
    const word = seg.match(/[一-鿿]+$/)?.[0];
    if (!word) continue;
    const key = t[1] + Number(t[2]);
    (m.get(key) ?? m.set(key, []).get(key)).push(t2s(word));
  }
  strongWords.set(`${bk}.${Number(f[2])}.${Number(f[3])}`, m);
}

/* ── 3. TIPNR 解析 ── */
const lines = fs.readFileSync(TIPNR, "utf8").split("\n");
const persons = [];
let sect = "";
let cur = null;
const unknownBooks = new Set();
const parseRef = (r) => {
  const m = r.trim().match(/^(\w{3})\.(\d+)\.(\d+)([a-z]?)/);
  if (!m) return null;
  const bk = BOOK[m[1]] ?? (unknownBooks.add(m[1]), null);
  return bk ? { key: `${bk}.${Number(m[2])}.${Number(m[3])}`, part: m[4] } : null;
};
for (const raw of lines) {
  const mh = raw.match(/^\$=+\s*(\S+)/);
  if (mh) { sect = mh[1]; cur = null; continue; }
  if (sect !== "PERSON(s)") continue;
  if (raw.startsWith("@") || raw.startsWith("‖") || !raw.trim()) continue;
  const t = raw.trimStart();
  if (t.startsWith("– ")) {
    if (!cur) continue;
    const c = t.split("\t");
    if (/^– (Named|Name combined|Spelled)/.test(c[0])) {
      const [d, rest] = (c[2] ?? "").split("«");
      const base = rest?.split("=")[0];
      for (const r of (c[4] ?? "").split(";")) {
        const pr = parseRef(r);
        if (pr) cur.refs.push({ ...pr, strong: base });
      }
    }
    continue;
  }
  const c = raw.split("\t");
  if (!c[0].includes("=") || c.length < 8) continue;
  const [uni, dstrong] = c[0].split("=");
  cur = { unified: uni, dstrong, descEn: c[1].trim(), parents: c[2].trim(), siblings: c[3].trim(), partners: c[4].trim(), offspring: c[5].trim(), tribe: c[6].trim(), summaryEn: c[7].replace(/<[^>]*>/g, "").replace(/^#/, "").trim(), sex: c[8]?.trim() ?? "", refs: [] };
  persons.push(cur);
}
if (unknownBooks.size) console.warn("未识别书卷缩写：", [...unknownBooks]);

/* ── 4. 每人：中文叫法 + 节位置 ── */
const baseNum = (s) => s.replace(/^([HG])0*(\d+).*$/, (_, a, b) => a + Number(b));
const out = {};
let missingVerse = 0;
// 全书范围里每个 Strong 编号最常见的中文叫法，用来去掉「又问马利亚」「的马利亚」这类粘连的前缀
const globalForms = new Map();
for (const p of persons) for (const r of p.refs) {
  const w = strongWords.get(r.key)?.get(baseNum(r.strong ?? ""));
  if (!w) continue;
  const g = globalForms.get(baseNum(r.strong)) ?? globalForms.set(baseNum(r.strong), new Map()).get(baseNum(r.strong));
  for (const x of w) g.set(x, (g.get(x) ?? 0) + 1);
}
const cleanWord = (strong, w) => {
  const g = globalForms.get(baseNum(strong));
  if (!g) return w;
  const forms = [...g.entries()].filter(([x, n]) => n >= 3 && x.length >= 2 && !/^[的和与又是就并还问要对中]/.test(x) && w.endsWith(x)).sort((a, b) => b[1] - a[1]);
  if (forms[0]) {
    const strong = forms.filter(([x, n]) => n >= forms[0][1] * 0.35).sort((a, b) => b[0].length - a[0].length);
    return strong[0][0];
  }
  // 稀有人名常和前面的虚词粘在一起（「基示是亚伯底」）：按虚词切，取最后一段
  const pieces = w.split(/[的是和与又生有就并还名叫之即给]+/).filter((x) => x.length >= 2);
  const last = pieces.length ? pieces[pieces.length - 1] : w;
  return last.replace(/^[和与又问要对中女子儿]+(?=.{2,})/, "");
};
for (const p of persons) {
  const seen = new Map();
  for (const r of p.refs) {
    if (!exists.has(r.key)) { missingVerse++; continue; }
    const e = seen.get(r.key) ?? seen.set(r.key, { parts: new Set(), words: [] }).get(r.key);
    if (r.part) e.parts.add(r.part);
    const w = strongWords.get(r.key)?.get(baseNum(r.strong ?? ""));
    if (w) e.words.push(...w.map((x) => cleanWord(r.strong, x)));
  }
  const tally = new Map();
  for (const e of seen.values()) for (const w of e.words) tally.set(w, (tally.get(w) ?? 0) + 1);
  const ranked = [...tally.entries()].sort((a, b) => b[1] - a[1]);
  let nameZh = ranked[0]?.[0] ?? "";
  // 众多写法时取多数写法；若出现多种带前缀的粘连写法，取彼此的最长公共后缀
  if (ranked.length > 1 && ranked[0][1] < ranked.reduce((s, x) => s + x[1], 0) / 2) {
    const top = ranked.slice(0, 3).map((x) => x[0]);
    let suf = top[0];
    for (const w of top.slice(1)) { while (suf && !w.endsWith(suf)) suf = suf.slice(1); }
    if (suf.length >= 2) nameZh = suf;
  }
  if (/^(儿子|女儿|兄弟|母亲|父亲|妻子|丈夫|百姓|人|的)$/.test(nameZh)) nameZh = "";
  const enName = p.unified.split("@")[0].replace(/_/g, " ");
  const verses = [...seen.keys()].sort((a, b) => cmpKey(a, b));
  out[p.dstrong] = { id: p.dstrong, tipnr: p.unified + "=" + p.dstrong, nameZh, nameEn: enName, altZh: ranked.slice(0, 4).map((x) => x[0]).filter((w) => w !== nameZh), descEn: p.descEn, sex: p.sex, parentsEn: p.parents.replace(/\s*\+\s*$/, ""), partnersEn: p.partners, offspringEn: p.offspring, summaryEn: p.summaryEn, verseCount: verses.length, verses };
}
function cmpKey(a, b) {
  const [ba, ca, va] = a.split("."); const [bb, cb, vb] = b.split(".");
  return ORDER.indexOf(ba) - ORDER.indexOf(bb) || ca - cb || va - vb;
}

/* ── 5. 人工层：拆分、命名、现有人物卡对应 ── */
const CUR = JSON.parse(fs.readFileSync(path.join(ROOT, "data/figure-name-map-curation.json"), "utf8"));
const bookZh = Object.fromEntries([...fs.readFileSync(path.join(ROOT, "lib/bible/scripture-books.ts"), "utf8").matchAll(/bookId: "(\w+)", bookName: "([^"]+)"/g)].map((m) => [m[1], m[2]]));
for (const sp of CUR.splits) {
  const base = out[sp.from];
  const taken = new Set(sp.parts.flatMap((x) => x.verses ?? []));
  const all = new Set([...base.verses, ...sp.parts.flatMap((x) => x.add ?? [])]);
  delete out[sp.from];
  for (const part of sp.parts) {
    const vs = part.rest ? [...all].filter((v) => !taken.has(v)) : part.verses.filter((v) => all.has(v));
    out[part.id] = { ...base, id: part.id, tipnr: base.tipnr, splitFrom: sp.from, splitReasonZh: sp.reason, verses: vs.sort(cmpKey), verseCount: vs.length };
  }
}
const KIND = [[/^High Priest/, "大祭司"], [/^Priest/, "祭司"], [/^Prophetess/, "女先知"], [/^Prophet/, "先知"], [/^King/, "王"], [/^Queen/, "王后"], [/^Emperor|^Pharaoh/, "君王"], [/^Judge/, "士师"], [/^Apostle/, "使徒"], [/^Levite/, "利未人"], [/^Warrior/, "勇士"], [/^Singer/, "歌者"], [/^Governor/, "省长"], [/^Woman/, "妇人"], [/^Man|^A man/, "男子"]];
const kindZh = (d) => KIND.find(([re]) => re.test(d))?.[1] ?? "";
const byUnified = new Map(Object.values(out).map((p) => [p.tipnr.split("=")[0], p]));
const nameOf = (key) => { const q = byUnified.get(key.trim().replace(/\(.\)$/, "")); return q?.nameZh || ""; };
const firstRel = (p) => {
  const par = p.parentsEn.split("+")[0].trim().split(/\s+/)[0];
  const f = par && !par.startsWith("father_of") && !par.startsWith("wife_of") ? nameOf(par) : "";
  if (f) return `${f}的${p.sex === "Female" ? "女儿" : "儿子"}`;
  const mate = p.partnersEn.split(",")[0].trim();
  const m = mate && !mate.startsWith("wife_of") && !mate.startsWith("husband_of") ? nameOf(mate) : "";
  if (m) return `${m}的${p.sex === "Female" ? "妻子" : "丈夫"}`;
  return "";
};
const relNames = (p) => {
  const out = [];
  const par = p.parentsEn.split("+")[0].trim().split(/\s+/)[0];
  if (par && !par.startsWith("father_of") && !par.startsWith("wife_of")) out.push(nameOf(par));
  for (const m of p.partnersEn.split(",")) { const k = m.trim(); if (k && !k.startsWith("wife_of") && !k.startsWith("husband_of")) out.push(nameOf(k)); }
  return [...new Set(out.filter((x) => x && x.length >= 2))];
};
const nameCounts = new Map();
for (const p of Object.values(out)) if (p.nameZh && p.verseCount) nameCounts.set(p.nameZh, (nameCounts.get(p.nameZh) ?? 0) + 1);
const figs = JSON.parse(fs.readFileSync(path.join(ROOT, "data/legacy-figures-mobile.json"), "utf8")).profiles;
const figOf = {};
const nameMiss = [];
for (const f of figs) {
  let id = CUR.figureMap[f.slug.replace(/^figure-/, "")] ?? CUR.figureMap[f.slug];
  if (!id) {
    const n = f.displayNameZh.replace(/（.*）/, "").replace(/^.*·/, "");
    const cand = Object.values(out).filter((p) => p.nameZh === n && p.verseCount);
    if (cand.length === 1) id = cand[0].id;
    else if (cand.length > 1) { cand.sort((a, b) => b.verseCount - a.verseCount); id = cand[0].id; nameMiss.push(`${f.displayNameZh} → 同名 ${cand.length} 人，暂取出现最多的 ${id}`); }
  }
  if (id && out[id]) { (figOf[id] ??= []).push(f.slug); }
  else nameMiss.push(`${f.displayNameZh}：对照表里没有对应人物（经文没有写出名字或和合本无此叫法）`);
}
const people = Object.values(out).filter((p) => p.verseCount).map((p) => {
  const c = CUR.names[p.id] ?? {};
  const nameZh = c.nameZh ?? p.nameZh;
  const group = nameCounts.get(p.nameZh) > 1;
  const first = p.verses[0];
  const [fb, fc, fv] = first.split(".");
  const rel = firstRel(p);
  const auto = [rel, kindZh(p.descEn)].filter(Boolean).join("，") + `（首见 ${bookZh[fb]}${fc}:${fv}）`;
  return { id: p.id, slug: c.slug, nameZh, label: c.label, nameEn: p.nameEn, cuvName: p.nameZh, altZh: p.altZh, nameFrom: c.nameZh ? "curated" : p.nameZh ? "cuv-tag" : "none", kindZh: kindZh(p.descEn), figure: figOf[p.id]?.[0] ?? null, figureSlugs: figOf[p.id] ?? [], verseCount: p.verseCount, first: `${bookZh[fb]} ${fc}:${fv}`, ranges: compact(p.verses), relNames: relNames(p), distinguishZh: c.distinguish ?? (group ? auto : ""), distinguishFrom: c.distinguish ? "curated" : group ? "auto-tipnr-relations" : "", sameName: [], splitFrom: p.splitFrom, disputes: [] };
});
function compact(vs) {
  const by = new Map();
  for (const k of vs) { const [b, c, v] = k.split("."); const key = `${b} ${c}`; (by.get(key) ?? by.set(key, []).get(key)).push(Number(v)); }
  const chapters = new Map();
  for (const [key, list] of by) {
    const [b, c] = key.split(" ");
    const parts = []; let a = list[0], z = a;
    for (const n of list.slice(1)) { if (n === z + 1) z = n; else { parts.push(a === z ? a : `${a}-${z}`); a = z = n; } }
    parts.push(a === z ? a : `${a}-${z}`);
    (chapters.get(b) ?? chapters.set(b, []).get(b)).push(`${c}:${parts.join(",")}`);
  }
  return [...chapters].map(([b, l]) => `${b} ${l.join(";")}`);
}
const groups = new Map();
for (const p of people) if (nameCounts.get(p.nameZh) > 1 || (p.label && p.nameZh)) (groups.get(p.nameZh) ?? groups.set(p.nameZh, []).get(p.nameZh)).push(p.id);
for (const p of people) p.sameName = (groups.get(p.nameZh) ?? []).filter((x) => x !== p.id);
for (const d of CUR.disputes) for (const pid of d.persons.flatMap((x) => x.split("+"))) { const p = people.find((q) => q.id === pid); if (p && !p.disputes.includes(d.id)) p.disputes.push(d.id); }
people.sort((a, b) => cmpKey(a.ranges[0].replace(/^(\w+) (\d+):(\d+).*/, "$1.$2.$3"), b.ranges[0].replace(/^(\w+) (\d+):(\d+).*/, "$1.$2.$3")) || a.id.localeCompare(b.id));
const verseIndex = {};
for (const p of Object.values(out)) for (const k of p.verses) (verseIndex[k] ??= []).push(p.id);
const orderedKeys = Object.keys(verseIndex).sort(cmpKey);
const lineJson = (o) => "{\n" + Object.entries(o).map(([k, v]) => ` ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n") + "\n}";
const doc = {
  schema: "figure-name-map-v1",
  noteZh: "节级位置 → 具体人物。同名人物各自独立身份；争议认同写在 disputes，一律「教会传统有不同看法」，只列经文事实。人物编号取自 STEPBible TIPNR（CC BY 4.0，Tyndale House），人物的和合本叫法取自信望愛 dunv 的 Strong 对应；人工层在 data/figure-name-map-curation.json。「依据只用经文本身」：经文里没写的亲属关系、身份不收。",
  sources: ["STEPBible TIPNR (CC BY 4.0)", "信望愛 dunv 和合本 Strong 标记", "和合本 cuv-simp.sqlite"],
  stats: { persons: people.length, namedInCuv: people.filter((p) => p.nameZh).length, verseEntries: Object.values(verseIndex).reduce((s, l) => s + l.length, 0), verses: orderedKeys.length, sameNameGroups: [...groups.values()].filter((g) => g.length > 1).length },
};
const personMap = Object.fromEntries(people.map((p) => [p.id, Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== "" && !(Array.isArray(v) && !v.length)))]));
const verseMap = Object.fromEntries(orderedKeys.map((k) => [k, verseIndex[k]]));
const outFile = path.join(ROOT, "data/figure-name-map.json");
fs.writeFileSync(outFile, JSON.stringify({ ...doc, disputes: CUR.disputes.map(({ persons, ...d }) => ({ ...d, persons })) }, null, 1).replace(/\n}$/, ",\n") + `"people": ${lineJson(personMap)},\n"verses": ${lineJson(verseMap)}\n}\n`);
fs.writeFileSync("/tmp/fg/miss.txt", nameMiss.join("\n"));
console.log(`写出 ${outFile}：人物 ${people.length}，节条目 ${doc.stats.verseEntries}，同名组 ${doc.stats.sameNameGroups}；人物卡未对上/需看 ${nameMiss.length}`);
