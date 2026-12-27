import {
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type RefObject,
  type SetStateAction,
} from "react";
import { isCuvChapterAudioEffectiveSrc } from "@/lib/bible/parse-cuv-chapter-audio-src";
import {
  defaultRepeatModeForAlbum,
  inferTrackAlbumFromCompanionTrack,
  type MusicAlbumRepeatMode,
} from "@/lib/music/album-playback";
import { currentShellPlayIntent, shellPlayIntentChanged } from "@/lib/music/shell-play-intent";
import { peekNextInAlbumShuffleBag } from "@/lib/music/music-shuffle-bag";
import { prefetchMusicTrackBundle } from "@/lib/music/prefetch-music-track";
import { shellPlaybackUrlsEqual } from "@/lib/music-companion/shell-playback-storage";
import type { MusicCompanionStore } from "@/lib/music-companion/types";
import { addScriptureListenSecondsWeb } from "@/lib/read/scripture-listen-totals-web";
import { audioUrlEquals, type ScriptureListenTarget } from "@/lib/music/shell-playback-types";

export function useMusicShellAudioEvents({
  audioRef,
  scriptureListenTargetRef,
  setCurrentSec,
  setDurationSec,
  setPlaying,
  t,
  playing,
  store,
  effectiveSrc,
  musicAlbumRepeatModeOverrideRef,
  attemptShellPlay,
}: {
  audioRef: RefObject<HTMLAudioElement | null>;
  scriptureListenTargetRef: MutableRefObject<ScriptureListenTarget | null>;
  setCurrentSec: Dispatch<SetStateAction<number>>;
  setDurationSec: Dispatch<SetStateAction<number>>;
  setPlaying: Dispatch<SetStateAction<boolean>>;
  t: (path: string, vars?: Record<string, string>) => string;
  playing: boolean;
  store: MusicCompanionStore | null;
  effectiveSrc: string;
  musicAlbumRepeatModeOverrideRef: MutableRefObject<MusicAlbumRepeatMode | null>;
  attemptShellPlay: (a: HTMLAudioElement) => void;
}) {
  const lastUnavailableKjvSrcRef = useRef("");
  /** 播放中断网：同一处最多自动再试两次 */
  const retryRef = useRef({ src: "", at: 0, count: 0 });

  /**
   * 听读计时：每满 MEDAL_XP.listenTickSeconds（15 秒）记一片，同时喂
   * 「累计听读时长」和成就 XP。三重约束和原生一致：页面在前台、确实在播、
   * 且同一章的片数上限由 AchievementStore 自己卡（防挂机刷分）。
   * 用媒体时间的增量而不是墙钟：暂停 / 拖动 / 后台节流都不会虚增。
   */
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    // 勋章数据 35KB，真的在听经才下载；下载期间的秒数留在 carry 里，不丢（D-517）
    let medals: { tickSec: number; noteListenTick: (bookId: string, chapter: number) => void } | null = null;
    let medalsLoading = false;
    const loadMedals = () => {
      if (medalsLoading) return;
      medalsLoading = true;
      Promise.all([import("@/lib/achievements/achievement-store-web"), import("@/lib/achievements/medal-catalog")])
        .then(([store, catalog]) => {
          medals = { tickSec: catalog.MEDAL_XP.listenTickSeconds, noteListenTick: store.noteListenTick };
        })
        .catch(() => {
          medalsLoading = false;
        });
    };
    let lastTime = 0;
    let carry = 0;
    const onTime = () => {
      const target = scriptureListenTargetRef.current;
      const el = audioRef.current;
      if (!el || !target || el.paused) {
        lastTime = el?.currentTime ?? 0;
        return;
      }
      if (!audioUrlEquals(el, target.src)) {
        // 换章途中旧音源还会响几下：只是不计时，别把新目标清掉
        lastTime = el.currentTime;
        return;
      }
      if (document.visibilityState !== "visible") {
        lastTime = el.currentTime;
        return;
      }
      const delta = el.currentTime - lastTime;
      lastTime = el.currentTime;
      // 拖动进度条会产生大跳，只认正常推进的那一段
      if (!(delta > 0 && delta < 2)) return;
      carry += delta;
      if (!medals) {
        loadMedals();
        return;
      }
      while (carry >= medals.tickSec) {
        carry -= medals.tickSec;
        addScriptureListenSecondsWeb(medals.tickSec);
        medals.noteListenTick(target.bookId, target.chapter);
      }
    };
    const onSeekOrPlay = () => {
      lastTime = audioRef.current?.currentTime ?? 0;
    };
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("play", onSeekOrPlay);
    a.addEventListener("seeked", onSeekOrPlay);
    return () => {
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("play", onSeekOrPlay);
      a.removeEventListener("seeked", onSeekOrPlay);
    };
  }, [audioRef, scriptureListenTargetRef]);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    let rafId = 0;
    let retryTimer = 0;
    const onTime = () => {
      // 锁屏 / 切后台时系统不跑动画帧，直接写，免得进度停在切走那一刻
      if (document.visibilityState === "hidden") {
        setCurrentSec(a.currentTime);
        return;
      }
      if (rafId !== 0) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        const el = audioRef.current;
        if (el) setCurrentSec(el.currentTime);
      });
    };
    const onMeta = () => setDurationSec(Number.isFinite(a.duration) ? a.duration : 0);
    const onEnded = () => setPlaying(false);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onError = () => {
      setPlaying(false);
      const src = (a.currentSrc || a.src || "").trim();
      const last = retryRef.current;
      const sameSpot = last.src === src && Math.abs(a.currentTime - last.at) < 10;
      const count = sameSpot ? last.count + 1 : 1;
      retryRef.current = { src, at: a.currentTime, count };
      // 本来在放（没按暂停）才自动重试
      if (src && !a.paused && count <= 2) {
        const since = currentShellPlayIntent();
        window.clearTimeout(retryTimer);
        retryTimer = window.setTimeout(() => {
          if (shellPlayIntentChanged(since) || (a.currentSrc || a.src || "").trim() !== src || !a.error) return;
          attemptShellPlay(a);
        }, count * 1500);
        return;
      }
      if (
        src.toLowerCase().includes("audiotreasure.com/content/kjv_at/") &&
        lastUnavailableKjvSrcRef.current !== src
      ) {
        lastUnavailableKjvSrcRef.current = src;
        window.alert(t("pages.read.chapterAudioUnavailable"));
      }
    };
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("loadedmetadata", onMeta);
    a.addEventListener("ended", onEnded);
    a.addEventListener("play", onPlay);
    a.addEventListener("pause", onPause);
    a.addEventListener("error", onError);
    return () => {
      if (rafId !== 0) cancelAnimationFrame(rafId);
      window.clearTimeout(retryTimer);
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("loadedmetadata", onMeta);
      a.removeEventListener("ended", onEnded);
      a.removeEventListener("play", onPlay);
      a.removeEventListener("pause", onPause);
      a.removeEventListener("error", onError);
    };
  }, [attemptShellPlay, audioRef, setCurrentSec, setDurationSec, setPlaying, t]);

  useEffect(() => {
    if (!playing || !store || !effectiveSrc.trim() || isCuvChapterAudioEffectiveSrc(effectiveSrc)) {
      return;
    }
    const tracks = store.audioTracks.filter((tr) => Boolean(tr.src?.trim()));
    const idx = tracks.findIndex((tr) =>
      shellPlaybackUrlsEqual((tr.src ?? "").trim(), effectiveSrc.trim()),
    );
    if (idx < 0) return;
    const album = inferTrackAlbumFromCompanionTrack(tracks[idx]!);
    const repeatMode =
      musicAlbumRepeatModeOverrideRef.current ?? defaultRepeatModeForAlbum(album) ?? "all";
    if (repeatMode !== "all") return;
    const albumTracks = tracks.filter((tr) => inferTrackAlbumFromCompanionTrack(tr) === album);
    const nextId = peekNextInAlbumShuffleBag(
      album,
      albumTracks.map((tr) => tr.id),
    );
    const next = nextId ? albumTracks.find((tr) => tr.id === nextId) : undefined;
    if (!next || next.id === tracks[idx]!.id) return;
    prefetchMusicTrackBundle({ src: next.src, analysisSrc: next.analysisSrc });
  }, [playing, store, effectiveSrc, musicAlbumRepeatModeOverrideRef]);
}
