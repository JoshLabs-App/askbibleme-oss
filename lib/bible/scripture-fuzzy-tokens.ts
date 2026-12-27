import { ZH_SIMP_CHARS, ZH_TRAD_CHARS } from "@/lib/bible/zh-trad-simp-chars";

/**
 * 经文模糊搜索的切词：汉字一字一个记号（繁转简、整词归一、同义字归类），其余文字一词一个（小写、去重音）。
 * 建索引和查询用同一套，保证两边归一方式一致。
 */

/** 查询里只是语气、不带意思的字，比之前先丢掉。 */
export const QUERY_PARTICLES = new Set(Array.from("吗呢吧啊呀哦嘛哇啦"));

/**
 * 同义 / 异体字归类：每组第一个字是代表。只放「换个说法意思不变」的高频字，
 * 宁少勿多——归得太宽会让不相干的经文也冒出来。
 */
const ZH_EQUIV_GROUPS = [
  "他祂牠它",
  "你祢妳您",
  "将把",
  "赐给予",
  "与和跟同及",
  "之的地",
  "曰说",
  "乃是",
  "无没",
  "勿不莫别毋",
  "使叫让令",
  "如像若似",
  "于在",
  "从自",
  "亦也",
  "皆都",
  "甚很极",
  "此这",
  "么麽",
  "里裏裡",
  "们們",
  "向对",
  "惟唯只",
  "人者",
];

/**
 * 整词归一（在繁转简之后比）：不同译本、不同人对神的称呼不一样，搜「上帝爱世人」要能找到「神爱世人」，
 * 记成「主是我的牧人」要能找到「耶和华是我的牧者」。归成一个记号，高亮时覆盖整个词。
 */
const ZH_PHRASE_FOLDS: Array<[string, string]> = [
  ["上帝", "神"],
  ["天主", "神"],
  ["耶和华", "主"],
];

type Folds = {
  t2s: Map<number, number>;
  equiv: Map<number, number>;
  phrases: Map<number, Array<{ rest: number[]; to: number }>>;
  /** 常用汉字区（< U+A000）的查表：繁转简后的码位（0 = 不变），以及是否可能是整词归一的开头。 */
  t2sTable: Uint32Array;
  equivTable: Uint32Array;
  phraseHead: Uint8Array;
};

const FAST_TABLE_SIZE = 0xa000;

let folds: Folds | null = null;

function codesOf(s: string): number[] {
  return Array.from(s, (c) => c.codePointAt(0)!);
}

function getFolds(): Folds {
  if (folds) return folds;
  const t2s = new Map<number, number>();
  const trad = codesOf(ZH_TRAD_CHARS);
  const simp = codesOf(ZH_SIMP_CHARS);
  for (let i = 0; i < trad.length && i < simp.length; i += 1) t2s.set(trad[i]!, simp[i]!);
  const equiv = new Map<number, number>();
  for (const group of ZH_EQUIV_GROUPS) {
    const codes = codesOf(group).map((c) => t2s.get(c) ?? c);
    for (const c of codes.slice(1)) if (c !== codes[0]) equiv.set(c, codes[0]!);
  }
  const phrases = new Map<number, Array<{ rest: number[]; to: number }>>();
  for (const [from, to] of ZH_PHRASE_FOLDS) {
    const codes = codesOf(from);
    const list = phrases.get(codes[0]!) ?? [];
    list.push({ rest: codes.slice(1), to: codes[0] === undefined ? 0 : codesOf(to)[0]! });
    phrases.set(codes[0]!, list);
  }
  const t2sTable = new Uint32Array(FAST_TABLE_SIZE);
  const equivTable = new Uint32Array(FAST_TABLE_SIZE);
  const phraseHead = new Uint8Array(FAST_TABLE_SIZE);
  for (const [k, v] of t2s) if (k < FAST_TABLE_SIZE) t2sTable[k] = v;
  for (const [k, v] of equiv) if (k < FAST_TABLE_SIZE) equivTable[k] = v;
  for (const k of phrases.keys()) if (k < FAST_TABLE_SIZE) phraseHead[k] = 1;
  folds = { t2s, equiv, phrases, t2sTable, equivTable, phraseHead };
  return folds;
}

