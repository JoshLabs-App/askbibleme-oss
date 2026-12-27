"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import "@/components/bible/ReadChapterHeadCard.css";
import { bookGuideHref, guideColorStyle } from "@/components/bible/ReadBookGuide-parts";
import { ContextLinkedText } from "@/components/bible/ReadChapterContext";
import { DisputeFlag } from "@/components/disputes/DisputeFlag";
import {
  formatPsalmRefLabel,
  psalmNumberLabel,
  psalmRefHref,
  psalmsOverviewHref,
} from "@/components/bible/ReadPsalmsGuide-parts";
import { useReadChapterHref } from "@/hooks/useReadChapterHref";
import { epistleInfoFor, paulStageById } from "@/lib/bible/book-guide/epistles";
import { bookGenreFor } from "@/lib/bible/book-guide/genres";
import { MOSES_BOOKS } from "@/lib/bible/book-guide/has-guide";
import { mosesNoteFor } from "@/lib/bible/book-guide/origins-moses";
import { prophetEraById, prophetInfoFor } from "@/lib/bible/book-guide/prophets";
import { davidLifeStageFor, getPsalmGuide, nextPsalmOfSameType } from "@/lib/bible/psalms-guide";
import { type GospelBookId, GOSPEL_BOOK_IDS, gospelEventsInChapter } from "@/lib/bible/book-guide/gospels";
import { type BibleRef, formatRefNumbers, refHref } from "@/lib/bible/book-guide/ref";
import { getScriptureBookDisplayName } from "@/lib/bible/scripture-book-display-name";
import type { ChapterContextLink } from "@/lib/read/read-chapter-context";
import { getAppShellPortalRoot } from "@/lib/shell/app-shell-portal-root";

type Text = (s: string) => string;

const GOSPEL_SHORT: Record<GospelBookId, string> = { MAT: "太", MRK: "可", LUK: "路", JHN: "约" };
const MAX_EVENTS = 2;

/**
 * 章头唯一的一张卡（规范见 docs/design-ios-alignment.md「章头卡」）：
 * 顶行 = 文体小标 + 「怎样读 ›」（点开半屏）；主体 = 本章背景；一行小字「同记载」；底行 = 全书导读 · 四福音对照 · 本章行程。
 * 没有背景 / 没有平行记载的章，对应那一行直接不出现。
 */
