"use client";

import { useCallback, useMemo, useState } from "react";
import type { LoadedChapterVerse } from "@/lib/bible/loaded-chapter-verse";
import type { DisplayChapterVerse } from "@/lib/bible/resolve-same-as-previous-verse";
import {
  formatScriptureSelectionClipboard,
  formatSelectedVersesReference,
  type SelectedScriptureVerse,
} from "@/lib/bible/format-scripture-selection-clipboard";
import { copyPlainText } from "@/lib/read/copy-plain-text";
import { readChapterVerseTextHighlights, writeVerseTextHighlightIndices } from "@/lib/read/read-verse-text-highlights";
import type { ChapterHighlightMap } from "@/lib/read/read-verse-highlight-utils";
import type { ScriptureVerseBookmarkRef } from "@/lib/bible/scripture-verse-bookmarks";
import type { VerseShareCardPayload } from "@/components/bible/VerseShareCardModal";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";

type BridgeLike = {
  platform?: string;
  call?: (method: string, args?: Record<string, unknown>) => Promise<unknown>;
};

function shellBridge(): BridgeLike | null {
  if (typeof window === "undefined") return null;
  return (window as unknown as { AskBibleBridge?: BridgeLike }).AskBibleBridge ?? null;
}

/** 选中经节时轻震一下（壳里走原生触感，网页走 vibrate） */
export function verseSelectionHaptic() {
  try {
    void shellBridge()?.call?.("shell.haptic", { style: "light" })?.catch(() => {});
  } catch {
    /* 没有桥：忽略 */
  }
}

type Options = {
  bookId: string;
  bookName: string;
  chapter: number;
  translationId: string;
  locale: string;
  displayVerses: DisplayChapterVerse<LoadedChapterVerse>[];
  translationName: string;
  isBookmarked: (ref: Pick<ScriptureVerseBookmarkRef, "translationId" | "bookId" | "chapter" | "verse">) => boolean;
  toggleBookmark: (ref: ScriptureVerseBookmarkRef) => Promise<boolean>;
  highlightMap: ChapterHighlightMap;
  onHighlightsChanged: (next: ChapterHighlightMap, color: string | null) => void;
  onShareCard: (payload: VerseShareCardPayload) => void;
  onFeedback: (message: string) => void;
};

function say(locale: string, zh: string, en: string) {
  if (locale === "en") return en;
  return locale === "zh-TW" ? toZhTwText(zh) : zh;
}

/**
 * 读经页选经文（2026-12-13 重做）：长按 / 右键一节即进入选择，选中的节整节上底色；
 * 再点其他节加选、点已选的取消，全部取消即退出；底部操作栏负责复制、分享、收藏、上色、书签图。
 */
