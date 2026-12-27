"use client";

import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { ReadPlanDetailHeading } from "@/components/bible/ReadPlanDetailHeading";
import { formatReadingPlanRange, readingPlanChapterHref } from "@/lib/bible/reading-plans/format-reading-range";
import { stripReadingPlanHtml } from "@/lib/bible/reading-plans/strip-html-description";
import { partitionReadingPlanCatalog } from "@/lib/bible/reading-plans/featured-reading-plans";
import { isNtDeepRepeatPlanId, NT_DEEP_REPEAT_EXPLORE_ARTICLE_SLUG } from "@/lib/bible/reading-plans/nt-deep-repeat-plan";
import { isTripleLoopPlanId } from "@/lib/bible/reading-plans/triple-loop-plan";
import type { ReadingPlanBundle, ReadingPlanRegistryEntry } from "@/lib/bible/reading-plans/types";
import { ReadPlanActivateControl } from "@/components/bible/ReadPlanActivateControl";
import {
  getEffectiveReadingPlanPrefsServerSnapshot,
  getEffectiveReadingPlanPrefsSnapshot,
  resolveReadingPlanDayIndex,
  subscribeReadingPlanPrefs,
} from "@/lib/read/reading-plan-prefs";
import { exploreArticleHref } from "@/lib/explore/explore-featured-article-slugs";
import { readPlanPlayHref } from "@/lib/read/read-plan-play-route";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";

function planFieldKey(planId: string, field: "title" | "subtitle" | "blurb"): string {
  return `pages.read.plansCatalog.${planId}.${field}`;
}

function trPlanField(t: (path: string, vars?: Record<string, string>) => string, planId: string, field: "title" | "subtitle" | "blurb"): string {
  const key = planFieldKey(planId, field);
  const v = t(key);
  return v === key ? "" : v;
}

const planLinkClass =
  "font-semibold text-[var(--ab-accent-ink)] underline decoration-ab-amber-600/40 underline-offset-[0.18em]";

/** 换计划页统一字号（JOSHUA 2026-12-13「字体太小、有的字看不清」）：正文 ≥14px、辅助 ≥12.5px，只用核心色。 */
const CARD_BASE =
  "group block rounded-2xl border px-4 py-4 no-underline shadow-sm transition active:scale-[0.99]";

function pickCopy(zh: string, en: string, locale: string): string {
  if (locale === "en") return en;
  if (locale === "zh-TW") return toZhTwText(zh);
  return zh;
}

function CurrentBadge({ locale }: { locale: string }) {
  return (
    <span className="rounded-full bg-[var(--ab-c-amber-800)] px-2.5 py-0.5 text-[12px] font-semibold text-[var(--ab-c-paper-50)]">
      {pickCopy("当前计划", "Current", locale)}
    </span>
  );
}

function Chevron() {
  return (
    <span
      aria-hidden
      className="shrink-0 self-center pl-1 text-[22px] leading-none text-[var(--ab-ink-tertiary)] transition group-hover:translate-x-0.5"
    >
      ›
    </span>
  );
}

type FeaturedCardProps = {
  plan: ReadingPlanRegistryEntry;
  t: (path: string, vars?: Record<string, string>) => string;
  locale: string;
  active: boolean;
};

