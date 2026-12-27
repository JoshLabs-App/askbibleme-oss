"use client";

import Link from "next/link";
import { guideBookName, pickGuideCopy } from "@/components/bible/ReadBookGuide-parts";
import { useLocale } from "@/components/i18n/LocaleProvider";
import type { HeresyCard as Card, HeresyVerseTexts } from "@/lib/read/read-heresy-cards";
import { parseHeresyRef } from "@/lib/read/read-heresy-cards";
import { refHref } from "@/lib/bible/book-guide/ref";

/** 异端辨识对比卡的正文：读经页弹层与 /read/guide/heresy 总入口共用，只这一处排版 */
export function HeresyCardBody({ card, texts, headingLevel = 3 }: { card: Card; texts: HeresyVerseTexts | null; headingLevel?: 2 | 3 }) {
  const { locale } = useLocale();
  const tx = (zh: string, en: string) => pickGuideCopy(zh, en, locale);
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const bodyOf = (k: string) => {
    const t = texts?.[k];
    return t ? (locale === "en" ? t.en : locale === "zh-TW" ? t.tw : t.cn) : "";
  };
  const chapters = [...new Map(card.verses.map((v) => parseHeresyRef(v.ref)).filter((r) => r).map((r) => [`${r!.bookId}.${r!.chapter}`, r!])).values()];
  return (
    <section id={`heresy-${card.id}`} className="book-guide-topic heresy-card">
      <Heading className="book-guide-topic-title">{tx(card.title.zh, card.title.en)}</Heading>
      <p className="heresy-card-question">{tx(card.question.zh, card.question.en)}</p>

      <p className="book-guide-doctrine-label">{tx("圣经怎么说", "What Scripture says")}</p>
      {card.verses.map((v) => {
        const r = parseHeresyRef(v.ref);
        if (!r) return null;
        return (
          <div key={v.ref} className="heresy-card-verse">
            <blockquote className="book-guide-quote">
              {bodyOf(v.ref)}
              <Link className="book-guide-parallel-ref book-guide-quote-ref" href={refHref(r)}>
                {guideBookName(r.bookId, locale)} {v.ref.split(" ")[1]}
              </Link>
            </blockquote>
            <p className="book-guide-section-about">{tx(v.note.zh, v.note.en)}</p>
          </div>
        );
      })}

      <p className="book-guide-doctrine-label">{tx("偏离的说法", "The deviating claim")}</p>
      <div className="book-guide-doctrine-wrong">
        <p className="book-guide-doctrine-wrong-text">{tx(card.claim.zh, card.claim.en)}</p>
      </div>

      <p className="book-guide-doctrine-label">{tx("经文怎么回应", "How Scripture answers")}</p>
      <div className="heresy-compare" role="table" aria-label={tx("说法与经文对照", "Claims beside verses")}>
        {card.answers.map((a) => {
          const r = parseHeresyRef(a.ref);
          return (
            <div key={a.ref + a.claim.zh} className="heresy-compare-row" role="row">
              <p className="heresy-compare-claim" role="cell">{tx(a.claim.zh, a.claim.en)}</p>
              <div className="heresy-compare-answer" role="cell">
                <p className="heresy-compare-response">{tx(a.response.zh, a.response.en)}</p>
                {r ? (
                  <Link className="book-guide-parallel-ref" href={refHref(r)}>
                    {guideBookName(r.bookId, locale)} {a.ref.split(" ")[1]}
                  </Link>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      <p className="book-guide-doctrine-label">{tx("相关章节", "Related chapters")}</p>
      <ul className="heresy-card-chapters">
        {chapters.map((r) => (
          <li key={`${r.bookId}.${r.chapter}`}>
            <Link className="read-chapter-xref-sheet-link no-underline hover:no-underline" href={`/read/${encodeURIComponent(r.bookId)}/${r.chapter}`}>
              {guideBookName(r.bookId, locale)} {tx(`${r.chapter} 章`, `${r.chapter}`)} ›
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
