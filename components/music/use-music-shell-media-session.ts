import { useEffect, useRef, type MutableRefObject, type RefObject } from "react";
import { ASKBIBLE_PRODUCT_NAME, getAskBibleShortName } from "@/lib/askbible-product-name";
import {
  isCuvChapterAudioEffectiveSrc,
  tryParseCuvChapterAudioEffectiveSrc,
} from "@/lib/bible/parse-cuv-chapter-audio-src";
import { isStoryVoiceId } from "@/lib/bible/cuv-chapter-audio-voices";
import { scriptureBooks } from "@/lib/bible/scripture-books";
import type { AppLocale } from "@/lib/i18n/config";
import { resolveLocalized } from "@/lib/i18n/localized-text";
import type { MusicAlbumRepeatMode } from "@/lib/music/album-playback";
import {
  advanceShellMusicTrackSrcInAlbum,
  resolveShellMusicEndedAction,
  retreatShellMusicTrackSrcInAlbum,
} from "@/lib/music/shell-music-advance";
import {
  clearShellMediaSessionWeb,
  setShellMediaSessionWebBridge,
  syncShellMediaSessionWeb,
  teardownShellMediaSessionWeb,
} from "@/lib/music/shell-media-session-web";
import { getShellDefaultAudioSrc } from "@/lib/music-companion/shell-default-audio-src";
import { shellPlaybackUrlsEqual } from "@/lib/music-companion/shell-playback-storage";
import type { MusicCompanionStore } from "@/lib/music-companion/types";
import { isDevotionalAudio } from "@/lib/devotional/solid-joys";
import { getCompanionSermonMeta, isCompanionSermonAudio } from "@/lib/read/companion-modules-prefs";
import {
  adjacentStoryChapter,
  findStoryChapter,
  getStoryCatalog,
  parseStoryAudioSrc,
  storyAudioUrl,
} from "@/lib/story-bible/story-catalog";
import type { DevicePlaybackCell } from "@/lib/music/shell-playback-types";

