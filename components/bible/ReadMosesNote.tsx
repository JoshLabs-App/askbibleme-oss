"use client";

import Link from "next/link";
import { bookGuideHref, guideRefLabel, pickGuideCopy } from "@/components/bible/ReadBookGuide-parts";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { mosesNoteFor } from "@/lib/bible/book-guide/origins-moses";
import { refHref } from "@/lib/bible/book-guide/ref";

/**
 * 摩西五经的章首卡和全书导读页：神怎样向摩西启示自己、他怎样写下这卷书。其它书卷不显示。样式在 ReadBookGuide.css
 * withIntroLink：章首卡上带「全书导读」入口（导读只有中文；导读页自己不用再链自己）。
 */
export function ReadMosesNote({ bookId, withIntroLink = false }: { bookId: string; withIntroLink?: boolean }) {
  const { locale } = useLocale();
  const tx = (zh: string, en: string) => pickGuideCopy(zh, en, locale);
  const note = mosesNoteFor(bookId);
  if (!note) return null;
  return (
    <div className="book-guide-panel">
      <p className="book-guide-panel-title">
        {bookId === "GEN"
          ? tx("翻开圣经以前：神向摩西启示自己", "Before you begin: God revealed himself to Moses")
          : tx("摩西怎样写下这卷书", "How Moses came to write this book")}
      </p>
      <p className="book-guide-line book-guide-line--left">{tx(note.noteZh, note.noteEn)}</p>
      <p className="book-guide-row-text">
        {note.refs.map((r) => (
          <Link key={refHref(r)} className="book-guide-parallel-ref" href={refHref(r)}>
            {guideRefLabel(r, locale)}
          </Link>
        ))}
      </p>
      <div className="book-guide-links">
        <Link href={bookGuideHref("origins")}>{tx("圣经的来历", "How the Bible came to be")} ›</Link>
        {withIntroLink && locale !== "en" ? (
          <Link href={`/read/intro/${encodeURIComponent(bookId)}`}>{tx("全书导读", "Book introduction")} ›</Link>
        ) : null}
      </div>
    </div>
  );
}
