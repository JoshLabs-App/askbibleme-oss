"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { ReadPlanDetailHeading } from "@/components/bible/ReadPlanDetailHeading";
import { ReadPlanActivateControl } from "@/components/bible/ReadPlanActivateControl";
import { formatReadingPlanRange, readingPlanChapterHref } from "@/lib/bible/reading-plans/format-reading-range";
import {
  NT_DEEP_REPEAT_CURRICULUM,
  ntDeepRepeatSegmentKey,
  ntDeepRepeatSegmentPrimaryRange,
} from "@/lib/bible/reading-plans/nt-deep-repeat-curriculum";
import { ntDeepRepeatOneCycleDays } from "@/lib/bible/reading-plans/nt-deep-repeat-pace";
import { formatNtDeepRepeatSegmentStageRange } from "@/lib/bible/reading-plans/nt-deep-repeat-segment-display";
import {
  NT_DEEP_REPEAT_EXPLORE_ARTICLE_SLUG,
  NT_DEEP_REPEAT_PLAN_DAY_COUNT,
  NT_DEEP_REPEAT_PLAN_ID,
} from "@/lib/bible/reading-plans/nt-deep-repeat-plan";
import { TRIPLE_LOOP_PLAN_ID } from "@/lib/bible/reading-plans/triple-loop-plan";
import { exploreArticleHref } from "@/lib/explore/explore-featured-article-slugs";
import {
  currentNtDeepRepeatSegment,
  resolveNtDeepRepeatSegmentDayTarget,
} from "@/lib/bible/reading-plans/nt-deep-repeat-reading";
import { resolveEffectiveEpochDay } from "@/lib/read/reading-plan-ahead";
import {
  getEffectiveReadingPlanPrefsServerSnapshot,
  getEffectiveReadingPlanPrefsSnapshot,
  subscribeReadingPlanPrefs,
} from "@/lib/read/reading-plan-prefs";
import {
  getNtDeepRepeatProgressServerSnapshot,
  getNtDeepRepeatProgressSnapshot,
  hasUserNtDeepRepeatProgress,
  resetNtDeepRepeatProgress,
  subscribeNtDeepRepeatProgress,
} from "@/lib/read/nt-deep-repeat-progress";

function planFieldKey(field: "title" | "subtitle" | "blurb"): string {
  return `pages.read.plansCatalog.${NT_DEEP_REPEAT_PLAN_ID}.${field}`;
}