export function useMusicShellMediaSession({
  audioRef,
  attemptShellPlay,
  pausePlayback,
  pauseCompanionAudio,
  skipScriptureNext,
  skipScripturePrev,
  setPlaybackSrc,
  seekRatio,
  effectiveSrcRef,
  storeRef,
  musicAlbumRepeatModeOverrideRef,
  playAfterNextBindRef,
  currentSec,
  devicePlayback,
  durationSec,
  effectiveSrc,
  locale,
  playing,
  scripturePlaybackRate,
  store,
}: {
  audioRef: RefObject<HTMLAudioElement | null>;
  attemptShellPlay: (a: HTMLAudioElement) => void;
  pausePlayback: () => void;
  /** 不走壳层播放器的声音（首页金句朗读），锁屏暂停时一起停 */
  pauseCompanionAudio: () => void;
  skipScriptureNext: () => Promise<void>;
  skipScripturePrev: () => Promise<void>;
  setPlaybackSrc: (src: string | null, opts?: { autoPlay?: boolean }) => void;
  seekRatio: (ratio: number) => void;
  effectiveSrcRef: MutableRefObject<string>;
  storeRef: MutableRefObject<MusicCompanionStore | null>;
  musicAlbumRepeatModeOverrideRef: MutableRefObject<MusicAlbumRepeatMode | null>;
  playAfterNextBindRef: MutableRefObject<boolean>;
  currentSec: number;
  devicePlayback: DevicePlaybackCell | null;
  durationSec: number;
  effectiveSrc: string;
  locale: AppLocale;
  playing: boolean;
  scripturePlaybackRate: number;
  store: MusicCompanionStore | null;
}) {
  const mediaSessionBridgeRef = useRef({
    attemptShellPlay,
    pausePlayback,
    pauseCompanionAudio,
    skipScriptureNext,
    skipScripturePrev,
    setPlaybackSrc,
    seekRatio,
  });
  mediaSessionBridgeRef.current = {
    attemptShellPlay,
    pausePlayback,
    pauseCompanionAudio,
    skipScriptureNext,
    skipScripturePrev,
    setPlaybackSrc,
    seekRatio,
  };

  useEffect(() => {
    setShellMediaSessionWebBridge({
      onPlay: () => {
        const a = audioRef.current;
        if (a?.paused) void mediaSessionBridgeRef.current.attemptShellPlay(a);
      },
      onPause: () => {
        mediaSessionBridgeRef.current.pausePlayback();
        mediaSessionBridgeRef.current.pauseCompanionAudio();
      },
      onNext: () => {
        const cur = effectiveSrcRef.current.trim();
        if (cur && isCuvChapterAudioEffectiveSrc(cur)) {
          void mediaSessionBridgeRef.current.skipScriptureNext();
          return;
        }
        const nextStory = adjacentStoryChapter(getStoryCatalog(), cur, 1);
        if (nextStory) {
          mediaSessionBridgeRef.current.setPlaybackSrc(storyAudioUrl(nextStory), { autoPlay: true });
          return;
        }
        // 灵修、讲道没有「下一首」，不要切成背景音乐
        if (isDevotionalAudio(cur) || isCompanionSermonAudio(cur)) return;
        const st = storeRef.current;
        if (!st || !cur) return;
        const next = advanceShellMusicTrackSrcInAlbum(st, cur);
        if (next) {
          playAfterNextBindRef.current = true;
          const def = getShellDefaultAudioSrc(st)?.trim() ?? "";
          if (def && shellPlaybackUrlsEqual(next, def)) {
            mediaSessionBridgeRef.current.setPlaybackSrc(null);
          } else {
            mediaSessionBridgeRef.current.setPlaybackSrc(next);
          }
        }
      },
      onPrevious: () => {
        const a = audioRef.current;
        if (!a) return;
        const cur = effectiveSrcRef.current.trim();
        if (a.currentTime > 3) {
          a.currentTime = 0;
          return;
        }
        const prevStory = adjacentStoryChapter(getStoryCatalog(), cur, -1);
        if (prevStory) {
          mediaSessionBridgeRef.current.setPlaybackSrc(storyAudioUrl(prevStory), { autoPlay: true });
          return;
        }
        if (cur && isCuvChapterAudioEffectiveSrc(cur)) {
          void mediaSessionBridgeRef.current.skipScripturePrev();
          return;
        }
        if (cur && (parseStoryAudioSrc(cur) || isDevotionalAudio(cur) || isCompanionSermonAudio(cur))) {
          a.currentTime = 0;
          return;
        }
        const st = storeRef.current;
        if (!st || !cur) {
          a.currentTime = 0;
          return;
        }
        const prev = retreatShellMusicTrackSrcInAlbum(st, cur);
        if (prev && !shellPlaybackUrlsEqual(prev, cur)) {
          playAfterNextBindRef.current = true;
          const def = getShellDefaultAudioSrc(st)?.trim() ?? "";
          if (def && shellPlaybackUrlsEqual(prev, def)) {
            mediaSessionBridgeRef.current.setPlaybackSrc(null);
          } else {
            mediaSessionBridgeRef.current.setPlaybackSrc(prev);
          }
          return;
        }
        a.currentTime = 0;
      },
      onSeekTo: (sec) => {
        const a = audioRef.current;
        if (a && Number.isFinite(a.duration)) a.currentTime = Math.max(0, Math.min(sec, a.duration));
      },
    });
    return () => {
      teardownShellMediaSessionWeb();
    };
  }, [audioRef, effectiveSrcRef, musicAlbumRepeatModeOverrideRef, playAfterNextBindRef, storeRef]);

  useEffect(() => {
    const src = effectiveSrc.trim();
    if (!src) {
      clearShellMediaSessionWeb();
      return;
    }

    const parsed = tryParseCuvChapterAudioEffectiveSrc(src);
    const story = !parsed ? parseStoryAudioSrc(src) : null;
    const companionSermon = !parsed ? getCompanionSermonMeta(src) : null;
    const shortBrand = getAskBibleShortName(locale);
    let title: string = shortBrand;
    let artist: string = shortBrand;
    let album: string | undefined;
    let kind: "music" | "scripture" = "music";
    let playbackRate = 1;

    if (parsed) {
      kind = "scripture";
      playbackRate = scripturePlaybackRate;
      const meta = scriptureBooks.find((b) => b.bookId === parsed.bookId);
      title = meta ? `${meta.bookName} ${parsed.chapter}` : `${parsed.bookId} ${parsed.chapter}`;
      album = isStoryVoiceId(parsed.voiceId) ? (parsed.voiceId === "story" ? "故事版圣经" : "故事版圣经（潮语）") : (parsed.audioTranslationId ?? undefined);
    } else if (story) {
      kind = "scripture";
      playbackRate = scripturePlaybackRate;
      const bookName = scriptureBooks.find((b) => b.bookId === story.book)?.bookName ?? story.book;
      const storyTitle = findStoryChapter(getStoryCatalog(), story.book, story.chapter, story.teochew)?.title;
      title = `${bookName} ${story.chapter}${storyTitle ? ` · ${storyTitle}` : ""}`;
      album = story.teochew ? "故事版圣经（潮语）" : "故事版圣经";
    } else if (companionSermon) {
      kind = "scripture";
      playbackRate = scripturePlaybackRate;
      title = companionSermon.title || shortBrand;
      artist = companionSermon.speaker || shortBrand;
      album = locale === "en" ? "Tingdao Sermon" : "听到 · 讲道伴听";
    } else if (store) {
      const tracks = store.audioTracks.filter((track) => Boolean(track.src?.trim()));
      const idx = tracks.findIndex((track) =>
        shellPlaybackUrlsEqual((track.src ?? "").trim(), src),
      );
      const track = idx >= 0 ? tracks[idx] : null;
      if (track) {
        title = resolveLocalized(track.title, locale) || title;
        const trackArtist = resolveLocalized(track.artist, locale);
        if (trackArtist) artist = trackArtist;
        const remark = resolveLocalized(track.remark, locale);
        if (remark) album = remark;
      }
    } else if (devicePlayback) {
      title = devicePlayback.trackId;
    }

    syncShellMediaSessionWeb({
      title,
      artist,
      album,
      playing,
      positionSec: currentSec,
      durationSec,
      playbackRate,
      kind,
    });
  }, [
    currentSec,
    devicePlayback,
    durationSec,
    effectiveSrc,
    locale,
    playing,
    scripturePlaybackRate,
    store,
  ]);
}
