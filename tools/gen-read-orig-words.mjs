/**
 * 读经页「原文参考」词卡数据生成（说明见 docs/read-orig-words.md）。
 *
 * 数据全部脚本生成，可重跑；无人工内容。
 * - 对齐：信望愛 dunv「和合本逐词带 Strong 编号」（繁體，open source，https://bible.fhl.net/public/）。
 *   词义不靠机翻：信望愛 dhfhl / dgfhl「新舊約原文字典」（人写中文，open source）。
 * - 原文词形、转写、英文简释：STEPBible TBESH / TBESG（CC BY 4.0，https://github.com/STEPBible/STEPBible-Data）。
 *   只取 Tyndale 自产字段（词形 / Transliteration / Gloss）；TBESH 的 Meaning 列标着
 *   Online Bible 须另行授权，不用。不抓 BibleHub / Blue Letter Bible。
 * - 和合本译词统计：按 dunv 的 Strong 标记自动统计（同一原文词被译成哪些中文词）。
 *
 * 产出（都进热更包；词卡内容点开才取）：
 *   data/read-orig-words.json       标记索引：书 → 章 → [节, 词序号, 译词序号, 第几次出现]
 *   data/read-orig-word-cards.json  词卡：原文词、转写、Strong、中文词义、英文简释、和合本译词
 *
 * 源文件默认在 ~/Desktop/APP/TEMP/AskBible-TEMP/orig-words-src/（缺了自己下载解压）。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import OpenCC from "opencc-js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = path.join(ROOT, "data");
const SRC_DIR =
  process.env.ORIG_WORDS_SRC ??
  path.join(os.homedir(), "Desktop/APP/TEMP/AskBible-TEMP/orig-words-src");

/* ── 词表：只选和合本翻译有差异、值得点开看的词。神/主/基督/耶和华等高频无差异词不选（噪音大） ── */
const WORDS = [
  // 新约（希腊文）
  "G25", // agapaō 爱上/珍爱 —— 与 G5368 同译「爱」（约21:15-17）
  "G26", // agapē 爱（名词）
  "G5368", // phileō 爱/喜爱
  "G4100", // pisteuō 信/信靠
  "G4102", // pistis 信/信心/真道
  "G4151", // pneuma 灵/风/气
  "G5485", // charis 恩典/恩惠/感谢
  "G5479", // chara 喜乐
  "G1343", // dikaiosynē 义/公义
  "G1344", // dikaioō 称义/算为义
  "G3340", // metanoeō 悔改/回转
  "G3341", // metanoia 悔改/悔改的心
  "G1515", // eirēnē 平安/和平/和睦
  "G1391", // doxa 荣耀/荣光
  "G1392", // doxazō 荣耀/归荣耀
  "G1577", // ekklēsia 教会/会
  "G38", // hagios 圣/圣徒/圣洁
  "G3056", // logos 道/话语/道理
  "G5590", // psychē 灵魂/生命/心
  "G4561", // sarx 肉体/血气/情欲/身体
  "G2222", // zōē 生命/永生
  "G2889", // kosmos 世界/世人
  "G165", // aiōn 世代/永世
  "G5043", // teknon 孩子/儿女
  "G2992", // laos 民/百姓/子民
  // 旧约（希伯来文）
  "H157", // āhab 爱（动词）
  "H160", // ahabāh 爱（名词）
  "H2617", // checed 慈爱/恩慈 —— 和合本译词最散的一个
  "H7307", // rûaḥ 灵/风/气
  "H5397", // nephesh 灵魂/生命/人/活物
  "H3820", // lēb 心
  "H3824", // lēbāb 心（另一个「心」）
  "H7965", // shālôm 平安/太平
  "H7999", // shālam 平安/还/报答
  "H6918", // qādôsh 圣/圣者
  "H6944", // qodesh 圣/圣所/圣物
  "H6663", // tsādaq 称义/有理
  "H6664", // tsedeq 公义/义
  "H6666", // tsedāqāh 公义/义
  "H1285", // berîth 约/盟约
  "H1288", // bārak 赐福/称颂/祝福
  "H571", // ʾemeth 真理/真实/诚实
  "H530", // ʾemûnâ 信实/信
  "H2580", // chēn 恩典/恩惠
  "H5545", // chānan 施恩/恩待
  "H7355", // rācham 怜恤/怜爱
  "H7356", // rachamîm 怜悯/慈悲
  "H8451", // tōrāh 律法/训诲
  "H1697", // dābhār 话/言语/事
  "H3372", // yārēʾ 敬畏/怕
  "H3519", // kābôd 荣耀
  "H8085", // shāmaʿ 听/听从/听见
];

