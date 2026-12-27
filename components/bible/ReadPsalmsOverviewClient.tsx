"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import "@/components/bible/ReadGuideChip.css";
import "@/components/bible/ReadPsalmsGuide.css";
import {
  pickPsalmCopy,
  psalmNumberLabel,
  psalmsOverviewHref,
  psalmTypeStyle,
} from "@/components/bible/ReadPsalmsGuide-parts";
import { ReadPsalmsDavidTimeline, ReadPsalmsHowToRead } from "@/components/bible/ReadPsalmsStudyParts";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useReadChapterHref } from "@/hooks/useReadChapterHref";
import {
  PSALM_BOOK_PARTS,
  PSALM_GROUPS,
  PSALM_TYPES,
  getPsalmGuide,
  psalmGroupById,
  psalmTypeById,
  psalmsForFilter,
  psalmsOfType,
} from "@/lib/bible/psalms-guide";

function replaceFilterInUrl(filter: string | null) {
  if (typeof window === "undefined") return;
  const url = psalmsOverviewHref(filter);
  window.history.replaceState(window.history.state, "", url);
}

/**
 * 诗篇总览：150 篇按五卷排开、按类型上色；点类型或系列筛选，
 * 选中的篇目亮起，下方列出同类篇目和主旨，可一路点下去读。
 */
