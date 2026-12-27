"use client";

import { useCuvChapterAudioVoice } from "@/components/bible/CuvChapterAudioVoiceContext";
import { useReadBibleTranslationSettings } from "@/components/bible/ReadBibleTypographyProvider";
import { useSwitchChapterVoice } from "@/components/bible/use-switch-chapter-voice";
import { useMusicShellPlayback } from "@/components/music/MusicShellPlaybackContext";
import type { CuvChapterAudioVoiceId } from "@/lib/bible/cuv-chapter-audio-voices";
import { translationSupportsStoryVoice } from "@/lib/bible/read-chapter-audio";
import { findStoryChapter, useStoryCatalog } from "@/lib/story-bible/story-catalog";

/**
 * 这一章能选的朗读语音（只列本章有音频的）和换语音的动作，放在播放设置里用。
 * 语音清单取自 app 的注册源（含潮汕语新约），只按本章有没有音频过滤，不在这里手写语音。
 */
export function useChapterVoiceChoices(bookId: string, chapter: number) {
  const { chapterAudioTranslationId } = useReadBibleTranslationSettings();
  const { voiceId, voicesForBook } = useCuvChapterAudioVoice();
  const switchVoice = useSwitchChapterVoice();
  const { playing, playScriptureChapter } = useMusicShellPlayback();
  const supportsStory = translationSupportsStoryVoice(chapterAudioTranslationId);
  const catalog = useStoryCatalog(supportsStory);
  const storyReady = Boolean(findStoryChapter(catalog, bookId, chapter));
  const teochewReady = Boolean(findStoryChapter(catalog, bookId, chapter, true));
  const choices = voicesForBook(bookId)
    .map((v) => ({
      id: v.id,
      labelKey: v.labelKey,
      ready: v.id === "story" ? storyReady : v.id === "teochew-story" ? teochewReady : true,
    }))
    .filter((c) => c.ready);

  const select = (id: CuvChapterAudioVoiceId) => {
    if (id === voiceId) return;
    const wasPlaying = playing;
    switchVoice(id);
    // 停着时换语音只记下、不立刻播；这里要保证从本章开头播
    if (!wasPlaying) {
      void playScriptureChapter({ bookId, chapter, translationId: chapterAudioTranslationId, voiceId: id });
    }
  };
  return { choices, voiceId, select, supported: supportsStory };
}
