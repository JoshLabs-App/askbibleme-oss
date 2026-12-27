"use client";

import Link from "next/link";
import { guideBookName, guideRefLabel, pickGuideCopy } from "@/components/bible/ReadBookGuide-parts";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useReadChapterHref } from "@/hooks/useReadChapterHref";
import {
  AUTHOR_BASIS_COPY,
  type AuthorBasis,
  MOSES_BOOKS_ABOUT,
  MOSES_STEPS,
  MOSES_WRITES,
  ORIGIN_CLOSING,
  ORIGIN_ERAS,
  ORIGIN_GOSPEL_DATES,
  ORIGIN_HANDED_DOWN,
  ORIGIN_OVERVIEW,
  type OriginBook,
  type OriginQuote,
  type OriginStep,
} from "@/lib/bible/book-guide/origins";
import { MOSES_BOOK_NOTES } from "@/lib/bible/book-guide/origins-moses";
import { type BibleRef, refHref } from "@/lib/bible/book-guide/ref";

/** 书卷导读页的第一块：圣经的来历（数据在 lib/bible/book-guide/origins.ts） */

const BASIS_ORDER: readonly AuthorBasis[] = ["stated", "unknown"];

function useTx() {
  const { locale } = useLocale();
  return { locale, tx: (zh: string, en: string) => pickGuideCopy(zh, en, locale) };
}

function Quote({ q }: { q: OriginQuote }) {
  const { locale, tx } = useTx();
  return (
    <blockquote className="book-guide-quote">
      {tx(`「${q.zh}」`, `“${q.en}”`)}
      <Link className="book-guide-parallel-ref book-guide-quote-ref" href={refHref(q.ref)}>
        {guideRefLabel(q.ref, locale)}
      </Link>
    </blockquote>
  );
}

function Refs({ refs }: { refs: readonly BibleRef[] }) {
  const { locale } = useTx();
  if (!refs.length) return null;
  return (
    <p className="book-guide-row-text">
      {refs.map((r) => (
        <Link key={refHref(r) + (r.endVerse ?? "")} className="book-guide-parallel-ref" href={refHref(r)}>
          {guideRefLabel(r, locale)}
        </Link>
      ))}
    </p>
  );
}

function Steps({ steps }: { steps: readonly OriginStep[] }) {
  const { tx } = useTx();
  return (
    <>
      {steps.map((s) => (
        <div key={s.id} id={s.id} className="book-guide-topic">
          <h3 className="book-guide-topic-title">{tx(s.zh, s.en)}</h3>
          <p className="book-guide-section-about">{tx(s.textZh, s.textEn)}</p>
          {s.quote ? <Quote q={s.quote} /> : null}
          <Refs refs={s.refs} />
        </div>
      ))}
    </>
  );
}

function BookChips({ books, active }: { books: readonly OriginBook[]; active: string }) {
  const { locale, tx } = useTx();
  const chapterHref = useReadChapterHref();
  if (!books.length) return null;
  // 同一位作者名下按依据分组，免得十三封书信每个后面都写一遍「书中写明」
  return (
    <>
      {BASIS_ORDER.map((basis) => {
        const group = books.filter((b) => b.basis === basis);
        if (!group.length) return null;
        return (
          <div key={basis} className="book-guide-chips book-guide-chips--left">
            {group.map((b) => (
              <Link
                key={b.bookId}
                id={b.bookId}
                className="book-guide-chip"
                aria-current={active === b.bookId ? "page" : undefined}
                href={chapterHref(b.bookId, 1)}
              >
                {guideBookName(b.bookId, locale)}
              </Link>
            ))}
            <span className="book-guide-basis">{tx(AUTHOR_BASIS_COPY[basis].zh, AUTHOR_BASIS_COPY[basis].en)}</span>
          </div>
        );
      })}
    </>
  );
}