function ReadPlansFeaturedPlanCard({ plan, t, locale, active }: FeaturedCardProps) {
  const isNtDeep = isNtDeepRepeatPlanId(plan.planId);
  const isTripleLoop = isTripleLoopPlanId(plan.planId);
  const title = trPlanField(t, plan.planId, "title") || plan.name;
  const subtitle = trPlanField(t, plan.planId, "subtitle");
  const blurb = trPlanField(t, plan.planId, "blurb");
  const subLang = locale === "en" ? "zh-CN" : "en";
  const methodBadge = isNtDeep
    ? t("pages.read.plansMethodPath2Badge")
    : t("pages.read.plansMethodPath1Badge");
  const methodLead = isNtDeep
    ? t("pages.read.plansMethodPath2Lead")
    : t("pages.read.plansMethodPath1Lead");

  return (
    <li>
      <Link
        href={`/read/plans/${encodeURIComponent(plan.planId)}`}
        className={`${CARD_BASE} ${
          active
            ? "border-[var(--ab-c-amber-600)] bg-[var(--ab-surface-elevated)]"
            : "border-[var(--ab-line-card)] bg-[color-mix(in_srgb,var(--ab-surface-elevated)_90%,transparent)] hover:bg-[var(--ab-surface-elevated)]"
        }`}
      >
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1 text-left">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-[var(--ab-surface-sunken)] px-2.5 py-0.5 text-[12px] font-semibold text-[var(--ab-accent-ink)]">
                {methodBadge}
              </span>
              {isNtDeep ? (
                <span className="rounded-full border border-ab-amber-600/50 px-2.5 py-0.5 text-[12px] font-semibold text-[var(--ab-accent-ink)]">
                  {t("pages.read.plansFeaturedNtDeepPromo")}
                </span>
              ) : null}
              {active ? <CurrentBadge locale={locale} /> : null}
            </div>
            <div className="mt-2 font-serif text-[18px] font-bold leading-snug text-[var(--ab-ink)]">{title}</div>
            {subtitle ? (
              <p className="mt-0.5 text-[13px] leading-snug text-[var(--ab-ink-tertiary)]" lang={subLang}>
                {subtitle}
              </p>
            ) : null}
            <p className="mt-2.5 text-pretty text-[14.5px] leading-relaxed text-[var(--ab-ink-secondary)]">{methodLead}</p>
            {blurb ? (
              <p className="mt-2 text-pretty text-[14px] leading-relaxed text-[var(--ab-ink-secondary)]">{blurb}</p>
            ) : null}
            <p className="mt-3 text-[13px] font-medium tabular-nums text-[var(--ab-accent-ink)]">
              {isTripleLoop
                ? t("pages.read.tripleLoopPlansMeta")
                : t("pages.read.ntDeepRepeatPlansMeta")}
            </p>
          </div>
          <Chevron />
        </div>
      </Link>
      {isNtDeep ? (
        // Kept as a sibling of the card `<Link>` (not nested inside it): an `<a>` cannot
        // contain another `<a>` — nesting them here caused a hydration mismatch.
        <p className="mt-2 px-4 text-[13px] leading-relaxed text-[var(--ab-ink-tertiary)]">
          {t("pages.read.plansMethodPath2Reference")}{" "}
          <Link href={exploreArticleHref(NT_DEEP_REPEAT_EXPLORE_ARTICLE_SLUG)} className={planLinkClass}>
            {t("pages.read.plansMethodPath2ArticleLink")} →
          </Link>
        </p>
      ) : null}
    </li>
  );
}

type ListProps = {
  plans: ReadingPlanRegistryEntry[];
};