export function ReadNtDeepRepeatPlanDetailClient() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const [resetting, setResetting] = useState(false);
  const progress = useSyncExternalStore(
    subscribeNtDeepRepeatProgress,
    getNtDeepRepeatProgressSnapshot,
    getNtDeepRepeatProgressServerSnapshot,
  );
  const prefs = useSyncExternalStore(
    subscribeReadingPlanPrefs,
    getEffectiveReadingPlanPrefsSnapshot,
    getEffectiveReadingPlanPrefsServerSnapshot,
  );
  const planDay = resolveEffectiveEpochDay(prefs);

  const title = t(planFieldKey("title"));
  const subtitle = t(planFieldKey("subtitle"));
  const blurb = t(planFieldKey("blurb"));
  const ntSegment = currentNtDeepRepeatSegment(progress);
  const stageCount = NT_DEEP_REPEAT_CURRICULUM.length;
  const segmentTotal = resolveNtDeepRepeatSegmentDayTarget(progress);
  const cycleDays = ntDeepRepeatOneCycleDays(
    progress.pace,
    progress.startedAt ? new Date(`${progress.startedAt}T12:00:00`) : new Date(),
  );

  return (
    <div className="read-plans-root mx-auto w-full max-w-lg px-3 pb-12 pt-6 sm:px-4 sm:pt-8">
      <ReadPlanDetailHeading title={title} subtitle={subtitle} blurb={blurb}>
        <ReadPlanActivateControl planId={NT_DEEP_REPEAT_PLAN_ID} dayCount={NT_DEEP_REPEAT_PLAN_DAY_COUNT} />
        <p className="mt-3 text-pretty text-[13px] leading-relaxed text-[var(--ab-ink-tertiary)]">
          {t("pages.read.ntDeepRepeatStartNote")}{" "}
          {t("pages.read.todayPlanDayMeta", { n: String(planDay) })}
        </p>
        <p className="mt-2 text-center">
          <Link
            href={exploreArticleHref(NT_DEEP_REPEAT_EXPLORE_ARTICLE_SLUG)}
            className="text-[14px] font-medium text-[var(--ab-ink-tertiary)] underline decoration-ab-amber-800/30 underline-offset-[0.15em]"
          >
            {t("pages.read.ntDeepRepeatWhyArticleLink")} →
          </Link>
        </p>
      </ReadPlanDetailHeading>

      <section
        className="mt-6 rounded-xl border border-[var(--ab-line-card)] bg-[color-mix(in_srgb,var(--ab-surface-elevated)_90%,transparent)] px-4 py-4"
        aria-labelledby="nt-deep-repeat-lighter-path-heading"
      >
        <h2
          id="nt-deep-repeat-lighter-path-heading"
          className="text-[15px] font-bold text-[var(--ab-ink)]"
        >
          {t("pages.read.ntDeepRepeatLighterPathTitle")}
        </h2>
        <p className="mt-3 text-pretty text-[14px] leading-relaxed text-[var(--ab-ink-secondary)]">
          {t("pages.read.ntDeepRepeatLighterPathLead")}
        </p>
        <p className="mt-3 text-center">
          <Link
            href={`/read/plans/${TRIPLE_LOOP_PLAN_ID}`}
            className="text-[14px] font-medium text-[var(--ab-ink-tertiary)] underline decoration-ab-amber-800/30 underline-offset-[0.15em]"
          >
            {t("pages.read.ntDeepRepeatLighterPathLink")} →
          </Link>
        </p>
      </section>

      <section className="mt-6" aria-labelledby="nt-deep-repeat-today-heading">
        <h2
          id="nt-deep-repeat-today-heading"
          className="text-[15px] font-bold text-[var(--ab-ink)]"
        >
          {t("pages.read.ntDeepRepeatTodayTitle")}
        </h2>
        <p className="mt-2 text-pretty text-[14px] leading-relaxed text-[var(--ab-ink-secondary)]">
          {t("pages.read.ntDeepRepeatTodaySummary")}
        </p>
        <ul className="mt-4 flex flex-col gap-3 border-l border-[var(--ab-line-card)] pl-3">
          {ntSegment ? (
            <li className="text-[15px] leading-snug">
              <span className="block text-[13px] font-medium text-[var(--ab-ink-tertiary)]">
                {t("pages.read.ntDeepRepeatTrackNt")}
              </span>
              {ntSegment.ranges.map((range) => (
                <Link
                  key={`${range.bookId}:${range.startChapter}-${range.endChapter}`}
                  href={readingPlanChapterHref(range.bookId, range.startChapter)}
                  className="mt-0.5 block font-medium text-[var(--ab-ink)] underline decoration-ab-amber-800/30 underline-offset-[0.15em] hover:decoration-ab-amber-800/60"
                >
                  {formatReadingPlanRange({
                    bookId: range.bookId,
                    startChapter: range.startChapter,
                    endChapter: range.endChapter,
                    label: "",
                    planChapterTotal: 1,
                  })}
                </Link>
              ))}
              <span className="mt-0.5 block text-[13px] text-[var(--ab-ink-tertiary)]">
                {t("pages.read.ntDeepRepeatStageCurrent", {
                  day: String(progress.dayInSegment),
                  total: String(segmentTotal),
                })}
              </span>
            </li>
          ) : null}
          <li className="text-[15px] leading-snug">
            <span className="block text-[13px] font-medium text-[var(--ab-ink-tertiary)]">
              {t("pages.read.ntDeepRepeatTrackOt")}
            </span>
            <Link
              href={readingPlanChapterHref(progress.ot.bookId, progress.ot.chapter)}
              className="mt-0.5 inline-block font-medium text-[var(--ab-ink)] underline decoration-ab-amber-800/30 underline-offset-[0.15em] hover:decoration-ab-amber-800/60"
            >
              {formatReadingPlanRange({
                bookId: progress.ot.bookId,
                startChapter: progress.ot.chapter,
                endChapter: progress.ot.chapter,
                label: "",
                planChapterTotal: 1,
              })}
            </Link>
          </li>
        </ul>
      </section>

      <section className="mt-8" aria-labelledby="nt-deep-repeat-ladder-heading">
        <h2
          id="nt-deep-repeat-ladder-heading"
          className="text-[15px] font-bold text-[var(--ab-ink)]"
        >
          {t("pages.read.ntDeepRepeatLadderTitle")}
        </h2>
        <p className="mt-2 text-pretty text-[14px] leading-relaxed text-[var(--ab-ink-secondary)]">
          {t("pages.read.ntDeepRepeatLadderLead", {
            stages: String(stageCount),
            days: String(progress.pace),
            cycle: String(cycleDays),
          })}
        </p>
        <ol className="mt-4 overflow-hidden rounded-xl border border-[var(--ab-line-card)]">
          {NT_DEEP_REPEAT_CURRICULUM.map((segment, index) => {
            const isCurrent = index === progress.curriculumIndex;
            const isDone = index < progress.curriculumIndex;
            const primary = ntDeepRepeatSegmentPrimaryRange(segment);
            return (
              <li
                key={ntDeepRepeatSegmentKey(segment)}
                className={`flex gap-3 border-b border-[var(--ab-line-card)] px-3 py-2.5 last:border-b-0 ${
                  isCurrent ? "bg-[color-mix(in_srgb,var(--ab-surface-elevated)_90%,transparent)]" : isDone ? "opacity-75" : ""
                }`}
              >
                <span
                  className={`w-14 shrink-0 pt-0.5 text-[13px] font-semibold tabular-nums ${
                    isCurrent ? "text-[var(--ab-ink)]" : "text-[var(--ab-ink-tertiary)]"
                  }`}
                >
                  {t("pages.read.ntDeepRepeatStageLabel", { n: String(index + 1) })}
                </span>
                <div className="min-w-0 flex-1">
                  {isCurrent ? (
                    <Link
                      href={readingPlanChapterHref(primary.bookId, primary.startChapter)}
                      className="text-[15px] font-medium text-[var(--ab-ink)] underline decoration-ab-amber-800/30 underline-offset-[0.12em]"
                    >
                      {formatNtDeepRepeatSegmentStageRange(segment, locale)}
                    </Link>
                  ) : (
                    <span className="text-[15px] text-[var(--ab-ink-secondary)]">
                      {formatNtDeepRepeatSegmentStageRange(segment, locale)}
                    </span>
                  )}
                  {isCurrent ? (
                    <p className="mt-0.5 text-[13px] text-[var(--ab-ink-tertiary)]">
                      {t("pages.read.ntDeepRepeatStageCurrent", {
                        day: String(progress.dayInSegment),
                        total: String(segmentTotal),
                      })}
                    </p>
                  ) : isDone ? (
                    <p className="mt-0.5 text-[13px] text-[var(--ab-ink-tertiary)]">
                      {t("pages.read.ntDeepRepeatStageDone")}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="mt-8 rounded-xl border border-[var(--ab-line-card)] bg-[color-mix(in_srgb,var(--ab-surface-elevated)_90%,transparent)] px-4 py-4">
        <h3 className="text-[15px] font-bold text-[var(--ab-ink)]">
          {t("pages.read.ntDeepRepeatPrinciplesTitle")}
        </h3>
        <ul className="mt-3 list-disc space-y-2 ps-4 text-[14px] leading-relaxed text-[var(--ab-ink-secondary)]">
          <li>{t("pages.read.ntDeepRepeatPrinciple1")}</li>
          <li>{t("pages.read.ntDeepRepeatPrinciple2")}</li>
          <li>{t("pages.read.ntDeepRepeatPrinciple3")}</li>
        </ul>
        <p className="mt-3">
          <Link
            href={exploreArticleHref(NT_DEEP_REPEAT_EXPLORE_ARTICLE_SLUG)}
            className="text-[14px] font-medium text-[var(--ab-ink-tertiary)] underline decoration-ab-amber-800/30 underline-offset-[0.15em]"
          >
            {t("pages.read.ntDeepRepeatWhyArticleLink")} →
          </Link>
        </p>
        {hasUserNtDeepRepeatProgress() ? (
          <button
            type="button"
            disabled={resetting}
            onClick={() => {
              setResetting(true);
              try {
                resetNtDeepRepeatProgress();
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