export function ReadChapterHeadCard({
  bookId,
  chapter,
  text,
  links,
  zh,
  canOpenCard,
  onOpen,
  onOpenRoute,
  showIntroLink,
}: {
  bookId: string;
  chapter: number;
  text: string | null;
  links: readonly ChapterContextLink[];
  zh: Text;
  canOpenCard: boolean;
  onOpen: (id: string) => void;
  onOpenRoute: (() => void) | null;
  showIntroLink: boolean;
}) {
  const [sheet, setSheet] = useState(false);
  const [more, setMore] = useState(false);
  const genre = bookGenreFor(bookId);
  const events = gospelEventsInChapter(bookId, chapter);
  const isGospel = (GOSPEL_BOOK_IDS as readonly string[]).includes(bookId);
  const chapterHref = useReadChapterHref();
  const moses = chapter === 1 ? mosesNoteFor(bookId) : null;
  const prophet = chapter === 1 ? prophetInfoFor(bookId) : null;
  const epistle = chapter === 1 ? epistleInfoFor(bookId) : null;
  const psalm = bookId === "PSA" ? getPsalmGuide(chapter) : null;
  const hasBody = Boolean(text);
  const hasNotes = Boolean(moses || prophet || epistle || psalm);
  if (!hasBody && !events.length && !hasNotes && chapter !== 1) return null;
  if (!hasBody && !events.length && !hasNotes && !showIntroLink && !isGospel && !onOpenRoute && !genre) return null;
  const refLabel = (r: BibleRef, withBook = true) => (withBook ? `${getScriptureBookDisplayName(r.bookId, "zh-CN")} ${formatRefNumbers(r)}` : formatRefNumbers(r));
  const nextPsalm = psalm ? nextPsalmOfSameType(chapter) : null;
  const mosesIntro = chapter === 1 && MOSES_BOOKS.has(bookId);

  const shown = more ? events : events.slice(0, MAX_EVENTS);
  const rest = events.length - MAX_EVENTS;
  const intro = genre?.assignment.partsZh ?? genre?.primary.aboutZh;
  const sideLinks: { href: string; label: string }[] = [];
  if (moses) sideLinks.push({ href: "/read/guide/origins", label: "圣经的来历" });
  if (psalm) {
    if (nextPsalm) sideLinks.push({ href: chapterHref("PSA", nextPsalm), label: `同类下一篇：${psalmNumberLabel(nextPsalm, "zh-CN")}` });
    if (davidLifeStageFor(chapter)) sideLinks.push({ href: `${psalmsOverviewHref()}#david`, label: "大卫生平中的诗篇" });
    sideLinks.push({ href: psalmsOverviewHref(), label: "诗篇总览" });
  }
  if (prophet) {
    if (prophet.history) sideLinks.push({ href: refHref(prophet.history), label: `对应的历史：${refLabel(prophet.history)}` });
    sideLinks.push({ href: bookGuideHref("prophets", prophet.bookId), label: "先知书时间线" });
  }
  if (epistle) {
    if (epistle.acts) sideLinks.push({ href: refHref(epistle.acts), label: `使徒行传里的背景：${refLabel(epistle.acts, false)}` });
    sideLinks.push({ href: bookGuideHref("epistles", epistle.bookId), label: epistle.paulStage && paulStageById(epistle.paulStage) ? "保罗书信与行程" : "书信一览" });
  }
  const hasLinks = showIntroLink || mosesIntro || isGospel || Boolean(onOpenRoute) || sideLinks.length > 0;

  return (
    <section className="read-chapter-context read-chapter-head" style={genre ? guideColorStyle(genre.primary.colorVar) : undefined} aria-label={zh("本章导读")}>
      {genre ? (
        <div className="read-chapter-head-top">
          <span className="read-chapter-head-genre">
            <span className="read-chapter-head-dot" aria-hidden />
            {zh(genre.primary.zh)}
          </span>
          <button type="button" className="read-chapter-head-btn" aria-haspopup="dialog" onClick={() => setSheet(true)}>
            {zh("怎样读")} ›
          </button>
        </div>
      ) : null}

      {text ? (
        <div className="read-chapter-head-body">
          <p className="read-chapter-context-text">
            <ContextLinkedText text={text} links={links} zh={zh} canOpenCard={canOpenCard} onOpen={onOpen} />
          </p>
          <DisputeFlag surface="ctx" k={`${bookId.toUpperCase()}:${chapter}`} />
        </div>
      ) : null}

      {hasNotes ? (
        <div className="read-chapter-head-notes">
          {moses ? (
            <>
              <p className="read-chapter-head-note">
                <b>{bookId === "GEN" ? zh("翻开圣经以前：神向摩西启示自己") : zh("摩西怎样写下这卷书")}</b>
                {"　"}
                {zh(moses.noteZh)}
              </p>
              <p className="read-chapter-head-note">
                {moses.refs.map((r) => (
                  <Link key={refHref(r)} href={refHref(r)} className="read-chapter-head-ref read-chapter-head-ref--first">
                    {zh(refLabel(r))}
                  </Link>
                ))}
              </p>
            </>
          ) : null}
          {psalm ? (
            <>
              <p className="read-chapter-head-note">
                <b>{zh(psalm.part.zh)} · {zh(psalm.type.zh)}</b>
                {psalm.groups.map((g) => ` · ${zh(g.zh)}`)}
                {"　"}
                {zh(psalm.themeZh)}
              </p>
              <p className="read-chapter-head-note">{zh(`${psalm.type.zh}：${psalm.type.useZh}`)}</p>
              {psalm.background ? (
                <p className="read-chapter-head-note">
                  <b>{psalm.background.source === "title" ? zh("标题背景") : zh("诗中背景")}</b>
                  {"　"}
                  {zh(psalm.background.zh)}
                  {psalm.background.noteZh ? `（${zh(psalm.background.noteZh)}）` : ""}{" "}
                  <Link href={psalmRefHref(psalm.background.ref)} className="read-chapter-head-ref read-chapter-head-ref--first">
                    {zh("读")}
                    {zh(formatPsalmRefLabel(psalm.background.ref, "zh-CN"))} ›
                  </Link>
                </p>
              ) : null}
              {psalm.closesPart ? (
                <p className="read-chapter-head-note">
                  {chapter === 150
                    ? zh("诗篇最后一篇，整篇是全书的结尾颂赞")
                    : zh(`${psalm.part.zh}到此结束，${psalm.part.doxology.chapter}:${psalm.part.doxology.verse}${psalm.part.doxology.endVerse ? `–${psalm.part.doxology.endVerse}` : ""} 以颂赞作结`)}
                </p>
              ) : null}
            </>
          ) : null}
          {prophet ? (
            <>
              <p className="read-chapter-head-note">
                <b>{zh(prophetEraById(prophet.era).zh)}</b>
                {"　"}
                {zh(prophet.datesZh)}
              </p>
              <p className="read-chapter-head-note">
                <b>{zh("对谁说")}</b> {zh(prophet.audienceZh)}
                <br />
                <b>{zh("当时的王")}</b> {zh(prophet.kingsZh)}
                <br />
                <b>{zh("列强")}</b> {zh(prophet.powerZh)}
                <br />
                <b>{zh("信息")}</b> {zh(prophet.messageZh)}
              </p>
            </>
          ) : null}
          {epistle ? (
            <>
              <p className="read-chapter-head-note">
                <b>{zh(epistle.authorZh)}</b>
                {"　"}
                {zh(epistle.datesZh)}
              </p>
              <p className="read-chapter-head-note">
                <b>{zh("写给")}</b> {zh(epistle.toZh)}
                <br />
                <b>{zh("为什么写")}</b> {zh(epistle.whyZh)}
                <br />
                <b>{zh("写于")}</b> {zh(epistle.fromZh)}
              </p>
            </>
          ) : null}
        </div>
      ) : null}

      {shown.length ? (
        <div className="read-chapter-head-parallels">
          {shown.map((e) => (
            <p key={e.id} className="read-chapter-head-parallel">
              <span>{shown.length > 1 ? `${zh("同记载")}（${zh(e.zh)}）` : zh("同记载")}：</span>
              {GOSPEL_BOOK_IDS.filter((g) => g !== bookId && e.refs[g]).map((g) => {
                const r = e.refs[g]!;
                return (
                  <Link key={g} href={refHref(r)} className="read-chapter-head-ref">
                    {GOSPEL_SHORT[g]} {formatRefNumbers(r)}
                  </Link>
                );
              })}
            </p>
          ))}
          {!more && rest > 0 ? (
            <button type="button" className="read-chapter-head-btn read-chapter-head-btn--inline" onClick={() => setMore(true)}>
              {zh("更多")}（{rest}）
            </button>
          ) : null}
        </div>
      ) : null}

      {hasLinks ? (
        <div className="read-chapter-head-links">
          {showIntroLink || mosesIntro ? (
            <Link className="read-chapter-head-btn" href={`/read/intro/${encodeURIComponent(bookId.toUpperCase())}`}>
              {zh("全书导读")}
            </Link>
          ) : null}
          {isGospel ? (
            <Link className="read-chapter-head-btn" href={bookGuideHref("gospels")}>
              {zh("四福音对照")}
            </Link>
          ) : null}
          {sideLinks.map((l) => (
            <Link key={l.href + l.label} className="read-chapter-head-btn" href={l.href}>
              {zh(l.label)}
            </Link>
          ))}
          {onOpenRoute ? (
            <button type="button" className="read-chapter-head-btn" onClick={onOpenRoute}>
              {zh("本章行程")}
            </button>
          ) : null}
        </div>
      ) : null}

      {sheet && genre ? <HowToReadSheet title={`${zh("怎样读")}${zh(genre.primary.zh)}`} intro={zh(intro ?? "")} tips={genre.primary.tips.map((t) => zh(t.zh))} moreLabel={zh("圣经的八种文体")} extra={bookId === "PSA" ? { href: `${psalmsOverviewHref()}#read`, label: zh("怎样读诗篇") } : null} closeLabel={zh("关闭")} onClose={() => setSheet(false)} /> : null}
    </section>
  );
}

