"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { ReadingPlanStartDayPicker } from "@/components/explore/reading-planner/ReadingPlanStartDayPicker";
import { NtDeepRepeatPaceSection } from "@/components/bible/NtDeepRepeatPaceSection";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { isNtDeepRepeatPlanId } from "@/lib/bible/reading-plans/nt-deep-repeat-plan";
import {
  NT_DEEP_REPEAT_DEFAULT_PACE,
  type NtDeepRepeatPace,
} from "@/lib/bible/reading-plans/nt-deep-repeat-pace";
import { isPointerReadingPlanId } from "@/lib/bible/reading-plans/pointer-reading-plan";
import { isTripleLoopPlanId } from "@/lib/bible/reading-plans/triple-loop-plan";
import { inferNtDeepRepeatPlanDayFromProgress } from "@/lib/read/nt-deep-repeat-effective-plan-day";
import { activateNtDeepRepeatPlan } from "@/lib/read/nt-deep-repeat-plan-sync";
import { readNtDeepRepeatProgress } from "@/lib/read/nt-deep-repeat-progress";
import { resolveEffectiveEpochDay } from "@/lib/read/reading-plan-ahead";
import type { ReadingPlanAnchor } from "@/lib/read/reading-plan-prefs";
import {
  DEFAULT_READING_PLAN_ANCHOR,
  DEFAULT_READING_PLAN_ID,
  getReadingPlanPrefsServerSnapshot,
  getReadingPlanPrefsSnapshot,
  isImplicitDefaultReadingPlan,
  resolveEffectiveReadingPlanPrefs,
  resolveReadingPlanDayIndex,
  setActiveReadingPlan,
  subscribeReadingPlanPrefs,
  writeReadingPlanPrefs,
} from "@/lib/read/reading-plan-prefs";
import { readPlanPlayHref } from "@/lib/read/read-plan-play-route";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";

type Props = {
  planId: string;
  dayCount: number;
};

const START_DAY_PICKER_CLASS = [
  "mt-4 [&_.reading-planner-start-day]:border-t [&_.reading-planner-start-day]:border-[var(--ab-line-card)] [&_.reading-planner-start-day]:pt-4",
  "[&_.reading-planner-start-day__title]:text-[15px] [&_.reading-planner-start-day__title]:font-bold [&_.reading-planner-start-day__title]:text-[var(--ab-ink)]",
  "[&_.reading-planner-start-day__hint]:mt-1.5 [&_.reading-planner-start-day__hint]:text-[14px] [&_.reading-planner-start-day__hint]:leading-relaxed [&_.reading-planner-start-day__hint]:text-[var(--ab-ink-secondary)]",
  "[&_.reading-planner-start-day__row]:mt-3 [&_.reading-planner-start-day__row]:flex [&_.reading-planner-start-day__row]:items-center [&_.reading-planner-start-day__row]:justify-center [&_.reading-planner-start-day__row]:gap-3.5",
  "[&_.reading-planner-start-day__step]:inline-flex [&_.reading-planner-start-day__step]:h-11 [&_.reading-planner-start-day__step]:w-11 [&_.reading-planner-start-day__step]:items-center [&_.reading-planner-start-day__step]:justify-center [&_.reading-planner-start-day__step]:rounded-full [&_.reading-planner-start-day__step]:border [&_.reading-planner-start-day__step]:border-[var(--ab-line-card)] [&_.reading-planner-start-day__step]:bg-[var(--ab-surface-elevated)] [&_.reading-planner-start-day__step]:text-[18px] [&_.reading-planner-start-day__step]:text-[var(--ab-ink)] [&_.reading-planner-start-day__step:disabled]:opacity-40",
  "[&_.reading-planner-start-day__value]:flex [&_.reading-planner-start-day__value]:min-w-[7.5rem] [&_.reading-planner-start-day__value]:items-baseline [&_.reading-planner-start-day__value]:justify-center [&_.reading-planner-start-day__value]:gap-1",
  "[&_.reading-planner-start-day__prefix]:text-[15px] [&_.reading-planner-start-day__prefix]:font-semibold [&_.reading-planner-start-day__prefix]:text-[var(--ab-ink-secondary)]",
  "[&_.reading-planner-start-day__input]:min-w-[2.75rem] [&_.reading-planner-start-day__input]:border-0 [&_.reading-planner-start-day__input]:border-b-2 [&_.reading-planner-start-day__input]:border-ab-amber-600 [&_.reading-planner-start-day__input]:bg-transparent [&_.reading-planner-start-day__input]:px-1.5 [&_.reading-planner-start-day__input]:text-center [&_.reading-planner-start-day__input]:text-[24px] [&_.reading-planner-start-day__input]:font-bold [&_.reading-planner-start-day__input]:text-[var(--ab-ink)]",
].join(" ");

