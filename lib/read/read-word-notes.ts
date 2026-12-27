import { useMemo } from "react";
import { nthOccurrence, useLazyChapterRows } from "@/lib/read/read-lazy-shared";
import type { ReadIllustrationTextMark } from "@/lib/read/read-illustrations";

/**
 * 读经页「词条注释」（说明见 docs/WORD-NOTES-PLAN.md）。
 * 钱和度量、习俗和器物、官职和群体、节期和制度、时间和地理背景：正文里的词点开看简明背景卡。
 * 数据 data/read-word-notes.json（标记索引）和 data/read-word-note-cards.json（卡片，点开才取）
 * 都由 tools/gen-word-notes.mjs 从 data/word-notes/words.json 生成，不手改。
 */

/** [节, 词条序号（list 里第几个）, 正文里的字, 该字在本节第几次出现（0 起）] */
export type ReadWordNoteRow = [verse: number, w: number, token: string, occ: number];

export type ReadWordNotesIndex = {
  v: number;
  list: string[];
  books: Record<string, Record<string, ReadWordNoteRow[]>>;
};

export type ReadWordNoteImage = {
  /** 本站路径，如 /read/word-note/xxx.webp */
  src: string;
  /** 实拍照片 / 考古资料 / 模型 / 复制品照片 */
  kind: string;
  /** 说明：是什么、现藏何处 */
  cap: string;
  /** 作者 · 授权 */
  credit: string;
  /** 原图页面 */
  source: string;
};

export type ReadWordNoteCard = {
  /** 标题 */
  t: string;
  /** 类别 */
  c: string;
  /** 时代（同词分时代的条目才有） */
  e?: string;
  /** 一句话说明 */
  g: string;
  /** 现代怎么理解 */
  m: string;
  /** 依据类别（中文） */
  b: string[];
  /** 把握：A 有直接证据 / B 通说 / C 有争议或待查 */
  k: "A" | "B" | "C";
  /** 出处和相关经文：书.章.节 */
  r: string[];
  /** 相关：词条 id、人物卡 / 地点卡 id */
  s?: string[];
  /** 配图（只收实拍、考古、模型 / 复制品照片） */
  i?: ReadWordNoteImage;
  /** 其它词条的标题，供相关词条显示 */
};

export type ReadWordNoteCardFile = {
  v: number;
  credit: string;
  cards: Record<string, ReadWordNoteCard>;
};

export const WORD_NOTE_MARK_PREFIX = "wn:";

let cached: ReadWordNotesIndex | null = null;
let pending: Promise<ReadWordNotesIndex> | null = null;

function loadIndex(): Promise<ReadWordNotesIndex> {
  pending ??= import("@/data/read-word-notes.json").then(
    (m) => (cached = (m.default ?? m) as unknown as ReadWordNotesIndex),
  );
  return pending;
}

export type WordNotesForChapter = { data: ReadWordNotesIndex; rows: readonly ReadWordNoteRow[] };

/** 这一章有词条、开关开着、数据到了才返回；否则 null，读经页和原来一样（数据缺失不挡打开） */
export function useWordNotes(bookId: string, chapter: number, enabled: boolean): WordNotesForChapter | null {
  return useLazyChapterRows<ReadWordNotesIndex, ReadWordNoteRow>(cached, loadIndex, bookId, chapter, enabled);
}

let cardsFile: Promise<ReadWordNoteCardFile> | null = null;

/** 卡片内容点开才取（和人物、地点、原文词卡同一策略） */
export function loadWordNoteCardFile(): Promise<ReadWordNoteCardFile | null> {
  cardsFile ??= import("@/data/read-word-note-cards.json").then(
    (m) => (m.default ?? m) as unknown as ReadWordNoteCardFile,
  );
  return cardsFile.then((f) => f ?? null, () => null);
}

/**
 * 把这一节的词条标记落到字上。rows 是这一章的行（只处理属于本节的）；
 * 和已有标记（人名、地名）重叠的不标。繁体译本用 convert 兜底再找一次。
 */
export function resolveWordNoteMarks(
  text: string,
  verse: number,
  rows: readonly ReadWordNoteRow[],
  data: ReadWordNotesIndex,
  existing: readonly ReadIllustrationTextMark[] | null,
  convert: (s: string) => string,
): ReadIllustrationTextMark[] | null {
  if (!rows.length) return null;
  const out: ReadIllustrationTextMark[] = existing ? [...existing] : [];
  for (const [v, wi, token, occ] of rows) {
    if (v !== verse) continue;
    const id = data.list[wi];
    if (!id) continue;
    const variants = [token];
    const converted = convert(token);
    if (converted !== token) variants.push(converted);
    for (const t of variants) {
      const hit = nthOccurrence(text, t, occ);
      if (!hit) continue;
      const [start, end] = hit;
      if (out.some((m) => start < m.end && end > m.start)) break;
      out.push({ id: `${WORD_NOTE_MARK_PREFIX}${id}`, start, end, thumb: "", label: id, note: true });
      break;
    }
  }
  if (!out.length) return null;
  out.sort((a, b) => a.start - b.start);
  return out;
}

/** 一章的词条标记：按节分好，供正文合并。 */
export function useWordNoteMarks(
  bookId: string,
  chapter: number,
  enabled: boolean,
  verses: readonly { verse: number; text: string }[],
  convert: (s: string) => string,
): Map<number, ReadIllustrationTextMark[]> | null {
  const notes = useWordNotes(bookId, chapter, enabled);
  return useMemo(() => {
    if (!notes) return null;
    const rowsByVerse = new Map<number, ReadWordNoteRow[]>();
    for (const row of notes.rows) {
      const list = rowsByVerse.get(row[0]);
      if (list) list.push(row);
      else rowsByVerse.set(row[0], [row]);
    }
    const m = new Map<number, ReadIllustrationTextMark[]>();
    for (const dv of verses) {
      const rows = rowsByVerse.get(dv.verse);
      if (!rows?.length) continue;
      const marks = resolveWordNoteMarks(dv.text, dv.verse, rows, notes.data, null, convert);
      if (marks?.length) m.set(dv.verse, marks);
    }
    return m;
  }, [notes, verses, convert]);
}