export function ReadPlansPageClient({ plans }: ListProps) {
  const { t, locale } = useLocale();
  const { featured, other } = useMemo(() => partitionReadingPlanCatalog(plans), [plans]);
  const prefs = useSyncExternalStore(
    subscribeReadingPlanPrefs,
    getEffectiveReadingPlanPrefsSnapshot,
    getEffectiveReadingPlanPrefsServerSnapshot,
  );
  const activePlanId = prefs.planId;

  return (
    <div className="read-plans-root mx-auto w-full max-w-lg px-4 pb-12 pt-4">
      <Link
        href={readPlanPlayHref()}
        className="inline-flex min-h-[40px] items-center gap-1 rounded-full pr-3 text-[15px] font-semibold text-[var(--ab-accent-ink)] no-underline"
      >
        <span aria-hidden className="text-[22px] leading-none">‹</span>
        {pickCopy("今日同行", "Today", locale)}
      </Link>
      <header className="mt-1">
        <h1 className="ab-page-title">{t("pages.read.plansTitle")}</h1>
        <p className="mt-2.5 text-pretty text-[14.5px] leading-relaxed text-[var(--ab-ink-secondary)]">
          {t("pages.read.plansLeadIntro")}
        </p>
      </header>

      {plans.length === 0 ? (
        <p className="mt-10 text-center text-[14px] text-[var(--ab-ink-tertiary)]">{t("pages.read.plansEmpty")}</p>
      ) : (
        <>
          <ul className="mt-5 flex flex-col gap-3.5">
            {featured.map((p) => (
              <ReadPlansFeaturedPlanCard
                key={p.planId}
                plan={p}
                t={t}
                locale={locale}
                active={p.planId === activePlanId}
              />
            ))}
          </ul>

          {other.length ? (
            <>
              <h2 className="mt-8 font-serif text-[17px] font-bold text-[var(--ab-ink)]">
                {pickCopy("经典日课表", "Classic schedules", locale)}
              </h2>
              <p className="mt-1 text-pretty text-[14px] leading-relaxed text-[var(--ab-ink-tertiary)]">
                {t("pages.read.plansLeadOther")}
              </p>
              <ul className="mt-3 flex flex-col gap-3">
                {other.map((p) => {
                  const titleZhOrEn = trPlanField(t, p.planId, "title") || p.name;
                  const subtitleOther = trPlanField(t, p.planId, "subtitle");
                  const blurb = trPlanField(t, p.planId, "blurb");
                  const subLang = locale === "en" ? "zh-CN" : "en";
                  const active = p.planId === activePlanId;
                  return (
                    <li key={p.planId}>
                      <Link
                        href={`/read/plans/${encodeURIComponent(p.planId)}`}
                        className={`${CARD_BASE} ${
                          active
                            ? "border-[var(--ab-c-amber-600)] bg-[var(--ab-surface-elevated)]"
                            : "border-[var(--ab-line-card)] bg-[color-mix(in_srgb,var(--ab-surface-elevated)_80%,transparent)] hover:bg-[var(--ab-surface-elevated)]"
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div className="min-w-0 flex-1 text-left">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-serif text-[16.5px] font-bold leading-snug text-[var(--ab-ink)]">
                                {titleZhOrEn}
                              </span>
                              {active ? <CurrentBadge locale={locale} /> : null}
                            </div>
                            {subtitleOther ? (
                              <p className="mt-0.5 text-[13px] leading-snug text-[var(--ab-ink-tertiary)]" lang={subLang}>
                                {subtitleOther}
                              </p>
                            ) : null}
                            {blurb ? (
                              <p className="mt-2 text-pretty text-[14px] leading-relaxed text-[var(--ab-ink-secondary)]">{blurb}</p>
                            ) : p.description ? (
                              <p className="mt-2 line-clamp-3 text-[14px] leading-relaxed text-[var(--ab-ink-secondary)]">
                                {stripReadingPlanHtml(p.description)}
                              </p>
                            ) : null}
                            <p className="mt-2.5 text-[13px] font-medium tabular-nums text-[var(--ab-accent-ink)]">
                              {t("pages.read.plansMeta", { days: String(p.dayCount), max: String(p.maxReadingsPerDay) })}
                            </p>
                          </div>
                          <Chevron />
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : null}
        </>
      )}
    </div>
  );
}

type DetailProps = {
  bundle: ReadingPlanBundle;
};

export function ReadPlanDetailClient({ bundle }: DetailProps) {
  const { t, locale } = useLocale();
  const prefs = useSyncExternalStore(
    subscribeReadingPlanPrefs,
    getEffectiveReadingPlanPrefsSnapshot,
    getEffectiveReadingPlanPrefsServerSnapshot,
  );
  const title = trPlanField(t, bundle.planId, "title") || bundle.name;
  const subtitle = trPlanField(t, bundle.planId, "subtitle");
  const blurb = trPlanField(t, bundle.planId, "blurb");
  const strippedDesc = bundle.description ? stripReadingPlanHtml(bundle.description) : "";
  const todayIndex =
    prefs.planId === bundle.planId ? resolveReadingPlanDayIndex(prefs, bundle.days.length) : null;

  return (
    <div className="read-plans-root mx-auto w-full max-w-lg px-4 pb-12 pt-4">
      <ReadPlanDetailHeading title={title} subtitle={subtitle} blurb={blurb}>
        {strippedDesc ? (
          <p className="mt-3 text-pretty text-[13px] leading-relaxed text-[var(--ab-ink-tertiary)]" lang="en">
            {strippedDesc}
          </p>
        ) : null}
        <ReadPlanActivateControl planId={bundle.planId} dayCount={bundle.days.length} />
      </ReadPlanDetailHeading>

      <h2 className="mt-8 font-serif text-[17px] font-bold text-[var(--ab-ink)]">
        {pickCopy("每日读经表", "Daily readings", locale)}
      </h2>
      <p className="mt-1 text-[13px] leading-relaxed text-[var(--ab-ink-tertiary)]">{t("pages.read.planDetailHint")}</p>

      <ol className="mt-4 flex list-none flex-col gap-2.5 p-0">
        {bundle.days.map((day) => {
          const isToday = todayIndex === day.dayIndex;
          return (
            <li
              key={day.dayIndex}
              id={isToday ? "read-plan-today" : undefined}
              className={[
                "scroll-mt-4 rounded-2xl border px-4 py-3",
                isToday
                  ? "border-[var(--ab-c-amber-600)] bg-[var(--ab-surface-elevated)] shadow-sm"
                  : "border-[var(--ab-line-card)] bg-[color-mix(in_srgb,var(--ab-surface-elevated)_70%,transparent)]",
              ].join(" ")}
            >
              <h3 className="flex items-center gap-2 text-[14px] font-bold text-[var(--ab-ink)]">
                {t("pages.read.planDetailDay", { n: String(day.dayIndex + 1) })}
                {isToday ? (
                  <span className="rounded-full bg-[var(--ab-c-amber-800)] px-2 py-0.5 text-[12px] font-semibold text-[var(--ab-c-paper-50)]">
                    {pickCopy("今日", "Today", locale)}
                  </span>
                ) : null}
              </h3>
              <ul className="mt-1.5 flex list-none flex-col gap-1.5 p-0">
                {day.readings.map((r, idx) => (
                  <li key={`${day.dayIndex}-${idx}`} className="flex flex-wrap items-baseline gap-x-2">
                    <Link
                      href={readingPlanChapterHref(r.bookId, r.startChapter, prefs.planId === bundle.planId)}
                      className="text-[15px] font-semibold text-[var(--ab-accent-ink)] no-underline hover:underline"
                    >
                      {formatReadingPlanRange(r)}
                    </Link>
                    {r.label ? (
                      <span className="text-[12.5px] text-[var(--ab-ink-tertiary)]" lang="en">
                        {r.label}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