function HowToReadSheet({ title, intro, tips, moreLabel, extra, closeLabel, onClose }: { title: string; intro: string; tips: string[]; moreLabel: string; extra: { href: string; label: string } | null; closeLabel: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return createPortal(
    <div className="read-chapter-xref-sheet-backdrop read-chapter-xref-sheet-backdrop--open" onClick={onClose} role="presentation">
      <div role="dialog" aria-modal="true" aria-label={title} className="read-chapter-xref-sheet read-chapter-xref-sheet--open read-illust-sheet" onClick={(e) => e.stopPropagation()}>
        <header className="read-chapter-xref-sheet-header">
          <h2 className="read-chapter-xref-sheet-title">{title}</h2>
          <button type="button" className="read-chapter-xref-sheet-close" onClick={onClose}>
            {closeLabel}
          </button>
        </header>
        <p className="read-chapter-head-sheet-intro">{intro}</p>
        <ul className="read-chapter-head-sheet-tips">
          {tips.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        {extra ? (
          <Link className="read-chapter-head-btn" href={extra.href}>
            {extra.label} ›
          </Link>
        ) : null}
        <Link className="read-chapter-head-btn" href={bookGuideHref("genres")}>
          {moreLabel} ›
        </Link>
      </div>
    </div>,
    getAppShellPortalRoot(),
  );
}
