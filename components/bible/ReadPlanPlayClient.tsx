"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { PlanPlayPinnedBottomDock } from "@/components/bible/PlanPlayPinnedBottomDock";
import {
  ReadDevotionalPlaybackDock,
  ReadPlanDevotional,
  ReadPlanDevotionalCatalog,
} from "@/components/bible/ReadPlanDevotional";
import {
  captureDevotionalPlanDay,
  devotionalKeyFromAudioSrc,
} from "@/lib/devotional/solid-joys";
import { ReadNtDeepRepeatStagesBelowToday } from "@/components/bible/ReadNtDeepRepeatStagesBelowToday";
import { ReadPlanPlayMonthCalendar } from "@/components/bible/ReadPlanPlayMonthCalendar";
import { setScriptureDockOverride } from "@/lib/read/scripture-dock-override";
import { useCuvChapterAudioVoice } from "@/components/bible/CuvChapterAudioVoiceContext";
import { useReadBibleTranslationSettings } from "@/components/bible/ReadBibleTypographyProvider";
import { useLocale } from "@/components/i18n/LocaleProvider";
import type { AppLocale } from "@/lib/i18n/config";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import { useMusicShellPlayback } from "@/components/music/MusicShellPlaybackContext";
import { IconPause, IconPlay } from "@/components/ui/MediaPlaybackIcons";
import { ReadPlanPlayQueueList, type PlanPlayQueueItem } from "@/components/bible/ReadPlanPlayQueueList";
import { useReadHomeScripturePlaybackReady } from "@/hooks/useReadHomeScripturePlaybackReady";
import {
  controlNativeScripturePlayback,
  useNativeScripturePlayback,
} from "@/hooks/useShellScriptureNowPlaying";
import { useReadingHabitStats } from "@/hooks/useReadingHabitStats";
import { planTitleKey, useTodayReadingPlan } from "@/hooks/useTodayReadingPlan";
import { getScriptureBookDisplayName } from "@/lib/bible/scripture-book-display-name";
import { isNtDeepRepeatPlanId } from "@/lib/bible/reading-plans/nt-deep-repeat-plan";
import { isPointerReadingPlanId } from "@/lib/bible/reading-plans/pointer-reading-plan";
import { isCuvChapterAudioEffectiveSrc, tryParseCuvChapterAudioEffectiveSrc } from "@/lib/bible/parse-cuv-chapter-audio-src";
import { normalizeMusicResumeSec } from "@/lib/music/music-resume-sec";
import type { ReadingPlanRegistryEntry } from "@/lib/bible/reading-plans/types";
import { setPlanFlowActive } from "@/lib/read/plan-flow-session";
import { resolvePlanPlayContentAhead } from "@/lib/read/plan-play-content-ahead";
import { writeReadingPlanAudioSession } from "@/lib/read/reading-plan-audio-session";
import {
  getEmptyPlanPlayListenedDates,
  getPlanPlayListenedDates,
  markPlanPlayListenedDate,
  subscribePlanPlayListenedDates,
} from "@/lib/read/plan-play-listened-dates-web";
import { buildPlanChapterQueue } from "@/lib/read/read-plan-flow-nav";
import { readAheadDays, setReadingPlanAheadDays } from "@/lib/read/reading-plan-ahead";
import { toLocalDateString } from "@/lib/read/reading-plan-prefs";
import { ReadChapterCatalogQuickPicker } from "@/components/bible/ReadChapterCatalogQuickPicker";
import { ScriptureDockSettingsButton } from "@/components/bible/ScriptureDockSettingsPanel";
import {
  prefetchTodayReadingPlanQueueAudioWeb,
  prefetchUpcomingPlanFlowChapterAudioWeb,
} from "@/lib/read/prefetch-plan-flow-chapter-audio-web";
import {
  readTodayPlanScriptureResume,
  resolveTodayPlanScriptureStartTargetFromSaved,
} from "@/lib/read/today-plan-scripture-resume";
import { resolveLocalTodayReadingScopeKeyFromPrefs } from "@/lib/read/today-reading-done";
import {
  loadReadingPlanPayloadAtAhead,
  todayReadingPayloadMatchesPrefs,
  type TodayReadingPlanPayload,
} from "@/lib/read/today-reading-plan-payload";

