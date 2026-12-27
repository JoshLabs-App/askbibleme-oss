"use client";

import { useCallback } from "react";
import { useCuvChapterAudioVoice } from "@/components/bible/CuvChapterAudioVoiceContext";
import { useReadBibleTranslationSettings } from "@/components/bible/ReadBibleTypographyProvider";
import { useMusicShellPlayback } from "@/components/music/MusicShellPlaybackContext";
import type { CuvChapterAudioVoiceId } from "@/lib/bible/cuv-chapter-audio-voices";
import { tryParseCuvChapterAudioEffectiveSrc } from "@/lib/bible/parse-cuv-chapter-audio-src";
import { translationSupportsChapterAudio } from "@/lib/bible/read-chapter-audio";
import { readTodayPlanScriptureResume, writeTodayPlanScriptureResume } from "@/lib/read/today-plan-scripture-resume";

/** 换朗读语音（D-534）：正在读经就当场换成新语音，从这一章开头放；停着就等下次播放时用新的 */
export function useSwitchChapterVoice(): (id: CuvChapterAudioVoiceId) => void {
  const { voiceId, setVoiceId } = useCuvChapterAudioVoice();
  const { chapterAudioTranslationId } = useReadBibleTranslationSettings();
  const { playing, effectiveSrc, pausePlayback, playScriptureChapter, setPlaybackSrc } = useMusicShellPlayback();

  return useCallback(
    (id) => {
      if (id === voiceId) return;
      setVoiceId(id);
      // 各种语音一章的长短不同，上次听到的秒数换了语音就不算数
      const resume = readTodayPlanScriptureResume();
      if (resume) writeTodayPlanScriptureResume({ ...resume, positionSec: 0 });

      const now = tryParseCuvChapterAudioEffectiveSrc(effectiveSrc);
      if (!now || now.webAudio) return;
      if (playing && translationSupportsChapterAudio(chapterAudioTranslationId, id)) {
        void playScriptureChapter({
          bookId: now.bookId,
          chapter: now.chapter,
          translationId: chapterAudioTranslationId,
          voiceId: id,
          stayInPlace: true,
          keepPlanSession: true,
        });
        return;
      }
      pausePlayback();
      setPlaybackSrc(null);
    },
    [chapterAudioTranslationId, effectiveSrc, pausePlayback, playScriptureChapter, playing, setPlaybackSrc, setVoiceId, voiceId],
  );
}