function pickCopy(zh: string, en: string, locale: string): string {
  if (locale === "en") return en;
  if (locale === "zh-TW") return toZhTwText(zh);
  return zh;
}

/** 起始方式单选：整块可点的卡片，选中描金边（JOSHUA 2026-12-13 换计划页重排） */
function AnchorOption({
  checked,
  title,
  hint,
  onSelect,
}: {
  checked: boolean;
  title: string;
  hint: string;
  onSelect: () => void;
}) {
  return (
    <label
      className={[
        "flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition",
        checked
          ? "border-[var(--ab-c-amber-600)] bg-[var(--ab-surface-elevated)] shadow-sm"
          : "border-[var(--ab-line-card)] bg-transparent",
      ].join(" ")}
    >
      <input
        type="radio"
        name="plan-anchor"
        className="mt-1 h-4 w-4 shrink-0 accent-[var(--ab-c-amber-800)]"
        checked={checked}
        onChange={onSelect}
      />
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold text-[var(--ab-ink)]">{title}</span>
        <span className="mt-0.5 block text-[13px] leading-relaxed text-[var(--ab-ink-secondary)]">{hint}</span>
      </span>
    </label>
  );
}

function maxStartDayForPlan(planId: string, dayCount: number, isNtDeepRepeat: boolean): number {
  if (isNtDeepRepeat) return 365;
  return Math.max(1, Number.isFinite(dayCount) ? dayCount : 365);
}

