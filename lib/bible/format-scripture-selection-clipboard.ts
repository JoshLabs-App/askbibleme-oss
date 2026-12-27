import { formatVerseNumberLabel } from "@/lib/bible/resolve-same-as-previous-verse";

/** 选中的一节（合并节带 verseEnd） */
export type SelectedScriptureVerse = {
  verse: number;
  verseEnd?: number;
  text: string;
};

function sortedRows(rows: readonly SelectedScriptureVerse[]): SelectedScriptureVerse[] {
  return [...rows].sort((a, b) => a.verse - b.verse);
}

/** 节号区间压缩：16、17、19 → 「16-17, 19」；合并节（16-17）照原样并入 */
export function formatSelectedVerseNumbers(
  rows: readonly SelectedScriptureVerse[],
  listSep = ", ",
): string {
  const ranges: Array<[number, number]> = [];
  for (const row of sortedRows(rows)) {
    const end = row.verseEnd != null && row.verseEnd > row.verse ? row.verseEnd : row.verse;
    const last = ranges[ranges.length - 1];
    if (last && row.verse <= last[1] + 1) {
      last[1] = Math.max(last[1], end);
    } else {
      ranges.push([row.verse, end]);
    }
  }
  return ranges.map(([s, e]) => formatVerseNumberLabel(s, e)).join(listSep);
}

/** 出处：「约翰福音 3:16-17, 19」 */
export function formatSelectedVersesReference(opts: {
  bookName: string;
  chapter: number;
  rows: readonly SelectedScriptureVerse[];
  listSep?: string;
}): string {
  return `${opts.bookName} ${opts.chapter}:${formatSelectedVerseNumbers(opts.rows, opts.listSep)}`;
}

/**
 * 多节复制 / 分享的纯文本：第一行出处（带译本），下面是经文；
 * 只选一节时不再重复节号，多节时每行前面带节号，方便对照。
 */
export function formatScriptureSelectionClipboard(opts: {
  bookName: string;
  chapter: number;
  rows: readonly SelectedScriptureVerse[];
  translationName?: string | null;
  cjk?: boolean;
  listSep?: string;
}): string {
  const rows = sortedRows(opts.rows).filter((r) => r.text.trim().length > 0);
  if (rows.length === 0) return "";
  const ref = formatSelectedVersesReference({ ...opts, rows });
  const tr = opts.translationName?.trim();
  const head = tr ? (opts.cjk ? `${ref}（${tr}）` : `${ref} (${tr})`) : ref;
  if (rows.length === 1) return `${head}\n${rows[0]!.text.trim()}`;
  const body = rows
    .map((r) => `${formatVerseNumberLabel(r.verse, r.verseEnd)} ${r.text.trim()}`)
    .join("\n");
  return `${head}\n${body}`;
}
