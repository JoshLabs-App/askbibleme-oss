"use client";

import { useCallback } from "react";
import { useMusicShellPlayback } from "@/components/music/MusicShellPlaybackContext";
import { pauseNativeShellAudioStreams } from "@/hooks/useShellScriptureNowPlaying";
import { setPlanFlowActive } from "@/lib/read/plan-flow-session";
import { writeReadingPlanAudioSession } from "@/lib/read/reading-plan-audio-session";
import { adjacentStoryChapter, getStoryCatalog, parseStoryFile, parseStoryVoiceSrc, storyAudioUrl, type StoryChapter } from "@/lib/story-bible/story-catalog";
import { getStoryProgress, requestStorySeek, storyResumeSec } from "@/lib/story-bible/story-progress";

/** 故事版播放（D-528）：音频走全 App 那一个播放核，这里只管起播、上下章和收起 */
export function useStoryPlayer() {
  const { effectiveSrc, playing, pausePlayback, setPlaybackSrc, getAudioElement, seekRatio } = useMusicShellPlayback();
  const current = parseStoryFile(effectiveSrc);

  const play = useCallback(
    (item: StoryChapter, fromSec = 0) => {
      requestStorySeek(item.file, fromSec);
      setPlanFlowActive(false);
      writeReadingPlanAudioSession(null);
      pauseNativeShellAudioStreams();
      setPlaybackSrc(storyAudioUrl(item), { autoPlay: true });
    },
    [setPlaybackSrc],
  );

  const toggle = useCallback(
    (item: StoryChapter) => {
      const mine = parseStoryFile(effectiveSrc)?.file === item.file;
      if (mine && getAudioElement()?.paused === false) pausePlayback();
      // 读经语音放着的同一章：接着放，不另起一份
      else if (mine && parseStoryVoiceSrc(effectiveSrc)) setPlaybackSrc(effectiveSrc, { autoPlay: true });
      // 正停在这一章上就原地接着放；换过来的才从上次听到的地方起
      else play(item, mine ? 0 : storyResumeSec(getStoryProgress(), item));
    },
    [effectiveSrc, getAudioElement, pausePlayback, play, setPlaybackSrc],
  );

  const step = useCallback(
    (dir: 1 | -1) => {
      const next = adjacentStoryChapter(getStoryCatalog(), effectiveSrc, dir);
      if (next) play(next);
      else seekRatio(0);
    },
    [effectiveSrc, play, seekRatio],
  );

  /** 收起故事版，播放坞还给读经 */
  const close = useCallback(() => {
    pausePlayback();
    setPlaybackSrc(null);
  }, [pausePlayback, setPlaybackSrc]);

  return { current, playing, play, toggle, step, close };
}
