"use client";

import { lazy, Suspense } from "react";
import { MOSES_BOOKS } from "@/lib/bible/book-guide/has-guide";
import { splitByLinks, useChapterContext, useHasBookIntro, type ChapterContextLink } from "@/lib/read/read-chapter-context";

type Text = (s: string) => string;

// 文体与平行记载的资料不进章页首屏：章头卡整体懒加载
const ReadChapterHeadCard = lazy(() => import("@/components/bible/ReadChapterHeadCard").then((m) => ({ default: m.ReadChapterHeadCard })));

/**
 * 正文里带可点词的一段话：人物、地点、词条沿用读经页文字标记的样式（点开同一批卡），不另做样式。
 * 人物 / 地点卡本页没载入（插图开关关着或本章无图）时，那个词只显示成普通文字。
 */
export function ContextLinkedText({
  text,
  links,
  zh,
  canOpenCard,
  onOpen,
}: {
  text: string;
  links: readonly ChapterContextLink[];
  zh: Text;
  canOpenCard: boolean;
  onOpen: (id: string) => void;
}) {
  return (
    <>
      {splitByLinks(text, links).map((p, i) => {
        if (!p.id || (!canOpenCard && !p.id.startsWith("wn:"))) return <span key={i}>{zh(p.text)}</span>;
        const id = p.id;
        const cls = id.startsWith("wn:") ? " read-illust-mark--note" : id.startsWith("s:") ? " read-illust-mark--place" : "";
        return (
          <span
            key={i}
            role="button"
            tabIndex={0}
            className={`read-illust-mark${cls}`}
            onClick={() => onOpen(id)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onOpen(id);
              }
            }}
          >
            {zh(p.text)}
          </span>
        );
      })}
    </>
  );
}

/** 读经页接线用：自己取数据；章头卡自己决定这一章有没有东西可放，没有就不渲染 */
export function ReadChapterContextSlot({
  bookId,
  chapter,
  enabled,
  zh,
  canOpenCard,
  onOpen,
  onOpenRoute,
}: {
  bookId: string;
  chapter: number;
  enabled: boolean;
  zh: Text;
  canOpenCard: boolean;
  onOpen: (id: string) => void;
  onOpenRoute: (() => void) | null;
}) {
  const row = useChapterContext(bookId, chapter, enabled);
  const hasIntro = useHasBookIntro(bookId, enabled && chapter === 1 && !MOSES_BOOKS.has(bookId));
  if (!enabled) return null;
  return (
    <Suspense fallback={null}>
      <ReadChapterHeadCard
        bookId={bookId}
        chapter={chapter}
        text={row ? row[0] : null}
        links={row ? row[2] : []}
        zh={zh}
        canOpenCard={canOpenCard}
        onOpen={onOpen}
        onOpenRoute={onOpenRoute}
        showIntroLink={hasIntro}
      />
    </Suspense>
  );
}
