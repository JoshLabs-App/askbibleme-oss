import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type RefObject,
  type SetStateAction,
} from "react";
import { flushSync } from "react-dom";
import {
  voiceForNextChapter,
  voiceSupportsBook,
  type CuvChapterAudioVoiceId,
} from "@/lib/bible/cuv-chapter-audio-voices";
import {
  getNextScriptureChapter,
  getNextScriptureChapterInBook,
  getPrevScriptureChapter,
} from "@/lib/bible/next-scripture-chapter";
import {
  isCuvChapterAudioEffectiveSrc,
  tryParseCuvChapterAudioEffectiveSrc,
  type ParsedCuvChapterAudioSrc,
} from "@/lib/bible/parse-cuv-chapter-audio-src";
import {
  resolveChapterAudioPlayableSrc,
  resolveChapterAudioPlayableSrcSync,
  translationSupportsChapterAudio,
} from "@/lib/bible/read-chapter-audio";
import { scriptureBooks } from "@/lib/bible/scripture-books";
import { warmAudioMetadata } from "@/lib/media/web-audio-fast-start";
import {
  devotionalAudioUrl,
  devotionalAvailable,
  devotionalPlanIsToday,
  isDevotionalAudio,
  loadDevotional,
  readDevotionalAuto,
  shouldHandoffDevotional,
} from "@/lib/devotional/solid-joys";
import { adjacentStoryChapter, getStoryCatalog, parseStoryAudioSrc, storyAudioUrl } from "@/lib/story-bible/story-catalog";
import { isCompanionSermonAudio } from "@/lib/read/companion-modules-prefs";
import {
  bumpShellPlayIntent,
  currentShellPlayIntent,
  shellPlayIntentChanged,
} from "@/lib/music/shell-play-intent";
import type { AppLocale } from "@/lib/i18n/config";
import {
  DEFAULT_MUSIC_ALBUM,
  inferTrackAlbumFromCompanionTrack,
  type MusicAlbumRepeatMode,
} from "@/lib/music/album-playback";
import { advanceAlbumShuffleBag } from "@/lib/music/music-shuffle-bag";
import { isPanoramaRoutePath, neighborInPlanQueue, scriptureAdvanceFollow } from "@/lib/music/scripture-advance";
import { resolveShellMusicEndedAction } from "@/lib/music/shell-music-advance";
import {
  getShellDefaultAudioSrc,
} from "@/lib/music-companion/shell-default-audio-src";
import {
  shellPlaybackUrlsEqual,
  shouldRestoreShellPlaybackSrc,
} from "@/lib/music-companion/shell-playback-storage";
import type { MusicCompanionStore } from "@/lib/music-companion/types";
import { flushTodayPlanScriptureResume } from "@/lib/read/flush-today-plan-scripture-resume";
import { clearTodayPlanScriptureResume } from "@/lib/read/today-plan-scripture-resume";
import { readPlanFlowActive, setPlanFlowActive } from "@/lib/read/plan-flow-session";
import { prefetchUpcomingPlanFlowChapterAudioWeb } from "@/lib/read/prefetch-plan-flow-chapter-audio-web";
import { prepareReadingPlanAudioSessionForChapter } from "@/lib/read/prepare-reading-plan-audio-session";
import { isPlanPlayScreenPath } from "@/lib/read/read-plan-play-route";
import {
  readReadingPlanAudioSession,
  writeReadingPlanAudioSession,
} from "@/lib/read/reading-plan-audio-session";
import { indexInReadingPlanQueue } from "@/lib/read/reading-plan-chapter-queue";
import {
  nextInReadingPlanSessionLoop,
  resolveTodayPlanLoopNextTarget,
} from "@/lib/read/resolve-today-plan-loop-next-target";
import {
  audioUrlEquals,
  fetchDefaultTranslationIdCached,
  isMusicShellPath,
  parseReadChapterPath,
  peekDefaultTranslationIdCached,
  type DevicePlaybackCell,
  type ScriptureAudioRepeatMode,
  type ScriptureListenTarget,
  type ShellPlaybackRestorePlan,
} from "@/lib/music/shell-playback-types";

