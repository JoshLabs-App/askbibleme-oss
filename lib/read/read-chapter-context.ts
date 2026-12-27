import { useEffect, useState } from "react";

/**
 * 章前背景条与全书导读（说明见 docs/CHAPTER-CONTEXT-PLAN.md）。
 * 数据 data/read-chapter-context.json、data/read-book-intros.json 由 tools/gen-chapter-context.mjs 从
 * data/chapter-context/ 生成，不手改；都是点开才取的懒加载块。
 */

/** [词, 卡 id]：id 为人物卡 / 地点卡（p: f: n: s:）或词条卡（wn:） */
export type ChapterContextLink = [token: string, id: string];

/** [背景文字, 把握 A/B/C, 可点词] */
export type ChapterContextRow = [text: string, conf: "A" | "B" | "C", links: ChapterContextLink[]];

export type BookIntro = {
  author: string;
  to: string;
  bg: string;
  theme: string;
  date: string;
  conf: "A" | "B" | "C";
  links: ChapterContextLink[];
};

type ChapterFile = { v: number; books: Record<string, Record<string, ChapterContextRow>> };
type IntroFile = { v: number; books: Record<string, BookIntro> };

let chapterFile: Promise<ChapterFile> | null = null;
let introFile: Promise<IntroFile> | null = null;

function loadChapterFile(): Promise<ChapterFile> {
  chapterFile ??= import("@/data/read-chapter-context.json").then((m) => (m.default ?? m) as unknown as ChapterFile);
  return chapterFile;
}

function loadIntroFile(): Promise<IntroFile> {
  introFile ??= import("@/data/read-book-intros.json").then((m) => (m.default ?? m) as unknown as IntroFile);
  return introFile;
}

/** 这一章有背景条才返回；数据没到或缺失时 null，读经页和原来一样 */
export function useChapterContext(bookId: string, chapter: number, enabled: boolean): ChapterContextRow | null {
  const [row, setRow] = useState<ChapterContextRow | null>(null);
  useEffect(() => {
    setRow(null);
    if (!enabled) return;
    let alive = true;
    loadChapterFile().then(
      (f) => alive && setRow(f.books[bookId]?.[chapter] ?? null),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [bookId, chapter, enabled]);
  return row;
}

/** 全书导读；undefined = 还在取，null = 这卷没有 */
export function useBookIntro(bookId: string): BookIntro | null | undefined {
  const [intro, setIntro] = useState<BookIntro | null | undefined>(undefined);
  useEffect(() => {
    setIntro(undefined);
    let alive = true;
    loadIntroFile().then(
      (f) => alive && setIntro(f.books[bookId] ?? null),
      () => alive && setIntro(null),
    );
    return () => {
      alive = false;
    };
  }, [bookId]);
  return intro;
}

/** 这一卷有没有全书导读（章页第 1 章显示入口用） */
export function useHasBookIntro(bookId: string, enabled: boolean): boolean {
  const [has, setHas] = useState(false);
  useEffect(() => {
    setHas(false);
    if (!enabled) return;
    let alive = true;
    loadIntroFile().then(
      (f) => alive && setHas(Boolean(f.books[bookId])),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [bookId, enabled]);
  return has;
}

export type TextPart = { text: string; id?: string };

/** 把文字按可点词切开；每个词只在第一次出现处可点 */
export function splitByLinks(text: string, links: readonly ChapterContextLink[]): TextPart[] {
  const hits = links
    .map(([token, id]) => ({ id, start: text.indexOf(token), len: token.length }))
    .filter((h) => h.start >= 0)
    .sort((a, b) => a.start - b.start);
  const parts: TextPart[] = [];
  let at = 0;
  for (const h of hits) {
    if (h.start < at) continue;
    if (h.start > at) parts.push({ text: text.slice(at, h.start) });
    parts.push({ text: text.slice(h.start, h.start + h.len), id: h.id });
    at = h.start + h.len;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}
