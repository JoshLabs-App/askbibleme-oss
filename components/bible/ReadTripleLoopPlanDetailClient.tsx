"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { ReadPlanDetailHeading } from "@/components/bible/ReadPlanDetailHeading";
import { ReadPlanActivateControl } from "@/components/bible/ReadPlanActivateControl";
import { formatReadingPlanRange, readingPlanChapterHref } from "@/lib/bible/reading-plans/format-reading-range";
import { getScriptureBookDisplayName } from "@/lib/bible/scripture-book-display-name";
import {
  NT_DEEP_REPEAT_EXPLORE_ARTICLE_SLUG,
  NT_DEEP_REPEAT_PLAN_ID,
} from "@/lib/bible/reading-plans/nt-deep-repeat-plan";
import { TRIPLE_LOOP_EXPLORE_ARTICLE_SLUG, TRIPLE_LOOP_PLAN_DAY_COUNT, TRIPLE_LOOP_PLAN_ID } from "@/lib/bible/reading-plans/triple-loop-plan";
import { exploreArticleHref } from "@/lib/explore/explore-featured-article-slugs";
import { getReadingPlanDaySinceEpoch } from "@/lib/read/reading-plan-epoch";
import {
  getTripleLoopProgressServerSnapshot,
  getTripleLoopProgressSnapshot,
  hasUserTripleLoopProgress,
  subscribeTripleLoopProgress,
} from "@/lib/read/triple-loop-progress";
import { resetTripleLoopPlanToEasterDefault } from "@/lib/read/triple-loop-plan-sync";

/** 今日四段：新约 → 诗篇 → 箴言 → 旧约（与首页今日读经同序） */
type TripleLoopSlot = "nt" | "psalm" | "proverbs" | "ot";
const SLOTS: TripleLoopSlot[] = ["nt", "psalm", "proverbs", "ot"];

function planFieldKey(field: "title" | "subtitle" | "blurb"): string {
  return `pages.read.plansCatalog.${TRIPLE_LOOP_PLAN_ID}.${field}`;
}

const SLOT_TITLE_KEY: Record<TripleLoopSlot, string> = {
  ot: "pages.read.tripleLoopTrackOt",
  nt: "pages.read.tripleLoopTrackNt",
  psalm: "pages.read.tripleLoopTrackWisdom",
  proverbs: "pages.read.tripleLoopTrackProverbs",
};

