"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useCuvChapterAudioVoice } from "@/components/bible/CuvChapterAudioVoiceContext";
import { ReadScripturePlaybackDock } from "@/components/bible/ReadScripturePlaybackDock";
import { ReadChapterCatalogQuickPicker } from "@/components/bible/ReadChapterCatalogQuickPicker";
import { ScriptureDockSettingsButton } from "@/components/bible/ScriptureDockSettingsPanel";
import { ScriptureNoAudioNotice } from "@/components/bible/ScriptureNoAudioNotice";
import { useShellScriptureNowPlaying } from "@/hooks/useShellScriptureNowPlaying";
import { useReadBibleTranslationSettings } from "@/components/bible/ReadBibleTypographyProvider";
import {
  useMusicShellPlayback,
  useMusicShellPlaybackProgress,
} from "@/components/music/MusicShellPlaybackContext";
import { fetchDefaultTranslationIdCached } from "@/lib/music/shell-playback-types";
import { useReadChapterPageAudioAvailable } from "@/hooks/useReadChapterPageAudioAvailable";
import { getNextScriptureChapter, getPrevScriptureChapter } from "@/lib/bible/next-scripture-chapter";
import { isCuvChapterAudioEffectiveSrc, tryParseCuvChapterAudioEffectiveSrc } from "@/lib/bible/parse-cuv-chapter-audio-src";
import { resolveChapterAudioPlayableSrcSync } from "@/lib/bible/read-chapter-audio";
import { warmAudioMetadata } from "@/lib/media/web-audio-fast-start";
import { readLastReadPosition } from "@/lib/read/read-last-position";
import {
  parseReadChapterPathname,
  resolveChapterPageScripturePlayTarget,
} from "@/lib/read/resolve-chapter-page-scripture-play-target";
import { useScriptureDockOverride } from "@/lib/read/scripture-dock-override";
import { StoryAudioDock } from "@/components/story-bible/StoryAudioDock";
import { parseStoryAudioSrc } from "@/lib/story-bible/story-catalog";
import { shouldShowReadScriptureAudioDock } from "@/lib/read/read-scripture-dock-visibility";

type Placement = "fixedShell" | "videoStage";

type Props = { placement: Placement };