function notifyPanoramaChapterChange(bookId: string, chapter: number): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("askbible:panorama-select-chapter", {
      detail: { bookId, chapter },
    }),
  );
}

export function useMusicShellScriptureAndEnded({
  audioRef,
  loading,
  pathname,
  router,
  setPlaying,
  setPlaybackSrc,
  attemptShellPlay,
  effectiveVoiceId,
  setShellAudioHomePrimed,
  setScriptureAudioRepeatMode,
  scriptureAudioRepeatRef,
  musicAlbumRepeatModeOverrideRef,
  storeRef,
  effectiveSrcRef,
  playbackOverrideRef,
  devicePlaybackRef,
  playAfterNextBindRef,
  shellPlaybackRestoreRef,
  shellPlaybackPersistEnabledRef,
  scriptureListenTargetRef,
  devotionalAccessRef,
}: {
  audioRef: RefObject<HTMLAudioElement | null>;
  loading: boolean;
  pathname: string;
  router: { push: (href: string) => void };
  setPlaying: Dispatch<SetStateAction<boolean>>;
  setPlaybackSrc: (src: string | null, opts?: { autoPlay?: boolean }) => void;
  attemptShellPlay: (a: HTMLAudioElement) => void;
  effectiveVoiceId: (bookId: string) => CuvChapterAudioVoiceId;
  setShellAudioHomePrimed: Dispatch<SetStateAction<boolean>>;
  setScriptureAudioRepeatMode: (mode: ScriptureAudioRepeatMode, opts?: { persist?: boolean }) => void;
  scriptureAudioRepeatRef: MutableRefObject<ScriptureAudioRepeatMode>;
  musicAlbumRepeatModeOverrideRef: MutableRefObject<MusicAlbumRepeatMode | null>;
  storeRef: MutableRefObject<MusicCompanionStore | null>;
  effectiveSrcRef: MutableRefObject<string>;
  playbackOverrideRef: MutableRefObject<string | null>;
  devicePlaybackRef: MutableRefObject<DevicePlaybackCell | null>;
  playAfterNextBindRef: MutableRefObject<boolean>;
  shellPlaybackRestoreRef: MutableRefObject<ShellPlaybackRestorePlan | null>;
  shellPlaybackPersistEnabledRef: MutableRefObject<boolean>;
  scriptureListenTargetRef: MutableRefObject<ScriptureListenTarget | null>;
  devotionalAccessRef: MutableRefObject<{ locale: AppLocale; isAdmin: boolean }>;
}) {
  // 「放完接下一章」的监听只挂一次，页面地址要读最新的：以前记住的是打开 App 时那一页，
  // 从首页进「今日同行」连播，一章放完就被拽去经文页（JOSHUA 2026-12-22 全面审查）
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  /** 自动下一首 / 单轨循环（与曲库 `audioTracks` 顺序一致，末首后回到第一首） */
  useEffect(() => {
    const a = audioRef.current;
    if (!a || loading) return;

    const advanceScriptureChapter = async (
      parsed: ParsedCuvChapterAudioSrc,
      target: { bookId: string; chapter: number } | null,
      opts?: { planFlow?: boolean; since?: number },
    ) => {
      // 播完自动接下一章：解析音源要等网络，这段时间按了暂停就不再接着放
      const since = opts?.since ?? currentShellPlayIntent();
      const stopped = () => {
        if (!shellPlayIntentChanged(since)) return false;
        setPlaying(false);
        return true;
      };
      if (!target) {
        setPlaying(false);
        return;
      }
      if (
        !parsed.webAudio &&
        voiceForNextChapter(parsed.voiceId) === "teochew-nt" &&
        !voiceSupportsBook("teochew-nt", target.bookId)
      ) {
        setPlaying(false);
        return;
      }
      const meta = scriptureBooks.find((b) => b.bookId === target.bookId);
      if (!meta) {
        setPlaying(false);
        return;
      }
      const playingTarget = scriptureListenTargetRef.current;
      const tid =
        (playingTarget?.bookId === parsed.bookId && playingTarget.chapter === parsed.chapter
          ? playingTarget.translationId
          : "") ||
        parsed.audioTranslationId ||
        (await fetchDefaultTranslationIdCached());
      if (stopped()) return;
      const nextVoice = parsed.webAudio ? parsed.voiceId : voiceForNextChapter(parsed.voiceId);
      if (!tid || !translationSupportsChapterAudio(tid, nextVoice)) {
        setPlaying(false);
        return;
      }
      const resolved = await resolveChapterAudioPlayableSrc({
        translationId: tid,
        bookName: meta.bookName,
        bookId: target.bookId,
        chapter: target.chapter,
        voiceId: nextVoice,
      });
      if (stopped()) return;
      if (!resolved.ok) {
        setPlaying(false);
        return;
      }
      const planFlow = opts?.planFlow ?? readPlanFlowActive();
      const follow = scriptureAdvanceFollow(pathnameRef.current, parsed);
      if (follow === "panorama") {
        notifyPanoramaChapterChange(target.bookId, target.chapter);
      } else if (follow === "navigate") {
        router.push(`/read/${target.bookId}/${target.chapter}${planFlow ? "?planFlow=1" : ""}`);
      }
      const src = resolved.src.trim();
      // 接上的这一章也要算进听读时长（以前只算手点开播的那一章）
      scriptureListenTargetRef.current = { bookId: target.bookId, chapter: target.chapter, src, translationId: tid };
      setPlaybackSrc(src, { autoPlay: true });
      if (planFlow) {
        const planSession = readReadingPlanAudioSession();
        if (planSession?.queue.length) {
          prefetchUpcomingPlanFlowChapterAudioWeb(
            planSession.queue,
            { bookId: target.bookId, chapter: target.chapter },
            {
              translationId: tid,
              voiceId: nextVoice,
              ahead: 3,
            },
          );
        }
      }
    };

    const onEndedAdvance = () => {
      const since = currentShellPlayIntent();
      if (devicePlaybackRef.current) {
        a.currentTime = 0;
        void attemptShellPlay(a);
        return;
      }
      const cur = effectiveSrcRef.current.trim();
      if (parseStoryAudioSrc(cur)) {
        const next = adjacentStoryChapter(getStoryCatalog(), cur, 1);
        if (next) setPlaybackSrc(storyAudioUrl(next), { autoPlay: true });
        else setPlaying(false);
        return;
      }
      if (isDevotionalAudio(cur) || isCompanionSermonAudio(cur)) {
        setPlaying(false);
        return;
      }
      const parsedEarly = cur ? tryParseCuvChapterAudioEffectiveSrc(cur) : null;
      const mode = scriptureAudioRepeatRef.current;
      /** 不在计划里（或用户自己开了重复）：本章循环 / 本卷循环 / 按圣经顺序往下 */
      const continueByRepeatMode = (parsed: ParsedCuvChapterAudioSrc) => {
        if (mode === "chapter") {
          a.currentTime = 0;
          void attemptShellPlay(a);
          return;
        }
        const nextRef =
          mode === "book"
            ? getNextScriptureChapterInBook(parsed.bookId, parsed.chapter)
            : getNextScriptureChapter(parsed.bookId, parsed.chapter);
        void advanceScriptureChapter(parsed, nextRef, { since, planFlow: false });
      };
      // 开始计划连播时「重复」会自动归「不重复」，这时还开着就是用户自己点的，以它为准
      if (parsedEarly && mode !== "off") {
        continueByRepeatMode(parsedEarly);
        return;
      }
      if (parsedEarly && readPlanFlowActive()) {
        void (async () => {
          const access = devotionalAccessRef.current;
          const session = readReadingPlanAudioSession();
          if (
            readDevotionalAuto() &&
            devotionalPlanIsToday() &&
            devotionalAvailable(access.locale, access.isAdmin) &&
            session &&
            shouldHandoffDevotional(session.queue, parsedEarly)
          ) {
            try {
              const day = await loadDevotional(access.locale);
              const src = day && devotionalAudioUrl(day);
              const currentAccess = devotionalAccessRef.current;
              if (
                src &&
                effectiveSrcRef.current.trim() === cur &&
                readDevotionalAuto() &&
                devotionalPlanIsToday() &&
                devotionalAvailable(currentAccess.locale, currentAccess.isAdmin)
              ) {
                clearTodayPlanScriptureResume();
                setPlanFlowActive(false);
                writeReadingPlanAudioSession(null);
                setPlaybackSrc(src, { autoPlay: true });
                return;
              }
            } catch {
              /* Keep existing plan playback available if devotional cannot load. */
            }
          }
          if (effectiveSrcRef.current.trim() !== cur) return;
          // 先按本次起播写下的队列往下走（今日同行里看别的日子也能连播），队列里没有再按今日计划
          const next =
            nextInReadingPlanSessionLoop(session, parsedEarly.bookId, parsedEarly.chapter) ??
            (await resolveTodayPlanLoopNextTarget(parsedEarly.bookId, parsedEarly.chapter));
          if (next) {
            // 先把续播点挪到下一章开头：切后台时定时写入会被系统压住，不挪的话记录停在上一章中间，
            // 下次打开今日同行又跳回那一章（对照查到「讲道播完位置没清」）
            flushTodayPlanScriptureResume({ bookId: next.bookId, chapter: next.chapter, positionSec: 0 });
            if (shellPlayIntentChanged(since)) return;
            await advanceScriptureChapter(parsedEarly, next, { planFlow: true, since });
            return;
          }
          if (shellPlayIntentChanged(since)) return;
          const inPlan =
            session && indexInReadingPlanQueue(session.queue, parsedEarly.bookId, parsedEarly.chapter) >= 0;
          if (!inPlan) {
            // 计划连播开着、但手动换到了计划外的一章：照常按顺序往下放，不停在这里
            setPlanFlowActive(false);
            continueByRepeatMode(parsedEarly);
            return;
          }
          // 连播到头：清掉续播点，下次从第一章开始，不再从最后一章结尾前几秒放
          clearTodayPlanScriptureResume();
          setPlaying(false);
        })();
        return;
      }
      const planSession = readReadingPlanAudioSession();
      const planParsed = parsedEarly;
      if (planSession && planParsed) {
        const idx = indexInReadingPlanQueue(planSession.queue, planParsed.bookId, planParsed.chapter);
        if (idx >= 0) {
          const nextIdx = idx + 1;
          if (nextIdx < planSession.queue.length) {
            const next = planSession.queue[nextIdx]!;
            void advanceScriptureChapter(
              planParsed,
              { bookId: next.bookId, chapter: next.chapter },
              { since },
            );
            return;
          }
          writeReadingPlanAudioSession(null);
          setPlaying(false);
          return;
        }
      }
      if (parsedEarly) {
        continueByRepeatMode(parsedEarly);
        return;
      }
      const st = storeRef.current;
      if (st && cur && !shouldRestoreShellPlaybackSrc(st, cur)) {
        setPlaying(false);
        return;
      }
      if (!st && cur && typeof navigator !== "undefined" && navigator.onLine) {
        setPlaying(false);
        return;
      }
      if (!st) return;

      const ended = resolveShellMusicEndedAction({
        store: st,
        currentSrc: cur,
        repeatModeOverride: musicAlbumRepeatModeOverrideRef.current,
      });
      if (ended.kind === "stop") {
        setPlaying(false);
        return;
      }
      if (ended.kind === "loop_same") {
        a.currentTime = 0;
        void attemptShellPlay(a);
        return;
      }
      setPlaybackSrc(ended.src, { autoPlay: true });
    };

    a.addEventListener("ended", onEndedAdvance);
    return () => a.removeEventListener("ended", onEndedAdvance);
  }, [
    audioRef,
    loading,
    setPlaybackSrc,
    router,
    attemptShellPlay,
    devicePlaybackRef,
    devotionalAccessRef,
    effectiveSrcRef,
    musicAlbumRepeatModeOverrideRef,
    scriptureAudioRepeatRef,
    scriptureListenTargetRef,
    setPlaying,
    storeRef,
  ]);

  const pauseScripturePlayback = useCallback(() => {
    // 先作废还在路上的起播：取音源、等挂载、等元数据期间按暂停，以前会被无视、照样开始放
    // （JOSHUA 2026-12-16「把加载时暂停也修了」）
    bumpShellPlayIntent();
    playAfterNextBindRef.current = false;
    if (shellPlaybackRestoreRef.current) shellPlaybackRestoreRef.current.tryPlay = false;
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) {
      setPlaying(false);
      return;
    }
    if (readPlanFlowActive() && isCuvChapterAudioEffectiveSrc(effectiveSrcRef.current)) {
      const parsed = tryParseCuvChapterAudioEffectiveSrc(effectiveSrcRef.current.trim());
      if (parsed) {
        flushTodayPlanScriptureResume({
          bookId: parsed.bookId,
          chapter: parsed.chapter,
          positionSec: a.currentTime,
          durationSec: Number.isFinite(a.duration) ? a.duration : undefined,
        });
      }
    }
    a.pause();
    setPlaying(false);
  }, [audioRef, effectiveSrcRef, playAfterNextBindRef, setPlaying, shellPlaybackRestoreRef]);

  /** 连点换语音 / 换章时，慢一拍取到地址的旧请求不能盖掉新的 */
  const playRequestRef = useRef(0);
  const playScriptureChapter = useCallback(
    async (target: {
      bookId: string;
      chapter: number;
      bookName?: string;
      translationId?: string;
      voiceId?: CuvChapterAudioVoiceId;
      startAtSec?: number;
      stayInPlace?: boolean;
      keepPlanSession?: boolean;
    }) => {
      flushSync(() => {
        setShellAudioHomePrimed(true);
      });
      const a = audioRef.current;
      if (!a || loading) return;

      const bookId = target.bookId.trim().toUpperCase();
      const chapter = target.chapter;
      if (!bookId || !Number.isInteger(chapter) || chapter < 1) return;

      const meta = scriptureBooks.find((b) => b.bookId === bookId);
      if (!meta) return;

      // 这次起播的「意图号」：之后每次等待回来都对一下，中途按了暂停（或又点了别的章）就作罢
      const intent = bumpShellPlayIntent();
      const tid =
        target.translationId?.trim() ||
        peekDefaultTranslationIdCached() ||
        (await fetchDefaultTranslationIdCached());
      const request = ++playRequestRef.current;
      const playVoice = target.voiceId ?? effectiveVoiceId(bookId);
      if (shellPlayIntentChanged(intent)) return;
      if (!tid || !translationSupportsChapterAudio(tid, playVoice)) return;

      const syncResolved = resolveChapterAudioPlayableSrcSync({
        translationId: tid,
        bookId,
        chapter,
        voiceId: playVoice,
      });
      const resolved =
        syncResolved ??
        (await resolveChapterAudioPlayableSrc({
          translationId: tid,
          bookName: target.bookName?.trim() || meta.bookName,
          bookId,
          chapter,
          voiceId: playVoice,
        }));
      if (shellPlayIntentChanged(intent)) return;
      if (!resolved.ok || request !== playRequestRef.current) return;

      const want = resolved.src.trim();
      scriptureListenTargetRef.current = { bookId, chapter, src: want, translationId: tid };
      const syncPlanAndPrefetchInBackground = () => {
        const nextChap = getNextScriptureChapter(bookId, chapter);
        if (nextChap) {
          const nextSync = resolveChapterAudioPlayableSrcSync({
            translationId: tid,
            bookId: nextChap.bookId,
            chapter: nextChap.chapter,
            voiceId: effectiveVoiceId(nextChap.bookId),
          });
          if (nextSync?.ok) warmAudioMetadata(nextSync.src);
        }
        const planSessionReady = target.keepPlanSession
          ? Promise.resolve(readReadingPlanAudioSession())
          : prepareReadingPlanAudioSessionForChapter(bookId, chapter);
        void planSessionReady
          .then((planSession) => {
            if (planSession || readPlanFlowActive()) {
              setScriptureAudioRepeatMode("off", { persist: false });
            }
            if (!readPlanFlowActive()) return;
            const session = planSession ?? readReadingPlanAudioSession();
            if (!session?.queue.length) return;
            prefetchUpcomingPlanFlowChapterAudioWeb(
              session.queue,
              { bookId, chapter },
              { translationId: tid, voiceId: playVoice, ahead: 3 },
            );
          })
          .catch(() => {});
      };
      const route = parseReadChapterPath(pathname);
      const onPanorama = isPanoramaRoutePath(pathname);
      const stayInPlace = Boolean(target.stayInPlace) || onPanorama || isPlanPlayScreenPath(pathname);
      if (onPanorama) {
        notifyPanoramaChapterChange(bookId, chapter);
      } else if (!stayInPlace && (!route || route.bookId !== bookId || route.chapter !== chapter)) {
        const planQuery = readPlanFlowActive() ? "?planFlow=1" : "";
        router.push(`/read/${bookId}/${chapter}${planQuery}`);
      }

      const ov = playbackOverrideRef.current?.trim() ?? "";
      const already = audioUrlEquals(a, want) || (Boolean(ov) && shellPlaybackUrlsEqual(ov, want));
      const startAtSec =
        typeof target.startAtSec === "number" && target.startAtSec > 0 ? target.startAtSec : 0;
      if (!already) {
        if (startAtSec > 0) {
          shellPlaybackRestoreRef.current = {
            targetSrc: want,
            timeSec: startAtSec,
            tryPlay: true,
          };
          shellPlaybackPersistEnabledRef.current = false;
        } else {
          playAfterNextBindRef.current = true;
        }
        setPlaybackSrc(want);
        syncPlanAndPrefetchInBackground();
        return;
      }
      if (!a.paused) return;
      // 同一章已挂着、只是暂停：就地跳到起播秒再播。以前写「恢复计划」就返回，
      // 可那份计划只在换音源时才执行，按播放没反应、进度也不再保存（JOSHUA 2026-12-16 今日读经）
      if (startAtSec > 0) seekAudioWhenReady(a, startAtSec);
      await attemptShellPlay(a);
      syncPlanAndPrefetchInBackground();
    },
    [
      audioRef,
      attemptShellPlay,
      effectiveVoiceId,
      loading,
      pathname,
      playAfterNextBindRef,
      playbackOverrideRef,
      router,
      scriptureListenTargetRef,
      setPlaybackSrc,
      setScriptureAudioRepeatMode,
      setShellAudioHomePrimed,
      shellPlaybackPersistEnabledRef,
      shellPlaybackRestoreRef,
    ],
  );

  /** 上一章 / 下一章：计划连播时沿计划队列走；译本沿用正在听的那个（以前一律换回默认的和合本） */
  const skipScripture = useCallback(
    async (dir: 1 | -1, opts?: { translationId?: string }) => {
      const cur = effectiveSrcRef.current.trim();
      const parsed = cur ? tryParseCuvChapterAudioEffectiveSrc(cur) : null;
      const from = parsed ?? parseReadChapterPath(pathname);
      if (!from) return;
      const inPlan = readPlanFlowActive()
        ? neighborInPlanQueue(readReadingPlanAudioSession()?.queue, from, dir)
        : undefined;
      const target =
        inPlan !== undefined
          ? inPlan
          : (dir === 1 ? getNextScriptureChapter : getPrevScriptureChapter)(from.bookId, from.chapter);
      if (!target) return;
      await playScriptureChapter({
        bookId: target.bookId,
        chapter: target.chapter,
        translationId:
          opts?.translationId || (parsed ? scriptureListenTargetRef.current?.translationId : undefined),
        keepPlanSession: inPlan !== undefined,
      });
    },
    [effectiveSrcRef, pathname, playScriptureChapter, scriptureListenTargetRef],
  );
  const skipScriptureNext = useCallback((opts?: { translationId?: string }) => skipScripture(1, opts), [skipScripture]);
  const skipScripturePrev = useCallback((opts?: { translationId?: string }) => skipScripture(-1, opts), [skipScripture]);

  const togglePlayMusic = useCallback(() => {
    const a = audioRef.current;
    if (!a || loading) return;
    if (!isMusicShellPath(pathname)) {
      flushSync(() => {
        setShellAudioHomePrimed(true);
      });
    }

    const st = storeRef.current;
    const eff = effectiveSrcRef.current.trim();

    if (eff && (isCuvChapterAudioEffectiveSrc(eff) || isCompanionSermonAudio(eff) || parseStoryAudioSrc(eff))) {
      if (!a.paused) {
        a.pause();
        setPlaying(false);
      }
      setScriptureAudioRepeatMode("off", { persist: false });
      if (st) {
        const quietTracks = st.audioTracks.filter(
          (t) => Boolean(t.src?.trim()) && inferTrackAlbumFromCompanionTrack(t) === DEFAULT_MUSIC_ALBUM,
        );
        const nextId = advanceAlbumShuffleBag(
          DEFAULT_MUSIC_ALBUM,
          quietTracks.map((t) => t.id),
          { wrap: true },
        );
        const pick =
          (nextId ? quietTracks.find((t) => t.id === nextId)?.src?.trim() : "") ||
          getShellDefaultAudioSrc(st)?.trim() ||
          "";
        if (pick) {
          playAfterNextBindRef.current = true;
          const def = getShellDefaultAudioSrc(st)?.trim() ?? "";
          if (def && shellPlaybackUrlsEqual(pick, def)) setPlaybackSrc(null);
          else setPlaybackSrc(pick);
        }
      }
      return;
    }

    if (!eff) {
      if (st) {
        const boot = getShellDefaultAudioSrc(st)?.trim() ?? "";
        if (boot) {
          playAfterNextBindRef.current = true;
          setPlaybackSrc(boot);
        }
      }
      return;
    }

    if (!a.paused) {
      a.pause();
      setPlaying(false);
      return;
    }

    void attemptShellPlay(a);
  }, [
    audioRef,
    attemptShellPlay,
    effectiveSrcRef,
    loading,
    pathname,
    playAfterNextBindRef,
    setPlaybackSrc,
    setPlaying,
    setScriptureAudioRepeatMode,
    setShellAudioHomePrimed,
    storeRef,
  ]);

  return {
    pauseScripturePlayback,
    playScriptureChapter,
    skipScriptureNext,
    skipScripturePrev,
    togglePlayMusic,
  };
}

/** 跳到某秒：元数据已到就地跳，没到就等 loadedmetadata（播放会触发加载）。 */
function seekAudioWhenReady(a: HTMLAudioElement, sec: number): void {
  const apply = () => {
    const dur = a.duration;
    const t = Number.isFinite(dur) && dur > 0 ? Math.min(sec, Math.max(0, dur - 0.25)) : sec;
    if (Math.abs(a.currentTime - t) > 0.5) a.currentTime = t;
  };
  if (a.readyState >= HTMLMediaElement.HAVE_METADATA) apply();
  else a.addEventListener("loadedmetadata", apply, { once: true });
}