export function ReadTripleLoopPlanDetailClient() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const [resetting, setResetting] = useState(false);
  const progress = useSyncExternalStore(
    subscribeTripleLoopProgress,
    getTripleLoopProgressSnapshot,
    getTripleLoopProgressServerSnapshot,
  );

  const title = t(planFieldKey("title"));
  const subtitle = t(planFieldKey("subtitle"));
  const blurb = t(planFieldKey("blurb"));

  return (
    <div className="read-plans-root mx-auto w-full max-w-lg px-3 pb-12 pt-6 sm:px-4 sm:pt-8">
      <ReadPlanDetailHeading title={title} subtitle={subtitle} blurb={blurb}>
        <ReadPlanActivateControl planId={TRIPLE_LOOP_PLAN_ID} dayCount={TRIPLE_LOOP_PLAN_DAY_COUNT} />
        <p className="mt-3 text-pretty text-[13px] leading-relaxed text-[var(--ab-ink-tertiary)]">
          {t("pages.read.tripleLoopEpochNote")} {t("pages.read.todayPlanDayMeta", { n: String(getReadingPlanDaySinceEpoch()) })}
        </p>
        <p className="mt-2 text-center">
          <Link
            href={exploreArticleHref(TRIPLE_LOOP_EXPLORE_ARTICLE_SLUG)}
            className="text-[14px] font-medium text-[var(--ab-ink-tertiary)] underline decoration-ab-amber-800/30 underline-offset-[0.15em]"
          >
            {t("pages.read.tripleLoopWhyArticleLink")} →
          </Link>
        </p>
      </ReadPlanDetailHeading>

      <section className="mt-6" aria-labelledby="triple-loop-today-heading">
        <h2
          id="triple-loop-today-heading"
          className="text-[15px] font-bold text-[var(--ab-ink)]"
        >
          {t("pages.read.tripleLoopTodayTitle")}
        </h2>
        <p className="mt-2 text-pretty text-[14px] leading-relaxed text-[var(--ab-ink-secondary)]">
          {t("pages.read.tripleLoopTodaySummary")}
        </p>
        <ul className="mt-4 flex flex-col gap-3 border-l border-[var(--ab-line-card)] pl-3">
          {SLOTS.map((slot) => {
            const ptr = slot === "psalm" ? progress.wisdom : slot === "proverbs" ? progress.proverbs : progress[slot];
            if (!ptr) return null;
            const range = {
              bookId: ptr.bookId,
              startChapter: ptr.chapter,
              endChapter: ptr.chapter,
              label: "",
              planChapterTotal: 1,
            };
            return (
              <li key={slot} className="text-[15px] leading-snug">
                <span className="block text-[13px] font-medium text-[var(--ab-ink-tertiary)]">
                  {t(SLOT_TITLE_KEY[slot])}
                </span>
                <Link
                  href={readingPlanChapterHref(ptr.bookId, ptr.chapter)}
                  className="mt-0.5 inline-block font-medium text-[var(--ab-ink)] underline decoration-ab-amber-800/30 underline-offset-[0.15em] hover:decoration-ab-amber-800/60"
                >
                  {formatReadingPlanRange(range, locale)}
                </Link>
                <span className="mt-0.5 block text-[13px] text-[var(--ab-ink-tertiary)]">
                  {t("pages.read.tripleLoopReadingLine", {
                    name: getScriptureBookDisplayName(ptr.bookId, locale),
                    chapter: String(ptr.chapter),
                    unit: t(
                      ptr.bookId === "PSA"
                        ? "pages.read.tripleLoopPsalmUnit"
                        : "pages.read.tripleLoopChapterUnit",
                    ),
                  })}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section
        className="mt-8 rounded-xl border border-[var(--ab-line-card)] bg-[color-mix(in_srgb,var(--ab-surface-elevated)_90%,transparent)] px-4 py-4"
        aria-labelledby="triple-loop-deep-read-heading"
      >
        <h2
          id="triple-loop-deep-read-heading"
          className="text-[15px] font-bold text-[var(--ab-ink)]"
        >
          {t("pages.read.tripleLoopDeepReadTitle")}
        </h2>
        <p className="mt-3 text-pretty text-[14px] leading-relaxed text-[var(--ab-ink-secondary)]">
          {t("pages.read.tripleLoopDeepReadLead")}
        </p>
        <p className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-[14px]">
          <Link
            href={`/read/plans/${NT_DEEP_REPEAT_PLAN_ID}`}
            className="font-medium text-[var(--ab-ink)] underline decoration-ab-amber-800/30 underline-offset-[0.15em]"
          >
            {t("pages.read.tripleLoopDeepReadPlanLink")} →
          </Link>
          <span className="text-[var(--ab-ink-tertiary)]">·</span>
          <Link
            href={exploreArticleHref(NT_DEEP_REPEAT_EXPLORE_ARTICLE_SLUG)}
            className="font-medium text-[var(--ab-ink-tertiary)] underline decoration-ab-amber-800/30 underline-offset-[0.15em]"
          >
            {t("pages.read.tripleLoopDeepReadArticleLink")} →
          </Link>
        </p>
      </section>

      <section className="mt-8 rounded-xl border border-[var(--ab-line-card)] bg-[color-mix(in_srgb,var(--ab-surface-elevated)_90%,transparent)] px-4 py-4">
        <h3 className="text-[15px] font-bold text-[var(--ab-ink)]">
          {t("pages.read.tripleLoopPrinciplesTitle")}
        </h3>
        <ul className="mt-3 list-disc space-y-2 ps-4 text-[14px] leading-relaxed text-[var(--ab-ink-secondary)]">
          <li>{t("pages.read.tripleLoopPrinciple1")}</li>
          <li>{t("pages.read.tripleLoopPrinciple2")}</li>
          <li>{t("pages.read.tripleLoopPrinciple3")}</li>
        </ul>
        <p className="mt-3">
          <Link
            href={exploreArticleHref(TRIPLE_LOOP_EXPLORE_ARTICLE_SLUG)}
            className="text-[14px] font-medium text-[var(--ab-ink-tertiary)] underline decoration-ab-amber-800/30 underline-offset-[0.15em]"
          >
            {t("pages.read.tripleLoopWhyArticleLink")} →
          </Link>
        </p>
        {hasUserTripleLoopProgress() ? (
          <button
            type="button"
            disabled={resetting}
            onClick={() => {
              setResetting(true);
              try {
                resetTripleLoopPlanToEasterDefault();
                router.refresh();
              } finally {
                setResetting(false);
              }
            }}
            className="mt-4 text-[14px] font-medium text-[var(--ab-ink-tertiary)] underline decoration-ab-amber-800/30 underline-offset-[0.15em] disabled:opacity-60"
          >
            {t("pages.read.tripleLoopResetToDefault")}
          </button>
        ) : null}
      </section>
    </div>
  );
}
