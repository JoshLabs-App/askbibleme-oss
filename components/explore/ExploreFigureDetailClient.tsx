"use client";

import { DisputeFlag } from "@/components/disputes/DisputeFlag";
import { useEffect, useState } from "react";
import "@/components/figures/figure-parchment.css";
import Link from "next/link";
import { ExploreProsePage } from "@/components/explore/ExploreProsePage";
import { FigurePrayersSection } from "@/components/prayer/FigurePrayersSection";
import { LegacyArticleMarkdown } from "@/components/legacy/LegacyArticleMarkdown";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useMobileLegacyFigureProfile } from "@/hooks/useMobileLegacyFigureProfile";
import {
  museumCardHref,
  museumCardThumb,
  museumPersonOfFigure,
  museumPortrait,
  useMuseumPeople,
} from "@/lib/explore/figure-museum";
import type { AppLocale } from "@/lib/i18n/config";
import { getMessages } from "@/lib/i18n/messages";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import type { LegacyFigureProfile } from "@/lib/legacy-figure-preview";
import { figureLifeMarkdown, figureTheologyMarkdown, type FigureLife } from "@/lib/explore/figure-lives-format";

type Props = {
  slug: string;
  initialProfile: LegacyFigureProfile;
  locale: AppLocale;
  /** 服务端渲染页直接带上本人的生平数据；浏览器端壳不带，由下面按需取 */
  initialLife?: FigureLife | null;
};

export function ExploreFigureDetailClient({ slug, initialProfile, locale: localeProp, initialLife = null }: Props) {
  const { locale: clientLocale } = useLocale();
  const locale = clientLocale ?? localeProp;
  const view = useMobileLegacyFigureProfile(slug, initialProfile);
  const [lazyLife, setLazyLife] = useState<FigureLife | null>(null);
  useEffect(() => {
    if (locale === "en" || initialLife) return;
    let cancelled = false;
    // 人物馆数据 169KB，用到才取（静态 import 会让首页首包超上限）
    void import("@/lib/explore/figure-lives-public").then((m) => {
      void m.figureLifeAnyBySlug(slug).then((l) => { if (!cancelled) setLazyLife(l); });
    });
    return () => {
      cancelled = true;
    };
  }, [slug, locale, initialLife]);
  const life = locale === "en" ? null : initialLife ?? lazyLife;
  const article = view.article;
  const person = museumPersonOfFigure(useMuseumPeople(), slug);
  const zh = (s: string) => (locale === "zh-TW" ? toZhTwText(s) : s);
  const exploreCopy = getMessages(locale).pages.explore;
  const metaChips = [view.periodLabelZh, view.lifespanZh, view.characterRoleZh].filter(Boolean);
  const showEnglishSubtitle =
    locale !== "en" && view.englishName && view.englishName !== view.displayNameZh;

  return (
    <ExploreProsePage className="figure-parchment-page">
      <Link href="/explore/figures" className="explore-prose-back underline">
        {exploreCopy.figuresBack}
      </Link>

      <header className="explore-prose-header text-center">
        {person ? <img className="figure-portrait" src={museumPortrait(person)} alt="" decoding="async" /> : null}
        <h1 className="explore-prose-title">{view.displayNameZh}</h1>
        {showEnglishSubtitle ? (
          <p className="figure-parchment-period">{view.englishName}</p>
        ) : null}
        {view.scripturePersonalityZh ? (
          <p className="explore-prose-subtitle">{view.scripturePersonalityZh}</p>
        ) : article?.summary ? (
          <p className="explore-prose-subtitle">{article.summary}</p>
        ) : null}
        {metaChips.length ? (
          <div className="figure-library-detail-meta">
            {metaChips.map((chip) => (
              <span key={chip} className="figure-library-meta-chip">
                {chip}
              </span>
            ))}
          </div>
        ) : null}
      </header>

      {article ? (
        <div className="explore-prose-body figure-library-article-body">
          <LegacyArticleMarkdown content={article.body} linkScriptureRefs variant="explore" />
        </div>
      ) : life ? null : (
        <p className="figure-parchment-hint">
          {view.linkedArticleSlug
            ? locale === "en"
              ? "Profile is linked to an article, but body text is not in the preview bundle."
              : locale === "zh-TW"
                ? "檔案已綁定文章，但預覽數據裡未找到正文。"
                : "档案已绑定文章，但预览数据里未找到正文。"
            : locale === "en"
              ? "This profile has no article body yet."
              : locale === "zh-TW"
                ? "此人物檔案尚未綁定文章正文。"
                : "此人物档案尚未绑定文章正文。"}
        </p>
      )}

      {/* 生平与神学：只有中文，每段带出处；数据来自 165 位主要人物（事项 141） */}
      {life ? (
        <div className="explore-prose-body figure-library-article-body">
          <LegacyArticleMarkdown content={zh(figureLifeMarkdown(life))} linkScriptureRefs variant="explore" />
          {life.theology.length ? (
            <>
              <LegacyArticleMarkdown content={zh(figureTheologyMarkdown(life))} linkScriptureRefs variant="explore" />
              <DisputeFlag surface="figure" k={slug} />
            </>
          ) : null}
        </div>
      ) : null}

      {/* 他的祷告：圣经里这位人物的祷告原文，没有就不出现 */}
      <FigurePrayersSection slug={slug} />

      {/* 文物说明只有中文 */}
      {person?.cards.length && locale !== "en" ? (
        <section className="figure-artifacts">
          <h2>{zh("相关文物")}</h2>
          <div className="figure-artifacts-list">
            {person.cards.map((card) => (
              <Link key={card.cardId} href={museumCardHref(card)}>
                <img src={museumCardThumb(card)} alt="" loading="lazy" decoding="async" />
                <div>
                  <strong>{zh(card.titleZh)}</strong>
                  <span>{zh(card.note)}</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </ExploreProsePage>
  );
}
