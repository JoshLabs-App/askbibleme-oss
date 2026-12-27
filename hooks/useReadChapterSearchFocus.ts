import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import {
  readVerseLastManualScrollAt,
  scrollReadChapterVerseIntoView,
} from "@/lib/read/scroll-read-chapter-verse-into-view";

/** 进章后版面还会变（字体、导读卡、宽屏把滚动条归零），这几个时间点再对一次中，用户一动手就停。 */
const RECENTER_DELAYS_MS = [120, 400, 900, 1600] as const;

type FocusRange = { start: number; end: number };

/**
 * 从搜索点进章：把那一节（跨节结果就是那几节）高亮，并滚到可读区正中间（JOSHUA 2026-12-13
 * 「点到这一章里，要高亮及滚动到屏幕中间」）。
 *
 * - 第一次直接跳过去（不做平滑滚动：从章首滑到几十节之后太慢，而且刚在结果列表里滑过会被当成「手滑让位」跳过）。
 * - 之后在版面稳定前再对几次中；用户进章后自己滑了就不再动。
 * - 高亮一直留着，直到离开这一章，或跟读播到了别的节（不挡跟读的高亮）。
 */
export function useReadChapterSearchFocus(args: {
  anchorKey: string;
  initialFocusVerse: number | null;
  initialFocusVerseEnd: number | null;
  displayVerses: ReadonlyArray<{ verse: number }>;
  verseToPrimary: ReadonlyMap<number, number>;
  verseElRefs: MutableRefObject<(HTMLElement | null)[]>;
  audioDockVisible: boolean;
  followVerse: number | null;
}): ReadonlySet<number> {
  const {
    anchorKey,
    initialFocusVerse,
    initialFocusVerseEnd,
    displayVerses,
    verseToPrimary,
    verseElRefs,
    audioDockVisible,
    followVerse,
  } = args;

  const toRange = (): FocusRange | null =>
    initialFocusVerse == null
      ? null
      : {
          start: initialFocusVerse,
          end:
            initialFocusVerseEnd != null && initialFocusVerseEnd > initialFocusVerse
              ? Math.min(initialFocusVerseEnd, initialFocusVerse + 20)
              : initialFocusVerse,
        };

  const [range, setRange] = useState<FocusRange | null>(toRange);
  const scrolledRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const dockRef = useRef(audioDockVisible);
  dockRef.current = audioDockVisible;
  const followAtFocusRef = useRef<number | null | undefined>(undefined);

  /** 换章、或同一章换了要定位的节：重新高亮、重新居中（首次挂载时上面的初值已经是对的）。 */
  const focusKey = `${anchorKey}|${initialFocusVerse ?? ""}|${initialFocusVerseEnd ?? ""}`;
  const focusKeyRef = useRef(focusKey);
  useEffect(() => {
    if (focusKeyRef.current === focusKey) return;
    focusKeyRef.current = focusKey;
    setRange(toRange());
    scrolledRef.current = false;
    followAtFocusRef.current = undefined;
  });

  useEffect(
    () => () => {
      for (const t of timersRef.current) window.clearTimeout(t);
      timersRef.current = [];
    },
    [anchorKey],
  );

  const focusVerses = useMemo(() => {
    const out = new Set<number>();
    if (!range) return out;
    for (let n = range.start; n <= range.end; n += 1) out.add(verseToPrimary.get(n) ?? n);
    return out;
  }, [range, verseToPrimary]);

  /** 跟读往下播了（换了节），搜索高亮让位。 */
  useEffect(() => {
    if (focusVerses.size === 0) {
      followAtFocusRef.current = undefined;
      return;
    }
    if (followAtFocusRef.current === undefined) {
      followAtFocusRef.current = followVerse;
      return;
    }
    if (followVerse !== followAtFocusRef.current) setRange(null);
  }, [focusVerses, followVerse]);

  useLayoutEffect(() => {
    if (focusVerses.size === 0 || scrolledRef.current) return;
    const focusEls = (): HTMLElement[] => {
      const els: HTMLElement[] = [];
      displayVerses.forEach((v, i) => {
        const el = verseElRefs.current[i];
        if (focusVerses.has(v.verse) && el && el.isConnected) els.push(el);
      });
      return els;
    };
    if (focusEls().length === 0) return;
    scrolledRef.current = true;
    const startedAt = Date.now();
    const center = () => {
      if (readVerseLastManualScrollAt() > startedAt) return;
      const els = focusEls();
      if (els.length === 0) return;
      scrollReadChapterVerseIntoView(els[0]!, {
        audioDockVisible: dockRef.current,
        behavior: "auto",
        focusEls: els,
        minDeltaPx: 2,
      });
    };
    center();
    for (const t of timersRef.current) window.clearTimeout(t);
    timersRef.current = RECENTER_DELAYS_MS.map((ms) => window.setTimeout(center, ms));
  }, [focusVerses, displayVerses, verseElRefs]);

  return focusVerses;
}
