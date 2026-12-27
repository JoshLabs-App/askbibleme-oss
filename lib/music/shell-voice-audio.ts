import { isCuvChapterAudioEffectiveSrc } from "@/lib/bible/parse-cuv-chapter-audio-src";
import { isDevotionalAudio } from "@/lib/devotional/solid-joys";
import { isCompanionSermonAudio } from "@/lib/read/companion-modules-prefs";
import { parseStoryFile } from "@/lib/story-bible/story-catalog";

/** 壳层正在放的是不是人声（整章朗读、故事版、灵修、讲道）。人声和首页金句只能响一个；音乐可以和金句同响。 */
export function isShellVoiceAudio(src: string): boolean {
  const clean = src.trim();
  if (!clean) return false;
  return (
    isCuvChapterAudioEffectiveSrc(clean) ||
    parseStoryFile(clean) !== null ||
    isDevotionalAudio(clean) ||
    isCompanionSermonAudio(clean)
  );
}