/* 信望愛 dunv 书卷缩写 → 本仓书卷 id */
const BOOK_MAP = {
  Gen: "GEN", Ex: "EXO", Lev: "LEV", Num: "NUM", Deut: "DEU", Josh: "JOS",
  Judg: "JDG", Ruth: "RUT", "1 Sam": "1SA", "2 Sam": "2SA", "1 Kin": "1KI",
  "2 Kin": "2KI", "1 Chr": "1CH", "2 Chr": "2CH", Ezra: "EZR", Neh: "NEH",
  Esth: "EST", Job: "JOB", Ps: "PSA", Prov: "PRO", Eccl: "ECC", Song: "SNG",
  Is: "ISA", Jer: "JER", Lam: "LAM", Ezek: "EZK", Dan: "DAN", Hos: "HOS",
  Joel: "JOL", Amos: "AMO", Obad: "OBA", Jon: "JON", Mic: "MIC", Nah: "NAM",
  Hab: "HAB", Zeph: "ZEP", Hag: "HAG", Zech: "ZEC", Mal: "MAL",
  Matt: "MAT", Mark: "MRK", Luke: "LUK", John: "JHN", Acts: "ACT", Rom: "ROM",
  "1 Cor": "1CO", "2 Cor": "2CO", Gal: "GAL", Eph: "EPH", Phil: "PHP",
  Col: "COL", "1 Thess": "1TH", "2 Thess": "2TH", "1 Tim": "1TI", "2 Tim": "2TI",
  Titus: "TIT", Philem: "PHM", Heb: "HEB", James: "JAS", "1 Pet": "1PE",
  "2 Pet": "2PE", "1 John": "1JN", "2 John": "2JN", "3 John": "3JN", Jude: "JUD",
  Rev: "REV",
};
const OT_COUNT = 39;

const CJK = /[一-鿿㐀-䶿]/;
const HAN_ONLY = /^[\u3400-\u9FFF]+$/;
const TAG_RE = /<(W([AT]?)([HG])(\d+))>/g;

function ensureSources() {
  fs.mkdirSync(SRC_DIR, { recursive: true });
  const downloads = [
    ["dunv.tgz", "https://bible.fhl.net/public/dunv.tgz"],
    ["dhfhl.tgz", "https://bible.fhl.net/public/dhfhl.tgz"],
    ["dgfhl.tgz", "https://bible.fhl.net/public/dgfhl.tgz"],
    [
      "TBESH.tsv",
      "https://raw.githubusercontent.com/STEPBible/STEPBible-Data/master/Lexicons/TBESH%20-%20Translators%20Brief%20lexicon%20of%20Extended%20Strongs%20for%20Hebrew%20-%20STEPBible.org%20CC%20BY.txt",
    ],
    [
      "TBESG.tsv",
      "https://raw.githubusercontent.com/STEPBible/STEPBible-Data/master/Lexicons/TBESG%20-%20Translators%20Brief%20lexicon%20of%20Extended%20Strongs%20for%20Greek%20-%20STEPBible.org%20CC%20BY.txt",
    ],
  ];
  for (const [name, url] of downloads) {
    const file = path.join(SRC_DIR, name);
    if (fs.existsSync(file) && fs.statSync(file).size > 10000) continue;
    console.log(`下载 ${name}`);
    execFileSync("curl", ["-sSL", "-o", file, url], { stdio: "inherit" });
    if (name.endsWith(".tgz")) {
      execFileSync("tar", ["xzf", name, "-C", SRC_DIR], { cwd: SRC_DIR, stdio: "inherit" });
    }
  }
}