export function ReadPsalmsOverviewClient() {
  const { locale } = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const chapterHref = useReadChapterHref();
  const urlFilter = searchParams.get("f");
  const [filter, setFilter] = useState<string | null>(psalmsForFilter(urlFilter ?? "") ? urlFilter : null);

  useEffect(() => {
    setFilter(psalmsForFilter(urlFilter ?? "") ? urlFilter : null);
  }, [urlFilter]);

  const tx = (zh: string, en: string) => pickPsalmCopy(zh, en, locale);
  const selected = useMemo(() => (filter ? new Set(psalmsForFilter(filter) ?? []) : null), [filter]);
  const selectedType = filter ? psalmTypeById(filter) : null;
  const selectedGroup = filter ? psalmGroupById(filter) : null;

  const toggle = (id: string) => {
    const nextFilter = filter === id ? null : id;
    setFilter(nextFilter);
    replaceFilterInUrl(nextFilter);
  };

  const goBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) router.back();
    else router.push(chapterHref("PSA", 1));
  };

  return (
    <div className="psalms-overview">
      <button type="button" className="psalms-overview-back" onClick={goBack}>
        <span aria-hidden className="psalms-overview-back-arrow">‹</span>
        {tx("返回", "Back")}
      </button>
      <header className="psalms-overview-head">
        <h1 className="ab-page-title">{tx("诗篇总览", "Psalms at a glance")}</h1>
        <p className="psalms-overview-lead">
          {tx(
            "150 篇分成五卷，每一卷都以一句颂赞结束。颜色是这篇的类型，点一种类型或系列，就能看出它散布在哪里，再顺着读下去。",
            "150 psalms in five books, each ending in a doxology. Colors show each psalm's type; tap a type or series to see where it falls and read through.",
          )}
        </p>
      </header>

      <ReadPsalmsHowToRead />

      <section className="psalms-overview-filters" aria-label={tx("按类型看", "Filter by type")}>
        <h2 className="psalms-overview-filters-title">{tx("按类型看", "By type")}</h2>
        <div className="psalms-overview-chip-row">
          {PSALM_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              className="psalms-overview-chip psalms-overview-chip--type"
              style={psalmTypeStyle(t)}
              aria-pressed={filter === t.id}
              onClick={() => toggle(t.id)}
            >
              <span className="psalm-guide-dot" aria-hidden />
              {tx(t.zh, t.en)}
              <span className="psalms-overview-chip-count">{psalmsOfType(t.id).length}</span>
            </button>
          ))}
        </div>
        <h2 className="psalms-overview-filters-title">{tx("系列与专题", "Series")}</h2>
        <div className="psalms-overview-chip-row">
          {PSALM_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              className="psalms-overview-chip"
              aria-pressed={filter === g.id}
              onClick={() => toggle(g.id)}
            >
              {tx(g.zh, g.en)}
              <span className="psalms-overview-chip-count">{g.psalms.length}</span>
            </button>
          ))}
        </div>
      </section>

      {filter && selected ? (
        <section
          className="psalms-overview-picked"
          style={selectedType ? psalmTypeStyle(selectedType) : undefined}
          aria-live="polite"
        >
          <div className="psalms-overview-picked-head">
            <h2 className="psalms-overview-picked-title">
              {selectedType ? tx(selectedType.zh, selectedType.en) : selectedGroup ? tx(selectedGroup.zh, selectedGroup.en) : ""}
              <span className="psalms-overview-chip-count">{selected.size}</span>
            </h2>
            <button type="button" className="psalms-overview-clear" onClick={() => toggle(filter)}>
              {tx("看全部", "Show all")}
            </button>
          </div>
          <p className="psalms-overview-picked-about">
            {selectedType
              ? tx(`${selectedType.aboutZh}适合：${selectedType.useZh}。`, `${selectedType.aboutEn} Use: ${selectedType.useEn}.`)
              : selectedGroup
                ? tx(selectedGroup.aboutZh, selectedGroup.aboutEn)
                : ""}
          </p>
          <ol className="psalms-overview-picked-list">
            {[...selected].map((n) => {
              const entry = getPsalmGuide(n);
              if (!entry) return null;
              return (
                <li key={n} style={psalmTypeStyle(entry.type)}>
                  <Link href={chapterHref("PSA", n)} className="psalms-overview-picked-item">
                    <span className="psalms-overview-picked-num tabular-nums">{n}</span>
                    <span className="psalms-overview-picked-text">
                      {locale === "en" ? tx("", entry.type.en) : tx(entry.themeZh, "")}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}

      {PSALM_BOOK_PARTS.map((part) => (
        <section key={part.index} className="psalms-overview-part" aria-labelledby={`psalms-part-${part.index}`}>
          <h2 id={`psalms-part-${part.index}`} className="psalms-overview-part-title">
            {tx(part.zh, part.en)}
            <span className="psalms-overview-part-range tabular-nums">
              {tx(`第 ${part.from}–${part.to} 篇`, `Psalms ${part.from}–${part.to}`)}
            </span>
          </h2>
          <p className="psalms-overview-part-note">{tx(part.noteZh, part.noteEn)}</p>
          <ol className="psalms-overview-grid">
            {Array.from({ length: part.to - part.from + 1 }, (_, i) => part.from + i).map((n) => {
              const entry = getPsalmGuide(n);
              if (!entry) return null;
              const dim = selected ? !selected.has(n) : false;
              const label = `${psalmNumberLabel(n, locale)} · ${tx(entry.type.zh, entry.type.en)}${
                locale === "en" ? "" : ` · ${tx(entry.themeZh, "")}`
              }`;
              return (
                <li key={n} style={psalmTypeStyle(entry.type)} data-dim={dim ? "1" : undefined}>
                  <Link
                    href={chapterHref("PSA", n)}
                    className="psalms-overview-tile tabular-nums"
                    aria-label={label}
                    title={label}
                    data-doxology={entry.closesPart ? "1" : undefined}
                    data-background={entry.background ? "1" : undefined}
                  >
                    {n}
                  </Link>
                </li>
              );
            })}
          </ol>
          <p className="psalms-overview-part-end">
            {part.index === 5
              ? tx("第 150 篇整篇是全书的结尾颂赞", "Psalm 150 as a whole is the closing doxology")
              : tx(
                  `卷末颂赞：${part.doxology.chapter}:${part.doxology.verse}${
                    part.doxology.endVerse ? `–${part.doxology.endVerse}` : ""
                  }`,
                  `Closing doxology: ${part.doxology.chapter}:${part.doxology.verse}${
                    part.doxology.endVerse ? `–${part.doxology.endVerse}` : ""
                  }`,
                )}
          </p>
        </section>
      ))}

      <ReadPsalmsDavidTimeline />

      <p className="psalms-overview-footnote">
        {tx(
          "小圆点表示这一篇有历史背景（多半写在诗篇标题里），打开那一篇可以跳到相关经文。类型按通行的分类，每篇只归最主要的一类。",
          "A small dot marks psalms with a known historical setting (mostly from their titles). Each psalm is placed in its main type.",
        )}
      </p>
    </div>
  );
}