const LETTER_RE = /[\p{L}\p{N}]/u;
const MARK_RE = /\p{M}/u;

export type TokenWithSpan = { tok: string; start: number; end: number };

function isHanCode(code: number): boolean {
  return (
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0x3400 && code <= 0x4dbf) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0x20000 && code <= 0x3134f)
  );
}

export function isHanChar(tok: string): boolean {
  return isHanCode(tok.codePointAt(0) ?? 0);
}

const MARKS_RE = /\p{M}+/gu;

/** 拉丁等字母文字：去重音（á→a、希伯来文点符）+ 小写。 */
function foldLetter(word: string): string {
  return word.normalize("NFD").replace(MARKS_RE, "").toLowerCase();
}

/**
 * 逐个吐出记号：汉字（繁转简 + 整词归一 + 同义归类后的码位）或外文词（已小写去重音），带原文 [起, 止)。
 * 建索引在这条路上跑一百多万字，所以不用正则判汉字、不为每个字建对象。
 */
export function scanTokens(
  text: string,
  onHan: (code: number, start: number, end: number) => void,
  onWord: (word: string, start: number, end: number) => void,
): void {
  const { t2s, equiv, phrases, t2sTable, equivTable, phraseHead } = getFolds();
  const len = text.length;
  let wordStart = -1;
  let wordFolded = false;
  const flush = (end: number) => {
    const raw = text.slice(wordStart, end);
    onWord(wordFolded ? foldLetter(raw) : raw.toLowerCase(), wordStart, end);
    wordStart = -1;
    wordFolded = false;
  };
  let i = 0;
  while (i < len) {
    let code = text.charCodeAt(i);
    let w = 1;
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < len) {
      code = text.codePointAt(i)!;
      w = 2;
    }
    if (isHanCode(code)) {
      if (wordStart >= 0) flush(i);
      const fast = code < FAST_TABLE_SIZE;
      let simp = fast ? t2sTable[code] || code : (t2s.get(code) ?? code);
      let end = i + w;
      const candidates = simp < FAST_TABLE_SIZE && !phraseHead[simp] ? undefined : phrases.get(simp);
      if (candidates) {
        for (const ph of candidates) {
          let j = end;
          let ok = true;
          for (const want of ph.rest) {
            const c = text.codePointAt(j);
            if (c === undefined || (t2s.get(c) ?? c) !== want) {
              ok = false;
              break;
            }
            j += c > 0xffff ? 2 : 1;
          }
          if (ok) {
            simp = ph.to;
            end = j;
            break;
          }
        }
      }
      onHan(simp < FAST_TABLE_SIZE ? equivTable[simp] || simp : (equiv.get(simp) ?? simp), i, end);
      i = end;
      continue;
    }
    if (code < 0x80) {
      if ((code >= 48 && code <= 57) || (code >= 97 && code <= 122) || (code >= 65 && code <= 90)) {
        if (wordStart < 0) wordStart = i;
      } else if (wordStart >= 0) {
        flush(i);
      }
    } else {
      const ch = text.slice(i, i + w);
      if (LETTER_RE.test(ch)) {
        if (wordStart < 0) wordStart = i;
        wordFolded = true;
      } else if (MARK_RE.test(ch) && wordStart >= 0) {
        /** 希伯来文、天城文的附加符号跟在字母后，不断词（折叠时去掉）。 */
        wordFolded = true;
      } else if (wordStart >= 0) {
        flush(i);
      }
    }
    i += w;
  }
  if (wordStart >= 0) flush(len);
}

/** 切记号并带回原文位置（UTF-16 偏移），汉字逐字、其余按词。 */
export function tokenizeForFuzzySearch(text: string): TokenWithSpan[] {
  const out: TokenWithSpan[] = [];
  scanTokens(
    text,
    (code, start, end) => out.push({ tok: String.fromCodePoint(code), start, end }),
    (word, start, end) => out.push({ tok: word, start, end }),
  );
  return out;
}