const t2s = OpenCC.Converter({ from: "t", to: "cn" });
const s2t = OpenCC.Converter({ from: "cn", to: "t" });

/** 正文里某个标记位置之前，同一 token（含标记处这次）出现的次数；标记处的出现序 = 次数-1（0 起） */
function occurrenceIndex(text, token, tagPos) {
  let occ = 0;
  for (let p = text.indexOf(token); p >= 0 && p < tagPos; p = text.indexOf(token, p + 1)) occ += 1;
  return occ - 1;
}

/** 信望愛原文字典一条：key（5 位 Strong）→ 词类、首层中文定义、原文词形、转写 */
function loadFhlDict(file) {
  const out = new Map();
  for (const raw of fs.readFileSync(file, "utf8").split("\n")) {
    if (!raw.trim()) continue;
    const fields = raw.split("^");
    if (fields.length < 3) continue;
    const key = (fields[0] ?? "").trim();
    if (!/^\d{5}$/.test(key)) continue;
    // dhfhl / dgfhl 里的换行是字面的「\r\n」两个字符，不是真换行
    const body = (fields[1] ?? "").replaceAll("\\r\\n", "\n");
    const lines = body.split("\n");
    const posRaw = (lines[1] ?? "").split(";").pop() ?? "";
    const pos = posRaw.replace(/^[^\u4e00-\u9fff]*/, "").replace(/[ TWOT\d-]*/g, "").trim();
    const defs = [];
    for (const line of lines) {
      const m = /^\s*(\d)\)\s*(.+?)\s*$/.exec(line);
      if (m) {
        let def = m[2].replace(/[（(][^）)]*[|)][^）)]*/g, "").replace(/\s{2,}/g, " ").trim();
        if (def.length > 44) def = def.slice(0, 43) + "…";
        if (def) defs.push(def);
      }
      if (defs.length >= 3) break;
    }
    const word = (fields[fields.length - 2] ?? "").trim();
    const translit = (fields[fields.length - 1] ?? "").trim();
    out.set(key, { pos, defs, word, translit });
  }
  return out;
}

/** STEPBible 词行：eStrong | dStrong | uStrong | 词形 | Transliteration | Morph | Gloss | Meaning。
 * eStrong 是扩展编号（如 H2617a），按去掉小写后缀的普通 Strong 归档；希伯来转写去掉音节点。 */
function loadStepbible(file, lang) {
  const out = new Map();
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    if (!(line.startsWith("G") || line.startsWith("H"))) continue;
    const cols = line.split("\t");
    if (cols.length < 7) continue;
    const ext = (cols[0] ?? "").trim();
    if (!/^[GH]\d{4,5}[a-z]?$/.test(ext)) continue;
    const id = ext.replace(/[a-z]$/, "");
    let translit = (cols[4] ?? "").trim();
    if (lang === "H") translit = translit.replaceAll(/[.\u00B7]/g, "");
    const row = {
      word: (cols[3] ?? "").trim(),
      translit,
      gloss: (cols[6] ?? "").trim(),
    };
    const prev = out.get(id);
    if (!prev || (!prev.gloss && row.gloss)) out.set(id, row);
  }
  return out;
}

/* ── 主流程 ── */
ensureSources();

const wanted = new Set(WORDS);
const fhlDict = { H: loadFhlDict(path.join(SRC_DIR, "dhfhl")), G: loadFhlDict(path.join(SRC_DIR, "dgfhl")) };
const step = new Map([
  ...loadStepbible(path.join(SRC_DIR, "TBESH.tsv"), "H"),
  ...loadStepbible(path.join(SRC_DIR, "TBESG.tsv"), "G"),
]);

/* 1. 扫 dunv：出现处 + 译词统计 */
const chaptersByBook = new Map(); // bookId -> Map(ch -> rows[[verse,wIdx,ti,occ]])
const tokenTable = new Map(); // wordId -> [简体译词]
const renderings = new Map(); // wordId -> Map(译词 -> 次数)
const counts = new Map(); // wordId -> 出现次数

