import { useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { SERMON_RATES } from "@/components/bible/ReadChapterCompanion-parts";
import { useMusicShellPlayback } from "@/components/music/MusicShellPlaybackContext";
import { pauseNativeShellAudioStreams } from "@/hooks/useShellScriptureNowPlaying";
import { shellPlaybackUrlsEqual } from "@/lib/music-companion/shell-playback-storage";
import { registerCompanionSermonAudio, type CompanionTingdaoLesson } from "@/lib/read/companion-modules-prefs";

/** 伴读里「点一篇就播」的那一套：听到讲道和神学课共用，仍走全 App 唯一的播放坞（D-309） */
export function useCompanionSermonPlayer(bookId: string, chapter: number, zhText: (text: string) => string) {
  const { effectiveSrc, playing, setPlaybackSrc, pausePlayback, seekRatio, getAudioElement } = useMusicShellPlayback();
  // 讲道语速只作用于当前音频，不写入读经语速偏好
  const [rate, setRate] = useState(1);
  useEffect(() => {
    const a = getAudioElement();
    if (a && a.playbackRate !== rate) a.playbackRate = rate;
  }, [getAudioElement, rate, effectiveSrc, playing]);
  const skip = useCallback(
    (delta: number) => {
      const a = getAudioElement();
      if (!a || !Number.isFinite(a.duration)) return;
      a.currentTime = Math.max(0, Math.min(a.duration, a.currentTime + delta));
    },
    [getAudioElement],
  );
  const cycleRate = useCallback(() => {
    setRate((r) => SERMON_RATES[(SERMON_RATES.indexOf(r as (typeof SERMON_RATES)[number]) + 1) % SERMON_RATES.length]);
  }, []);
  const isCurrent = (src: string) => Boolean(effectiveSrc && shellPlaybackUrlsEqual(effectiveSrc, src));

  const toggle = (lesson: CompanionTingdaoLesson) => {
    const src = lesson.u.trim();
    if (!src) return;
    const current = isCurrent(src);
    if (current && playing) {
      pausePlayback();
      return;
    }
    pauseNativeShellAudioStreams();
    registerCompanionSermonAudio(src, {
      title: zhText(lesson.t),
      speaker: zhText(lesson.s),
      bookId,
      chapter,
    });
    flushSync(() => {
      setPlaybackSrc(src, { autoPlay: true });
    });
    // D-386：听到给开头是杂音 / 开场祷告的课标了起播点，换到这一课时从起播点开始（暂停后再点同一课不跳）
    const head = Number(lesson.ss) || 0;
    const a = current ? null : getAudioElement();
    if (a && head > 0) {
      let done = false;
      const jumpToHead = () => {
        if (done || !shellPlaybackUrlsEqual(a.currentSrc || a.src, src)) return;
        done = true;
        a.removeEventListener("loadedmetadata", jumpToHead);
        if (a.currentTime < head - 1 && (!Number.isFinite(a.duration) || a.duration > head)) a.currentTime = head;
      };
      a.addEventListener("loadedmetadata", jumpToHead);
      if (a.readyState >= 1) jumpToHead();
      setTimeout(() => {
        done = true;
        a.removeEventListener("loadedmetadata", jumpToHead);
      }, 30_000);
    }
  };

  return { rate, skip, cycleRate, seekRatio, isCurrent, playing, toggle };
}

export type CompanionSermonPlayer = ReturnType<typeof useCompanionSermonPlayer>;
