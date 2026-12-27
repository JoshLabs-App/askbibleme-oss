"use client";

import { lazy, Suspense, useEffect, useState } from "react";
import { useIsAdmin } from "@/components/auth/AskbibleUserProvider";
import { ReadIdolCompare } from "@/components/bible/ReadIdolCompare";
import { idolCompareAnchor } from "@/lib/read/read-idol-compare";
import {
  hasTheologyHints,
  hintsAfterVerse,
  loadTheologyHints,
  theologyNotesFor,
  type TheologyChapterNotes,
} from "@/lib/read/theology-hints";

/** 只有管理员、且这一段后面真有内容时才下载 */
const ReadTheologyNotes = lazy(() => import("@/components/bible/ReadTheologyNotes"));

/** 本章的「读法」提示和「本章要点」。不是管理员、没写好的书卷：不取数据，返回 null */
export function useTheologyChapterNotes(bookId: string, chapter: number, enabled: boolean): TheologyChapterNotes | null {
  const isAdmin = useIsAdmin();
  const on = enabled && isAdmin && hasTheologyHints(bookId);
  const [notes, setNotes] = useState<TheologyChapterNotes | null>(null);
  useEffect(() => {
    setNotes(null);
    if (!on) return;
    let off = false;
    loadTheologyHints(bookId).then(
      (b) => {
        if (!off) setNotes(theologyNotesFor(b, chapter));
      },
      () => {}, // 取不到就不显示，不挡读经
    );
    return () => {
      off = true;
    };
  }, [on, bookId, chapter]);
  return on ? notes : null;
}

/** 某一段经文后面插的东西：拜偶像对照卡、神学课的读法提示；最后一段后面再加本章要点 */
export function ReadAfterVerse({
  bookId,
  chapter,
  after,
  last,
  endOf,
  notes,
  zh,
}: {
  bookId: string;
  chapter: number;
  /** 刚显示完的那一节 */
  after: number;
  /** 这是本章最后一段 */
  last: boolean;
  /** 节号 → 所在段落的最后一节 */
  endOf: ReadonlyMap<number, number>;
  notes: TheologyChapterNotes | null;
  zh: (s: string) => string;
}) {
  const idol = idolCompareAnchor(bookId, chapter);
  const hints = notes ? hintsAfterVerse(notes.hints, endOf, after) : [];
  const points = notes && last ? notes.points : [];
  return (
    <>
      {idol != null && endOf.get(idol) === after ? <ReadIdolCompare zh={zh} /> : null}
      {notes && (hints.length || points.length) ? (
        <Suspense fallback={null}>
          <ReadTheologyNotes hints={hints} points={points} sources={notes.sources} zh={zh} />
        </Suspense>
      ) : null}
    </>
  );
}