for (const line of fs.readFileSync(path.join(SRC_DIR, "dunv"), "utf8").split("\n")) {
  const parts = line.split("#");
  if (parts.length < 6) continue;
  const book = BOOK_MAP[(parts[1] ?? "").trim()];
  const chapter = Number(parts[2]);
  const verse = Number(parts[3]);
  const text = parts[4];
  if (!book || !chapter || !verse || !text) continue;

  TAG_RE.lastIndex = 0;
  let prevEnd = 0;
  for (let m = TAG_RE.exec(text); m; m = TAG_RE.exec(text)) {
    const tagPos = m.index;
    const between = text.slice(prevEnd, tagPos);
    prevEnd = tagPos + m[1].length + 2;
    if (!CJK.test(between)) continue; // {} 补字或紧跟上一标记：没有可锚的词
    let start = tagPos;
    while (start > 0 && CJK.test(text[start - 1])) start -= 1;
    const token = text.slice(start, tagPos);
    if (!HAN_ONLY.test(token)) continue;
    // 和合本页边注（「原文是风」等）混在正文里也被标记：不当作正文词
    if (token.includes("原文是")) continue;
    // WT 时态码：数字 8800+/5700+ 不在词表里，天然被词表过滤；Strong 编号去掉前导零对齐词表
    const id = `${m[3]}${m[4].replace(/^0+(?=\d)/, "")}`;
    if (!wanted.has(id)) continue;

    // opencc 不转助词「著」→「着」；本仓和合本正文用「着」，这里机械转
    const simp = t2s(token).replaceAll("著", "着");
    const tokens = tokenTable.get(id) ?? [];
    let ti = tokens.indexOf(simp);
    if (ti < 0) {
      ti = tokens.length;
      tokens.push(simp);
    }
    tokenTable.set(id, tokens);
    const r = renderings.get(id) ?? new Map();
    r.set(simp, (r.get(simp) ?? 0) + 1);
    renderings.set(id, r);
    counts.set(id, (counts.get(id) ?? 0) + 1);

    const occ = occurrenceIndex(text, token, tagPos);
    const byCh = chaptersByBook.get(book) ?? new Map();
    const rows = byCh.get(chapter) ?? [];
    rows.push([verse, id, ti, occ]); // 词序号等词表定稿后在组装时回填
    byCh.set(chapter, rows);
    chaptersByBook.set(book, byCh);
  }
}

/* 2. 过滤：逐条对本仓和合本简体正文解析定位，定位不到的出现不进索引（运行时标的就是这份文本） */
const cuvPath = path.join(ROOT, "data/bible/uploads/cuv-simp.json");
const cuv = fs.existsSync(cuvPath) ? JSON.parse(fs.readFileSync(cuvPath, "utf8")).books : null;
let totalRows = 0;
let resolvedRows = 0;
const dropSamples = [];
for (const [book, byCh] of chaptersByBook) {
  for (const [ch, rows] of byCh) {
    const verses = cuv?.[book]?.[ch];
    const kept = [];
    for (const row of rows) {
      totalRows += 1;
      const [v, id, ti, occ] = row;
      const token = tokenTable.get(id)[ti];
      const text = verses?.[v];
      let seen = -1;
      let hit = false;
      for (let p = text ? text.indexOf(token) : -1; p >= 0; p = text.indexOf(token, p + 1)) {
        seen += 1;
        if (seen === occ) {
          hit = true;
          break;
        }
      }
      if (hit) {
        kept.push(row);
        resolvedRows += 1;
      } else if (dropSamples.length < 10) {
        dropSamples.push(`${book} ${ch}:${v} ${id}「${token}」occ=${occ}`);
      }
    }
    if (kept.length) byCh.set(ch, kept);
    else byCh.delete(ch);
  }
  if (!byCh.size) chaptersByBook.delete(book);
}
for (const s of dropSamples) console.log(`丢弃（本仓和合本定位不到）：${s}`);
console.log(`定位 ${resolvedRows}/${totalRows}（丢弃 ${totalRows - resolvedRows} 条）`);
for (const [id, n] of counts) if (n < 3) console.log(`注意 ${id}：全本只出现 ${n} 次`);

