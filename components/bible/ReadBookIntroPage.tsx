"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import "@/components/bible/ReadGuideChip.css";
import "@/components/bible/ReadBookGuide.css";
import { ContextLinkedText } from "@/components/bible/ReadChapterContext";
import { ReadMosesNote } from "@/components/bible/ReadMosesNote";
import { ReadWordNoteSheet } from "@/components/bible/ReadWordNoteSheet";
import { bookGuideHref, guideBookName, pickGuideCopy } from "@/components/bible/ReadBookGuide-parts";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useBookIntro } from "@/lib/read/read-chapter-context";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";

/**
 * 全书导读页 /read/intro/<书>：第 1 章前的一页文字（作者、写给谁、背景、主旨）。说明见 docs/CHAPTER-CONTEXT-PLAN.md。
 * 摩西五经在最前面多一段「神怎样向摩西启示自己、他怎样写下这卷书」；每卷都能去「圣经的来历」看这位作者在哪一代。
 * 外壳和版式沿用书卷导读页；文中的词条点开是同一张词条卡。
 */
export function ReadBookIntroPage({ bookId }: { bookId: string }) {
  const { locale } = useLocale();
  const router = useRouter();
  const intro = useBookIntro(bookId);
  const [noteId, setNoteId] = useState<string | null>(null);
  const zh = (s: string) => (locale === "zh-TW" ? toZhTwText(s) : s);
  const tx = (s: string, en: string) => pickGuideCopy(s, en, locale);
  const name = guideBookName(bookId, locale);

  const goBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) router.back();
    else router.push(`/read/${encodeURIComponent(bookId)}/1`);
  };

  const open = (id: string) => {
    if (id.startsWith("wn:")) setNoteId(id.slice(3));
  };

  return (
    <div className="book-guide-page">
      <button type="button" className="book-guide-back" onClick={goBack}>
        <span aria-hidden className="book-guide-back-arrow">‹</span>
        {tx("返回", "Back")}
      </button>
      <header className="book-guide-head">
        <h1 className="ab-page-title">{name}{tx(" · 全书导读", " · Book introduction")}</h1>
      </header>
      <ReadMosesNote bookId={bookId} />
      {intro === undefined ? null : intro === null ? (
        <p className="book-guide-lead">{tx("这一卷暂时没有导读。", "No introduction for this book yet.")}</p>
      ) : (
        <div className="book-guide-panel">
          <dl className="book-guide-facts">
            {(
              [
                ["作者", intro.author],
                ["写给谁", intro.to],
                ["背景", intro.bg],
                ["主旨", intro.theme],
              ] as const
            ).map(([label, text]) => (
              <div key={label} style={{ display: "contents" }}>
                <dt>{zh(label)}</dt>
                <dd>
                  <ContextLinkedText text={text} links={intro.links} zh={zh} canOpenCard={false} onOpen={open} />
                </dd>
              </div>
            ))}
            <dt>{zh("年代")}</dt>
            <dd>{zh(intro.date)}</dd>
          </dl>
          <div className="book-guide-links">
            <Link href={`/read/${encodeURIComponent(bookId)}/1`}>{tx(`读${name}第 1 章`, `Read ${name} 1`)}</Link>
            <Link href={bookGuideHref("origins", bookId)}>{tx("一代接一代：圣经的来历", "How the Bible came to be")}</Link>
          </div>
        </div>
      )}
      <ReadWordNoteSheet
        id={noteId}
        zh={zh}
        closeLabel={tx("关闭", "Close")}
        onClose={() => setNoteId(null)}
        onOpenNote={setNoteId}
        canOpenCard={() => false}
        onOpenCard={() => undefined}
      />
    </div>
  );
}
