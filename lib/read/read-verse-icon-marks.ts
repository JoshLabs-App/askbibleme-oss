import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReadIllustrationTextMark } from "@/lib/read/read-illustrations";

/**
 * 读经页节末小图标（神学辨正、异端辨识共用）：经文出现在某个条目里时，在该节末尾放一个小图标，点开看条目。
 * 索引是「章 → [起节, 止节, 条目 id]」的 JSON，由对应的 tools/gen-*.mjs 生成，单一来源，不手抄。
 * 范围经文整段覆盖，图标只放在范围的第一节；点开的卡里列出本节被覆盖的全部条目。
 */
export type VerseIconRow = [start: number, end: number, id: string];
type VerseIconIndex = Record<string, VerseIconRow[]>;
type MarkFlag = "doctrine" | "heresy";

export function createVerseIconMarks(opts: {
  /** 标记 id 前缀，如 "dx:" */
  prefix: string;
  /** 一章最多放几个图标，多了只留最靠前的 */
  cap: number;
  /** 标记对象上的类型标志，决定图标样式 */
  flag: MarkFlag;
  loadIndex: () => Promise<unknown>;
}) {
  const { prefix, cap, flag } = opts;
  let cached: VerseIconIndex | null = null;
  let pending: Promise<VerseIconIndex> | null = null;
  function loadIndex(): Promise<VerseIconIndex> {
    pending ??= opts.loadIndex().then((m) => {
      const mod = m as { default?: unknown };
      return (cached = (mod.default ?? m) as VerseIconIndex);
    });
    return pending;
  }

  /** 这一章的条目行；没有或数据没到都返回空数组（不挡阅读） */
  function useRows(bookId: string, chapter: number): readonly VerseIconRow[] {
    const [index, setIndex] = useState<VerseIconIndex | null>(cached);
    useEffect(() => {
      if (cached) return;
      let live = true;
      void loadIndex().then((i) => live && setIndex(i), () => undefined);
      return () => {
        live = false;
      };
    }, []);
    return useMemo(() => index?.[`${bookId.toUpperCase()}.${chapter}`] ?? [], [index, bookId, chapter]);
  }

  /** 这一节被哪些条目覆盖（含范围经文中间的节） */
  function idsForVerse(rows: readonly VerseIconRow[], verse: number): string[] {
    return [...new Set(rows.filter(([s, e]) => verse >= s && verse <= e).map((r) => r[2]))];
  }

  /** 要放图标的节：有条目从这一节开始的节；超过上限只留最靠前的 */
  function markVerses(rows: readonly VerseIconRow[]): number[] {
    return [...new Set(rows.map((r) => r[0]))].sort((a, b) => a - b).slice(0, cap);
  }

  /** 节末尾的图标标记：start = end = 正文长度，由正文渲染成节末小图标 */
  function markFor(verse: number, textLength: number, label: string): ReadIllustrationTextMark {
    return { id: `${prefix}${verse}`, start: textLength, end: textLength, thumb: "", label, [flag]: true };
  }

  /** 读经页用：这一章每节的图标标记，和点开时本节命中的条目。显示节可能合并了几节经文，按覆盖的节算 */
  function useVerseMarks(
    bookId: string,
    chapter: number,
    displayVerses: readonly { verse: number; text: string; coveredVerses: readonly number[] }[],
    label: string,
  ) {
    const rows = useRows(bookId, chapter);
    const marks = useMemo(() => {
      const m = new Map<number, ReadIllustrationTextMark>();
      for (const v of markVerses(rows)) {
        const dv = displayVerses.find((x) => x.coveredVerses.includes(v));
        if (dv && !m.has(dv.verse)) m.set(dv.verse, markFor(dv.verse, dv.text.length, label));
      }
      return m;
    }, [rows, displayVerses, label]);
    const [openVerse, setOpenVerse] = useState<number | null>(null);
    useEffect(() => setOpenVerse(null), [bookId, chapter]);
    const open = useCallback((id: string) => setOpenVerse(Number(id.slice(prefix.length))), []);
    const close = useCallback(() => setOpenVerse(null), []);
    /** 把图标标记接到这一节已有的标记后面 */
    const attach = useCallback(
      (verse: number, base: ReadIllustrationTextMark[] | null) => {
        const mk = marks.get(verse);
        return mk ? [...(base ?? []), mk] : base;
      },
      [marks],
    );
    const dv = openVerse == null ? null : displayVerses.find((x) => x.verse === openVerse);
    const ids = dv ? [...new Set(dv.coveredVerses.flatMap((cv) => idsForVerse(rows, cv)))] : null;
    return { attach, open, sheetProps: { ids, onClose: close } };
  }

  return { prefix, useRows, idsForVerse, markVerses, markFor, useVerseMarks };
}
