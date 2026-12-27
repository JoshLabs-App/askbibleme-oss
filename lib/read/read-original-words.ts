import { nthOccurrence, useLazyChapterRows } from "@/lib/read/read-lazy-shared";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import type { ReadIllustrationTextMark } from "@/lib/read/read-illustrations";

/**
 * 读经页「原文参考」（说明见 docs/read-orig-words.md）。
 * 常用原文词在和合本里的对应字可点开卡片：原文词、转写、Strong、词义、和合本译词。
 * 数据 data/read-orig-words.json（标记索引）和 data/read-orig-word-cards.json（词卡，点开才取）
 * 都由 tools/gen-read-orig-words.mjs 从公开数据自动生成，不手改。
 */

/** [节, 词序号（list 里第几个词）, 译词序号, 该译词在本节正文里的第几次出现（0 起）] */
export type ReadOrigWordRow = [verse: number, w: number, ti: number, occ: number];

export type ReadOrigWordsIndex = {
  v: number;
  origin: string;
  list: string[];
  tokens: Record<string, string[]>;
  /** 词的繁体写法（和简体不同的才有）；繁体译本正文按这份找词 */
  tokensT?: Record<string, string[]>;
  books: Record<string, Record<string, ReadOrigWordRow[]>>;
};

export type ReadOrigWordCard = {
  /** 原文词形（希伯来文 / 希腊文） */
  w: string;
  /** 转写 */
  t: string;
  /** Strong 编号，如 G25 / H2617 */
  s: string;
  /** 词类 */
  p?: string;
  /** 中文词义（信望愛原文字典，人写内容，开源） */
  d?: string[];
  /** 英文简释（STEP Bible） */
  g?: string;
  /** 和合本译词统计（自动统计，前 6 个）：「爱 59」 */
  r: string[];
};

export const ORIG_WORD_MARK_PREFIX = "ow:";

let cached: ReadOrigWordsIndex | null = null;
let pending: Promise<ReadOrigWordsIndex> | null = null;

function loadIndex(): Promise<ReadOrigWordsIndex> {
  pending ??= import("@/data/read-orig-words.json").then(
    (m) => (cached = (m.default ?? m) as unknown as ReadOrigWordsIndex),
  );
  return pending;
}

export type OriginalWordsForChapter = { data: ReadOrigWordsIndex; rows: readonly ReadOrigWordRow[] };

/** 这一章有原文词、开关开着、数据到了才返回；否则 null，读经页和原来一样（数据缺失不挡打开） */
export function useOriginalWords(
  bookId: string,
  chapter: number,
  enabled: boolean,
): OriginalWordsForChapter | null {
  return useLazyChapterRows<ReadOrigWordsIndex, ReadOrigWordRow>(cached, loadIndex, bookId, chapter, enabled);
}

export type ReadOrigWordCardFile = { v: number; credit: string; cards: Record<string, ReadOrigWordCard> };
let cardsFile: Promise<ReadOrigWordCardFile> | null = null;

/** 词卡内容点开才取（和人物、地点卡片同一策略） */
export function loadOriginalWordCardFile(): Promise<ReadOrigWordCardFile | null> {
  cardsFile ??= import("@/data/read-orig-word-cards.json").then(
    (m) => (m.default ?? m) as unknown as ReadOrigWordCardFile,
  );
  return cardsFile.then((f) => f ?? null, () => null);
}

/** token 的几种写法：简体、繁体（数据里带的）、运行时繁体转换兜底 */
function tokenVariants(data: ReadOrigWordsIndex, id: string, ti: number, convert: (s: string) => string): string[] {
  const token = data.tokens[id]?.[ti];
  if (!token) return [];
  const out = [token];
  const trad = data.tokensT?.[id]?.[ti];
  if (trad && trad !== token) out.push(trad);
  const converted = convert(token);
  if (converted !== token && !out.includes(converted)) out.push(converted);
  return out;
}

/**
 * 把这一节的原文词标记落到字上。rows 是这一章的行（只处理正文属于本节的那些）；
 * 和已有标记（人名、地名）重叠的不标，免得一个词两种线。
 */
export function resolveOriginalWordMarks(
  text: string,
  verse: number,
  rows: readonly ReadOrigWordRow[],
  data: ReadOrigWordsIndex,
  existing: readonly ReadIllustrationTextMark[] | null,
  convert: (s: string) => string,
): ReadIllustrationTextMark[] | null {
  if (!rows.length) return null;
  const out: ReadIllustrationTextMark[] = existing ? [...existing] : [];
  for (const [v, wi, ti, occ] of rows) {
    if (v !== verse) continue; // 「并于上节」的合并节没有自己的正文：不标
    const id = data.list[wi];
    if (!id) continue;
    for (const token of tokenVariants(data, id, ti, convert)) {
      const hit = nthOccurrence(text, token, occ);
      if (!hit) continue;
      const [start, end] = hit;
      if (out.some((m) => start < m.end && end > m.start)) break;
      out.push({
        id: `${ORIG_WORD_MARK_PREFIX}${id}`,
        start,
        end,
        thumb: "",
        label: id,
        orig: true,
      });
      break;
    }
  }
  if (!out.length) return null;
  out.sort((a, b) => a.start - b.start);
  return out;
}

/** 两个来源的标记合并：已有标记（人名、地名）优先，重叠的原文词标记丢弃 */
export function mergeWithOriginalWordMarks(
  existing: readonly ReadIllustrationTextMark[] | null,
  wordMarks: readonly ReadIllustrationTextMark[] | null,
): ReadIllustrationTextMark[] | null {
  if (!existing?.length) return wordMarks && wordMarks.length ? [...wordMarks] : null;
  if (!wordMarks?.length) return [...existing];
  const out: ReadIllustrationTextMark[] = [...existing];
  for (const w of wordMarks) {
    if (existing.some((m) => w.start < m.end && w.end > m.start)) continue;
    out.push(w);
  }
  out.sort((a, b) => a.start - b.start);
  return out;
}
