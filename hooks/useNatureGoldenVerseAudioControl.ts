"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useHomePrayerVerseFeedContext } from "@/components/home/HomePrayerVerseFeedContext";
import { useMusicShellPlayback } from "@/components/music/MusicShellPlaybackContext";
import { useMediaPlaybackCoordinator } from "@/components/media/MediaPlaybackCoordinatorProvider";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { buildGoldenVerseAudioRemoteSrc, type GoldenVerseAudioTranslationId } from "@/lib/bible/golden-verse-audio";
import { useEndpointBase } from "@/lib/endpoints/use-endpoint-base";
import { addHomeListeningSeconds } from "@/lib/home-listening/progress";
import { warmAudioMetadata } from "@/lib/media/web-audio-fast-start";
import { isShellVoiceAudio } from "@/lib/music/shell-voice-audio";

function normalizeAudioSrc(src: string): string {
  try {
    return new URL(src, window.location.href).href;
  } catch {
    return src.trim();
  }
}

export function useNatureGoldenVerseAudioControl(verseKey?: string | null) {
  const {
    activeIndex,
    verseKeys,
    advanceVerseAudioNow,
    onVerseAudioCompleted,
    setVerseAudioSequenceActive,
  } = useHomePrayerVerseFeedContext();
  const shellPlayback = useMusicShellPlayback();
  const { policy, prepareForegroundAudioPlayback, setForegroundAudioActive } = useMediaPlaybackCoordinator();
  const getShellAudioElement = shellPlayback.getAudioElement;
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [active, setActive] = useState(false);
  const [preparing, setPreparing] = useState(false);
  /**
   * 朗读用哪种语言跟着首页金句的语言走（界面英文读英文，中文读中文），和安卓一致（D-18）；
   * 原来菜单里单独的「金句朗读 中文 / 英文」开关已撤，存着的旧值不再读。
   */
  const { locale } = useLocale();
  const audioTranslationId: GoldenVerseAudioTranslationId = locale === "en" ? "web-en" : "cuv-simp";
  const musicVolumeBeforeRef = useRef<number | null>(null);
  const lastAudioTimeRef = useRef(0);
  const unflushedListeningSecondsRef = useRef(0);
  /** 金句还没取到就点了朗读：记下来，取到马上念，别让这一下白点 */
  const tapWaitingRef = useRef(false);
  /** 连续加载失败次数：精选池里有几节没生成过音频（R2 404），网络抖动也会报错。 */
  const verseFailRef = useRef(0);

  // 防封换线：线路换了要重拼地址
  const mediaBase = useEndpointBase("media");
  const src = useMemo(
    () => (verseKey ? buildGoldenVerseAudioRemoteSrc(verseKey, audioTranslationId, mediaBase) : null),
    [audioTranslationId, mediaBase, verseKey],
  );

  useEffect(() => {
    if (!active || !verseKeys?.length) return;
    const nextKey = verseKeys[(activeIndex + 1) % verseKeys.length];
    if (!nextKey) return;
    const nextSrc = buildGoldenVerseAudioRemoteSrc(nextKey, audioTranslationId, mediaBase);
    if (nextSrc) warmAudioMetadata(nextSrc);
  }, [active, activeIndex, audioTranslationId, mediaBase, verseKeys]);

  const flushListeningTime = useCallback(() => {
    const seconds = unflushedListeningSecondsRef.current;
    unflushedListeningSecondsRef.current = 0;
    if (seconds > 0) addHomeListeningSeconds(seconds);
  }, []);

  /**
   * 起播。这一节没有录音（或网络抖动）时 play() 也会报错，但那归 onError 管：换下一节接着念，别在这里整条停掉；
   * 被暂停或换源打断的旧起播也不算失败。真被系统拦住才停。
   */
  const playVerse = useCallback((audio: HTMLAudioElement) => {
    void audio.play().catch((e: unknown) => {
      if (audio.error || (e as { name?: string } | null)?.name === "AbortError") return;
      setActive(false);
      setPreparing(false);
    });
  }, []);

  /** 金句在念时把音乐压低；`full` 是金句停下后要放回的音量 */
  const duckShellMusic = useCallback((full: number) => {
    const shellAudio = getShellAudioElement();
    if (!shellAudio) return;
    musicVolumeBeforeRef.current = full;
    shellAudio.volume = Math.max(0, Math.min(1, full * 0.28));
  }, [getShellAudioElement]);

  const restoreMusicVolume = useCallback(() => {
    const shellAudio = getShellAudioElement();
    const before = musicVolumeBeforeRef.current;
    musicVolumeBeforeRef.current = null;
    if (shellAudio && typeof before === "number") shellAudio.volume = before;
  }, [getShellAudioElement]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!src) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      setActive(false);
      setPreparing(false);
      return;
    }

    const currentSrc = (audio.currentSrc || audio.src || "").trim();
    if (normalizeAudioSrc(currentSrc) !== normalizeAudioSrc(src)) {
      audio.pause();
      audio.src = src;
      audio.load();
      if (active) {
        audio.currentTime = 0;
        setPreparing(true);
        playVerse(audio);
      }
    }
  }, [src, active, playVerse]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onEnded = () => {
      if (!active) return;
      flushListeningTime();
      if (verseKey) onVerseAudioCompleted(verseKey, activeIndex);
      advanceVerseAudioNow();
    };
    const onPlay = () => {
      lastAudioTimeRef.current = audio.currentTime;
      verseFailRef.current = 0;
      setPreparing(false);
    };
    const onTimeUpdate = () => {
      const now = audio.currentTime;
      const delta = now - lastAudioTimeRef.current;
      lastAudioTimeRef.current = now;
      if (delta > 0 && delta < 5 && !audio.paused) {
        unflushedListeningSecondsRef.current += delta;
        if (unflushedListeningSecondsRef.current >= 10) flushListeningTime();
      }
    };
    const onPause = () => flushListeningTime();
    const onError = () => {
      // 没在朗读时只是预取失败：别把屏上的金句翻走、也别转圈
      if (!active) return;
      // 这一节没有音频（或网络抖动）：换下一节继续读，别让整条朗读链断掉；
      // 连续 3 节都失败才停（那一段音频基本整个不可用）。
      verseFailRef.current += 1;
      if (verseFailRef.current >= 3) {
        setActive(false);
        setPreparing(false);
        return;
      }
      setPreparing(true);
      advanceVerseAudioNow();
    };
    const onWaiting = () => {
      if (active) setPreparing(true);
    };
    const onCanPlay = () => {
      if (active) setPreparing(false);
    };

    audio.addEventListener("ended", onEnded);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("error", onError);
    audio.addEventListener("waiting", onWaiting);
    audio.addEventListener("canplay", onCanPlay);
    return () => {
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("error", onError);
      audio.removeEventListener("waiting", onWaiting);
      audio.removeEventListener("canplay", onCanPlay);
    };
  }, [active, activeIndex, advanceVerseAudioNow, flushListeningTime, onVerseAudioCompleted, verseKey]);

  useEffect(() => {
    setVerseAudioSequenceActive(active);
    setForegroundAudioActive("nature-golden-verse-audio", active);
    if (!active) {
      flushListeningTime();
      restoreMusicVolume();
      setPreparing(false);
    }
  }, [active, flushListeningTime, restoreMusicVolume, setForegroundAudioActive, setVerseAudioSequenceActive]);

  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      flushListeningTime();
      audio?.pause();
      setVerseAudioSequenceActive(false);
      setForegroundAudioActive("nature-golden-verse-audio", false);
      restoreMusicVolume();
    };
  }, [flushListeningTime, restoreMusicVolume, setForegroundAudioActive, setVerseAudioSequenceActive]);

  const pauseVerseTransport = useCallback(() => {
    tapWaitingRef.current = false;
    audioRef.current?.pause();
    setActive(false);
    setPreparing(false);
  }, []);

  /**
   * 朗读跟着人走到别的页面后，那边一开始读经 / 故事版 / 灵修 / 讲道，金句就停：人声只响一个。
   * 音乐照旧可以和金句同响。人声用的是同一个壳层播放器，压低过的音量一并放回最大。
   */
  const shellVoicePlaying = shellPlayback.playing && isShellVoiceAudio(shellPlayback.effectiveSrc);
  useEffect(() => {
    if (!active || !shellVoicePlaying) return;
    musicVolumeBeforeRef.current = 1;
    pauseVerseTransport();
  }, [active, pauseVerseTransport, shellVoicePlaying]);

  // 睡眠定时到点、锁屏上按暂停：金句一起停
  const { registerSleepPauseHandler } = shellPlayback;
  useEffect(() => registerSleepPauseHandler(pauseVerseTransport), [pauseVerseTransport, registerSleepPauseHandler]);

  const resumeVerseTransport = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || !src) return;
    await prepareForegroundAudioPlayback("nature-golden-verse-audio");
    setPreparing(true);
    setActive(true);
    playVerse(audio);
  }, [playVerse, prepareForegroundAudioPlayback, src]);

  const toggle = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!src) {
      tapWaitingRef.current = !tapWaitingRef.current;
      setPreparing(tapWaitingRef.current);
      return;
    }

    if (active) {
      audio.pause();
      setActive(false);
      return;
    }

    if (audio.error || normalizeAudioSrc(audio.currentSrc || audio.src || "") !== normalizeAudioSrc(src)) {
      audio.src = src;
      audio.load();
    }

    const shellAudio = getShellAudioElement();
    if (shellPlayback.playing && policy === "tvCoexist") {
      shellPlayback.pausePlayback();
    } else if (shellPlayback.playing && isShellVoiceAudio(shellPlayback.effectiveSrc)) {
      shellPlayback.pausePlayback();
    } else if (shellPlayback.playing && shellAudio) {
      duckShellMusic(shellAudio.volume);
    }
    audio.currentTime = 0;
    await prepareForegroundAudioPlayback("nature-golden-verse-audio");
    setPreparing(true);
    setActive(true);
    playVerse(audio);
  }, [
    active,
    duckShellMusic,
    getShellAudioElement,
    playVerse,
    policy,
    prepareForegroundAudioPlayback,
    shellPlayback,
    src,
  ]);

  useEffect(() => {
    if (!src || !tapWaitingRef.current) return;
    tapWaitingRef.current = false;
    void toggle();
  }, [src, toggle]);

  const audible = active && !preparing && Boolean(audioRef.current && !audioRef.current.paused);

  return {
    src,
    active,
    preparing,
    audible,
    toggle,
    pauseVerseTransport,
    resumeVerseTransport,
    duckShellMusic,
    audioRef,
  };
}
