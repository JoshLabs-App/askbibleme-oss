"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AppLocale } from "@/lib/i18n/config";
import type { HomeVerseEntry } from "@/lib/i18n/home-verses";
import {
  HOME_GOLDEN_HOT_WEIGHT,
  HOME_GOLDEN_POOL_SCOPE_ID,
  HOME_PRAYER_FEED_BATCH_SIZE,
  HOME_PRAYER_PREFETCH_REMAINING,
} from "@/lib/home-prayer-pools/constants";
import {
  HOME_BUILTIN_TRANSLATION_BY_LOCALE,
  addPackVerses,
  buildEntriesByLocaleFromKeys,
  ensureTranslationBodiesLoaded,
  type VerseBodyMap,
} from "@/lib/home-prayer-pools/loader";
import { homeGoldenStarterVerses, loadHomeGoldenPack } from "@/lib/home-prayer-pools/home-golden-pack";
import { openingVerseKey } from "@/lib/home-prayer-pools/opening-verse";
import {
  DEFAULT_HOME_PRAYER_PREFS,
  HOME_PRAYER_VERSE_FEED_RELOAD_EVENT,
  persistVerseDisplayToCookie,
  readHomePrayerVersePrefs,
  verseTranslationIdsFromPrefs,
} from "@/lib/home-prayer-pools/prefs";
import {
  DEFAULT_HOME_VERSE_POOL_SCOPE,
  HOME_VERSE_POOL_SCOPE_UPDATED_EVENT,
} from "@/lib/home/home-verse-pool-scope-prefs";
import { useHomeVerseStableMs } from "@/components/home/useHomeVerseStableMs";
import {
  completeHomeListeningVerse,
  homeListeningCursor,
} from "@/lib/home-listening/progress";
import {
  markShuffleBagShown,
  openShuffleBag,
  shuffleBagPoolSignature,
  shuffleBagSlice,
} from "@/lib/home-listening/shuffle-bag";

/** 先排几句上屏，其余接近末尾时再补（另选译本时每句要单独取正文，别一次取太多） */
const HOME_PRAYER_FIRST_BATCH_SIZE = 8;
/** 本机已存整包时几十毫秒就读到；超过这么久说明要下载，先放随程序带的金句 */
const STARTER_WAIT_MS = 200;

function shuffled<T>(list: readonly T[]): T[] {
  return list
    .map((item) => [Math.random(), item] as const)
    .sort((a, b) => a[0] - b[0])
    .map(([, item]) => item);
}

/** 各语言列表应对齐；取最短长度用于整体环形平移，双语索引仍一致。 */
function alignedFallbackSpanLength(by: Record<AppLocale, HomeVerseEntry[]>): number {
  const lens = (Object.keys(by) as AppLocale[])
    .map((L) => (by[L] ?? []).length)
    .filter((n) => n > 0);
  if (lens.length === 0) return 0;
  return Math.min(...lens);
}

function rotateFallbackByLocale(
  by: Record<AppLocale, HomeVerseEntry[]>,
  offset: number,
): Record<AppLocale, HomeVerseEntry[]> {
  const n = alignedFallbackSpanLength(by);
  if (n <= 1) return by;
  const o = ((offset % n) + n) % n;
  if (o === 0) return by;
  const out: Record<AppLocale, HomeVerseEntry[]> = { ...by };
  for (const L of Object.keys(by) as AppLocale[]) {
    const arr = by[L] ?? [];
    if (arr.length < n) continue;
    out[L] = [...arr.slice(o), ...arr.slice(0, o)];
  }
  return out;
}

/** 要显示的语言；双语时中英都要，界面语言排第一 */
function feedLocales(locale: AppLocale): AppLocale[] {
  if (readHomePrayerVersePrefs().verseDisplay !== "bilingual") return [locale];
  return locale === "en" ? ["en", "zh-CN"] : [locale, "en"];
}

type Args = {
  fallbackByLocale: Record<AppLocale, HomeVerseEntry[]>;
  locale: AppLocale;
  /** 电视页等：金句同样洗牌不重复，但不记首页收听统计。 */
  randomOrder?: boolean;
  /** 金句上过屏才取经文包：全站共用这一份，别的页面不该为它占网速 */
  enabled: boolean;
};

