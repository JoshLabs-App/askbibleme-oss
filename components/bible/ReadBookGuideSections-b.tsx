"use client";

import Link from "next/link";
import { guideBookName, guideRefLabel, pickGuideCopy } from "@/components/bible/ReadBookGuide-parts";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useReadChapterHref } from "@/hooks/useReadChapterHref";
import { type EpistleInfo, generalEpistles, paulLettersByStage } from "@/lib/bible/book-guide/epistles";
import {
  GOSPEL_BOOK_IDS,
  GOSPEL_EVENTS,
  GOSPEL_MIRACLES,
  GOSPEL_PARABLES,
  type GospelListItem,
} from "@/lib/bible/book-guide/gospels";
import { refHref } from "@/lib/bible/book-guide/ref";
import { BOOK_OUTLINES } from "@/lib/bible/book-guide/structures";

/** 书卷导读页的后三块：书信、四福音对照、结构图 */

function EpistleRow({ e, active }: { e: EpistleInfo; active: string }) {
  const { locale } = useLocale();
  const chapterHref = useReadChapterHref();
  const tx = (zh: string, en: string) => pickGuideCopy(zh, en, locale);
  return (
    <li id={e.bookId} className="book-guide-row book-guide-row--stop" data-active={active === e.bookId ? "1" : undefined}>
      <Link href={chapterHref(e.bookId, 1)} className="book-guide-row-ref">
        {guideBookName(e.bookId, locale)}
      </Link>
      <div className="book-guide-row-body">
        <p className="book-guide-row-title">
          {tx(e.toZh, e.toEn)}
          <span className="book-guide-row-sub">{tx(e.datesZh, e.datesEn)}</span>
        </p>
        <p className="book-guide-row-text">{tx(e.whyZh, e.whyEn)}</p>
        <p className="book-guide-row-text book-guide-muted">
          {tx(`${e.authorZh}，写于${e.fromZh}`, `${e.authorEn}, from ${e.fromEn}`)}
        </p>
        {e.acts ? (
          <Link className="book-guide-more" href={refHref(e.acts)}>
            {guideRefLabel(e.acts, locale)} ›
          </Link>
        ) : null}
      </div>
    </li>
  );
}

export function GuideEpistles({ active }: { active: string }) {
  const { locale } = useLocale();
  const tx = (zh: string, en: string) => pickGuideCopy(zh, en, locale);
  return (
    <>
      {paulLettersByStage().map(({ stage, letters }) => (
        <section key={stage.id} className="book-guide-section book-guide-timeline">
          <h2 className="book-guide-section-title">
            {tx(stage.zh, stage.en)}
            <span className="book-guide-row-sub">{tx(stage.datesZh, stage.datesEn)}</span>
          </h2>
          <p className="book-guide-section-about">
            {tx(stage.aboutZh, stage.aboutEn)}
            {stage.acts ? (
              <>
                {" "}
                <Link className="book-guide-more" href={refHref(stage.acts)}>
                  {guideRefLabel(stage.acts, locale)} ›
                </Link>
              </>
            ) : null}
          </p>
          {letters.length ? (
            <ol className="book-guide-rows">
              {letters.map((e) => (
                <EpistleRow key={e.bookId} e={e} active={active} />
              ))}
            </ol>
          ) : (
            <p className="book-guide-row-text book-guide-muted">{tx("这段时间没有留下书信。", "No letters from this stage.")}</p>
          )}
        </section>
      ))}
      <section className="book-guide-section">
        <h2 className="book-guide-section-title">{tx("普通书信", "General letters")}</h2>
        <p className="book-guide-section-about">
          {tx("不是保罗写的书信，多半写给分散各地的信徒，不只一间教会。", "Letters by others, mostly for believers scattered in many places.")}
        </p>
        <ol className="book-guide-rows">
          {generalEpistles().map((e) => (
            <EpistleRow key={e.bookId} e={e} active={active} />
          ))}
        </ol>
      </section>
    </>
  );
}

function GospelList({ items, title, id }: { items: readonly GospelListItem[]; title: string; id: string }) {
  const { locale } = useLocale();
  return (
    <section className="book-guide-section" id={id}>
      <h2 className="book-guide-section-title">
        {title}
        <span className="book-guide-count">{items.length}</span>
      </h2>
      <ul className="book-guide-list">
        {items.map((it) => (
          <li key={it.zh}>
            <Link href={refHref(it.ref)}>
              <span>{pickGuideCopy(it.zh, it.en, locale)}</span>
              <span className="book-guide-list-ref">{guideRefLabel(it.ref, locale)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function GuideGospels() {
  const { locale } = useLocale();
  const tx = (zh: string, en: string) => pickGuideCopy(zh, en, locale);
  return (
    <>
      <section className="book-guide-section" id="harmony">
        <h2 className="book-guide-section-title">{tx("同一件事的四处记载", "The same event in each Gospel")}</h2>
        <div className="book-guide-harmony" role="table">
          <div className="book-guide-harmony-row book-guide-harmony-head" role="row">
            <span role="columnheader">{tx("事件", "Event")}</span>
            {GOSPEL_BOOK_IDS.map((g) => (
              <span key={g} role="columnheader">
                {guideBookName(g, locale)}
              </span>
            ))}
          </div>
          {GOSPEL_EVENTS.map((e) => (
            <div key={e.id} className="book-guide-harmony-row" role="row">
              <span role="cell" className="book-guide-harmony-name">
                {tx(e.zh, e.en)}
              </span>
              {GOSPEL_BOOK_IDS.map((g) => {
                const r = e.refs[g];
                return (
                  <span key={g} role="cell" className="book-guide-harmony-cell">
                    {r ? <Link href={refHref(r)}>{guideRefLabel(r, locale, false)}</Link> : null}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </section>
      <GospelList id="parables" items={GOSPEL_PARABLES} title={tx("耶稣的比喻", "Parables of Jesus")} />
      <GospelList id="miracles" items={GOSPEL_MIRACLES} title={tx("耶稣的神迹", "Miracles of Jesus")} />
    </>
  );
}

export function GuideOutlines({ active }: { active: string }) {
  const { locale } = useLocale();
  const tx = (zh: string, en: string) => pickGuideCopy(zh, en, locale);
  return (
    <>
      {BOOK_OUTLINES.map((o) => (
        <section key={o.bookId} id={o.bookId} className="book-guide-section" data-active={active === o.bookId ? "1" : undefined}>
          <h2 className="book-guide-section-title">{guideBookName(o.bookId, locale)}</h2>
          <p className="book-guide-section-about">{tx(o.leadZh, o.leadEn)}</p>
          <ol className="book-guide-rows">
            {o.sections.map((s) => (
              <li key={s.zh} className="book-guide-row">
                <Link href={refHref(s.range)} className="book-guide-row-ref">
                  {guideRefLabel(s.range, locale, false)}
                </Link>
                <div className="book-guide-row-body">
                  <p className="book-guide-row-title">{tx(s.zh, s.en)}</p>
                  {s.noteZh ? <p className="book-guide-row-text book-guide-muted">{tx(s.noteZh, s.noteEn ?? "")}</p> : null}
                  {s.parts ? (
                    <div className="book-guide-chips book-guide-chips--left">
                      {s.parts.map((p) => (
                        <Link key={`${p.range.chapter}`} className="book-guide-chip book-guide-chip--ref" href={refHref(p.range)}>
                          {tx(p.zh, p.en)} {guideRefLabel(p.range, locale, false)}
                        </Link>
                      ))}
                    </div>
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