export function useReadVerseSelection(o: Options) {
  const [selected, setSelected] = useState<number[]>([]);
  const active = selected.length > 0;
  const cjk = o.locale !== "en";
  const listSep = cjk ? "，" : ", ";

  const rows = useMemo<SelectedScriptureVerse[]>(() => {
    const out: SelectedScriptureVerse[] = [];
    for (const verse of selected) {
      const row = o.displayVerses.find((v) => v.verse === verse);
      if (row) out.push({ verse: row.verse, verseEnd: row.verseEnd, text: row.text });
    }
    return out.sort((a, b) => a.verse - b.verse);
  }, [o.displayVerses, selected]);

  const reference = useMemo(
    () => (rows.length ? formatSelectedVersesReference({ bookName: o.bookName, chapter: o.chapter, rows, listSep }) : ""),
    [listSep, o.bookName, o.chapter, rows],
  );

  const clear = useCallback(() => setSelected([]), []);

  /** 长按：没在选就开始选这一节；已在选就加选 / 取消这一节 */
  const startOrToggle = useCallback((verse: number) => {
    verseSelectionHaptic();
    setSelected((prev) =>
      prev.includes(verse) ? prev.filter((v) => v !== verse) : [...prev, verse].sort((a, b) => a - b),
    );
  }, []);

  const toggle = useCallback((verse: number) => {
    setSelected((prev) =>
      prev.includes(verse) ? prev.filter((v) => v !== verse) : [...prev, verse].sort((a, b) => a - b),
    );
  }, []);

  const clipboardText = useCallback(
    () =>
      formatScriptureSelectionClipboard({
        bookName: o.bookName,
        chapter: o.chapter,
        rows,
        translationName: o.translationName,
        cjk,
        listSep,
      }),
    [cjk, listSep, o.bookName, o.chapter, o.translationName, rows],
  );

  const copy = useCallback(() => {
    const text = clipboardText();
    if (!text) return;
    const ref = reference;
    void copyPlainText(text).then((ok) =>
      o.onFeedback(ok ? say(o.locale, `已复制 ${ref}`, `Copied ${ref}`) : say(o.locale, "复制失败，请重试", "Copy failed. Please try again.")),
    );
    clear();
  }, [clear, clipboardText, o, reference]);

  const share = useCallback(() => {
    const text = clipboardText();
    if (!text) return;
    const bridge = shellBridge();
    const native = bridge?.platform === "ios" || bridge?.platform === "android";
    clear();
    if (native && bridge?.call) {
      void bridge.call("sys.shareImage", { text }).catch(() => {
        void copyPlainText(text).then((ok) => ok && o.onFeedback(say(o.locale, "已复制，可粘贴分享", "Copied. Paste to share.")));
      });
      return;
    }
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      void navigator.share({ text }).catch(() => {
        /* 用户取消分享：什么也不做 */
      });
      return;
    }
    void copyPlainText(text).then((ok) => ok && o.onFeedback(say(o.locale, "已复制，可粘贴分享", "Copied. Paste to share.")));
  }, [clear, clipboardText, o]);

  const ref = (row: SelectedScriptureVerse): ScriptureVerseBookmarkRef & { verseEnd?: number } => ({
    bookId: o.bookId,
    bookName: o.bookName,
    chapter: o.chapter,
    verse: row.verse,
    verseEnd: row.verseEnd,
    translationId: o.translationId,
    text: row.text,
  });

  const allBookmarked =
    rows.length > 0 &&
    rows.every((row) => o.isBookmarked({ translationId: o.translationId, bookId: o.bookId, chapter: o.chapter, verse: row.verse }));

  const toggleBookmarks = useCallback(() => {
    const targets = rows.filter(
      (row) =>
        o.isBookmarked({ translationId: o.translationId, bookId: o.bookId, chapter: o.chapter, verse: row.verse }) ===
        allBookmarked,
    );
    void (async () => {
      for (const row of targets) await o.toggleBookmark(ref(row));
      o.onFeedback(allBookmarked ? say(o.locale, "已取消收藏", "Removed from saved") : say(o.locale, `已收藏 ${reference}`, `Saved ${reference}`));
    })();
    clear();
  }, [allBookmarked, clear, o, reference, rows]);

  /** 当前所选经节共有的颜色（全是同一种才算） */
  const currentColor = useMemo(() => {
    let color: string | null = null;
    for (const row of rows) {
      const m = o.highlightMap.get(row.verse);
      const c = m && m.size ? (m.values().next().value ?? null) : null;
      if (!c || (color && color !== c)) return null;
      color = c;
    }
    return color;
  }, [o.highlightMap, rows]);

  const paint = useCallback(
    (hex: string | null) => {
      for (const row of rows) {
        const entries: [number, string][] = hex != null ? Array.from({ length: row.text.length }, (_, i) => [i, hex]) : [];
        writeVerseTextHighlightIndices(
          { translationId: o.translationId, bookId: o.bookId, chapter: o.chapter, verse: row.verse },
          entries,
        );
      }
      o.onHighlightsChanged(
        readChapterVerseTextHighlights({ translationId: o.translationId, bookId: o.bookId, chapter: o.chapter }),
        hex,
      );
      o.onFeedback(hex != null ? say(o.locale, "已上色", "Highlighted") : say(o.locale, "已清除颜色", "Highlight cleared"));
      clear();
    },
    [clear, o, rows],
  );

  const openShareCard = useCallback(() => {
    if (!rows.length) return;
    const text =
      rows.length === 1
        ? rows[0]!.text.trim()
        : rows.map((r) => r.text.trim()).join(cjk ? "" : " ");
    o.onShareCard({ reference, text, translationName: o.translationName });
    clear();
  }, [cjk, clear, o, reference, rows]);

  return {
    selected,
    active,
    reference,
    allBookmarked,
    currentColor,
    clear,
    startOrToggle,
    toggle,
    copy,
    share,
    toggleBookmarks,
    paint,
    openShareCard,
  };
}