export function ReadPlanActivateControl({ planId, dayCount }: Props) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const stored = useSyncExternalStore(
    subscribeReadingPlanPrefs,
    getReadingPlanPrefsSnapshot,
    getReadingPlanPrefsServerSnapshot,
  );

  const effective = useMemo(
    () => resolveEffectiveReadingPlanPrefs(stored, { dayCount }),
    [stored, dayCount],
  );
  const isTripleLoop = isTripleLoopPlanId(planId);
  const isNtDeepRepeat = isNtDeepRepeatPlanId(planId);
  const isPointerPlan = isPointerReadingPlanId(planId);
  const isActive = effective.planId === planId;
  const isImplicitDefault =
    planId === DEFAULT_READING_PLAN_ID && isImplicitDefaultReadingPlan(stored);
  const [anchor, setAnchor] = useState<ReadingPlanAnchor>(
    stored?.planId === planId
      ? stored.anchor
      : planId === DEFAULT_READING_PLAN_ID
        ? DEFAULT_READING_PLAN_ANCHOR
        : "from-today",
  );
  const [pace, setPace] = useState<NtDeepRepeatPace>(
    stored?.ntDeepRepeatPace ?? effective.ntDeepRepeatPace ?? NT_DEEP_REPEAT_DEFAULT_PACE,
  );
  const maxStartDay = maxStartDayForPlan(planId, dayCount, isNtDeepRepeat);
  const supportsStartDay =
    isNtDeepRepeat || (!isPointerPlan && !isTripleLoop && anchor === "from-today");
  const [startDay, setStartDay] = useState(1);

  useEffect(() => {
    if (isActive) setAnchor(effective.anchor);
  }, [isActive, effective.anchor]);

  useEffect(() => {
    if (isActive && effective.ntDeepRepeatPace) setPace(effective.ntDeepRepeatPace);
    else if (stored?.ntDeepRepeatPace) setPace(stored.ntDeepRepeatPace);
  }, [isActive, effective.ntDeepRepeatPace, stored?.ntDeepRepeatPace]);

  const currentPlanDay = useMemo(() => {
    if (!isActive) return null;
    if (isNtDeepRepeat) {
      // 实际读到第几天：日历推算和指针进度取大的，只点「更新」不会把读快了的进度打回去
      const epochDay = resolveEffectiveEpochDay(effective);
      const startedOn = effective.startedOn?.trim();
      if (!startedOn || typeof window === "undefined") return epochDay;
      return Math.max(epochDay, inferNtDeepRepeatPlanDayFromProgress(readNtDeepRepeatProgress(), startedOn));
    }
    if (isTripleLoop) return null;
    return resolveReadingPlanDayIndex(effective, dayCount) + 1;
  }, [isActive, effective, dayCount, isNtDeepRepeat, isTripleLoop]);

  useEffect(() => {
    if (!supportsStartDay) return;
    if (isActive && currentPlanDay != null) {
      setStartDay(Math.min(maxStartDay, Math.max(1, currentPlanDay)));
    }
  }, [supportsStartDay, isActive, currentPlanDay, maxStartDay]);

  const todayDayIndex = currentPlanDay;

  const activate = () => {
    const safeStartDay = Math.min(maxStartDay, Math.max(1, Math.floor(startDay)));
    if (isNtDeepRepeat) {
      activateNtDeepRepeatPlan({ dayCount, pace, startDay: safeStartDay });
    } else if (isTripleLoop) {
      setActiveReadingPlan(planId, "calendar-easter", { dayCount });
    } else if (supportsStartDay) {
      const backDated = new Date();
      backDated.setDate(backDated.getDate() - (safeStartDay - 1));
      setActiveReadingPlan(planId, anchor, { dayCount, now: backDated });
    } else {
      setActiveReadingPlan(planId, anchor, { dayCount });
    }
    if (!isActive) {
      router.push(readPlanPlayHref());
    } else {
      router.refresh();
    }
  };

  const clear = () => {
    writeReadingPlanPrefs(null);
    router.refresh();
  };

  return (
    <section
      aria-label={t("pages.read.planActivateHeading")}
      className="mt-5 rounded-2xl border border-[var(--ab-line-card)] bg-[color-mix(in_srgb,var(--ab-surface-elevated)_90%,transparent)] px-4 py-4 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-serif text-[17px] font-bold text-[var(--ab-ink)]">
          {isActive ? pickCopy("正在用这个计划", "This is your plan", locale) : pickCopy("开始这个计划", "Start this plan", locale)}
        </h2>
        {isActive && todayDayIndex != null ? (
          <span className="shrink-0 rounded-full bg-[var(--ab-surface-sunken)] px-2.5 py-1 text-[13px] font-semibold text-[var(--ab-accent-ink)]">
            {t("pages.read.planActivateCurrentDay", { n: String(todayDayIndex) })}
          </span>
        ) : null}
      </div>
      {isTripleLoop ? (
        <p className="mt-2.5 text-pretty text-[14px] leading-relaxed text-[var(--ab-ink-secondary)]">
          {t("pages.read.tripleLoopActivateHint")}
        </p>
      ) : isNtDeepRepeat ? (
        <>
          <p className="mt-2.5 text-pretty text-[14px] leading-relaxed text-[var(--ab-ink-secondary)]">
            {t("pages.read.ntDeepRepeatActivateHint")}
          </p>
          <NtDeepRepeatPaceSection value={pace} onChange={setPace} />
        </>
      ) : (
        <fieldset className="mt-3 space-y-2 border-0 p-0">
          <legend className="sr-only">{t("pages.read.planActivateHeading")}</legend>
          <AnchorOption
            checked={anchor === "from-today"}
            title={t("pages.read.planAnchorFromToday")}
            hint={t("pages.read.planAnchorFromTodayHint")}
            onSelect={() => setAnchor("from-today")}
          />
          <AnchorOption
            checked={anchor === "calendar-jan1"}
            title={t("pages.read.planAnchorJan1")}
            hint={t("pages.read.planAnchorJan1Hint")}
            onSelect={() => setAnchor("calendar-jan1")}
          />
        </fieldset>
      )}

      {supportsStartDay ? (
        // 起始天选择器的样式就地写在这里（不引 reading-planner.css：懒加载分包多挂一个样式文件，
        // 离开页面时样式请求被中断会触发「分包加载失败自动重载」，打断跳页，发布前检查拦下）
        <div className={START_DAY_PICKER_CLASS}>
          <ReadingPlanStartDayPicker locale={locale} value={startDay} max={maxStartDay} onChange={setStartDay} />
        </div>
      ) : null}

      <button
        type="button"
        onClick={activate}
        className="mt-4 flex min-h-[48px] w-full items-center justify-center rounded-xl border-0 bg-[var(--ab-c-amber-800)] px-4 text-[16px] font-bold text-[var(--ab-c-paper-50)] shadow-sm transition active:scale-[0.99]"
      >
        {isActive ? t("pages.read.planActivateUpdate") : t("pages.read.planActivateHeading")}
      </button>

      {isActive ? (
        <div className="mt-3 flex items-center justify-between gap-3">
          <Link
            href={readPlanPlayHref()}
            className="text-[14px] font-semibold text-[var(--ab-accent-ink)] no-underline"
          >
            {pickCopy("去今日同行听今天的经文 ›", "Go to Today ›", locale)}
          </Link>
          {!isImplicitDefault ? (
            <button
              type="button"
              onClick={clear}
              className="shrink-0 border-0 bg-transparent p-0 text-[14px] font-medium text-[var(--ab-ink-tertiary)] underline decoration-ab-umber-500/30 underline-offset-[0.18em]"
            >
              {t("pages.read.planActivateClear")}
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