export function GuideOrigins({ active }: { active: string }) {
  const { locale, tx } = useTx();
  const chapterHref = useReadChapterHref();
  return (
    <>
      <section className="book-guide-section" id="writers">
        <h2 className="book-guide-section-title">{tx("圣经是谁写的", "Who wrote the Bible")}</h2>
        <p className="book-guide-section-about">{tx(ORIGIN_OVERVIEW.textZh, ORIGIN_OVERVIEW.textEn)}</p>
        {ORIGIN_OVERVIEW.quotes.map((q) => (
          <Quote key={q.zh} q={q} />
        ))}
      </section>

      <section className="book-guide-section" id="moses">
        <h2 className="book-guide-section-title">{tx("神怎样向摩西启示自己", "How God made himself known to Moses")}</h2>
        <Steps steps={MOSES_STEPS} />
      </section>

      <section className="book-guide-section" id="five-books">
        <h2 className="book-guide-section-title">{tx("摩西写下五卷书", "Moses writes five books")}</h2>
        <Steps steps={MOSES_WRITES} />
        <ol className="book-guide-rows">
          {MOSES_BOOK_NOTES.map((n) => (
            <li key={n.bookId} id={n.bookId} className="book-guide-row" data-active={active === n.bookId ? "1" : undefined}>
              <Link href={chapterHref(n.bookId, 1)} className="book-guide-row-ref">
                {guideBookName(n.bookId, locale)}
              </Link>
              <div className="book-guide-row-body">
                <p className="book-guide-row-text">{tx(n.textZh, n.textEn)}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="book-guide-section-about">
          {tx(MOSES_BOOKS_ABOUT.zh, MOSES_BOOKS_ABOUT.en)}
          <span className="book-guide-basis">{tx(AUTHOR_BASIS_COPY.stated.zh, AUTHOR_BASIS_COPY.stated.en)}</span>
        </p>
        <Refs refs={MOSES_BOOKS_ABOUT.refs} />
      </section>

      <section className="book-guide-section" id="generations">
        <h2 className="book-guide-section-title">{tx("一代接一代写下来", "One generation after another")}</h2>
        <ul className="book-guide-tip-list">
          {BASIS_ORDER.map((b) => (
            <li key={b}>
              {tx(
                `${AUTHOR_BASIS_COPY[b].zh}：${AUTHOR_BASIS_COPY[b].aboutZh}`,
                `${AUTHOR_BASIS_COPY[b].en}: ${AUTHOR_BASIS_COPY[b].aboutEn}`,
              )}
            </li>
          ))}
        </ul>
      </section>
      {ORIGIN_ERAS.map((era) => (
        <section key={era.id} id={era.id} className="book-guide-section">
          <h2 className="book-guide-section-title">{tx(era.zh, era.en)}</h2>
          <p className="book-guide-section-about">{tx(era.aboutZh, era.aboutEn)}</p>
          <ol className="book-guide-rows book-guide-timeline">
            {era.writers.map((w) => (
              <li
                key={w.id}
                id={w.id}
                className="book-guide-row book-guide-row--stop"
                data-active={w.books.some((b) => b.bookId === active) ? "1" : undefined}
              >
                <span className="book-guide-row-ref">{tx(w.zh, w.en)}</span>
                <div className="book-guide-row-body">
                  <p className="book-guide-row-text">{tx(w.textZh, w.textEn)}</p>
                  {w.quote ? <Quote q={w.quote} /> : null}
                  <Refs refs={w.refs} />
                  <BookChips books={w.books} active={active} />
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}

      <section className="book-guide-section" id="gospel-dates">
        <details className="book-guide-tips">
          <summary>{tx(ORIGIN_GOSPEL_DATES.zh, ORIGIN_GOSPEL_DATES.en)}</summary>
          <ul>
            {ORIGIN_GOSPEL_DATES.pointsZh.map((point, i) => (
              <li key={point}>{tx(point, ORIGIN_GOSPEL_DATES.pointsEn[i])}</li>
            ))}
          </ul>
          <Refs refs={ORIGIN_GOSPEL_DATES.refs} />
        </details>
      </section>

      <section className="book-guide-section" id="handed-down">
        <h2 className="book-guide-section-title">{tx("怎样传到我们手里", "How it reached us")}</h2>
        <Steps steps={ORIGIN_HANDED_DOWN} />
        <p className="book-guide-section-about">{tx(ORIGIN_CLOSING.zh, ORIGIN_CLOSING.en)}</p>
        <Quote q={ORIGIN_CLOSING.quote} />
        <div className="book-guide-links">
          <Link href={chapterHref("GEN", 1)}>{tx("从创世记第 1 章开始读", "Start reading at Genesis 1")} ›</Link>
        </div>
      </section>
    </>
  );
}