/** 读经章页播放坞 — 对齐 App `ReadScriptureAudioDockStrip`。 */
export function ReadScriptureAudioDockStrip({ placement }: Props) {
  const pathname = usePathname() ?? "";
  const { chapterAudioTranslationId } = useReadBibleTranslationSettings();
  const { effectiveVoiceId } = useCuvChapterAudioVoice();
  const readChapterAudioAvailable = useReadChapterPageAudioAvailable();
  const chapterRoute = parseReadChapterPathname(pathname);
  const onChapterPage = chapterRoute !== null;
  // 地图页与圣经目录首页：播放坞常驻，没在播时按「上次读到」那一章起播（JOSHUA 2026-12-10「这里也是有播放栏」）
  const onMapPage =
    /^\/(?:(?:zh-TW|en)\/)?(panorama|journey)(\/|$)/.test(pathname) ||
    /^\/(?:(?:zh-TW|en)\/)?read\/?$/.test(pathname);
  const routeBookId = chapterRoute?.bookId ?? "";
  const routeChapter = chapterRoute?.chapter ?? 0;

  useEffect(() => {
    if (!onChapterPage || !readChapterAudioAvailable || !routeBookId || routeChapter < 1) return;
    void fetchDefaultTranslationIdCached();
    const tid = chapterAudioTranslationId?.trim();
    if (!tid) return;
    const syncSrc = resolveChapterAudioPlayableSrcSync({
      translationId: tid,
      bookId: routeBookId,
      chapter: routeChapter,
      voiceId: effectiveVoiceId(routeBookId),
    });
    if (syncSrc?.ok) {
      warmAudioMetadata(syncSrc.src);
    }
  }, [
    chapterAudioTranslationId,
    effectiveVoiceId,
    onChapterPage,
    readChapterAudioAvailable,
    routeBookId,
    routeChapter,
  ]);


  const {
    playing,
    loading,
    effectiveSrc,
    seekRatio,
    playScriptureChapter,
    skipScriptureNext,
    skipScripturePrev,
    pauseScripturePlayback,
  } = useMusicShellPlayback();
  const { currentSec, durationSec } = useMusicShellPlaybackProgress();

  const scriptureActive = isCuvChapterAudioEffectiveSrc(effectiveSrc);
  const preparing = loading && (scriptureActive || onChapterPage);
  const show = shouldShowReadScriptureAudioDock({
    readChapterAudioAvailable,
    onChapterPage,
    onMapPage,
    playing: playing && scriptureActive,
    scripturePreparing: preparing,
  });

  const getMapFallbackPos = useCallback(() => {
    const last = readLastReadPosition();
    return last ? { bookId: last.bookId, chapter: last.chapter } : { bookId: "GEN", chapter: 1 };
  }, []);

  const onTogglePlay = useCallback(() => {
    if (playing && scriptureActive) {
      pauseScripturePlayback();
      return;
    }
    if (onChapterPage) {
      const route = parseReadChapterPathname(pathname);
      if (!route) return;
      const target = resolveChapterPageScripturePlayTarget(pathname, {
        bookId: route.bookId,
        chapter: route.chapter,
        translationId: chapterAudioTranslationId,
      });
      if (target) {
        void playScriptureChapter(target);
        return;
      }
    }
    if (onMapPage && !scriptureActive) {
      const fb = getMapFallbackPos();
      const target = resolveChapterPageScripturePlayTarget("", {
        bookId: fb.bookId,
        chapter: fb.chapter,
        translationId: chapterAudioTranslationId,
      });
      if (target) {
        void playScriptureChapter(target);
        return;
      }
    }
    // 地图、目录等页：正暂停着的那一章原地接着放（以前在地图上暂停后再点播放没有反应）
    const paused = tryParseCuvChapterAudioEffectiveSrc(effectiveSrc);
    if (paused) {
      void playScriptureChapter({
        bookId: paused.bookId,
        chapter: paused.chapter,
        translationId: paused.audioTranslationId ?? chapterAudioTranslationId,
        stayInPlace: true,
        keepPlanSession: true,
      });
    }
  }, [
    chapterAudioTranslationId,
    effectiveSrc,
    getMapFallbackPos,
    onChapterPage,
    onMapPage,
    pathname,
    pauseScripturePlayback,
    playScriptureChapter,
    playing,
    scriptureActive,
  ]);

  const onNext = useCallback(() => {
    if (!scriptureActive && !onChapterPage && onMapPage) {
      const fb = getMapFallbackPos();
      const next = getNextScriptureChapter(fb.bookId, fb.chapter);
      if (next) {
        const target = resolveChapterPageScripturePlayTarget("", {
          bookId: next.bookId,
          chapter: next.chapter,
          translationId: chapterAudioTranslationId,
        });
        if (target) {
          void playScriptureChapter(target);
          return;
        }
      }
    }
    void skipScriptureNext({ translationId: chapterAudioTranslationId });
  }, [
    chapterAudioTranslationId,
    getMapFallbackPos,
    onChapterPage,
    onMapPage,
    playScriptureChapter,
    scriptureActive,
    skipScriptureNext,
  ]);

  const onPrev = useCallback(() => {
    if (!scriptureActive && !onChapterPage && onMapPage) {
      const fb = getMapFallbackPos();
      const prev = getPrevScriptureChapter(fb.bookId, fb.chapter);
      if (prev) {
        const target = resolveChapterPageScripturePlayTarget("", {
          bookId: prev.bookId,
          chapter: prev.chapter,
          translationId: chapterAudioTranslationId,
        });
        if (target) {
          void playScriptureChapter(target);
          return;
        }
      }
    }
    void skipScripturePrev({ translationId: chapterAudioTranslationId });
  }, [
    chapterAudioTranslationId,
    getMapFallbackPos,
    onChapterPage,
    onMapPage,
    playScriptureChapter,
    scriptureActive,
    skipScripturePrev,
  ]);

  const [catalogOpen, setCatalogOpen] = useState(false);
  const now = useShellScriptureNowPlaying({ translationId: chapterAudioTranslationId, needText: false });
  const mapFallbackPos = !scriptureActive && !routeBookId && onMapPage ? getMapFallbackPos() : null;
  const catalogBookId = (scriptureActive && now?.bookId) || routeBookId || mapFallbackPos?.bookId || "GEN";
  const catalogChapter = (scriptureActive && now?.chapter) || routeChapter || mapFallbackPos?.chapter || 1;

  /** 地图等非章页：选章就地播，不离开当前页 */
  const onPickOnMap = useCallback(
    (bookId: string, chapter: number) => {
      const target = resolveChapterPageScripturePlayTarget("", {
        bookId,
        chapter,
        translationId: chapterAudioTranslationId,
      });
      if (target) void playScriptureChapter(target);
    },
    [chapterAudioTranslationId, playScriptureChapter],
  );

  /** 计划播放页等接管：用页面的队列逻辑，坞还是这一个 */
  const override = useScriptureDockOverride();
  // 探索页单独听的故事版：在播时才占坞，停了就把坞还给读经（D-534）
  const storyLoaded = parseStoryAudioSrc(effectiveSrc) !== null;
  if (placement === "fixedShell" && !override && storyLoaded && (playing || /\/explore\/story/.test(pathname))) {
    return <StoryAudioDock />;
  }
  if (placement !== "fixedShell" || (!show && !override)) return null;
  const pickBookId = override?.catalog && !scriptureActive ? override.catalog.bookId : catalogBookId;
  const pickChapter = override?.catalog && !scriptureActive ? override.catalog.chapter : catalogChapter;
  const pickSelect = override?.catalog ? override.catalog.onSelectChapter : onChapterPage ? undefined : onPickOnMap;
  // 当前译本没有朗读、手上也没在放经文：坞照样出，按钮置灰，顶上一行说明并给一键换译本
  const noAudio = !readChapterAudioAvailable && !scriptureActive;

  return (
    <ReadScripturePlaybackDock
      visible
      transportLocked={noAudio}
      busy={noAudio ? false : override ? override.busy : preparing}
      playing={override ? override.playing : playing && scriptureActive}
      preparing={noAudio ? false : override ? override.preparing : preparing}
      // 播放核里挂着背景音乐时，坞不显示也不拖动音乐的进度
      currentSec={scriptureActive ? currentSec : 0}
      durationSec={scriptureActive ? durationSec : 0}
      seekRatio={seekRatio}
      onTogglePlay={override ? override.onTogglePlay : onTogglePlay}
      onNext={override ? override.onNext : onNext}
      onPrev={override ? override.onPrev : onPrev}
      onOpenCatalog={() => setCatalogOpen(true)}
      header={
        <>
        {noAudio ? <ScriptureNoAudioNotice /> : null}
        <ReadChapterCatalogQuickPicker
          bookId={pickBookId}
          chapter={pickChapter}
          open={catalogOpen}
          onOpenChange={setCatalogOpen}
          onSelectChapter={pickSelect}
        />
        </>
      }
      trailing={<ScriptureDockSettingsButton />}
    />
  );
}
