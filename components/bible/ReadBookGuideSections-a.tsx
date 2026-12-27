"use client";

import Link from "next/link";
import {
  guideBookName,
  guideColorStyle,
  guideRefLabel,
  pickGuideCopy,
} from "@/components/bible/ReadBookGuide-parts";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useReadChapterHref } from "@/hooks/useReadChapterHref";
import { BOOK_GENRES, booksOfGenre } from "@/lib/bible/book-guide/genres";
import { prophetsByEra } from "@/lib/bible/book-guide/prophets";
import { PROVERBS_SECTIONS, PROVERBS_TOPICS } from "@/lib/bible/book-guide/proverbs";
import { refHref } from "@/lib/bible/book-guide/ref";
import { scriptureBooks } from "@/lib/bible/scripture-books";

/** 书卷导读页的前三块：文体、箴言、先知书 */

const CANON_ORDER = scriptureBooks.map((b) => b.bookId);

export function GuideGenres({ active }: { active: string }) {
  const { locale } = useLocale();
  const chapterHref = useReadChapterHref();
  const tx = (zh: string, en: string) => pickGuideCopy(zh, en, locale);
  return (
    <>
      {BOOK_GENRES.map((g) => {
        const books = booksOfGenre(g.id, CANON_ORDER);
        return (
          <section
            key={g.id}
            id={g.id}
            className="book-guide-section"
            style={guideColorStyle(g.colorVar)}
            data-active={active === g.id ? "1" : undefined}
          >
            <h2 className="book-guide-section-title">
              <span className="book-guide-dot" aria-hidden />
              {tx(g.zh, g.en)}
              <span className="book-guide-count">{books.primary.length}</span>
            </h2>
            <p className="book-guide-section-about">{tx(g.aboutZh, g.aboutEn)}</p>
            <ol className="book-guide-tip-list">
              {g.tips.map((t) => (
                <li key={t.zh}>{tx(t.zh, t.en)}</li>
              ))}
            </ol>
            <div className="book-guide-chips book-guide-chips--left">
              {books.primary.map((b) => (
                <Link key={b} className="book-guide-chip book-guide-chip--genre" href={chapterHref(b, 1)}>
                  {guideBookName(b, locale)}
                </Link>
              ))}
              {books.also.map((b) => (
                <Link key={b} className="book-guide-chip" href={chapterHref(b, 1)}>
                  {guideBookName(b, locale)}
                  <span className="book-guide-muted">{tx("（部分）", " (part)")}</span>
                </Link>
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}

export function GuideProverbs({ active }: { active: string }) {
  const { locale } = useLocale();
  const tx = (zh: string, en: string) => pickGuideCopy(zh, en, locale);
  return (
    <>
      <section className="book-guide-section" id="sections">
        <h2 className="book-guide-section-title">{tx("按作者分段", "Sections by author")}</h2>
        <ol className="book-guide-rows">
          {PROVERBS_SECTIONS.map((s) => (
            <li key={s.id} className="book-guide-row">
              <Link href={refHref(s.range)} className="book-guide-row-ref">
                {guideRefLabel(s.range, locale, false)}
              </Link>
              <div className="book-guide-row-body">
                <p className="book-guide-row-title">
                  {tx(s.zh, s.en)}
                  <span className="book-guide-row-sub">{tx(s.authorZh, s.authorEn)}</span>
                </p>
                <p className="book-guide-row-text">{tx(s.aboutZh, s.aboutEn)}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <section className="book-guide-section">
        <h2 className="book-guide-section-title">{tx("按主题", "By topic")}</h2>
        <div className="book-guide-chips book-guide-chips--left">
          {PROVERBS_TOPICS.map((t) => (
            <Link key={t.id} className="book-guide-chip" href={`#${t.id}`}>
              {tx(t.zh, t.en)}
            </Link>
          ))}
        </div>
        {PROVERBS_TOPICS.map((t) => (
          <div key={t.id} id={t.id} className="book-guide-topic" data-active={active === t.id ? "1" : undefined}>
            <h3 className="book-guide-topic-title">{tx(t.zh, t.en)}</h3>
            <p className="book-guide-row-text">{tx(t.aboutZh, t.aboutEn)}</p>
            <div className="book-guide-chips book-guide-chips--left">
              {t.verses.map((v) => (
                <Link key={`${v.chapter}:${v.verse}`} className="book-guide-chip book-guide-chip--ref" href={refHref(v)}>
                  {guideRefLabel(v, locale, false)}
                </Link>
              ))}
            </div>
          </div>
        ))}
      </section>
    </>
  );
}

export function GuideProphets({ active }: { active: string }) {
  const { locale } = useLocale();
  const chapterHref = useReadChapterHref();
  const tx = (zh: string, en: string) => pickGuideCopy(zh, en, locale);
  return (
    <>
      {prophetsByEra().map(({ era, prophets }) => (
        <section key={era.id} className="book-guide-section book-guide-timeline">
          <h2 className="book-guide-section-title">
            {tx(era.zh, era.en)}
            <span className="book-guide-row-sub">{tx(era.spanZh, era.spanEn)}</span>
          </h2>
          <p className="book-guide-section-about">{tx(era.aboutZh, era.aboutEn)}</p>
          <ol className="book-guide-rows">
            {prophets.map((p) => (
              <li
                key={p.bookId}
                id={p.bookId}
                className="book-guide-row book-guide-row--stop"
                data-active={active === p.bookId ? "1" : undefined}
              >
                <Link href={chapterHref(p.bookId, 1)} className="book-guide-row-ref">
                  {guideBookName(p.bookId, locale)}
                </Link>
                <div className="book-guide-row-body">
                  <p className="book-guide-row-title">
                    {tx(p.datesZh, p.datesEn)}
                    <span className="book-guide-row-sub">{tx(p.audienceZh, p.audienceEn)}</span>
                  </p>
                  <p className="book-guide-row-text">
                    {tx(`王：${p.kingsZh}。列强：${p.powerZh}。`, `Kings: ${p.kingsEn}. Empire: ${p.powerEn}.`)}
                  </p>
                  <p className="book-guide-row-text">{tx(p.messageZh, p.messageEn)}</p>
                  {p.history ? (
                    <Link className="book-guide-more" href={refHref(p.history)}>
                      {tx("对应的历史：", "History: ")}
                      {guideRefLabel(p.history, locale)} ›
                    </Link>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </>
  );
}