type Props = {
  readingPlanRegistry: ReadingPlanRegistryEntry[];
};

type QueueItem = PlanPlayQueueItem;

/**
 * 纯轻壳（D-357，现行 iOS / 安卓壳）里经文由网页 <audio> 播、播放坞也看网页状态，和章页一样；
 * 只有旧原生壳（坞是原生画的）才把计划播放交给原生朗读器。以前纯轻壳也走原生，坞拿不到原生状态，
 * 一直转圈、停不了、上下首点不动（JOSHUA 2026-12-13 手机实测）。
 */
function isPureWebShellRuntime(): boolean {
  return typeof document !== "undefined" && document.documentElement.dataset.pureWebShell === "1";
}

function pickPlanCopy(zh: string, en: string, locale: AppLocale): string {
  if (locale === "en") return en;
  if (locale === "zh-TW") return toZhTwText(zh);
  return zh;
}

const WEEKDAY_LABELS_ZH = ["一", "二", "三", "四", "五", "六", "日"];
const WEEKDAY_LABELS_EN = ["M", "T", "W", "T", "F", "S", "S"];

/** 今日同行页 — 对齐 iOS/Android `PlanPlayView`（7 日温和周条 + 可展开月历 + 连播今日 + 读写分离）。 */
export function ReadPlanPlayClient({ readingPlanRegistry }: Props) {
  const router = useRouter();
  const { t, locale } = useLocale();
  const plan = useTodayReadingPlan(readingPlanRegistry);
  const { translation, chapterAudioTranslationId, translationCatalogReady } =
    useReadBibleTranslationSettings();
  const { effectiveVoiceId } = useCuvChapterAudioVoice();
  const isPointerPlan = isPointerReadingPlanId(plan.prefs.planId);
  const isNtDeepRepeat = isNtDeepRepeatPlanId(plan.prefs.planId);

  useReadHomeScripturePlaybackReady({
    payload: plan.payload,
    defaultTranslationId: translation.primaryTranslationId,
  });


  const [cursor, setCursor] = useState(0);
  /** 上次听到一半的位置，只用在那一章上（点别的章从头播） */
  const resumeStartRef = useRef<{ bookId: string; chapter: number; sec: number } | null>(null);
  const [starting, setStarting] = useState(false);
  const [viewAhead, setViewAhead] = useState(0);
  const [monthExpanded, setMonthExpanded] = useState(false);
  const [devotionalCatalogMd, setDevotionalCatalogMd] = useState<string | null>(null);
  const [browsePayload, setBrowsePayload] = useState<TodayReadingPlanPayload | null>(null);
  const [browseLoading, setBrowseLoading] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const browsePayloadRef = useRef<TodayReadingPlanPayload | null>(null);
  browsePayloadRef.current = browsePayload;

  const {
    playing,
    loading,
    effectiveSrc,
    getPlaybackProgress,
    seekRatio,
    playScriptureChapter,
    pauseScripturePlayback,
    getAudioElement,
  } = useMusicShellPlayback();
  const nativeScriptureRaw = useNativeScripturePlayback();
  const [pureWebShell] = useState(isPureWebShellRuntime);
  const useNativeEngine = nativeScriptureRaw.available && !pureWebShell;
  const nativeScripture = useNativeEngine
    ? nativeScriptureRaw
    : { ...nativeScriptureRaw, available: false, isPlaying: false, isLoading: false };

  const committedAhead = readAheadDays(plan.prefs);
  const contentAhead = resolvePlanPlayContentAhead(viewAhead, committedAhead);
  const browsingAway = contentAhead !== committedAhead;
  const needsConfirm = browsingAway && viewAhead >= 0;

  useEffect(() => {
    setBrowsePayload((prev) =>
      prev && todayReadingPayloadMatchesPrefs(prev, plan.prefs) ? prev : null,
    );
  }, [plan.prefs.planId]);

  useEffect(() => {
    if (!plan.hydrated) return;
    let cancelled = false;
    if (browsePayloadRef.current == null) setBrowseLoading(true);
    void loadReadingPlanPayloadAtAhead(plan.prefs, contentAhead, {
      dayCount: plan.dayCount ?? plan.prefs.dayCount,
    })
      .then((payload) => {
        if (cancelled) return;
        setBrowsePayload(payload);
        setBrowseLoading(false);
      })
      .catch(() => {
        if (!cancelled) setBrowseLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [contentAhead, plan.calendarEpochDay, plan.dayCount, plan.hydrated, plan.prefs]);

  const queue = useMemo((): QueueItem[] => {
    const titleFor = (bookId: string, chapter: number) =>
      `${getScriptureBookDisplayName(bookId, locale)} ${chapter}`;
    const readings = browsePayload?.day?.readings ?? plan.payload?.day?.readings ?? [];
    return buildPlanChapterQueue(readings).map((ref) => ({
      bookId: ref.bookId,
      chapter: ref.chapter,
      title: titleFor(ref.bookId, ref.chapter),
    }));
  }, [browsePayload?.day?.readings, locale, plan.payload?.day?.readings]);

  const scriptureActive = isCuvChapterAudioEffectiveSrc(effectiveSrc);
  const nativeBook = nativeScripture.available && nativeScripture.bookId ? nativeScripture.bookId : null;
  const nativeCh = nativeScripture.available && nativeScripture.chapter >= 1 ? nativeScripture.chapter : null;
  const isScripturePlaying = (playing && scriptureActive) || (nativeScripture.available && nativeScripture.isPlaying);
  const isPreparing = (loading && scriptureActive) || (nativeScripture.available && nativeScripture.isLoading);

  const parsedPlaying = scriptureActive ? tryParseCuvChapterAudioEffectiveSrc(effectiveSrc.trim()) : null;
  const matchBook = parsedPlaying?.bookId ?? nativeBook;
  const matchChapter = parsedPlaying?.chapter ?? nativeCh;
  const playingIndex =
    matchBook != null && matchChapter != null
      ? queue.findIndex((item) => item.bookId === matchBook && item.chapter === matchChapter)
      : -1;
  // 刚点了某一章、新音源还没接上时，先亮用户点的那一行，不回跳到上一章
  const activeIndex = starting || playingIndex < 0 ? cursor : playingIndex;

  useEffect(() => {
    if (queue.length === 0) {
      setCursor(0);
      return;
    }
    setCursor((prev) => Math.max(0, Math.min(prev, queue.length - 1)));
  }, [queue.length]);

  useEffect(() => {
    if (playingIndex >= 0) setCursor(playingIndex);
  }, [playingIndex]);

  useEffect(() => {
    if (playingIndex >= 0 || queue.length === 0) return;
    const scopeKey = resolveLocalTodayReadingScopeKeyFromPrefs(plan.prefs);
    const saved = readTodayPlanScriptureResume();
    const start = resolveTodayPlanScriptureStartTargetFromSaved(queue, scopeKey, saved);
    if (!start) return;
    const idx = queue.findIndex(
      (item) => item.bookId === start.target.bookId && item.chapter === start.target.chapter,
    );
    if (idx >= 0) {
      setCursor(idx);
      resumeStartRef.current = {
        bookId: start.target.bookId,
        chapter: start.target.chapter,
        sec: start.startAtSec,
      };
    }
  }, [plan.prefs, playingIndex, queue]);

  useEffect(() => {
    if (!translationCatalogReady || queue.length === 0) return;
    const first = queue[0];
    if (!first) return;
    const run = () => {
      void prefetchTodayReadingPlanQueueAudioWeb(
        [{ bookId: first.bookId, chapter: first.chapter }],
        {
          translationId: chapterAudioTranslationId,
          voiceId: effectiveVoiceId(first.bookId),
          awaitFirst: false,
        },
      );
    };
    if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(run, { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = window.setTimeout(run, 1200);
    return () => window.clearTimeout(timer);
  }, [chapterAudioTranslationId, effectiveVoiceId, queue, translationCatalogReady]);

  const planName = useMemo(() => {
    const key = planTitleKey(plan.prefs.planId);
    const localized = t(key);
    if (localized !== key) return localized;
    return plan.payload?.name?.trim() || t("pages.read.planPlayTitle");
  }, [plan.payload?.name, plan.prefs.planId, t]);

  const planDayNumber = useMemo(() => {
    if (isPointerPlan) {
      return Math.max(1, plan.calendarEpochDay + contentAhead);
    }
    if (plan.dayIndex != null) {
      return plan.dayIndex + 1 + contentAhead;
    }
    return null;
  }, [contentAhead, isPointerPlan, plan.calendarEpochDay, plan.dayIndex]);

  const dayMeta =
    planDayNumber != null
      ? t("pages.read.todayPlanDayMeta").replace("{{n}}", String(planDayNumber))
      : null;

  const planPlayListenedDates = useSyncExternalStore(
    subscribePlanPlayListenedDates,
    getPlanPlayListenedDates,
    getEmptyPlanPlayListenedDates,
  );
  const { completedDates: habitCompletedDates } = useReadingHabitStats();
  const listenedDates = useMemo(() => {
    const merged = new Set<string>(planPlayListenedDates);
    for (const date of habitCompletedDates) merged.add(date);
    return merged;
  }, [habitCompletedDates, planPlayListenedDates]);

  const markViewDateListened = useCallback(() => {
    const viewDate = new Date();
    viewDate.setDate(viewDate.getDate() + viewAhead);
    markPlanPlayListenedDate(toLocalDateString(viewDate));
    captureDevotionalPlanDay(viewDate);
  }, [viewAhead]);

  const syncPlanPlayAudioSession = useCallback(() => {
    if (queue.length === 0) return;
    const dayIndex =
      browsePayload?.dayIndex ??
      plan.effectiveDayIndex ??
      plan.dayIndex ??
      0;
    writeReadingPlanAudioSession({
      version: 1,
      planId: plan.prefs.planId,
      dayIndex,
      queue: queue.map((q) => ({ bookId: q.bookId, chapter: q.chapter })),
    });
    setPlanFlowActive(true);
  }, [
    browsePayload?.dayIndex,
    plan.dayIndex,
    plan.effectiveDayIndex,
    plan.prefs.planId,
    queue,
  ]);

  const playAtIndex = useCallback(
    async (index: number) => {
      const target = queue[index];
      if (!target) return false;
      setStarting(true);
      try {
        markViewDateListened();
        const resume = resumeStartRef.current;
        resumeStartRef.current = null;
        const startAtSec =
          resume && resume.sec > 0 && resume.bookId === target.bookId && resume.chapter === target.chapter
            ? resume.sec
            : undefined;
        setCursor(index);
        syncPlanPlayAudioSession();
        if (useNativeEngine && controlNativeScripturePlayback("play", { bookId: target.bookId, chapter: target.chapter })) {
          return true;
        }
        if (nativeScriptureRaw.available && (nativeScriptureRaw.isPlaying || nativeScriptureRaw.isLoading)) {
          // 纯轻壳：原生朗读器若还卡着旧的一章，先停掉，免得两路声音或状态打架
          controlNativeScripturePlayback("pause");
        }
        await playScriptureChapter({
          bookId: target.bookId,
          chapter: target.chapter,
          bookName: getScriptureBookDisplayName(target.bookId, locale),
          translationId: chapterAudioTranslationId,
          startAtSec,
          stayInPlace: true,
          keepPlanSession: true,
        });
        window.setTimeout(() => {
          prefetchUpcomingPlanFlowChapterAudioWeb(
            queue.map((item) => ({ bookId: item.bookId, chapter: item.chapter })),
            { bookId: target.bookId, chapter: target.chapter },
            {
              translationId: chapterAudioTranslationId,
              voiceId: effectiveVoiceId(target.bookId),
              ahead: 2,
            },
          );
        }, 4_000);
        return true;
      } finally {
        setStarting(false);
      }
    },
    [
      chapterAudioTranslationId,
      effectiveVoiceId,
      locale,
      markViewDateListened,
      nativeScriptureRaw.available,
      nativeScriptureRaw.isLoading,
      nativeScriptureRaw.isPlaying,
      playScriptureChapter,
      queue,
      syncPlanPlayAudioSession,
      useNativeEngine,
    ],
  );

  const pauseNow = useCallback(() => {
    if (useNativeEngine) controlNativeScripturePlayback("pause");
    else pauseScripturePlayback();
  }, [pauseScripturePlayback, useNativeEngine]);

  const onTogglePlay = useCallback(async () => {
    // 底部播放坞单独可控：只有真在播（或本页正在起播）才当「停」；缓冲标志卡住时按「播」处理，
    // 以前「准备中」也当停，按了没反应（JOSHUA 2026-12-13「下面直接点播放，没有反映」）
    if (isScripturePlaying || starting) {
      pauseNow();
      return;
    }
    if (scriptureActive && playingIndex < 0 && !useNativeEngine) {
      // 正暂停着的是队列外的一章（目录里另选的）：原地接着播，不跳回计划
      const el = getAudioElement();
      if (el?.src) {
        void el.play().catch(() => undefined);
        return;
      }
    }
    if (queue.length === 0) return;
    if (playingIndex >= 0 && !isScripturePlaying) {
      // Resume in place rather than delegating to togglePlayScripture(), which re-resolves
      // the translation from the site default and can swap the paused chapter's audio out
      // from under a reader using a non-default translation (see 2af7e63b).
      markViewDateListened();
      const { currentSec, durationSec } = getPlaybackProgress();
      const finished =
        !useNativeEngine &&
        (Boolean(getAudioElement()?.ended) ||
          (currentSec > 0 && normalizeMusicResumeSec(currentSec, durationSec) === 0));
      if (finished) {
        // 这一章已经放完、停在结尾：接着放下一章，最后一章就从第一章再连播。
        // 以前从结尾「续播」，一按就结束，看着像没反应
        resumeStartRef.current = null;
        await playAtIndex(activeIndex + 1 < queue.length ? activeIndex + 1 : 0);
        return;
      }
      const cur = queue[activeIndex];
      resumeStartRef.current =
        cur && currentSec > 0 ? { bookId: cur.bookId, chapter: cur.chapter, sec: currentSec } : null;
      await playAtIndex(activeIndex);
      return;
    }
    await playAtIndex(activeIndex);
  }, [
    activeIndex,
    getAudioElement,
    getPlaybackProgress,
    isScripturePlaying,
    markViewDateListened,
    pauseNow,
    playAtIndex,
    playingIndex,
    queue,
    scriptureActive,
    starting,
    useNativeEngine,
  ]);

  // 暂停在队列里某一章时，高亮跟着那一章走（不看 cursor），所以上一 / 下一要直接换章播，
  // 以前只挪 cursor，暂停时怎么点都不动（JOSHUA 2026-12-16 今日读经媒体栏）
  const skipShouldPlay = isScripturePlaying || isPreparing || starting || playingIndex >= 0;
  const onNext = useCallback(async () => {
    if (queue.length === 0) return;
    const nextIndex = Math.min(queue.length - 1, activeIndex + 1);
    setCursor(nextIndex);
    if (skipShouldPlay && nextIndex !== activeIndex) await playAtIndex(nextIndex);
  }, [activeIndex, playAtIndex, queue.length, skipShouldPlay]);

  const onPrev = useCallback(async () => {
    if (queue.length === 0) return;
    const prevIndex = Math.max(0, activeIndex - 1);
    setCursor(prevIndex);
    if (skipShouldPlay && prevIndex !== activeIndex) await playAtIndex(prevIndex);
  }, [activeIndex, playAtIndex, queue.length, skipShouldPlay]);

  const onSelectCalendarAhead = useCallback((ahead: number) => {
    setViewAhead(ahead);
    setCursor(0);
  }, []);

  const openDevotionalCatalog = useCallback((md: string) => {
    setDevotionalCatalogMd(md);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("devotional", md);
      window.history.pushState({ devotionalMd: md }, "", url.toString());
    }
  }, []);

  const closeDevotionalCatalog = useCallback(() => {
    setDevotionalCatalogMd(null);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (url.searchParams.has("devotional")) {
        url.searchParams.delete("devotional");
        window.history.replaceState({}, "", url.toString());
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncFromUrl = () => {
      const val = new URLSearchParams(window.location.search).get("devotional");
      setDevotionalCatalogMd(val && /^\d{2}-\d{2}$/.test(val) ? val : null);
    };
    syncFromUrl();
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, []);

  const onConfirmDay = useCallback(async () => {
    if (!needsConfirm || confirmBusy) return;
    setConfirmBusy(true);
    try {
      setReadingPlanAheadDays(contentAhead);
      setViewAhead(0);
    } finally {
      setConfirmBusy(false);
    }
  }, [confirmBusy, contentAhead, needsConfirm]);

  const onReadChapter = useCallback(
    (index: number) => {
      const target = queue[index];
      if (!target) return;
      router.push(`/read/${encodeURIComponent(target.bookId)}/${target.chapter}`);
    },
    [queue, router],
  );

  const weekStrip = useMemo(() => {
    const today = plan.hydrated ? new Date() : new Date(2026, 0, 1);
    today.setHours(0, 0, 0, 0);
    const viewDate = new Date(today);
    viewDate.setDate(today.getDate() + viewAhead);
    const dayOfWeek = (viewDate.getDay() + 6) % 7; // Mon=0 .. Sun=6
    const monday = new Date(viewDate);
    monday.setDate(viewDate.getDate() - dayOfWeek);

    let weekDoneCount = 0;
    const days = Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + idx);
      const diffMs = d.getTime() - today.getTime();
      const ahead = Math.round(diffMs / 86_400_000);
      const key = toLocalDateString(d);
      const listened = listenedDates.has(key);
      if (listened) weekDoneCount += 1;
      return {
        idx,
        ahead,
        dayNum: d.getDate(),
        weekdayLabel: locale === "en" ? WEEKDAY_LABELS_EN[idx]! : WEEKDAY_LABELS_ZH[idx]!,
        isToday: ahead === 0,
        isSelected: ahead === viewAhead,
        listened,
      };
    });

    const monthTitle =
      locale === "en"
        ? viewDate.toLocaleDateString("en-US", { year: "numeric", month: "short" })
        : `${viewDate.getFullYear()}年${viewDate.getMonth() + 1}月`;

    return { days, weekDoneCount, monthTitle };
  }, [listenedDates, locale, plan.hydrated, viewAhead]);

  const trackMeta =
    queue.length > 0
      ? t("pages.read.planPlayTrackMeta")
          .replace("{{current}}", String(activeIndex + 1))
          .replace("{{total}}", String(queue.length))
      : null;

  const busy = starting || isPreparing;
  const hasQueue = queue.length > 0;

  const activeDevotionalMd = devotionalKeyFromAudioSrc(effectiveSrc);
  /** 经文播放交给全站唯一的播放坞（准则 A+）：本页只提供计划队列的 播放 / 上一 / 下一 / 目录 */
  const cursorItem = queue[cursor] ?? null;
  const onSelectCatalogChapter = useCallback(
    (bookId: string, chapter: number) => {
      const i = queue.findIndex((q) => q.bookId === bookId && q.chapter === chapter);
      if (i >= 0) {
        void playAtIndex(i);
        return;
      }
      void playScriptureChapter({
        bookId,
        chapter,
        bookName: getScriptureBookDisplayName(bookId, locale),
        translationId: chapterAudioTranslationId,
      });
    },
    [chapterAudioTranslationId, locale, playAtIndex, playScriptureChapter, queue],
  );
  useEffect(() => {
    if (activeDevotionalMd || !hasQueue) {
      setScriptureDockOverride(null);
      return;
    }
    setScriptureDockOverride({
      // 准备中也不锁按钮：坞上照样能停、能换上一章 / 下一章（以前 busy 锁住，卡住就一直转圈）
      busy: false,
      playing: isScripturePlaying,
      preparing: busy && !isScripturePlaying,
      onTogglePlay: () => void onTogglePlay(),
      onNext: () => void onNext(),
      onPrev: () => void onPrev(),
      catalog: cursorItem
        ? { bookId: cursorItem.bookId, chapter: cursorItem.chapter, onSelectChapter: onSelectCatalogChapter }
        : null,
    });
  }, [activeDevotionalMd, busy, cursorItem, hasQueue, isPreparing, isScripturePlaying, onNext, onPrev, onSelectCatalogChapter, onTogglePlay]);
  useEffect(() => () => setScriptureDockOverride(null), []);


  if (devotionalCatalogMd) {
    return (
      <ReadPlanDevotionalCatalog
        initialMd={devotionalCatalogMd}
        onBack={closeDevotionalCatalog}
      />
    );
  }

  return (
    <div className="read-plan-play-screen relative flex min-h-0 flex-1 flex-col">
      <div className="read-plan-play-screen__scroll mx-auto w-full max-w-[440px] flex-1 overflow-y-auto px-0 pb-6 pt-3">
        <header className="read-plan-play-screen__top-bar mb-2.5 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="ab-page-title">
              {pickPlanCopy("今日同行", "Today's Walk", locale)}
            </h1>
            <p className="mt-0.5 truncate text-[12.5px] text-[var(--ab-c-umber-500)] dark:text-[var(--ab-c-sand-500)]">
              {plan.hydrated ? (
                <>
                  {planName}
                  {dayMeta ? ` · ${dayMeta}` : ""}
                </>
              ) : (
                "\u00A0"
              )}
            </p>
          </div>
          <Link
            href="/read/plans"
            className="mt-0.5 inline-flex h-8 shrink-0 items-center rounded-full border-0 bg-[rgb(var(--ab-c-umber-500-rgb)/0.07)] px-3 text-[12.5px] font-medium text-[var(--ab-c-umber-500)] no-underline transition hover:opacity-90 dark:bg-ab-bark-800 dark:text-ab-tan-200"
          >
            {pickPlanCopy("换计划", "Plans", locale)}
          </Link>
        </header>

        {plan.loading && queue.length === 0 ? (
          <p className="py-12 text-center text-sm text-[var(--bc-read-muted)]">{t("pages.read.todayPlanLoading")}</p>
        ) : !hasQueue ? (
          <p className="py-12 text-center text-sm text-[var(--bc-read-muted)]">{t("pages.read.todayPlanEmpty")}</p>
        ) : (
          <div className="read-plan-play-screen__queue space-y-2.5">
            {/* 7 日温和周条（点击月份展开完整月历） */}
            <section className="rounded-2xl border border-[var(--ab-c-tan-200)] bg-ab-paper-50/90 px-3.5 py-2.5 shadow-sm dark:border-ab-bark-700 dark:bg-ab-bark-800/90">
              <div className="mb-1.5 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setMonthExpanded((prev) => !prev)}
                  className="inline-flex items-center gap-1 border-0 bg-transparent p-0 text-[13px] font-semibold text-ab-bark-700 dark:text-ab-cream-200"
                >
                  <span>{weekStrip.monthTitle}</span>
                  <span className="text-[11px] opacity-70">{monthExpanded ? "▴" : "▾"}</span>
                </button>
                <span className="text-[11.5px] text-[var(--ab-c-umber-500)] dark:text-[var(--ab-c-sand-500)]">
                  {locale === "en"
                    ? `${weekStrip.weekDoneCount} quiet days this week`
                    : pickPlanCopy(`本周相伴 ${weekStrip.weekDoneCount} 天`, "", locale)}
                </span>
              </div>

              <div className="grid grid-cols-7 gap-1">
                {weekStrip.days.map((d) => (
                  <button
                    key={d.ahead}
                    type="button"
                    onClick={() => onSelectCalendarAhead(d.ahead)}
                    className="flex flex-col items-center gap-0.5 rounded-xl border-0 bg-transparent py-0.5 transition active:scale-95"
                  >
                    <span
                      className={[
                        "text-[11px]",
                        d.isSelected
                          ? "font-semibold text-[var(--ab-c-amber-800)] dark:text-[var(--ab-c-amber-300)]"
                          : "font-medium text-[var(--ab-c-umber-500)] dark:text-[var(--ab-c-sand-500)]",
                      ].join(" ")}
                    >
                      {d.weekdayLabel}
                    </span>
                    <span
                      className={[
                        "flex h-[28px] w-[34px] items-center justify-center rounded-full text-[13.5px] tabular-nums transition",
                        d.isSelected
                          ? "bg-[var(--ab-c-amber-800)] font-bold text-[var(--ab-c-paper-50)] shadow-sm dark:bg-[var(--ab-c-amber-600)] dark:text-[var(--ab-c-ink-900)]"
                          : d.isToday
                            ? "border border-ab-amber-600/50 bg-ab-amber-600/15 font-bold text-[var(--ab-c-bark-800)] dark:border-ab-amber-300/50 dark:bg-ab-amber-300/15 dark:text-[var(--ab-c-cream-200)]"
                            : "font-bold text-ab-bark-700 dark:text-ab-tan-200",
                      ].join(" ")}
                    >
                      {d.dayNum}
                    </span>
                    <span
                      className={[
                        "h-1.5 w-1.5 rounded-full",
                        d.listened
                          ? "bg-[var(--ab-c-amber-600)] dark:bg-[var(--ab-c-amber-300)]"
                          : "bg-transparent",
                      ].join(" ")}
                      aria-hidden
                    />
                  </button>
                ))}
              </div>

              {monthExpanded ? (
                <div className="mt-3 border-t border-ab-cream-200 pt-3 dark:border-ab-bark-700">
                  <ReadPlanPlayMonthCalendar
                    prefs={plan.prefs}
                    dayCount={plan.dayCount ?? plan.prefs.dayCount}
                    viewAhead={viewAhead}
                    onSelectAhead={onSelectCalendarAhead}
                    listenedDates={listenedDates}
                  />
                </div>
              ) : null}
            </section>

            {needsConfirm ? (
              <button
                type="button"
                className="read-plan-play-screen__confirm w-full rounded-xl bg-[var(--ab-c-bark-800)] px-4 py-2.5 text-sm font-semibold text-[var(--ab-c-paper-50)] disabled:opacity-50 dark:bg-[var(--ab-c-amber-300)] dark:text-ab-ink-900"
                disabled={confirmBusy}
                onClick={() => void onConfirmDay()}
              >
                {confirmBusy ? t("pages.read.todayPlanLoading") : t("pages.read.planPlayConfirmDay")}
              </button>
            ) : null}

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div className="flex items-baseline gap-2">
                <h2 className="font-serif text-[16.5px] font-semibold text-[var(--ab-c-bark-800)] dark:text-[var(--ab-c-cream-200)]">
                  {t("pages.read.todayPlanTitle")}
                </h2>
                {trackMeta ? (
                  <span className="text-[12px] tabular-nums text-[var(--ab-c-umber-500)] dark:text-[var(--ab-c-sand-500)]">
                    {trackMeta}
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => void onTogglePlay()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--ab-c-amber-800)] px-3 py-1 text-[12px] font-semibold text-ab-paper-50 shadow-sm transition hover:bg-[var(--ab-c-amber-800)] active:scale-[0.98] disabled:opacity-50 dark:bg-[var(--ab-c-amber-600)] dark:text-ab-ink-900"
              >
                {isScripturePlaying ? (
                  <>
                    <IconPause className="h-3.5 w-3.5" />
                    <span>{pickPlanCopy("正在连播", "Playing", locale)}</span>
                  </>
                ) : (
                  <>
                    <IconPlay className="h-3.5 w-3.5 translate-x-[0.5px]" />
                    <span>{pickPlanCopy("连播今日", "Play All", locale)}</span>
                  </>
                )}
              </button>
            </div>

            {browseLoading && queue.length === 0 ? (
              <p className="py-3 text-center text-sm text-[var(--bc-read-muted)]">{t("pages.read.todayPlanLoading")}</p>
            ) : null}

            <ReadPlanPlayQueueList
              queue={queue}
              activeIndex={activeIndex}
              playing={isScripturePlaying}
              preparing={busy}
              locale={locale}
              onPlay={(index) => void playAtIndex(index)}
              onPause={pauseNow}
              onRead={onReadChapter}
            />
          </div>
        )}

        <ReadPlanDevotional
          viewAhead={viewAhead}
          onOpenCatalog={openDevotionalCatalog}
        />

        {isNtDeepRepeat ? (
          <ReadNtDeepRepeatStagesBelowToday
            onStageSet={() => {
              setViewAhead(0);
              setCursor(0);
            }}
          />
        ) : null}
      </div>

      <PlanPlayPinnedBottomDock active={Boolean(activeDevotionalMd)}>
        {activeDevotionalMd ? (
          <ReadDevotionalPlaybackDock
            md={activeDevotionalMd}
            onOpen={openDevotionalCatalog}
          />
        ) : null}
      </PlanPlayPinnedBottomDock>
    </div>
  );
}