/* 3. 词表定稿：去掉全本没出现、或词义和词形都拿不到的词 */
const words = WORDS.filter((id) => (counts.get(id) ?? 0) > 0);
for (const id of WORDS) if (!(counts.get(id) ?? 0)) console.log(`跳过 ${id}：dunv 里没有出现`);

const cardsOut = {};
const noLex = [];
for (const id of words) {
  const lang = id[0];
  const num = Number(id.slice(1));
  const fhl = fhlDict[lang].get(String(num).padStart(5, "0"));
  const sb = step.get(`${lang}${String(num).padStart(4, "0")}`);
  if (!fhl?.defs.length && !sb?.gloss) {
    noLex.push(id);
    continue;
  }
  const renderingsOut = [...(renderings.get(id) ?? new Map())]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([tok, n]) => `${tok} ${n}`);
  cardsOut[id] = {
    w: sb?.word || fhl?.word || "",
    t: sb?.translit || fhl?.translit || "",
    s: id,
    ...(fhl?.pos ? { p: t2s(fhl.pos) } : {}),
    ...(fhl?.defs.length ? { d: fhl.defs.map((s) => t2s(s)) } : {}),
    ...(sb?.gloss ? { g: sb.gloss } : {}),
    r: renderingsOut,
  };
}
for (const id of noLex) {
  console.log(`跳过词卡 ${id}：信望愛字典和 STEPBible 都没有条目`);
  words.splice(words.indexOf(id), 1);
}

/* 4. 组装 */
const wordIdx = new Map(words.map((w, i) => [w, i]));
const tokensOut = {};
const tokensTOut = {};
for (const id of words) {
  const tokens = tokenTable.get(id) ?? [];
  tokensOut[id] = tokens;
  const trad = tokens.map(s2t);
  if (trad.some((t, i) => t !== tokens[i])) tokensTOut[id] = trad;
}
const booksOut = {};
for (const [book, byCh] of chaptersByBook) {
  const chOut = {};
  for (const [ch, rows] of byCh) {
    const kept = rows.filter(([, id]) => wordIdx.has(id));
    if (!kept.length) continue;
    kept.sort((a, b) => a[0] - b[0]);
    chOut[ch] = kept.map(([v, id, ti, occ]) => [v, wordIdx.get(id), ti, occ]);
  }
  if (Object.keys(chOut).length) booksOut[book] = chOut;
}

const index = {
  v: 1,
  origin: "https://bible.fhl.net",
  list: words,
  tokens: tokensOut,
  ...(Object.keys(tokensTOut).length ? { tokensT: tokensTOut } : {}),
  books: booksOut,
};
const cards = {
  v: 1,
  credit: "原文词形与转写：STEP Bible (stepbible.org)，CC BY 4.0；中文词义：信望愛原文字典（bible.fhl.net）；译词统计按信望愛「和合本含Strong编号」数据自动统计。",
  cards: cardsOut,
};

/* 5. 写文件 */
fs.writeFileSync(path.join(DATA_DIR, "read-orig-words.json"), JSON.stringify(index));
fs.writeFileSync(path.join(DATA_DIR, "read-orig-word-cards.json"), JSON.stringify(cards));

const size = (p) => `${(fs.statSync(p).size / 1024).toFixed(1)} KB`;
const shippedRows = Object.values(booksOut).reduce((s, byCh) => s + Object.values(byCh).reduce((n, rows) => n + rows.length, 0), 0);
console.log(`词数 ${words.length}，出现 ${resolvedRows} 处，覆盖 ${Object.keys(booksOut).length} 卷`);
console.log(`索引 data/read-orig-words.json ${size(path.join(DATA_DIR, "read-orig-words.json"))}`);
console.log(`词卡 data/read-orig-word-cards.json ${size(path.join(DATA_DIR, "read-orig-word-cards.json"))}`);

/* 抽查输出：约 21:15-17（agape/phileo 都译作爱的样例） */
const jhn21 = booksOut.JHN?.[21];
if (jhn21) {
  for (const [v, wi, ti, occ] of jhn21[15]?.slice(0, 4) ?? []) {
    console.log(`约21:15 → 第${v}节 ${words[wi]}（${tokensOut[words[wi]][ti]}）第 ${occ} 次出现`);
  }
}
