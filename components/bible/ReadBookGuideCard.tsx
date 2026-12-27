"use client";

import Link from "next/link";
import "@/components/bible/ReadGuideChip.css";
import "@/components/bible/ReadBookGuide.css";
import {
  bookGuideHref,
  guideBookName,
  guideColorStyle,
  guideRefLabel,
  pickGuideCopy,
} from "@/components/bible/ReadBookGuide-parts";
import { MOSES_BOOKS } from "@/lib/bible/book-guide/has-guide";
import { ReadMosesNote } from "@/components/bible/ReadMosesNote";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { epistleInfoFor, paulStageById } from "@/lib/bible/book-guide/epistles";
import { bookGenreFor } from "@/lib/bible/book-guide/genres";
import { type GospelBookId, GOSPEL_BOOK_IDS, gospelEventsInChapter } from "@/lib/bible/book-guide/gospels";
import { prophetEraById, prophetInfoFor } from "@/lib/bible/book-guide/prophets";
import { proverbsSectionsForChapter, proverbsTopicsForChapter } from "@/lib/bible/book-guide/proverbs";
import { refHref } from "@/lib/bible/book-guide/ref";
import { bookOutlineFor, outlinePartsForChapter, outlineSectionsForChapter } from "@/lib/bible/book-guide/structures";

/**
 * 书卷章首导读卡（诗篇以外）：摩西五经第 1 章先讲神怎样向摩西启示自己、他怎样写下这卷书；第 1 章讲文体、先知的年代、书信的来龙去脉；
 * 箴言每章标出所在段落和主题，福音书每章列出平行记载，约伯记 / 传道书 / 启示录每章标出在结构里的位置。
 * 只在 hasBookGuide 为真时由 ReadChapterPageClient 懒加载。
 */
