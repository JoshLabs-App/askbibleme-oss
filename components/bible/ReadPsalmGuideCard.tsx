"use client";

import Link from "next/link";
import "@/components/bible/ReadGuideChip.css";
import "@/components/bible/ReadPsalmsGuide.css";
import {
  formatPsalmRefLabel,
  pickPsalmCopy,
  psalmNumberLabel,
  psalmRefHref,
  psalmsOverviewHref,
  psalmTypeStyle,
} from "@/components/bible/ReadPsalmsGuide-parts";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useReadChapterHref } from "@/hooks/useReadChapterHref";
import { davidLifeStageFor, getPsalmGuide, nextPsalmOfSameType } from "@/lib/bible/psalms-guide";

/**
 * 诗篇章首导读卡：卷别、类型（点开看同类）、系列、一句话主旨；
 * 标题写出历史事件的篇目加一行背景，可直接跳到那段历史经文。
 * 只在 PSA 章页按需加载（ReadChapterPageClient 里 lazy），不进其它章的首屏。
 */
export function ReadPsalmGuideCard({ chapter }: { chapter: number }) {
  const { locale } = useLocale();
  const chapterHref = useReadChapterHref();
  const entry = getPsalmGuide(chapter);
  if (!entry) return null;

  const tx = (zh: string, en: string) => pickPsalmCopy(zh, en, locale);
  const { type, part, background } = entry;
  const next = nextPsalmOfSameType(chapter);
  const doxology = part.doxology;
  const doxologyRef = `${doxology.chapter}:${doxology.verse}${doxology.endVerse ? `–${doxology.endVerse}` : ""}`;

  return (
    <aside className="psalm-guide-card" style={psalmTypeStyle(type)} aria-label={tx("诗篇导读", "Psalm guide")}>
      <div className="psalm-guide-chips">
        <Link className="psalm-guide-chip" href={psalmsOverviewHref()}>
          {tx(part.zh, part.en)}
        </Link>
        <Link className="psalm-guide-chip psalm-guide-chip--type" href={psalmsOverviewHref(type.id)}>
          <span className="psalm-guide-dot" aria-hidden />
          {tx(type.zh, type.en)}
        </Link>
        {entry.groups.map((g) => (
          <Link key={g.id} className="psalm-guide-chip" href={psalmsOverviewHref(g.id)}>
            {tx(g.zh, g.en)}
          </Link>
        ))}
      </div>

      {locale === "en" ? (
        <p className="psalm-guide-theme">{type.aboutEn}</p>
      ) : (
        <>
          <p className="psalm-guide-theme">{tx(entry.themeZh, "")}</p>
          <p className="psalm-guide-use">{tx(`${type.zh}：${type.useZh}`, "")}</p>
        </>
      )}

      {background ? (
        <div className="psalm-guide-bg">
          <p className="psalm-guide-bg-text">
            <span className="psalm-guide-bg-label">
              {background.source === "title" ? tx("标题背景", "Title") : tx("诗中背景", "Setting")}
            </span>
            {tx(background.zh, background.en)}
            {background.noteZh ? (
              <span className="psalm-guide-bg-note">（{tx(background.noteZh, background.noteEn ?? "")}）</span>
            ) : null}
          </p>
          <Link className="psalm-guide-bg-link" href={psalmRefHref(background.ref)}>
            {tx("读", "Read ")}
            {formatPsalmRefLabel(background.ref, locale)} ›
          </Link>
        </div>
      ) : null}

      {entry.closesPart ? (
        <p className="psalm-guide-doxology">
          {chapter === 150
            ? tx("诗篇最后一篇，整篇是全书的结尾颂赞", "The last psalm: the whole of it closes the Psalter in praise")
            : tx(
                `${part.zh}到此结束，${doxologyRef} 以颂赞作结`,
                `${part.en} ends here with a doxology (${doxologyRef})`,
              )}
        </p>
      ) : null}

      <div className="psalm-guide-links">
        {next ? (
          <Link href={chapterHref("PSA", next)}>
            {tx("同类下一篇：", "Next of this type: ")}
            {psalmNumberLabel(next, locale)} ›
          </Link>
        ) : null}
        {davidLifeStageFor(chapter) ? (
          <Link href={`${psalmsOverviewHref()}#david`}>{tx("大卫生平中的诗篇", "Psalms from David's life")} ›</Link>
        ) : null}
        <Link href={`${psalmsOverviewHref()}#read`}>{tx("怎样读诗篇", "How to read a psalm")} ›</Link>
        <Link href={psalmsOverviewHref()}>{tx("诗篇总览", "Psalms overview")} ›</Link>
        {chapter === 1 ? (
          <Link href="/read/guide/genres#poetry">{tx("文体：诗歌", "Genre: poetry")} ›</Link>
        ) : null}
      </div>
    </aside>
  );
}