export function useHomePrayerVerseFeed({ fallbackByLocale, locale, randomOrder, enabled }: Args): {
  entriesByLocale: Record<AppLocale, HomeVerseEntry[]>;
  bilingual: boolean;
  verseKeys: string[] | undefined;
  homeVerseStableMs: number;
  onVerseShown: (key: string, feedIndex: number) => void;
  onVerseAudioCompleted: (key: string, feedIndex: number) => void;
  onNearEnd: (index: number, total: number) => void;
} {
  const [poolEntries, setPoolEntries] = useState<Record<AppLocale, HomeVerseEntry[]> | null>(null);
  const [verseKeys, setVerseKeys] = useState<string[]>([]);
  const [prefsToken, setPrefsToken] = useState(0);
  /** 首帧与 SSR 一致：勿在 hydration 前读 localStorage，否则双语等与服务器默认不符会触发 hydration mismatch */
  const [prefsHydrated, setPrefsHydrated] = useState(false);

  const sourceKeysRef = useRef<string[]>([]);
  /** 最热门的金句，每轮多出现几次 */
  const hotKeysRef = useRef<ReadonlySet<string>>(new Set());
  const bagPoolRef = useRef("");
  const bagSeedRef = useRef(0);
  const bodiesRef = useRef<VerseBodyMap>(new Map());
  const keysQueueRef = useRef<string[]>([]);
  /** 每句在洗牌袋里的位置；随程序带的开场金句不占牌，记 null */
  const queueCursorPositionsRef = useRef<(number | null)[]>([]);
  const shownIndexRef = useRef(0);
  const extendingRef = useRef(false);
  const extendCooldownUntilRef = useRef(0);
  /** 无祷告池 key 时使用硬编码/RSC 列表：随机起点，避免每次打开都是 rotation 第一条（诗篇 121）。 */
  const fallbackSpinRef = useRef<number | null>(null);
  const fallbackSpinPrefsTokenRef = useRef<number | null>(null);
  const homeVerseStableMs = useHomeVerseStableMs();

  useEffect(() => {
    const onReload = () => setPrefsToken((x) => x + 1);
    window.addEventListener(HOME_PRAYER_VERSE_FEED_RELOAD_EVENT, onReload);
    window.addEventListener(HOME_VERSE_POOL_SCOPE_UPDATED_EVENT, onReload);
    return () => {
      window.removeEventListener(HOME_PRAYER_VERSE_FEED_RELOAD_EVENT, onReload);
      window.removeEventListener(HOME_VERSE_POOL_SCOPE_UPDATED_EVENT, onReload);
    };
  }, []);

  useEffect(() => {
    setPrefsHydrated(true);
  }, []);

  /** 将本机「双语展示」偏好同步到 Cookie，便于后续 RSC 只解析需要的语言（单语不解析另一语言） */
  useEffect(() => {
    persistVerseDisplayToCookie(readHomePrayerVersePrefs().verseDisplay);
  }, []);

  /** 把一串金句补齐所选译本并上屏；返回 false 表示正文不全、没有换。 */
  const showQueue = useCallback(
    async (keys: string[], positions: (number | null)[], isCancelled: () => boolean) => {
      const prefs = readHomePrayerVersePrefs();
      const { zh, en } = verseTranslationIdsFromPrefs(prefs, locale);
      const zhTid = (l: AppLocale) => (prefs.primaryTranslationMode === "manual" ? zh : HOME_BUILTIN_TRANSLATION_BY_LOCALE[l]);
      const translations = Object.fromEntries(
        feedLocales(locale).map((l) => [l, l === "en" ? en : zhTid(l)]),
      ) as Partial<Record<AppLocale, string>>;
      await Promise.all(
        feedLocales(locale).map((l) => ensureTranslationBodiesLoaded(keys, bodiesRef.current, translations[l]!, l)),
      );
      if (isCancelled()) return false;
      const built = buildEntriesByLocaleFromKeys(keys, bodiesRef.current, translations);
      if (!built) return false;
      keysQueueRef.current = keys;
      queueCursorPositionsRef.current = positions;
      setVerseKeys(keys);
      setPoolEntries(built);
      return true;
    },
    [locale],
  );

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const isCancelled = () => cancelled;
    const locales = feedLocales(locale);
    sourceKeysRef.current = [];
    bodiesRef.current = new Map();
    shownIndexRef.current = 0;

    const opening = openingVerseKey(locale);
    let starterShown: Promise<boolean> | null = null;
    const showStarter = () => {
      if (cancelled || starterShown) return;
      window.clearTimeout(starterTimer);
      for (const l of locales) addPackVerses(bodiesRef.current, l, homeGoldenStarterVerses(l));
      const rest = shuffled(homeGoldenStarterVerses(locale).map(([key]) => key));
      const keys = opening && rest.includes(opening) ? [opening, ...rest.filter((key) => key !== opening)] : rest;
      starterShown = showQueue(keys, keys.map(() => null), isCancelled);
    };
    /** 本机有整包时几毫秒就读到，直接从它开始；要下载就立刻先放开场金句，不干等 */
    const starterTimer = window.setTimeout(showStarter, STARTER_WAIT_MS);
    // 网页里已经写着一句：不等本机存储，马上接着显示同一句
    if (opening) showStarter();

    /** 整池洗牌、本机记住翻到哪（D-384）。开场金句已经上屏时接在下一句后面，不打断正在看的。 */
    const run = async () => {
      const packs = await Promise.all(locales.map((l) => loadHomeGoldenPack(l, showStarter)));
      if (cancelled) return;
      window.clearTimeout(starterTimer);
      if (packs.some((p) => !p)) {
        showStarter();
        return;
      }
      await starterShown;
      if (cancelled) return;
      locales.forEach((l, i) => addPackVerses(bodiesRef.current, l, packs[i]!));
      const verses = packs[0]!;
      const sourceKeys = verses.map(([key]) => key);
      const hotKeys = new Set(verses.filter(([, weight]) => weight >= HOME_GOLDEN_HOT_WEIGHT).map(([key]) => key));
      sourceKeysRef.current = sourceKeys;
      hotKeysRef.current = hotKeys;
      const pool = shuffleBagPoolSignature(HOME_GOLDEN_POOL_SCOPE_ID, sourceKeys, hotKeys.size);
      const bag = openShuffleBag(pool);
      bagPoolRef.current = pool;
      bagSeedRef.current = bag.seed;
      const keys = shuffleBagSlice(sourceKeys, bag.seed, bag.pos, HOME_PRAYER_FIRST_BATCH_SIZE, hotKeys);
      const keep = starterShown ? shownIndexRef.current + 2 : 0;
      await showQueue(
        [...keysQueueRef.current.slice(0, keep), ...keys],
        [...queueCursorPositionsRef.current.slice(0, keep), ...keys.map((_, i) => bag.pos + i)],
        isCancelled,
      );
    };
    const retry = () => {
      if (sourceKeysRef.current.length === 0) void run();
    };
    window.addEventListener("online", retry);
    void run();

    return () => {
      cancelled = true;
      window.clearTimeout(starterTimer);
      window.removeEventListener("online", retry);
    };
  }, [enabled, prefsToken, locale, showQueue]);

  /** 一节金句显示出来就算翻过这张牌；下次打开从下一张接着翻，不再回头。 */
  const onVerseShown = useCallback((key: string, feedIndex: number) => {
    shownIndexRef.current = feedIndex;
    const position = queueCursorPositionsRef.current[feedIndex];
    if (position == null || keysQueueRef.current[feedIndex] !== key) return;
    markShuffleBagShown(bagPoolRef.current, position);
  }, []);

  /** 听完整节只记收听统计（听过哪些节、完成次数），不再决定下一节放哪句。 */
  const onVerseAudioCompleted = useCallback((key: string, _feedIndex: number) => {
    if (randomOrder) return;
    const scope = DEFAULT_HOME_VERSE_POOL_SCOPE;
    completeHomeListeningVerse(scope, key, homeListeningCursor(scope) + 1);
  }, [randomOrder]);

  const extendFeed = useCallback(async () => {
    const lastPosition = queueCursorPositionsRef.current.at(-1);
    const sourceKeys = sourceKeysRef.current;
    if (extendingRef.current || sourceKeys.length === 0 || lastPosition == null) return;
    extendingRef.current = true;
    const pool = bagPoolRef.current;
    const bodies = bodiesRef.current;
    try {
      const start = lastPosition + 1;
      const count = Math.floor(HOME_PRAYER_FEED_BATCH_SIZE / 2);
      const more = shuffleBagSlice(sourceKeys, bagSeedRef.current, start, count, hotKeysRef.current);
      await showQueue(
        [...keysQueueRef.current, ...more],
        [...queueCursorPositionsRef.current, ...more.map((_, i) => start + i)],
        () => bodiesRef.current !== bodies || bagPoolRef.current !== pool,
      );
    } finally {
      extendingRef.current = false;
    }
  }, [showQueue]);

  const onNearEnd = useCallback(
    (index: number, total: number) => {
      if (total <= 0) return;
      if (index < total - HOME_PRAYER_PREFETCH_REMAINING) return;
      const now = Date.now();
      if (now < extendCooldownUntilRef.current) return;
      extendCooldownUntilRef.current = now + 8000;
      void extendFeed();
    },
    [extendFeed],
  );

  const merged = useMemo(() => {
    void prefsToken;
    const prefs = prefsHydrated ? readHomePrayerVersePrefs() : DEFAULT_HOME_PRAYER_PREFS;
    const bilingual = prefs.verseDisplay === "bilingual";
    if (poolEntries && verseKeys.length > 0) {
      fallbackSpinRef.current = null;
      return {
        entries: poolEntries,
        keys: verseKeys as string[],
        bilingual,
      };
    }
    if (!prefsHydrated) {
      return {
        entries: fallbackByLocale,
        keys: undefined as string[] | undefined,
        bilingual,
      };
    }
    const n = alignedFallbackSpanLength(fallbackByLocale);
    if (fallbackSpinPrefsTokenRef.current !== prefsToken) {
      fallbackSpinPrefsTokenRef.current = prefsToken;
      fallbackSpinRef.current = null;
    }
    if (fallbackSpinRef.current === null && n > 1) {
      fallbackSpinRef.current = Math.floor(Math.random() * n);
    }
    const spin = fallbackSpinRef.current ?? 0;
    const entries = n <= 1 ? fallbackByLocale : rotateFallbackByLocale(fallbackByLocale, spin);
    return {
      entries,
      keys: undefined as string[] | undefined,
      bilingual,
    };
  }, [poolEntries, verseKeys, fallbackByLocale, prefsToken, prefsHydrated]); // prefsHydrated：hydration 后再用本机偏好

  return {
    entriesByLocale: merged.entries,
    bilingual: merged.bilingual,
    verseKeys: merged.keys,
    homeVerseStableMs,
    onVerseShown,
    onVerseAudioCompleted,
    onNearEnd,
  };
}