export function ReadBookGuideCard({ bookId, chapter, headInCard = false }: { bookId: string; chapter: number; headInCard?: boolean }) {
  const { locale } = useLocale();
  const tx = (zh: string, en: string) => pickGuideCopy(zh, en, locale);

  // headInCard：文体与平行记载已并进章头卡（ReadChapterHeadCard），这里只留书卷专属的几块
  const genre = chapter === 1 && !headInCard ? bookGenreFor(bookId) : null;
  const prophet = chapter === 1 && !headInCard ? prophetInfoFor(bookId) : null;
  const epistle = chapter === 1 && !headInCard ? epistleInfoFor(bookId) : null;
  const proverbSections = bookId === "PRO" ? proverbsSectionsForChapter(chapter) : [];
  const proverbTopics = bookId === "PRO" ? proverbsTopicsForChapter(chapter) : [];
  const gospelEvents = headInCard ? [] : gospelEventsInChapter(bookId, chapter);
  const outline = bookOutlineFor(bookId);
  const outlineSections = outline ? outlineSectionsForChapter(bookId, chapter) : [];

  const moses = chapter === 1 && MOSES_BOOKS.has(bookId) && !headInCard;
  const blocks = [moses, genre, prophet, epistle, proverbSections.length, gospelEvents.length, outlineSections.length];
  if (!blocks.some(Boolean)) return null;
  const style = genre ? guideColorStyle(genre.primary.colorVar) : undefined;

  return (
    <aside className="book-guide-card" style={style} aria-label={tx("书卷导读", "Book guide")}>
      {moses ? <ReadMosesNote bookId={bookId} withIntroLink /> : null}

      {genre ? (
        <div className="book-guide-block">
          <div className="book-guide-chips">
            <Link className="book-guide-chip book-guide-chip--genre" href={bookGuideHref("genres", genre.primary.id)}>
              <span className="book-guide-dot" aria-hidden />
              {tx(`文体：${genre.primary.zh}`, `Genre: ${genre.primary.en}`)}
            </Link>
            {genre.also.map((g) => (
              <Link
                key={g.id}
                className="book-guide-chip"
                style={guideColorStyle(g.colorVar)}
                href={bookGuideHref("genres", g.id)}
              >
                {tx(`兼有${g.zh}`, `Also ${g.en}`)}
              </Link>
            ))}
          </div>
          {genre.assignment.partsZh ? (
            <p className="book-guide-line">{tx(genre.assignment.partsZh, genre.assignment.partsEn ?? "")}</p>
          ) : (
            <p className="book-guide-line">{tx(genre.primary.aboutZh, genre.primary.aboutEn)}</p>
          )}
          <details className="book-guide-tips">
            <summary>{tx(`怎样读${genre.primary.zh}`, `How to read ${genre.primary.en.toLowerCase()}`)}</summary>
            <ul>
              {genre.primary.tips.map((t) => (
                <li key={t.zh}>{tx(t.zh, t.en)}</li>
              ))}
            </ul>
            <Link className="book-guide-more" href={bookGuideHref("genres")}>
              {tx("圣经的八种文体", "The eight genres of Scripture")} ›
            </Link>
          </details>
        </div>
      ) : null}

      {prophet ? (
        <div className="book-guide-panel">
          <p className="book-guide-panel-title">
            {tx(prophetEraById(prophet.era).zh, prophetEraById(prophet.era).en)}
            <span className="book-guide-panel-sub">{tx(prophet.datesZh, prophet.datesEn)}</span>
          </p>
          <dl className="book-guide-facts">
            <dt>{tx("对谁说", "To")}</dt>
            <dd>{tx(prophet.audienceZh, prophet.audienceEn)}</dd>
            <dt>{tx("当时的王", "Kings")}</dt>
            <dd>{tx(prophet.kingsZh, prophet.kingsEn)}</dd>
            <dt>{tx("列强", "Empire")}</dt>
            <dd>{tx(prophet.powerZh, prophet.powerEn)}</dd>
            <dt>{tx("信息", "Message")}</dt>
            <dd>{tx(prophet.messageZh, prophet.messageEn)}</dd>
          </dl>
          <div className="book-guide-links">
            {prophet.history ? (
              <Link href={refHref(prophet.history)}>
                {tx("对应的历史：", "The history: ")}
                {guideRefLabel(prophet.history, locale)} ›
              </Link>
            ) : null}
            <Link href={bookGuideHref("prophets", prophet.bookId)}>{tx("先知书时间线", "Prophets timeline")} ›</Link>
          </div>
        </div>
      ) : null}

      {epistle ? (
        <div className="book-guide-panel">
          <p className="book-guide-panel-title">
            {tx(epistle.authorZh, epistle.authorEn)}
            <span className="book-guide-panel-sub">{tx(epistle.datesZh, epistle.datesEn)}</span>
          </p>
          <dl className="book-guide-facts">
            <dt>{tx("写给", "To")}</dt>
            <dd>{tx(epistle.toZh, epistle.toEn)}</dd>
            <dt>{tx("为什么写", "Why")}</dt>
            <dd>{tx(epistle.whyZh, epistle.whyEn)}</dd>
            <dt>{tx("写于", "From")}</dt>
            <dd>{tx(epistle.fromZh, epistle.fromEn)}</dd>
          </dl>
          <div className="book-guide-links">
            {epistle.acts ? (
              <Link href={refHref(epistle.acts)}>
                {tx("使徒行传里的背景：", "Background in Acts: ")}
                {guideRefLabel(epistle.acts, locale, false)} ›
              </Link>
            ) : null}
            <Link href={bookGuideHref("epistles", epistle.bookId)}>
              {epistle.paulStage && paulStageById(epistle.paulStage)
                ? tx("保罗书信与行程", "Paul's letters and journeys")
                : tx("书信一览", "All the letters")}{" "}
              ›
            </Link>
          </div>
        </div>
      ) : null}

      {proverbSections.map((s) => (
        <div key={s.id} className="book-guide-panel">
          <p className="book-guide-panel-title">
            {tx(s.zh, s.en)}
            <span className="book-guide-panel-sub">{guideRefLabel(s.range, locale, false)}</span>
          </p>
          <p className="book-guide-line book-guide-line--left">
            <span className="book-guide-label">{tx(s.authorZh, s.authorEn)}</span>
            {tx(s.aboutZh, s.aboutEn)}
          </p>
        </div>
      ))}
      {bookId === "PRO" ? (
        <div className="book-guide-chips">
          {proverbTopics.map((t) => (
            <Link key={t.id} className="book-guide-chip" href={bookGuideHref("proverbs", t.id)}>
              {tx(t.zh, t.en)}
            </Link>
          ))}
          <Link className="book-guide-chip book-guide-chip--more" href={bookGuideHref("proverbs")}>
            {tx("箴言主题索引", "Proverbs by topic")} ›
          </Link>
        </div>
      ) : null}

      {gospelEvents.length ? (
        <div className="book-guide-panel">
          <p className="book-guide-panel-title">{tx("本章的平行记载", "Parallels in this chapter")}</p>
          <ul className="book-guide-parallels">
            {gospelEvents.map((e) => (
              <li key={e.id}>
                <span className="book-guide-parallel-name">{tx(e.zh, e.en)}</span>
                {GOSPEL_BOOK_IDS.filter((g: GospelBookId) => g !== bookId && e.refs[g]).map((g) => {
                  const r = e.refs[g]!;
                  return (
                    <Link key={g} href={refHref(r)} className="book-guide-parallel-ref">
                      {guideRefLabel(r, locale)}
                    </Link>
                  );
                })}
              </li>
            ))}
          </ul>
          <div className="book-guide-links">
            <Link href={bookGuideHref("gospels")}>{tx("四福音对照", "Gospel harmony")} ›</Link>
          </div>
        </div>
      ) : null}

      {outline && outlineSections.length ? (
        <div className="book-guide-panel">
          <p className="book-guide-panel-title">
            {tx(`${guideBookName(bookId, locale)}结构`, `${guideBookName(bookId, locale)}: where you are`)}
          </p>
          {outlineSections.map((s) => {
            const parts = outlinePartsForChapter(s, chapter);
            return (
              <p key={s.zh} className="book-guide-line book-guide-line--left">
                <span className="book-guide-label">{guideRefLabel(s.range, locale, false)}</span>
                {tx(s.zh, s.en)}
                {parts.length ? (
                  <span className="book-guide-muted">
                    {tx("（本章说话的是：", " (speaking: ")}
                    {parts.map((p) => tx(p.zh, p.en)).join(tx("、", ", "))}
                    {tx("）", ")")}
                  </span>
                ) : null}
              </p>
            );
          })}
          <div className="book-guide-links">
            <Link href={bookGuideHref("outlines", bookId)}>{tx("看全书结构", "See the whole outline")} ›</Link>
          </div>
        </div>
      ) : null}
    </aside>
  );
}
